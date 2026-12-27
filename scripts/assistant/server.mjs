// Асистент на локальному сервері тренажера (vite dev і vite preview):
//   GET  /api/assistant  { ready }: чи є ключ
//   POST /api/assistant  { context, messages } → рядки JSON: {text}, наприкінці {stop} або {error, needKey}
// Ключ у браузер не потрапляє. На GitHub Pages сервера немає, тому й асистента там немає.
import { guard, json, readJson } from '../lib/local-api.mjs';
import { portOf, progressFile } from '../progress/file.mjs';
import { EFFORT, KEY_FILE, MAX_TOKENS, MODEL, SYSTEM, readKey } from './config.mjs';

// Розмова надсилається щоразу вся, разом із зображеннями.
const BODY_LIMIT = 60_000_000;
const IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/webp', 'image/gif'];

// Скільки разів поспіль модель може дивитись у прогрес на одне питання.
const MAX_CALLS = 8;

const NO_KEY = 'Ключа Claude API ще немає. Відкрий PowerShell у теці тренажера і виконай `npm run key`.';

export function assistantPlugin() {
  const mount = (server) => void server.middlewares.use('/api/assistant', createHandler());
  return { name: 'trainer-assistant', configureServer: mount, configurePreviewServer: mount };
}

export function createHandler({ keyFile = KEY_FILE, fileFor = progressFile, baseURL, maxRetries = 2, log = console.log } = {}) {
  return async function handle(req, res) {
    const refusal = guard(req);
    if (refusal) return json(res, 403, { error: refusal });
    if (req.method === 'GET') return json(res, 200, { ready: Boolean(readKey(keyFile)) });
    if (req.method !== 'POST') return json(res, 405, { error: 'Метод не підтримується.' });

    let body;
    try {
      body = parseBody(await readJson(req, BODY_LIMIT, 'Розмова завелика для асистента. Почни нову.'));
    } catch (err) {
      return json(res, 400, { error: err.message });
    }

    res.writeHead(200, { 'content-type': 'application/x-ndjson; charset=utf-8', 'cache-control': 'no-store' });
    const send = (line) => res.write(`${JSON.stringify(line)}\n`);
    const key = readKey(keyFile);
    if (!key) {
      send({ error: NO_KEY, needKey: true });
      return res.end();
    }

    const [{ default: Anthropic }, { apiTools, callTool }] = await Promise.all([import('@anthropic-ai/sdk'), import('../progress/tools.mjs')]);
    const client = new Anthropic({ apiKey: key, maxRetries, ...(baseURL ? { baseURL } : {}) });
    const request = {
      model: MODEL,
      max_tokens: MAX_TOKENS,
      output_config: { effort: EFFORT },
      // Наступне питання тієї ж розмови читає спільний початок із кешу.
      cache_control: { type: 'ephemeral' },
      system: [
        { type: 'text', text: SYSTEM },
        { type: 'text', text: `Сторінка\n\n${body.context}` },
      ],
      tools: apiTools(),
    };
    const messages = [...body.messages];
    // Учень натиснув «Зупинити» чи закрив вікно: далі токени не витрачаються.
    const gone = new AbortController();
    res.on('close', () => gone.abort());
    let gap = ''; // текст після погляду в прогрес починається з нового абзацу
    try {
      for (let calls = 0; ; calls++) {
        const stream = client.messages.stream({ ...request, messages }, { signal: gone.signal });
        stream.on('text', (text) => {
          send({ text: gap + text });
          gap = '';
        });
        const message = await stream.finalMessage();
        if (message.content.some((block) => block.type === 'text')) gap = '\n\n';
        log(usageLine(message.usage));
        if (message.stop_reason !== 'tool_use') {
          send({ stop: message.stop_reason });
          break;
        }
        if (calls === MAX_CALLS) throw new Error('забагато разів дивився в прогрес. Спитай точніше.');
        const results = await Promise.all(
          message.content
            .filter((block) => block.type === 'tool_use')
            .map(async ({ id, name, input }) => {
              const { text, isError } = await callTool(name, input, fileFor(portOf(req)));
              return { type: 'tool_result', tool_use_id: id, content: text, is_error: isError };
            }),
        );
        // Відповідь повертається незміненою: у ній і думки моделі, без них API відхилить запит.
        messages.push({ role: 'assistant', content: message.content }, { role: 'user', content: results });
      }
    } catch (err) {
      if (!(err instanceof Anthropic.APIUserAbortError)) send({ error: explain(err, Anthropic) });
    }
    res.end();
  };
}

function parseBody(data) {
  const { context, messages } = data ?? {};
  if (typeof context !== 'string' || !Array.isArray(messages) || messages.at(-1)?.role !== 'user') throw new Error('Запит пошкоджено.');
  return { context, messages: messages.map(parseMessage) };
}

/** Повідомлення: текст або, коли учень вставив зображення, блоки зображень і тексту. */
function parseMessage(message) {
  const { role, content } = message ?? {};
  const text = (value) => typeof value === 'string' && value.trim() !== '';
  if (['user', 'assistant'].includes(role) && text(content)) return { role, content };
  if (role !== 'user' || !Array.isArray(content) || !content.length) throw new Error('Запит пошкоджено.');
  return {
    role,
    content: content.map((block) => {
      if (block?.type === 'text' && text(block.text)) return { type: 'text', text: block.text };
      const { type, media_type, data } = block?.type === 'image' ? (block.source ?? {}) : {};
      if (type !== 'base64' || !IMAGE_TYPES.includes(media_type) || !text(data)) throw new Error('Запит пошкоджено.');
      return { type: 'image', source: { type, media_type, data } };
    }),
  };
}

/** Помилка Claude API зрозумілими словами: що сталося і що робити. */
export function explain(err, Anthropic) {
  if (err instanceof Anthropic.APIConnectionError) return 'Немає звʼязку з Claude API. Перевір інтернет і спитай ще раз.';
  if (!(err instanceof Anthropic.APIError)) return `Асистент не відповів: ${err.message}`;

  const detail = err.error?.error?.message || err.message;
  if (err.type === 'billing_error' || /credit balance/i.test(detail)) return 'На рахунку Claude API закінчились кошти. Поповнити можна в Claude Console, розділ Billing.';
  if (err.type === 'authentication_error') return 'Claude API не приймає ключ: його відкликано або скопійовано не повністю. Додай ключ ще раз: `npm run key`.';
  if (err.type === 'rate_limit_error') {
    const wait = Number(err.headers?.get('retry-after'));
    return `Вичерпано ліміт запитів до Claude API. ${wait > 0 ? `Спитай ще раз через ${wait} с.` : 'Спитай ще раз трохи згодом.'}`;
  }
  if (err.type === 'overloaded_error') return 'Claude API зараз перевантажений. Спитай ще раз за хвилину.';
  if (err.type === 'permission_error' || err.type === 'not_found_error') return `Ключ не має доступу до моделі \`${MODEL}\`. Відповідь API: ${detail}`;
  return `Claude API повернув помилку: ${detail}`;
}

function usageLine(u) {
  const cached = u.cache_read_input_tokens ?? 0;
  const input = u.input_tokens + (u.cache_creation_input_tokens ?? 0) + cached;
  return `Асистент: ${input} токенів на вході (${cached} з кешу), ${u.output_tokens} на виході.`;
}
