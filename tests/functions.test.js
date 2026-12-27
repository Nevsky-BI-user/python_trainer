// Перелік функцій (scripts/lib/functions.mjs): у ньому є все, що вживає код уроку чи задачі, у кожної
// функції пояснення й приклад, приклад не підказує розв'язку; куди вставка ставить ім'я.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { buildFunctions } from '../scripts/lib/functions.mjs';
import { loadContent } from '../scripts/lib/load-content.mjs';
import { CALLS, NOTATIONS } from '../src/content/notations.js';
import { insertion } from '../src/core/insertion.js';
import { usedNames } from './used-names.js';

const { modules, levels } = await loadContent();
const lists = await buildFunctions();
const lessons = modules.flatMap((m) => m.lessons);
const tasks = levels.flatMap((l) => l.tasks);
const order = lessons.map((l) => l.id);
const rowsOf = ({ fresh, known }) => [...fresh, ...known];

// Імена, для яких є сигнатура: решта це власні функції учня й назви колонок.
const table = JSON.parse(readFileSync(new URL('../src/signatures/table.json', import.meta.url), 'utf8'));
const signed = new Set();
(function collect(node) {
  for (const [key, value] of Object.entries(node)) {
    signed.add(key.split('.').at(-1));
    if (value && typeof value === 'object') collect(value);
  }
})(table);

const pages = [
  ...lessons.map((l) => ({ id: l.id, title: l.title, code: [...l.examples.map((e) => e.code), ...l.exercises.map((e) => e.solution)], last: order.indexOf(l.id) })),
  ...tasks.map((t) => ({ id: t.id, title: t.title, code: t.steps.map((s) => s.solution), last: order.indexOf(t.after) })),
];

describe('перелік функцій', () => {
  it('є в кожного уроку й задачі', () => {
    expect(Object.keys(lists).sort()).toEqual(pages.map((p) => p.id).sort());
  });

  for (const { id, title, code, last } of pages) {
    it(`${id} ${title}: усі функції коду, пояснені не пізніше`, () => {
      const rows = rowsOf(lists[id]);
      const listed = new Set(rows.flatMap((r) => `${r.code} ${r.about} ${r.example ?? ''}`.match(/[A-Za-z_]\w*/g) ?? []));
      expect(code.flatMap(usedNames).filter((name) => signed.has(name) && !listed.has(name))).toEqual([]);
      expect(rows.filter((r) => r.home !== id && !(order.indexOf(r.home) <= last))).toEqual([]);
      expect(lists[id].fresh.filter((r) => r.home !== id)).toEqual([]);
    });
  }

  const all = Object.values(lists).flatMap(rowsOf);

  it('у кожної функції пояснення і приклад виклику', () => {
    expect(all.filter((r) => !r.about || /[\u2013\u2014]/.test(`${r.about}${r.example}`))).toEqual([]);
    expect(all.filter((r) => r.name && !r.example && !NOTATIONS.some((n) => n.code === r.code))).toEqual([]);
    expect(all.filter((r) => r.example === `${r.code}()` && r.code.startsWith('.'))).toEqual([]);
  });

  it('приклади з уроків, а не з розв\'язків', () => {
    const plain = (text) => text.replace(/<[^>]+>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/\s+/g, '').replace(/,(?=[\])}])/g, '');
    const raw = (text) => text.replace(/\s+/g, '').replace(/,(?=[\])}])/g, '');
    const shown = [
      ...lessons.flatMap((l) => [plain(l.theory), ...l.examples.map((e) => raw(e.code))]),
      ...tasks.flatMap((t) => [t.story, ...t.steps.map((s) => s.task)].map(plain)),
      ...Object.values(CALLS).map(raw),
      ...NOTATIONS.map((n) => raw(n.example ?? '')),
    ].join('\n');
    expect(new Set(all.filter((r) => r.example && !shown.includes(raw(r.example))).map((r) => r.example))).toEqual(new Set());
  });
});

describe('вставка імені з переліку', () => {
  const put = (code, before) => {
    const { cut, text } = insertion(code, before);
    return before.slice(0, before.length - cut) + text;
  };
  it.each([
    ['print', '', 'print'],
    ['print', 'pri', 'print'],
    ['print', 'x = ', 'x = print'],
    ['len', 'print(', 'print(len'],
    ['len', 'print(total', 'print(total len'],
    ['.strip', 'text', 'text.strip'],
    ['.strip', 'text.', 'text.strip'],
    ['.strip', 'text.st', 'text.strip'],
    ['.str.contains', 'df["city"].str.', 'df["city"].str.contains'],
    ['.str.contains', 'df["city"].str.con', 'df["city"].str.contains'],
    ['.str.contains', 'df["city"]', 'df["city"].str.contains'],
    ['np.mean', 'np.', 'np.mean'],
    ['np.mean', 'x = np.me', 'x = np.mean'],
    ['np.mean', 'x = n', 'x = np.mean'],
    ['ax.bar', 'axes[0].', 'axes[0].bar'],
    ['ax.bar', 'max', 'max ax.bar'],
    ['F.col', 'df.filter(F.', 'df.filter(F.col'],
    ['.loc', 'df.', 'df.loc'],
    ['.upper', 'text.strip().', 'text.strip().upper'],
    ['.upper', 'x = 3.lo', 'x = 3.lo.upper'],
  ])('%s після «%s»', (code, before, after) => {
    expect(put(code, before)).toBe(after);
  });
});
