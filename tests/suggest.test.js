import { describe, expect, it } from 'vitest';
import { pythonLanguage } from '@codemirror/lang-python';
import table from '../src/signatures/table.json';
import { createNames, distance } from '../src/signatures/suggest.js';
import { loadContent } from '../scripts/lib/load-content.mjs';

const { modules, levels } = await loadContent();
const parse = (code) => pythonLanguage.parser.parse(code);

/** Варіанти в місці «|»: null або перелік { name, kind, detail }. */
function options(source, prelude = '', explicit = false) {
  const pos = source.indexOf('|');
  const text = source.replace('|', '');
  return createNames(table, prelude).suggest(text, parse(text), pos, explicit)?.options ?? null;
}
const names = (...args) => options(...args)?.map((o) => o.name) ?? null;
const first = (...args) => options(...args)?.[0];
const wrong = (code, prelude = '') => createNames(table, prelude).unknown(code, parse(code)).map((u) => [u.name, u.note]);

const pd = 'import pandas as pd\ndf = pd.DataFrame({"price": [1], "city": ["a"]})\n';

const spark = 'from pyspark.sql import functions as F\ndf = spark.createDataFrame([("a", 1)], ["city", "price"])\n';

/** Увесь код курсу: [номер, код, що виконано перед ним]. */
const COURSE = [
  ...modules.flatMap((m) => m.lessons.flatMap((l) => [...l.examples.map((e) => [l.id, e.code, '']), ...l.exercises.map((e) => [l.id, e.solution, ''])])),
  ...levels.flatMap((v) =>
    v.tasks.flatMap((t) => [
      [t.id, t.setup ?? '', ''],
      ...t.steps.map((s, i) => [`${t.id}, крок ${i + 1}`, s.solution, [t.setup, ...t.steps.slice(0, i).map((p) => p.solution)].filter(Boolean).join('\n')]),
    ]),
  ),
];

describe('варіанти під час набору', () => {
  it('кожен вид імені позначено окремо', () => {
    const kinds = Object.fromEntries(options('price = 1\ndef priority(x):\n    return x\npr|').map((o) => [o.name, o.kind]));
    expect(kinds).toMatchObject({ price: 'variable', priority: 'function', print: 'function' });
    expect(first('imp|')).toMatchObject({ name: 'import', kind: 'keyword' });
    expect(first('import pan|')).toMatchObject({ name: 'pandas', kind: 'module' });
    expect(first('sorted([1], rev|')).toMatchObject({ name: 'reverse=', kind: 'argument' });
    expect(first(`${pd}df["pr|"]`)).toMatchObject({ name: 'price', kind: 'key' });
  });

  it('свої імена стоять перед функціями мови', () => {
    expect(names('prices = [1]\nprint(pr|').slice(0, 2)).toEqual(['prices', 'print']);
  });

  it.each([
    ['метод за типом', 'nums = [3]\nnums.so|', 'sort'],
    ['метод рядка', 's = "a"\ns.up|', 'upper'],
    ['метод таблиці', `${pd}df.gr|`, 'groupby'],
    ['функція модуля', 'import numpy as np\nnp.wh|', 'where'],
    ['значення модуля', 'import math\nmath.p|', 'pi'],
    ['ключ словника', 'd = {"name": 1, "age": 2}\nd["a|"]', 'age'],
    ['колонка, додана нижче за створення', `${pd}df["tax"] = 1\ndf.loc[df.price > 1, "t|"]`, 'tax'],
    ['колонка в groupby', `${pd}df.groupby("c|")`, 'city'],
    ['параметр у тілі функції', 'def total(price):\n    return pr|', 'price'],
    ['змінна циклу', 'for word in ["a"]:\n    print(wo|', 'word'],
    ['українська розкладка', 'зкш|', 'print'],
    ['метод таблиці Spark', `${spark}df.gr|`, 'groupBy'],
    ['друге слово назви', `${spark}df.view|`, 'createOrReplaceTempView'],
    ['функція Spark', `${spark}F.su|`, 'sum'],
    ['метод колонки Spark', `${spark}df.city.is|`, 'isNull'],
    ['читання в Spark', 'spark.read.c|', 'csv'],
    ['колонка в F.col', `${spark}df.select(F.col("p|"))`, 'price'],
    ['колонка після withColumn', `${spark}big = df.withColumn("tax", F.lit(1)).filter(df.price > 1)\nbig.orderBy("t|")`, 'tax'],
    ['колонка у вікні', `${spark}from pyspark.sql.window import Window\nw = Window.partitionBy("c|")`, 'city'],
    ['рядок таблиці після collect', `${spark}for row in df.collect():\n    print(row.as|`, 'asDict'],
    ['змінна з підготовки даних', 'or|', 'orders', 'orders = [1]'],
  ])('%s', (_, source, name, prelude) => {
    expect(names(source, prelude)[0]).toBe(name);
  });

  it.each([
    ['коментар', '# pri|'],
    ['текст у лапках', 'x = "pri|"'],
    ['нове імʼя після def', 'def pri|'],
    ['нове імʼя після for', 'for pri|'],
    ['нове імʼя після as', 'import pandas as p|'],
    ['параметр функції', 'def f(pri|'],
    ['число', '3a|'],
    ['порожнє місце', 'x = |'],
    ['середина слова', 'pr|int'],
    ['текст у F.lit', `${spark}df.withColumn("x", F.lit("c|"))`],
    ['формат дати', `${spark}df.select(F.date_format("city", "c|"))`],
  ])('мовчить: %s', (_, source) => {
    expect(options(source)).toBeNull();
  });

  it('порожнє місце з Ctrl+Space: спершу свої імена', () => {
    expect(names('orders = [1]\nprint(|)', '', true)[0]).toBe('orders');
  });

  it('аргумент, який уже передано, і аргумент лише за місцем не пропонуються', () => {
    expect(names('sorted([1], reverse=True, r|') ?? []).not.toContain('reverse=');
    expect(names('len(o|') ?? []).not.toContain('obj=');
    expect(names('def total(price, tax=0.2):\n    return price\ntotal(t|')).toContain('tax=');
  });

  it('імена з коду курсу є серед перших семи варіантів після двох літер', () => {
    let all = 0;
    let found = 0;
    for (const [, code, prelude] of COURSE) {
      const source = createNames(table, prelude);
      parse(code).iterate({
        enter({ node }) {
          const word = code.slice(node.from, node.to);
          if (node.name !== 'PropertyName' || word.length < 3 || node.parent.name !== 'MemberExpression') return;
          const text = code.slice(0, node.from + 2);
          const list = source.suggest(text, parse(text), text.length)?.options.slice(0, 7) ?? [];
          all += 1;
          if (list.some((o) => o.name === word)) found += 1;
        },
      });
    }
    expect(all).toBeGreaterThan(1000);
    expect(found / all).toBeGreaterThan(0.97);
  });
});

describe('невідомі імена', () => {
  it('у коді курсу хибних позначок немає', () => {
    expect(COURSE.flatMap(([id, code, prelude]) => wrong(code, prelude).map(([name]) => `${id}: ${name}`))).toEqual([]);
  });

  it.each([
    ['одруківка в змінній', 'total = 5\nprint(totl)', 'totl', 'total'],
    ['одруківка у функції', 'pritn("a")', 'pritn', 'print'],
    ['забутий імпорт', 'df = pd.DataFrame({})', 'pd', 'import pandas as pd'],
    ['забутий імпорт функцій Spark', 'df = spark.read.table("a")\ndf.select(F.col("x"))', 'F', 'from pyspark.sql import functions as F'],
    ['забутий імпорт вікна', 'df = spark.read.table("a")\nw = Window.partitionBy("x")', 'Window', 'from pyspark.sql.window import Window'],
    ['набрано кирилицею', 'зкште("a")', 'зкште', 'print'],
  ])('%s: рядок підказки радить, що написати', (_, code, name, advice) => {
    const [[found, note]] = wrong(code);
    expect(found).toBe(name);
    expect(note).toContain(advice);
  });

  it('відстань між словами', () => {
    expect(distance('print', 'print')).toBe(0);
    expect(distance('totl', 'total')).toBe(1);
    expect(distance('pritn', 'print')).toBe(1);
  });
});

describe('усі місця змінної', () => {
  const same = (source) => {
    const pos = source.indexOf('|');
    const text = source.replace('|', '');
    return (createNames(table).same(text, parse(text), pos) ?? []).map((s) => text.slice(0, s.from).split('\n').length);
  };

  it('рядки, де трапляється змінна', () => {
    expect(same('pri|ce = 1\ntax = 2\nprint(price, tax)\nprice = 3')).toEqual([1, 3, 4]);
  });

  it('параметр функції і зовнішня змінна з тим самим імʼям різні', () => {
    expect(same('x = 1\ndef f(x):\n    return x|\nprint(x)')).toEqual([2, 3]);
    expect(same('x| = 1\ndef f(x):\n    return x\nprint(x)')).toEqual([1, 4]);
  });
});
