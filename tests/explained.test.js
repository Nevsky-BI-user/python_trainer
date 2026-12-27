// Урок не вживає функцій, яких ще не пояснено: ім'я кожної функції з прикладів і еталонів
// має бути в теорії цього або попереднього уроку. Так само записи мови: зріз, цикл, lambda.
import { describe, expect, it } from 'vitest';
import { pythonLanguage } from '@codemirror/lang-python';
import { loadContent } from '../scripts/lib/load-content.mjs';

const { modules, levels } = await loadContent();
const words = (html) => [...html.replace(/<[^>]+>/g, ' ').matchAll(/[A-Za-z_]\w*/g)].map(([word]) => word);

/** Імена функцій, які код викликає, крім створених у ньому самому. */
function calledNames(code) {
  const called = new Set();
  const own = new Set();
  const text = (node) => code.slice(node.from, node.to);
  pythonLanguage.parser.parse(code).iterate({
    enter({ node }) {
      if (node.name === 'CallExpression') {
        const callee = node.firstChild;
        const name = callee.name === 'MemberExpression' ? callee.lastChild : callee;
        if (['VariableName', 'PropertyName'].includes(name.name)) called.add(text(name));
      } else if (node.name === 'FunctionDefinition') own.add(text(node.getChild('VariableName')));
      else if (node.name === 'LambdaExpression' && node.parent.name === 'AssignStatement') own.add(text(node.parent.firstChild));
    },
  });
  return [...called].filter((name) => !own.has(name));
}

describe('теорія пояснює функції до того, як урок їх уживає', () => {
  const explained = new Set();
  for (const module of modules) {
    for (const lesson of module.lessons) {
      for (const word of words(lesson.theory)) explained.add(word);
      const known = new Set(explained);
      it(`${lesson.id} ${lesson.title}`, () => {
        const code = [...lesson.examples.map((e) => e.code), ...lesson.exercises.map((e) => e.solution)];
        expect(new Set(code.flatMap(calledNames).filter((name) => !known.has(name)))).toEqual(new Set());
      });
    }
  }
});

// Запис мови -> слово, яким теорія його пояснює.
const SYNTAX = [
  { name: 'зріз з кроком', used: /\[[^\][:]*:[^\][:]*:[^\][:]*\]/, told: /\[[^\][]*:[^\][]*:[^\][]*\]/ },
  { name: 'зріз', used: /\w\[[^\][,{}]*:[^\][,{}]*\]/, told: /зріз/i },
  { name: 'f-рядок', used: /\bf["']/, told: /f-рядок/i },
  { name: 'формат .2f', used: /\bf["'].*\{[^{}\n]*:[^{}\n]*\.2f\}/, told: /\{[^{}\n]*:[^{}\n]*\.2f\}/ },
  { name: 'формат з іншою кількістю знаків', used: /\bf["'].*\{[^{}\n]*:[^{}\n]*\.[013-9]f\}/, told: /<code>\.1f<\/code>.*<code>\.0f<\/code>/ },
  { name: 'формат з комою між тисячами', used: /\bf["'].*\{[^{}\n]*:[^{}\n ]*,[^{}\n ]*\}/, told: /\{[^{}\n]*:,\}/ },
  { name: 'формат зі знаком +', used: /\bf["'].*\{[^{}\n]*:[^{}\n ]*\+[^{}\n ]*\}/, told: /\{[^{}\n]*:\+\}/ },
  { name: 'формат у відсотках', used: /\bf["'].*\{[^{}\n]*:[^{}\n ]*%\}/, told: /\{[^{}\n]*:\.1%\}/ },
  { name: 'формат з нулями спереду', used: /\bf["'].*\{[^{}\n]*:0\d+d?\}/, told: /\{?[^{}\n]*:0\d+d?\}/ },
  { name: 'поле ліворуч', used: /\bf["'].*\{[^{}\n]*:<\d/, told: /\{[^{}\n]*:(&lt;|<)\d/ },
  { name: 'поле праворуч', used: /\bf["'].*\{[^{}\n]*:>\d/, told: /\{[^{}\n]*:(&gt;|>)\d/ },
  { name: 'склеювання тексту плюсом', used: /["'] \+ [\w"']|[\w)] \+ ["']/, told: /" \+ / },
  { name: 'повтор тексту', used: /["'] \* \w/, told: /" \* \d/ },
  { name: 'новий рядок у тексті', used: /["'][^"'\n]*\\n[^"'\n]*["']/, told: /<code>\\n<\/code>/ },
  { name: 'умова в один рядок', used: /\S.* if .+ else /, told: / if .+ else / },
  { name: 'if', used: /^\s*if /m, told: /<code>if/ },
  { name: 'for', used: /^\s*for /m, told: /\bfor [\w, ]+ in / },
  { name: 'while', used: /^\s*while /m, told: /\bwhile\b/ },
  { name: 'break', used: /^\s*break\b/m, told: /\bbreak\b/ },
  { name: 'continue', used: /^\s*continue\b/m, told: /\bcontinue\b/ },
  { name: '+=', used: /\+=/, told: /\+=/ },
  { name: 'def', used: /^\s*def /m, told: /\bdef\b/ },
  { name: 'lambda', used: /\blambda\b/, told: /\blambda\b/ },
  { name: 'генератор списку', used: /\[[^\]\n]* for \w/, told: / for \w+ in .*\]/ },
  { name: 'import', used: /^\s*(import|from) /m, told: /\bimport / },
  { name: 'try', used: /^\s*try:/m, told: /\btry\b/ },
  { name: 'assert', used: /^\s*assert /m, told: /\bassert\b/ },
  { name: 'with', used: /^\s*with /m, told: /\bwith\b/ },
  { name: 'маска з &', used: /\) & \(/, told: /&(amp;)?/ },
  { name: 'r-рядок', used: /\br["']/, told: /\br"/ },
  { name: '**', used: /\w \*\* \w/, told: /\*\*/ },
  { name: '//', used: /\/\//, told: /\/\// },
];

describe('теорія пояснює записи мови до того, як урок їх уживає', () => {
  let theory = '';
  for (const lesson of modules.flatMap((m) => m.lessons)) {
    theory += lesson.theory;
    const known = theory;
    it(`${lesson.id} ${lesson.title}`, () => {
      const code = [...lesson.examples.map((e) => e.code), ...lesson.exercises.flatMap((e) => [e.solution, e.starter])].map((text) => text.replace(/#.*$/gm, '')).join('\n');
      expect(SYNTAX.filter(({ used, told }) => used.test(code) && !told.test(known)).map(({ name }) => name)).toEqual([]);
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
        expect(calledNames(step.solution).filter((name) => !names.has(name) && !own.includes(name))).toEqual([]);
        expect(SYNTAX.filter(({ used, told }) => used.test(code) && !told.test(known)).map(({ name }) => name)).toEqual([]);
      });
    });
  }
});
