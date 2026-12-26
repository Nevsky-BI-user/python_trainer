// Урок не вживає функцій, яких ще не пояснено: ім'я кожної функції з прикладів і еталонів
// має бути в теорії цього або попереднього уроку. Так само записи мови: зріз, цикл, lambda.
import { describe, expect, it } from 'vitest';
import { pythonLanguage } from '@codemirror/lang-python';
import { loadContent } from '../scripts/lib/load-content.mjs';

const { modules } = await loadContent();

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
      for (const [word] of lesson.theory.replace(/<[^>]+>/g, ' ').matchAll(/[A-Za-z_]\w*/g)) explained.add(word);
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
  { name: 'формат після двокрапки', used: /\bf["'][^"'\n]*\{[^}\n]*:[^}\n]*\}/, told: /формат/i },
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
