import { describe, expect, it } from 'vitest';
import { pythonLanguage } from '@codemirror/lang-python';
import table from '../src/signatures/table.json';
import { createSignatures, paramName } from '../src/signatures/infer.js';
import { noteFor, noteKeys } from '../src/signatures/notes.js';
import { describeSignature } from '../src/ui/signature-help.js';
import { PYODIDE_VERSION } from '../src/runtime/version.js';
import { loadContent } from '../scripts/lib/load-content.mjs';

const { modules, levels } = await loadContent();
const parse = (code) => pythonLanguage.parser.parse(code);

/** Підказка в місці «|»: ім'я функції з типом і аргумент під курсором. */
function at(source, prelude = '') {
  const pos = source.indexOf('|');
  const text = source.replace('|', '');
  const found = createSignatures(table, prelude).at(text, parse(text), pos);
  if (!found) return null;
  const [v] = found.variants;
  const { parts, notes } = describeSignature(v, found.keyword);
  const active = parts.find((p) => p.active)?.name ?? null;
  return { fn: v.label + v.name, active, note: Object.fromEntries(notes)[active], parts: parts.map((p) => p.text), variants: found.variants.length };
}

describe('підказки аргументів', () => {
  it('таблицю сигнатур згенеровано з тієї самої версії Pyodide', () => {
    expect(table.pyodide).toBe(PYODIDE_VERSION);
  });

  it.each([
    ['print(|', 'print', 'args'],
    ['round(3.14159, |', 'round', 'ndigits'],
    ['"a;b".split(|', 'str.split', 'sep'],
    ['s = "a"\ns.replace("a", |)', 'str.replace', 'new'],
    ['sorted([1], key=|', 'sorted', 'key'],
    ['nums = [1]\nnums.insert(0, |)', 'list.insert', 'object'],
    ['d = {}\nd.get("a", |', 'dict.get', 'default'],
    ['import numpy as np\nnp.arange(0, |', 'np.arange', 'stop'],
    ['import pandas as pd\npd.merge(a, b, how=|', 'pd.merge', 'how'],
    ['import pandas as pd\ndf = pd.DataFrame({})\ndf.groupby(|', 'DataFrame.groupby', 'by'],
    ['import pandas as pd\ndf = pd.DataFrame({})\ndf["a"].str.replace(|', 'Series.str.replace', 'pat'],
    ['import pandas as pd\ndf = pd.DataFrame({})\ndf.groupby("a", as_index=False)["b"].sum().rename(columns=|', 'DataFrame.rename', 'columns'],
    ['import matplotlib.pyplot as plt\nfig, ax = plt.subplots()\nax.set_title(|', 'ax.set_title', 'label'],
    ['import matplotlib.pyplot as plt\nplt.plot([1], [2], color=|', 'plt.plot', 'color'],
    ['from pyspark.sql import functions as F\ndf = spark.read.table("a")\ndf.withColumn("x", F.round("y", |', 'F.round', 'scale'],
    ['df = spark.createDataFrame([(1, 2)], |', 'spark.createDataFrame', 'schema'],
    ['df = spark.read.table("a")\ndf.filter(df.city == "Kyiv").groupBy("city").pivot(|', 'GroupedData.pivot', 'pivot_col'],
    ['df = spark.read.table("a")\ndf.write.mode("append").saveAsTable(|', 'df.write.saveAsTable', 'name'],
    ['from pyspark.sql.window import Window\nw = Window.partitionBy("a").orderBy(|', 'WindowSpec.orderBy', 'cols'],
    ['def total(price, tax=0.2):\n    return price\ntotal(10, |', 'total', 'tax'],
  ])('%s', (source, fn, active) => {
    expect(at(source)).toMatchObject({ fn, active });
  });

  it('вкладений виклик: підказка про найближчі дужки', () => {
    expect(at('print(len(|))').fn).toBe('len');
    expect(at('print(len("a"), |)').fn).toBe('print');
  });

  it('поза дужками виклику, у рядковому коментарі й у звичайних дужках підказки немає', () => {
    for (const source of ['print("a")|', 'x = (1, |)', '# print(|', 'nums = [1, |]']) expect(at(source)).toBeNull();
  });

  it('типи змінних беруться і з коду, що виконується перед кодом учня', () => {
    expect(at('orders.sort_values(|', 'import pandas as pd\norders = pd.DataFrame({})').fn).toBe('DataFrame.sort_values');
  });

  it('довга сигнатура скорочена до потрібного, решту видно як «…»', () => {
    const { parts, note } = at('import pandas as pd\npd.read_csv("a.csv", sep=|');
    expect(parts.length).toBeLessThanOrEqual(6);
    expect(parts.at(-1)).toBe('…');
    expect(note).toContain('роздільник');
  });

  it('аргумент без пояснення лишається видимим, коли його пишуть', () => {
    expect(at('import pandas as pd\npd.read_csv("a.csv", nrows=|').active).toBe('nrows');
  });
});

/* ---------- Пояснення збігаються з таблицею ---------- */

const sources = [
  ...modules.flatMap((m) => m.lessons.flatMap((l) => [...l.examples.map((e) => ({ id: l.id, code: e.code })), ...l.exercises.map((e, i) => ({ id: `${l.id}/e${i + 1}`, code: e.solution }))])),
  ...levels.flatMap((v) => v.tasks.flatMap((t) => t.steps.map((s, i) => ({ id: `${t.id}/s${i + 1}`, code: s.solution, prelude: [t.setup, ...t.steps.slice(0, i).map((p) => p.solution)].join('\n') })))),
];

const calls = sources.flatMap(({ id, code, prelude }) => {
  const tree = parse(code);
  const signatures = createSignatures(table, prelude);
  const found = [];
  tree.iterate({
    enter({ node }) {
      if (node.name !== 'CallExpression') return;
      const hit = signatures.at(code, tree, node.lastChild.from + 1);
      found.push({ id, code: code.slice(node.from, node.lastChild.from), variants: hit?.variants ?? [] });
    },
  });
  return found;
});

describe('підказки для всього коду курсу', () => {
  it('кожен виклик у прикладах і еталонах має підказку', () => {
    expect(calls.length).toBeGreaterThan(1000);
    expect(calls.filter((c) => !c.variants.length).map((c) => `${c.id}: ${c.code}`)).toEqual([]);
  });

  it('кожна бібліотечна функція курсу має пояснення українською', () => {
    const own = new Set(sources.flatMap((s) => [...s.code.matchAll(/(?:def |^)(\w+)(?=\(| = lambda)/gm)].map((m) => m[1])));
    const silent = calls.flatMap((c) => c.variants.filter((v) => !noteFor(v.label, v.name).summary && !own.has(v.name)).map((v) => v.label + v.name));
    expect([...new Set(silent)]).toEqual([]);
  });

  it('пояснені аргументи справді є в сигнатурі', () => {
    // Спільне пояснення («.reset_index») стосується методу кількох типів: аргумент має бути хоч в одного.
    const shared = new Map();
    const note = (name, params) => {
      const known = shared.get(name) ?? new Set();
      for (const p of params) known.add(p.startsWith('**') ? '**' : paramName(p));
      shared.set(name, known);
    };
    for (const { methods } of Object.values(table.types)) for (const [name, [variants]] of Object.entries(methods)) note(name, variants.flat());
    for (const [id, { functions }] of Object.entries(table.modules)) for (const [name, [variants]] of Object.entries(functions)) note(`${id}:${name}`, variants.flat());
    const MODULES = { '': 'builtins', 'np.': 'numpy', 'pd.': 'pandas', 'plt.': 'matplotlib.pyplot', 'F.': 'pyspark.sql.functions' };

    const wrong = new Set();
    for (const v of calls.flatMap((c) => c.variants)) {
      const own = noteKeys().includes(v.label + v.name);
      const names =
        shared.get(`${MODULES[v.label]}:${v.name}`) ?? (own || !shared.has(v.name) ? new Set(v.params.map((p) => (p.startsWith('**') ? '**' : paramName(p)))) : shared.get(v.name));
      for (const [key, text] of Object.entries(noteFor(v.label, v.name).params)) {
        if (!text) wrong.add(`${v.label}${v.name}(${key}): порожнє пояснення`);
        if (!names.has(key) && !names.has('**')) wrong.add(`${v.label}${v.name}(${key}): такого аргументу немає`);
      }
    }
    expect([...wrong]).toEqual([]);
  });

  it('пояснення без довгих і коротких тире', () => {
    const texts = noteKeys().flatMap((key) => {
      const note = noteFor('', key.startsWith('.') ? key.slice(1) : key);
      return [key, note.summary, ...Object.values(note.params)];
    });
    expect(texts.filter((t) => /[\u2013\u2014]/.test(t))).toEqual([]);
  });
});
