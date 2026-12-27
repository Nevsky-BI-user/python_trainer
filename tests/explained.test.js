// Урок не вживає функцій, яких ще не пояснено: ім'я кожної функції з прикладів і еталонів
// має бути в теорії цього або попереднього уроку. Так само записи мови: зріз, цикл, lambda.
import { describe, expect, it } from 'vitest';
import { loadContent } from '../scripts/lib/load-content.mjs';
import { NOTATIONS } from '../src/content/notations.js';
import { usedNames } from './used-names.js';

const { modules, levels } = await loadContent();
const words = (html) => [...html.replace(/<[^>]+>/g, ' ').matchAll(/[A-Za-z_]\w*/g)].map(([word]) => word);

describe('теорія пояснює функції і властивості до того, як урок їх уживає', () => {
  const explained = new Set();
  for (const module of modules) {
    for (const lesson of module.lessons) {
      for (const word of words(lesson.theory)) explained.add(word);
      const known = new Set(explained);
      it(`${lesson.id} ${lesson.title}`, () => {
        const code = [...lesson.examples.map((e) => e.code), ...lesson.exercises.map((e) => e.solution)];
        expect(new Set(code.flatMap(usedNames).filter((name) => !known.has(name)))).toEqual(new Set());
      });
    }
  }
});

describe('теорія пояснює записи мови до того, як урок їх уживає', () => {
  let theory = '';
  for (const lesson of modules.flatMap((m) => m.lessons)) {
    theory += lesson.theory;
    const known = theory;
    it(`${lesson.id} ${lesson.title}`, () => {
      const code = [...lesson.examples.map((e) => e.code), ...lesson.exercises.flatMap((e) => [e.solution, e.starter])].map((text) => text.replace(/#.*$/gm, '')).join('\n');
      expect(NOTATIONS.filter(({ used, told }) => used.test(code) && !told.test(known)).map(({ name }) => name)).toEqual([]);
    });
  }
});

// Тема -> урок, де її пояснено. До нього її немає ніде: ні в коді, ні в тексті, ні в малюнках.
const TOPICS = [
  { name: 'списки', home: 'l2-1', seen: /(?<!\p{L})спис(ок|к)|(^|[=(,:]\s*)\[|\.(split|join|append)\(/imu },
  { name: 'словники', home: 'l2-2', seen: /(?<!\p{L})словник|\{["'][^"'}]*["']\s*:(?![<>])/iu },
  { name: 'кортежі', home: 'l2-3', seen: /(?<!\p{L})кортеж/iu },
  { name: 'множини', home: 'l2-3', seen: /(?<!\p{L})множин|\bset\(/iu },
  { name: 'if в один рядок', home: 'l1-4', seen: /\bif\b.*\belse\b/ },
  { name: 'if', home: 'l3-1', seen: /^[ \t]*(if|elif) .*:[ \t]*$/m },
  { name: 'цикли', home: 'l3-2', seen: /(?<!\p{L})цикл|^\s*(for|while) |\bfor \w+(, \w+)* in\b/imu },
  { name: 'словник у циклі', home: 'l3-dict', seen: /\.items\(\)/ },
  { name: 'comprehensions', home: 'l3-3', seen: /comprehension|генератор|[[({][^\])}\n]* for \w+(, \w+)* in /iu },
  { name: 'свої функції', home: 'l4-1', seen: /^\s*def |\breturn\b/m },
  { name: 'lambda і key', home: 'l4-2', seen: /\blambda\b|\bkey=/ },
  { name: 'try', home: 'l4-3', seen: /\b(try|except)\b|\braise / },
  { name: 'datetime і collections', home: 'l4-4', seen: /\b(strptime|Counter|defaultdict)\b/ },
  { name: 'numpy', home: 'l5-1', seen: /\bnp\./ },
  { name: 'pandas', home: 'l6-1', seen: /\b(pd|df)\./ },
  { name: 'groupby', home: 'l6-3', seen: /\bgroupby\b/ },
  { name: 'pivot', home: 'l8-1', seen: /\b(pivot_table|pivot|melt|crosstab)\b/ },
  { name: 'matplotlib', home: 'l9-1', seen: /\bplt\./ },
  { name: 'pyspark', home: 'l10-1', seen: /\bspark\.|\bF\.\w|[Pp]y[Ss]park/ },
];

describe('тема не з\'являється до уроку, який її пояснює', () => {
  const lessons = modules.flatMap((m) => m.lessons);
  const place = (id) => lessons.findIndex((l) => l.id === id);
  const plain = (html) => html.replace(/<\/?[a-z][^>]*>/gi, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');

  it('кожна тема має свій урок', () => {
    expect(TOPICS.filter((t) => place(t.home) < 0).map((t) => t.name)).toEqual([]);
  });

  lessons.forEach((lesson, i) => {
    it(`${lesson.id} ${lesson.title}`, () => {
      // Що бачить учень на малюнку: заголовок замість коду, підписи й вирази; setup і код рядка (rows) приховані.
      const strings = (v) => (typeof v === 'string' ? [v] : v && typeof v === 'object' ? Object.values(v).flatMap(strings) : []);
      const drawn = Object.values(lesson.visuals ?? {}).flatMap(({ kind, setup, code, title, rows, ...shown }) => [title ?? code ?? '', ...(rows ?? []).map(([label]) => label), ...strings(shown)]);
      const texts = [
        lesson.intro,
        lesson.theory,
        ...drawn,
        ...lesson.examples.map((e) => e.code),
        ...lesson.exercises.flatMap((e) => [e.task, e.starter, e.solution, e.hint ?? '']),
      ].map(plain);
      const early = TOPICS.filter((t) => place(t.home) > i).flatMap((t) => texts.filter((x) => t.seen.test(x)).map((x) => `${t.name}: ${x.slice(Math.max(0, x.search(t.seen) - 30), x.search(t.seen) + 50)}`));
      expect(early).toEqual([]);
    });
  });
});

describe('задача практикуму вживає лише те, що пояснили уроки до неї або її власна умова', () => {
  const lessons = modules.flatMap((m) => m.lessons);
  for (const task of levels.flatMap((l) => l.tasks)) {
    const taught = lessons.slice(0, lessons.findIndex((l) => l.id === task.after) + 1).map((l) => l.theory).join('\n');
    task.steps.forEach((step, i) => {
      it(`${task.id}/s${i + 1} ${step.title}`, () => {
        const known = [taught, task.story, ...task.steps.slice(0, i + 1).map((s) => s.task)].join('\n');
        const names = new Set(words(known));
        const own = task.steps.slice(0, i + 1).flatMap((s) => [...s.solution.matchAll(/^\s*def (\w+)|^(\w+) = lambda/gm)].map((m) => m[1] ?? m[2]));
        const code = [step.solution, step.starter].join('\n').replace(/#.*$/gm, '');
        expect(usedNames(step.solution).filter((name) => !names.has(name) && !own.includes(name))).toEqual([]);
        expect(NOTATIONS.filter(({ used, told }) => used.test(code) && !told.test(known)).map(({ name }) => name)).toEqual([]);
      });
    });
  }
});
