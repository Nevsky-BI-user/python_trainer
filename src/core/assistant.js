// Розмова з асистентом без інтерфейсу: що він знає про сторінку, як виглядає питання,
// як читається відповідь сервера (scripts/assistant/server.mjs).

const OUTPUT_LIMIT = 6000;

export class AssistantError extends Error {}

const STALE = 'Цей сервер тренажера ще не знає асистента. Закрий вікно консолі тренажера і запусти його з ярлика ще раз.';
const OFFLINE = 'Сервер тренажера не відповідає. Запусти тренажер з ярлика ще раз.';

/* ---------- Контекст сторінки ---------- */

const section = (title, body) => (body === null || body === undefined || body === '' ? null : `## ${title}\n${body}`);
const code = (text) => `\`\`\`python\n${text.trimEnd()}\n\`\`\``;
const join = (...parts) => parts.flat().filter(Boolean).join('\n\n');

export function lessonContext({ lesson, module, number }) {
  return join(
    `Урок ${number} «${lesson.title}», модуль «${module.title}».`,
    section('Теорія', lesson.theory.replace(/<figure[^>]*><\/figure>\n?/g, '')),
    lesson.examples.map((e, i) => section(`Приклад ${i + 1}`, join(code(e.code), e.output && `Вивід:\n${e.output}`))),
  );
}

export function exerciseContext(entry, index) {
  return join(lessonContext(entry), section(`Вправа ${index + 1}, її зараз розв'язує учень`, item(entry.lesson.exercises[index])));
}

/** Попередні кроки входять еталонами: саме вони виконуються перед кодом учня. */
export function stepContext({ task, level, number }, index) {
  const step = task.steps[index];
  return join(
    `Задача ${number} «${task.title}», рівень «${level.title}».`,
    section('Історія', task.story),
    task.setup && section('Дані задачі, вже виконані перед кодом учня', code(task.setup)),
    task.steps.slice(0, index).map((s, i) => section(`Крок ${i + 1} «${s.title}», вже виконаний`, code(s.solution))),
    section(`Крок ${index + 1} з ${task.steps.length} «${step.title}», його зараз розв'язує учень`, item(step)),
  );
}

export const sandboxContext = () => 'Пісочниця: вільний код учня без умови і без перевірки.';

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
    result.images?.length && `Намальовано графіків: ${result.images.length} (зображення ти не бачиш).`,
    !result.stdout && !result.error && !result.images?.length && 'Вивід порожній.',
  );
}

function clip(text) {
  const t = text.trimEnd();
  return t.length > OUTPUT_LIMIT ? `${t.slice(0, OUTPUT_LIMIT)}\n(далі обрізано)` : t;
}

/** Повідомлення учня: стан коду додається, лише коли змінився з минулого питання. */
export function questionText(question, attempt, previousAttempt) {
  if (!attempt) return question;
  return join(attempt === previousAttempt ? 'Код і результат ті самі, що й у минулому питанні.' : attempt, `Питання: ${question}`);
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
