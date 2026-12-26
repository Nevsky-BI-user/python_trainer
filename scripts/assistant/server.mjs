// Асистент на локальному сервері тренажера (vite dev і vite preview):
//   GET  /api/assistant  { ready }: чи є ключ
//   POST /api/assistant  { context, messages } → рядки JSON: {text}, наприкінці {stop} або {error, needKey}
// Ключ у браузер не потрапляє. На GitHub Pages сервера немає, тому й асистента там немає.
import { EFFORT, KEY_FILE, MAX_TOKENS, MODEL, SYSTEM, readKey } from './config.mjs';

const BODY_LIMIT = 2_000_000;
const LOCAL_HOST = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/;

const NO_KEY = 'Ключа Claude API ще немає. Відкрий PowerShell у теці тренажера і виконай `npm run key`.';

export function assistantPlugin() {
  const mount = (server) => void server.middlewares.use('/api/assistant', createHandler());
  return { name: 'trainer-assistant', configureServer: mount, configurePreviewServer: mount };
}

export function createHandler({ keyFile = KEY_FILE, baseURL, maxRetries = 2, log = console.log } = {}) {
  return async function handle(req, res) {
    const refusal = guard(req);
    if (refusal) return json(res, 403, { error: refusal });
    if (req.method === 'GET') return json(res, 200, { ready: Boolean(readKey(keyFile)) });
    if (req.method !== 'POST') return json(res, 405, { error: 'Метод не підтримується.' });

    let body;
    try {
      body = parseBody(await readBody(req));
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

    const { default: Anthropic } = await import('@anthropic-ai/sdk');
    const client = new Anthropic({ apiKey: key, maxRetries, ...(baseURL ? { baseURL } : {}) });
    try {
      const stream = client.messages.stream({
        model: MODEL,
        max_tokens: MAX_TOKENS,
        output_config: { effort: EFFORT },
        // Наступне питання тієї ж розмови читає спільний початок із кешу.
        cache_control: { type: 'ephemeral' },
        system: [
          { type: 'text', text: SYSTEM },
          { type: 'text', text: `Сторінка\n\n${body.context}` },
        ],
        messages: body.messages,
      });
      // Учень натиснув «Зупинити» чи закрив вікно: далі токени не витрачаються.
      res.on('close', () => stream.abort());
      stream.on('text', (text) => send({ text }));
      const message = await stream.finalMessage();
      send({ stop: message.stop_reason });
      log(usageLine(message.usage));
    } catch (err) {
      if (!(err instanceof Anthropic.APIUserAbortError)) send({ error: explain(err, Anthropic) });
    }
    res.end();
  };
}

/** Запити лише зі сторінки самого тренажера: інший сайт не має витрачати чужі ліміти. */
function guard(req) {
  const { host = '', origin } = req.headers;
  if (!LOCAL_HOST.test(host)) return 'Асистент працює лише на цьому компʼютері.';
  if (origin && origin !== `http://${host}`) return 'Запит не зі сторінки тренажера.';
  if (req.method === 'POST' && !/^application\/json\b/.test(req.headers['content-type'] || '')) return 'Очікується JSON.';
  return null;
}

async function readBody(req) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > BODY_LIMIT) throw new Error('Код чи вивід завеликий для асистента.');
    chunks.push(chunk);
  }
  return Buffer.concat(chunks).toString('utf8');
}

function parseBody(text) {
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error('Запит пошкоджено.');
  }
  const { context, messages } = data ?? {};
  const valid =
    typeof context === 'string' &&
    Array.isArray(messages) &&
    messages.at(-1)?.role === 'user' &&
    messages.every((m) => ['user', 'assistant'].includes(m?.role) && typeof m.content === 'string' && m.content.trim());
  if (!valid) throw new Error('Запит пошкоджено.');
  return { context, messages: messages.map(({ role, content }) => ({ role, content })) };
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

function json(res, status, data) {
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
  res.end(JSON.stringify(data));
}
