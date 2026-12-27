// Розмова з асистентом без інтерфейсу: що він знає про сторінку і місце на ній, як виглядає питання,
// як читається відповідь сервера (scripts/assistant/server.mjs).

import { theoryHtml } from './catalog.js';

const OUTPUT_LIMIT = 6000;

export class AssistantError extends Error {}

const STALE = 'Працює стара версія тренажера, без асистента. Відкрий тренажер з ярлика ще раз: він оновиться сам.';
const OFFLINE = 'Сервер тренажера не відповідає. Запусти тренажер з ярлика ще раз.';

/* ---------- Сторінка: спільна для всієї розмови ---------- */

const section = (title, body) => (body === null || body === undefined || body === '' ? null : `## ${title}\n${body}`);
const code = (text) => `\`\`\`python\n${text.trimEnd()}\n\`\`\``;
const join = (...parts) => parts.flat().filter(Boolean).join('\n\n');

export function lessonContext({ lesson, module, number }) {
  return join(
    `Урок ${number} «${lesson.title}», модуль «${module.title}».`,
    section('Теорія', theoryHtml(lesson).replace(/<figure[^>]*><\/figure>\n?/g, '')),
    lesson.examples.map((e, i) => section(`Приклад ${i + 1}`, join(code(e.code), e.output && `Вивід:\n${e.output}`))),
  );
}

export function taskContext({ task, level, number }) {
  return join(
    `Задача ${number} «${task.title}», рівень «${level.title}», кроків: ${task.steps.length}.`,
    section('Історія', task.story),
    task.setup && section('Дані задачі, вже виконані перед кодом учня', code(task.setup)),
    task.files && `Файли, які читає код учня: ${task.files.join(', ')}. Їхнього вмісту тут немає, колонки описано в історії.`,
  );
}

export const sandboxContext = () => 'Пісочниця: вільний код учня без умови і без перевірки.';

/** Огляд курсу: які є уроки й задачі і що вже зроблено. */
export function courseContext(catalog, isDone) {
  const list = (entries, title) =>
    entries
      .map((e) => {
        const { done, total } = catalog.count(e.itemIds, isDone);
        return `- ${e.number} ${title(e)}${total ? `: виконано ${done} з ${total}` : ''}`;
      })
      .join('\n');
  return join(
    'Огляд тренажера: конкретний урок не відкрито.',
    section('Уроки', list(catalog.lessons, (e) => e.lesson.title)),
    section('Практикум: задачі', list(catalog.tasks, (e) => e.task.title)),
  );
}

/* ---------- Місце на сторінці: до нього стосується питання ---------- */

export const exerciseAbout = ({ lesson }, index) => section(`Вправа ${index + 1}, її зараз розв'язує учень`, item(lesson.exercises[index]));

/** Попередні кроки входять еталонами: саме вони виконуються перед кодом учня. */
export function stepAbout({ task }, index) {
  const step = task.steps[index];
  return join(
    task.steps.slice(0, index).map((s, i) => section(`Крок ${i + 1} «${s.title}», вже виконаний`, code(s.solution))),
    section(`Крок ${index + 1} з ${task.steps.length} «${step.title}», його зараз розв'язує учень`, item(step)),
  );
}

/** Шматок теорії перед очима: з ним «що це?» і «поясни простіше» мають зміст. */
export const describeScreen = (texts) => (texts.length ? `Зараз на екрані в учня:\n${clip(texts.join('\n'))}` : null);

function item({ task, starter, solution, expected, check, hint }) {
  return join(
    `Умова: ${task}`,
    `Стартовий код:\n${code(starter)}`,
    hint && `Підказка: ${hint}`,
    expected !== undefined && expected !== null && `Очікуваний вивід:\n${expected}`,
    check && `Перевірка:\n${code(check)}`,
    `Еталонний розв'язок:\n${code(solution)}`,
  );
}

/* ---------- Питання ---------- */

/**
 * Код і останній запуск учня одним текстом.
 * last: { code, result, verdict } або null; verdict є лише після «Перевірити».
 */
export function describeAttempt({ code: current, last = null }) {
  const head = `Код в редакторі:\n${current.trim() ? code(current) : '(порожньо)'}`;
  if (!last) return join(head, 'Код ще не запускали.');

  const { result, verdict } = last;
  const verdictText = verdict && (verdict.passed ? 'Перевірка: зараховано.' : `Перевірка: не зараховано. ${verdict.kind === 'error' ? 'Код завершився помилкою.' : verdict.message}`);
  return join(
    head,
    last.code === current ? 'Останній запуск цього коду:' : 'Останній запуск був до останніх правок коду:',
    verdictText,
    result.stdout && `Вивід:\n${clip(result.stdout)}`,
    result.error && `Помилка:\n${clip(result.error)}`,
    result.stderr?.trim() && `Попередження:\n${clip(result.stderr)}`,
    result.images?.length && `Намальовано графіків: ${result.images.length} (самих зображень тут немає; потрібен графік: попроси вставити його знімок у питання).`,
    !result.stdout && !result.error && !result.images?.length && 'Вивід порожній.',
  );
}

function clip(text) {
  const t = text.trimEnd();
  return t.length > OUTPUT_LIMIT ? `${t.slice(0, OUTPUT_LIMIT)}\n(далі обрізано)` : t;
}

/**
 * Повідомлення учня: питання разом з тим, що в нього перед очима.
 * now: { about, state }: умова місця, код із запуском або видимий текст.
 * last: минуле питання цієї розмови; удруге надсилається лише те, що змінилось.
 */
export function questionText(question, { about = null, state = null }, last = null) {
  const where = last ? null : about;
  const now = state && last?.state === state ? 'Екран, код і результат ті самі, що й у минулому питанні.' : state;
  return where || now ? join(where, now, `Питання: ${question}`) : question;
}

/**
 * Вміст повідомлення для Claude API: текст, а з вставленими зображеннями блоки, зображення перед текстом.
 * images: [{ type: 'image/png', data: base64 }]; кілька зображень підписано номерами, щоб про них можна було питати.
 */
export function messageContent(text, images = []) {
  if (!images.length) return text;
  return [
    ...images.flatMap(({ type, data }, i) => [
      ...(images.length > 1 ? [{ type: 'text', text: `Зображення ${i + 1}:` }] : []),
      { type: 'image', source: { type: 'base64', media_type: type, data } },
    ]),
    { type: 'text', text },
  ];
}

/* ---------- Сервер ---------- */

/** true, якщо ключ є; AssistantError, якщо сервер старий або не працює. */
export async function assistantReady(fetchFn = fetch) {
  const res = await request(fetchFn, { cache: 'no-store' });
  if (!isType(res, 'application/json')) throw new AssistantError(STALE);
  const data = await res.json();
  if (data.error) throw new AssistantError(data.error);
  return data.ready;
}

/**
 * Питання до асистента. onText отримує кожен шматок відповіді.
 * Повертає причину зупинки моделі: end_turn, max_tokens, refusal.
 */
export async function ask({ context, messages }, { signal, onText, fetchFn = fetch }) {
  const res = await request(fetchFn, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ context, messages }),
    signal,
  });
  if (isType(res, 'application/json')) throw new AssistantError((await res.json()).error);
  if (!isType(res, 'application/x-ndjson')) throw new AssistantError(STALE);

  let stop = null;
  for await (const line of lines(res.body)) {
    const event = JSON.parse(line);
    if (event.error) throw new AssistantError(event.error);
    if (event.text) onText(event.text);
    if (event.stop) stop = event.stop;
  }
  if (!stop) throw new AssistantError('Відповідь обірвалась. Спитай ще раз.');
  return stop;
}

async function request(fetchFn, options) {
  try {
    return await fetchFn('api/assistant', options);
  } catch (err) {
    if (err.name === 'AbortError') throw err;
    throw new AssistantError(OFFLINE);
  }
}

const isType = (res, type) => (res.headers.get('content-type') || '').startsWith(type);

async function* lines(body) {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  try {
    for (;;) {
      const { done, value } = await reader.read();
      buffer += done ? decoder.decode() : decoder.decode(value, { stream: true });
      const parts = buffer.split('\n');
      buffer = done ? '' : parts.pop();
      yield* parts.filter(Boolean);
      if (done) return;
    }
  } catch (err) {
    if (err.name === 'AbortError') throw err;
    throw new AssistantError(OFFLINE);
  }
}
