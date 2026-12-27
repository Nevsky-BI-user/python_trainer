// Спільна логіка оцінювання: нею користуються і застосунок, і перевірка контенту,
// тому «зараховано» в браузері означає те саме, що й у scripts/verify-content.mjs.

/** Нормалізує вивід: переноси рядків, пробіли в кінці рядків, порожні рядки в кінці. */
export function normalizeOutput(text) {
  return String(text ?? '')
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((line) => line.replace(/\s+$/, ''))
    .join('\n')
    .replace(/\n+$/, '');
}

/**
 * Порівнює вивід учня з очікуваним.
 * Повертає { equal, line } де line: номер першого розбіжного рядка (з 1) або null.
 */
export function compareOutput(actual, expected) {
  const a = normalizeOutput(actual).split('\n');
  const e = normalizeOutput(expected).split('\n');
  const n = Math.max(a.length, e.length);
  for (let i = 0; i < n; i += 1) {
    if (a[i] !== e[i]) return { equal: false, line: i + 1 };
  }
  return { equal: true, line: null };
}

/** Що саме не так у виводі. Правильного виводу не називає: його учень має отримати сам. */
export function describeMismatch(actual, expected) {
  const a = normalizeOutput(actual).split('\n');
  const e = normalizeOutput(expected).split('\n');
  const { equal, line } = compareOutput(actual, expected);
  if (equal) return '';
  if (a.join('') === '') return 'Вивід порожній: виведи результат';
  if (line > a.length) return `Бракує рядків: є ${a.length}, а треба ${e.length}`;
  if (line > e.length) return `Зайвий вивід після рядка ${e.length}`;
  const where = a.length === 1 && e.length === 1 ? 'Вивід' : `Рядок ${line}`;
  const [mine, right] = [a[line - 1], e[line - 1]];
  const squeeze = (text) => text.replace(/\s+/g, '');
  if (squeeze(mine) === squeeze(right)) return `${where}: перевір пробіли`;
  if (mine.toLowerCase() === right.toLowerCase()) return `${where}: перевір великі й малі літери`;
  return `${where} не збігається з очікуваним`;
}

/** Корисне навантаження для звичайної вправи уроку. */
export function exercisePayload(exercise, code) {
  return { code, prelude: [], check: exercise.check || null };
}

/**
 * Корисне навантаження для кроку задачі практикуму: дані задачі і еталонні
 * розв'язки попередніх кроків виконуються перед кодом учня (вивід приховано),
 * а файли задачі (src/content/data) лежать поруч із кодом: pd.read_csv("bikes.csv").
 * тож стан даних завжди такий, як описано в умові кроку.
 */
export function stepPayload(task, stepIndex, code) {
  const prelude = [];
  if (task.setup) prelude.push(task.setup);
  for (let i = 0; i < stepIndex; i += 1) prelude.push(task.steps[i].solution);
  return { code, prelude, check: task.steps[stepIndex].check || null, files: task.files };
}

/**
 * Вердикт за результатом запуску.
 * item: вправа або крок (expected та/або check).
 * result: відповідь harness.run.
 * Повертає { passed, kind, message, mismatch, line }: mismatch означає, що вивід
 * не збігся з expected, line: перший розбіжний рядок.
 * Конкретне повідомлення check важливіше за загальне «вивід не збігається»,
 * тому при обох збоях вердикт бере текст check, а розбіжність виводу лишається в mismatch.
 */
export function judge(item, result) {
  if (result.error) {
    return { passed: false, kind: 'error', message: result.error, mismatch: false, line: null };
  }
  const hasExpected = item.expected !== undefined && item.expected !== null;
  const cmp = hasExpected ? compareOutput(result.stdout, item.expected) : { equal: true, line: null };
  const mismatch = !cmp.equal;
  if (item.check) {
    if (!result.check) {
      return { passed: false, kind: 'check', message: 'Перевірка не виконалась', mismatch, line: cmp.line };
    }
    if (!result.check.ok) {
      return { passed: false, kind: 'check', message: result.check.message, mismatch, line: cmp.line };
    }
  }
  if (mismatch) {
    return { passed: false, kind: 'output', message: describeMismatch(result.stdout, item.expected), mismatch, line: cmp.line };
  }
  return { passed: true, kind: 'ok', message: '', mismatch: false, line: null };
}
