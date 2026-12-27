// Повідомлення перевірки каже, що не так і яке значення зараз, але не називає правильного:
// інакше невдала спроба показує відповідь.
import { describe, expect, it } from 'vitest';
import { loadContent } from '../scripts/lib/load-content.mjs';

const { modules, levels } = await loadContent();
const items = [
  ...modules.flatMap((m) => m.lessons.flatMap((l) => l.exercises.map((item, i) => [`${l.id}, вправа ${i + 1}`, item]))),
  ...levels.flatMap((l) => l.tasks.flatMap((t) => t.steps.map((item, i) => [`${t.id}, крок ${i + 1}`, item]))),
].filter(([, item]) => item.check);

/** Повідомлення з підставленими значеннями: останній аргумент expect(...). */
const messages = (check) => [...check.matchAll(/, f"((?:[^"\\]|\\.)*)"\)/g)].map(([, text]) => text);
/** Імена, під якими перевірка тримає правильну відповідь. */
const ANSWER = /\{[^}]*\b(want\w*|ref|ref_\w+|expected\w*|exp|EXP\w*|truth\w*)\b(?!\.columns)[^}]*\}/;
/** «має бути {...}»: число після цих слів є відповіддю. Перелік з умови (NAMES) і назва колонки дозволені. */
const MUST = /(?:бути|дати|повернути|лишитися|[Оо]чіку\S*|замість)(?:(?!зараз|колонк)[^{])*\{(?!(?:sorted\(|list\()?[A-Z_]+\b)/;

const leaks = (check) => messages(check).filter((text) => ANSWER.test(text) || MUST.test(text));

describe('повідомлення перевірок не називають відповіді', () => {
  it('правило ловить відповідь у повідомленні', () => {
    expect(leaks('expect(x == want, f"Сума неправильна: {want}")')).toHaveLength(1);
    expect(leaks('expect(x == n, f"Рядків має бути {n}, а зараз {x}")')).toHaveLength(1);
    expect(leaks('expect(x == n, f"Рядків не стільки, зараз {x}")')).toEqual([]);
    expect(leaks('expect(c in df, f"У df має бути колонка {c}")')).toEqual([]);
  });
  it('усі вправи й кроки', () => {
    expect(items.flatMap(([id, item]) => leaks(item.check).map((text) => `${id}: ${text}`))).toEqual([]);
  });
});
