// Малюнки теорії і розбір по кроках: те, що видно без Python. Самі числа звіряє npm run verify.
import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import data from '../src/visuals/data.json';
import { loadContent } from '../scripts/lib/load-content.mjs';
import { cellText, describeStep, shortText, sliceIndices, splitParts } from '../src/core/steps.js';

const { modules } = await loadContent();
const lessons = modules.flatMap((m) => m.lessons);
const visuals = lessons.flatMap((l) => Object.entries(l.visuals ?? {}).map(([key, spec]) => ({ id: l.id, key, spec })));

describe('малюнки теорії', () => {
  it('кожен опис має пораховані дані і навпаки', () => {
    const drawn = Object.entries(data).flatMap(([id, set]) => Object.keys(set).map((key) => `${id}/${key}`));
    expect(drawn.sort()).toEqual(visuals.map((v) => `${v.id}/${v.key}`).sort());
  });

  it('кожна частина коду знаходиться в коді по порядку', () => {
    for (const { spec } of visuals.filter((v) => v.spec.kind === 'parts')) {
      const names = spec.parts.map(([text]) => text);
      expect(splitParts(spec.code, names).filter((p) => p.part !== null).map((p) => p.text)).toEqual(names);
    }
  });

  it('у кожного графіка є картинка і стільки номерів, скільки пояснень', () => {
    for (const { id, key, spec } of visuals.filter((v) => v.spec.kind === 'plot')) {
      expect(existsSync(`src/visuals/plots/${id}-${key}.png`), `${id}-${key}`).toBe(true);
      expect(data[id][key].marks).toHaveLength(spec.marks.length);
      expect(data[id][key].marks.flat().every((v) => v > 0 && v < 100), `${id}-${key}: номер за межами картинки`).toBe(true);
    }
  });

  it('малюнок не підказує розвʼязку вправи: той самий вираз над тими самими даними', () => {
    const plain = (code) => code.replace(/^\s*(import|from) .*$/gm, '').replace(/\s+/g, '');
    for (const lesson of lessons) {
      const solutions = lesson.exercises.map((e) => plain(e.solution));
      for (const [key, spec] of Object.entries(lesson.visuals)) {
        const setup = plain(spec.setup ?? spec.code ?? '');
        if (setup.length > 12) expect(solutions.filter((s) => s.includes(setup)), `${lesson.id}/${key}`).toEqual([]);
      }
    }
  });
});

describe('sliceIndices', () => {
  it('рахує межі так, як Python', () => {
    expect(sliceIndices(6, 1, 4, null)).toEqual([1, 2, 3]);
    expect(sliceIndices(6, null, null, -1)).toEqual([5, 4, 3, 2, 1, 0]);
    expect(sliceIndices(6, -2, null, null)).toEqual([4, 5]);
    expect(sliceIndices(6, 1, 100, 2)).toEqual([1, 3, 5]);
    expect(sliceIndices(6, 4, 1, null)).toEqual([]);
  });

  it('крок 0 це помилка', () => expect(sliceIndices(6, null, null, 0)).toBeNull());
});

describe('describeStep', () => {
  const call = lessons.find((l) => l.id === 'l4-1').visuals.call.code;
  const steps = data['l4-1'].call.steps.map((_, i) => describeStep(data['l4-1'].call, call, i));

  it('показує виклик, рядок функції і повернення', () => {
    expect(steps.map((s) => [s.lines[0], s.fn, s.call])).toEqual([[4, null, 'double'], [2, 'double', null], [4, null, null], [5, null, 'double'], [2, 'double', null], [5, null, null]]);
  });

  it('підставляє значення у вираз', () => {
    expect(steps[1].values.map((v) => [v.code, v.filled, shortText(v.pic)])).toEqual([['x * 2', '4 * 2', '8']]);
  });

  it('у циклі рахує оберти і памʼятає попереднє значення', () => {
    const code = lessons.find((l) => l.id === 'l3-2').visuals.total.code;
    const loop = data['l3-2'].total.steps.map((_, i) => describeStep(data['l3-2'].total, code, i));
    expect(loop.map((s) => s.turn).filter(Boolean)).toEqual([1, 2, 3]);
    const totals = loop.filter((s) => s.lines[0] === 3).map((s) => s.vars.filter((v) => v.name === 'total').map((v) => [v.was.c[1], v.pic.c[1]])[0]);
    expect(totals).toEqual([['0', '120'], ['120', '200'], ['200', '250']]);
  });
});

describe('shortText', () => {
  it('пише значення так, як у коді', () => {
    expect(cellText(['s', 'a"b\n'])).toBe('"a\\"b\\n"');
    expect(shortText({ t: 'list', items: [['n', '1'], ['s', 'б']], n: 2 })).toBe('[1, "б"]');
    expect(shortText({ t: 'tuple', items: [['n', '1']], n: 1 })).toBe('(1,)');
  });

  it('довге значення лишає іменем', () => expect(shortText({ t: 'str', c: ['s', 'x'.repeat(40)] })).toBeNull());
});
