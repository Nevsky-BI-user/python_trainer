// Варіанти під час набору: що можна дописати в цьому місці коду. Бере лише те, що вже є в коді, у
// даних задачі й у самому Python; з розв'язку вправи нічого не потрапляє. Коду не виконує.
import { pythonLanguage } from '@codemirror/lang-python';
import { bindings, createSignatures, enclosingFunction, givenNames, keywordNames, moduleLabel, paramName, slice, stringValue, typeLabel } from './infer.js';
import { noteFor, noteKeys, paramNote } from './notes.js';

const WORD = /[\p{L}_][\p{L}\p{N}_]*$/u;
const LETTER = /[\p{L}\p{N}_]/u;
const MAX = 60;

const TYPE_NAME = { str: 'рядок', int: 'число', float: 'число', list: 'список', dict: 'словник', set: 'множина', tuple: 'кортеж', StringMethods: 'методи рядків', DatetimeProperties: 'частини дати', TimedeltaProperties: 'частини проміжку', PlotAccessor: 'графік', 'DataFrame.loc': 'вибір за назвою', 'Series.loc': 'вибір за назвою', SparkSession: 'вхід у Spark', SparkFrame: 'таблиця Spark', Column: 'колонка Spark', GroupedData: 'групи рядків', WindowSpec: 'вікно', Row: 'рядок таблиці', DataFrameReader: 'читання даних', DataFrameWriter: 'запис таблиці', Catalog: 'перелік таблиць' };

// Слова мови від трьох літер: «if», «in», «or» швидше набрати, ніж вибрати.
const STATEMENTS = ['for', 'while', 'def', 'return', 'import', 'from', 'elif', 'else', 'try', 'except', 'finally', 'with', 'break', 'continue', 'pass', 'raise', 'class', 'assert', 'del'];
// Решта вбудованих функцій, яких курс не пояснює: рідкісні й службові (exec, property, aiter) не радимо.
const LESS_COMMON = ['open', 'ord', 'chr', 'divmod', 'format', 'id', 'dir', 'help', 'hash', 'bin', 'hex', 'frozenset', 'callable', 'getattr', 'hasattr', 'complex', 'bytes', 'slice'];
const CONSTANTS = ['True', 'False', 'None'];
const BEFORE_VALUE = ['not', 'lambda', ...CONSTANTS];
const AFTER_VALUE = ['and', 'not', 'for', 'else'];
const KEYWORDS = new Set([...STATEMENTS, ...BEFORE_VALUE, ...AFTER_VALUE, 'if', 'in', 'is', 'or', 'as', 'yield', 'global', 'nonlocal', 'async', 'await']);
const ERRORS = ['ValueError', 'TypeError', 'KeyError', 'IndexError', 'ZeroDivisionError', 'AttributeError', 'NameError', 'FileNotFoundError', 'StopIteration', 'RuntimeError', 'AssertionError', 'Exception'];

/* Аргументи й методи, де рядок у лапках означає колонку або ключ. */
const KEY_METHODS = new Set(['groupby', 'sort_values', 'drop_duplicates', 'set_index', 'nlargest', 'nsmallest', 'agg', 'get', 'pop', 'setdefault']);
const KEY_ARGS = new Set(['by', 'on', 'left_on', 'right_on', 'subset', 'columns', 'index', 'values', 'x', 'y', 'id_vars', 'value_vars']);
/* Те саме в PySpark: параметри, що приймають назву колонки. */
const COLUMN_PARAMS = new Set(['cols', 'col', 'col1', 'col2', 'colName', 'existing', 'subset', 'pivot_col', 'on', 'str', 'string', 'date', 'start', 'end']);
const COLUMN_LABELS = new Set(['df.', 'GroupedData.', 'F.', 'Window.', 'WindowSpec.']);
const NOT_COLUMNS = new Set(['F.lit', 'F.expr']);
/* Де код називає колонки Spark: звідси варіанти, коли таблиці не видно. */
const NAMES_COLUMNS = new Set(['createDataFrame', 'col', 'select', 'groupBy', 'withColumn', 'withColumnRenamed', 'alias']);

/** Модулі, які підключають під коротким іменем, і класи, які беруть із модуля. */
const ALIASES = { pd: 'import pandas as pd', np: 'import numpy as np', plt: 'import matplotlib.pyplot as plt', F: 'from pyspark.sql import functions as F' };
const FROM_MODULES = ['collections', 'datetime', 'functools', 'itertools', 'math', 'io', 'pyspark.sql.window', 'pyspark.sql.types'];

/** Та сама клавіша в українській розкладці: «зкште» це print. */
const LAYOUT = Object.fromEntries([...'йцукенгшщзфівапролдячсмитьы'].map((ch, i) => [ch, 'qwertyuiopasdfghjklzxcvbnms'[i]]));
const CYRILLIC = /[а-яіїєґ]/i;
const retype = (word) =>
  [...word]
    .map((ch) => {
      const key = LAYOUT[ch.toLowerCase()];
      return !key ? ch : ch === ch.toLowerCase() ? key : key.toUpperCase();
    })
    .join('');

/** Наскільки ім'я підходить до набраного: 0 початок, 1 без регістру, 2 початок другого слова; -1 ні. */
function fit(name, word) {
  if (name.startsWith(word)) return 0;
  const typed = word.toLowerCase();
  if (name.toLowerCase().startsWith(typed)) return 1;
  return typed.length > 1 && name.split(/[_\s]|(?<=[a-z])(?=[A-Z])/).some((part) => part.toLowerCase().startsWith(typed)) ? 2 : -1;
}

/** Кількість правок між словами; перестановка сусідніх літер це одна правка. */
export function distance(a, b) {
  const rows = [Array.from({ length: b.length + 1 }, (_, j) => j)];
  for (let i = 1; i <= a.length; i += 1) {
    rows.push([i]);
    for (let j = 1; j <= b.length; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let best = Math.min(rows[i - 1][j] + 1, rows[i][j - 1] + 1, rows[i - 1][j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) best = Math.min(best, rows[i - 2][j - 2] + 1);
      rows[i].push(best);
    }
  }
  return rows[a.length][b.length];
}

/**
 * prelude: код перед кодом учня. Повертає все з createSignatures і ще:
 *   suggest(text, tree, pos, explicit): { from, word, options: [{ name, insert, kind, detail }] } або null;
 *   unknown(text, tree): [{ from, to, name, note }] імена, яких немає ні в коді, ні в Python;
 *   same(text, tree, pos): [{ from, to }] усі місця змінної, на якій стоїть курсор.
 * kind: variable, function, keyword, module, argument, key.
 */
export function createNames(table, prelude = '') {
  const base = createSignatures(table, prelude);
  const builtins = table.modules.builtins.functions;
  const noted = noteKeys();
  const order = new Map(noted.map((key, i) => [key, i]));
  const course = noted.filter((key) => Object.hasOwn(builtins, key));

  /* ---------- Опис варіантів ---------- */

  const summary = (label, name) => noteFor(label, name).summary;

  function describe({ name, values }) {
    const found = values();
    const fn = found.find((v) => ['def', 'function', 'class'].includes(v.kind));
    if (fn?.kind === 'def') return { name, kind: 'function', detail: `(${fn.params.join(', ')})` };
    if (fn) return { name, kind: 'function', detail: summary(fn.label, fn.name) };
    const module = found.find((v) => v.kind === 'module');
    if (module) return { name, kind: 'module', detail: module.name === name ? '' : module.name };
    return { name, kind: 'variable', detail: typeName(found.find((v) => v.kind === 'type' || v.kind === 'tuple')) };
  }

  const typeName = (value) => (!value ? '' : value.kind === 'tuple' ? TYPE_NAME.tuple : (TYPE_NAME[value.name] ?? value.name));

  const byName = (kind, name, detail = '') => ({ name, kind, detail });

  /* ---------- Де стоїть курсор ---------- */

  function suggest(text, tree, pos, explicit = false) {
    if (LETTER.test(text[pos] ?? '')) return null;
    const source = base.sourceOf(text, tree);
    const node = tree.resolveInner(pos, -1);
    if (node.name === 'Comment' || node.name === 'Number') return null;
    const string = openString(node, text, pos);
    if (string) return string.name === 'String' ? keysAt(string, source, pos) : null;

    const word = WORD.exec(text.slice(0, pos))?.[0] ?? '';
    const from = pos - word.length;
    if (/\d/.test(text[from - 1] ?? '')) return null;
    const line = text.slice(text.lastIndexOf('\n', from - 1) + 1, from);

    const imported = importAt(line, word, from);
    if (imported !== undefined) return imported;
    if (text[from - 1] === '.') return pick(membersAt(source, from - 1, word), word, from, true);
    if ((!word && !explicit) || namesNew(line, word)) return null;
    if (/[\p{L}\p{N}_)\]}"']\s+$/u.test(line) && !KEYWORDS.has(WORD.exec(line.trimEnd())?.[0])) {
      return pick(AFTER_VALUE.map((k) => byName('keyword', k)), word, from);
    }
    return pick(namesAt(source, pos, line, word, argumentsAt(source, from)), word, from, explicit);
  }

  /** Рядок у лапках, усередині якого стоїть курсор. */
  function openString(node, text, pos) {
    if (!['String', 'FormatString'].includes(node.name) || pos <= node.from) return null;
    const own = text.slice(node.from, node.to);
    const closed = own.length > 1 && /["']$/.test(own) && !/^\w*["']$/.test(own);
    return pos < node.to || !closed ? node : null;
  }

  /** Тут вигадують нове ім'я: після def, class, as, for і в дужках параметрів. */
  function namesNew(line, word) {
    if (/\b(def|class|as|global|nonlocal)\s+$/.test(line)) return true;
    if (/\bfor\s+(?:(?!\bin\b)[\p{L}\p{N}_\s,()])*$/u.test(line) && word !== 'in') return true;
    if (/\blambda\s+[\p{L}\p{N}_\s,]*$/u.test(line) || /\blambda\s*$/.test(line)) return true;
    return /^\s*def\s/.test(line) && /[(,]\s*\**$/.test(line);
  }

  function importAt(line, word, from) {
    const inModule = /^\s*from\s+([\w.]+)\s+import\s+[\w\s,(]*$/.exec(line);
    if (inModule) return /\bas\s+$/.test(line) || !table.modules[inModule[1]] ? null : pick(moduleNames(inModule[1]), word, from);
    const path = /^\s*(?:import|from)\s+(?:[\w.\s]+,\s*)?([\w.]*)$/.exec(line);
    if (path) {
      const modules = Object.keys(table.modules).filter((m) => m !== 'builtins');
      return pick(modules.map((m) => byName('module', m)), path[1] + word, from - path[1].length);
    }
    return /^\s*import\s/.test(line) ? null : undefined;
  }

  /* ---------- Імена ---------- */

  function namesAt(source, pos, line, word, args) {
    const names = base.names(source, pos);
    const own = names.filter((n) => n.own).map(describe);
    // Однолітерні й службові імена підготовки даних лише заважають.
    const given = names.filter((n) => !n.own && n.name.length > 1 && !n.name.startsWith('_')).map(describe);
    const errors = ERRORS.map((name) => byName('function', name, summary('', name)));
    if (/^\s*(raise|except)\s+\(?(\w+,\s*)*$/.test(line)) return [...errors, ...own.filter((o) => o.kind === 'function')];
    const keywords = (names) => names.map((name) => byName('keyword', name));
    const inFunction = enclosingFunction(source.tree.resolveInner(pos, -1)) !== null;
    const functions = course.filter((name) => /^[a-z]/.test(name)).map((name) => byName('function', name, summary('', name)));
    const statements = line.trim() ? [] : STATEMENTS.filter((k) => k !== 'return' || inFunction);
    return [
      ...own,
      ...args,
      ...given,
      ...functions.filter((o) => o.name === 'print'),
      ...keywords(statements),
      ...functions,
      ...keywords(BEFORE_VALUE),
      ...(word ? LESS_COMMON.map((name) => byName('function', name)) : []),
      ...(/^[A-Z]/.test(word) ? errors : []),
    ];
  }

  function moduleNames(module) {
    const { functions, attrs } = table.modules[module];
    return [
      ...Object.keys(table.modules).filter((m) => m.startsWith(`${module}.`)).map((m) => byName('module', m.slice(module.length + 1))),
      ...members(Object.keys(functions), attrs, moduleLabel(module)),
    ];
  }

  /** Функції з поясненням, властивості з відомим типом, далі решта. */
  function members(functions, attrs, label) {
    const own = sorted(functions, label);
    const values = Object.entries(attrs).map(([name, [type]]) => byName('variable', name, type ? (TYPE_NAME[type] ?? type) : ''));
    const first = (o) => o.detail;
    return [...own.filter(first), ...values.filter(first), ...own.filter((o) => !first(o)), ...values.filter((o) => !first(o))];
  }

  /** Функції з поясненням у порядку курсу, далі решта за абеткою. */
  function sorted(names, label) {
    const place = (name) => order.get(label + name) ?? order.get(`.${name}`) ?? Infinity;
    return names
      .map((name) => ({ ...byName('function', name, summary(label, name)), place: place(name) }))
      .sort((a, b) => a.place - b.place || (a.name < b.name ? -1 : 1));
  }

  /* ---------- Після крапки ---------- */

  function membersAt(source, dot, word) {
    // Недописане «df.» парсер бачить по-різному, тому розбирається код із підставленим іменем.
    const text = `${source.text.slice(0, dot + 1)}x${source.text.slice(dot + 1 + word.length)}`;
    const probe = base.sourceOf(text, pythonLanguage.parser.parse(text));
    const node = probe.tree.resolveInner(dot, 1).parent;
    if (node?.name !== 'MemberExpression' || slice(node.firstChild, probe) === 'self') return [];
    const found = base.valuesOf(node.firstChild, probe);
    const module = found.find((v) => v.kind === 'module');
    if (module) return shown(moduleNames(module.name), word);
    const owners = found.filter((v) => (v.kind === 'type' || v.kind === 'class') && table.types[v.name]).map((v) => v.name);
    if (owners.length) return shown([...new Set(owners)].flatMap(typeMembers), word);
    // Тип невідомий: лише методи з поясненням і лише за набраними літерами.
    return found.length || !word ? [] : base.commonOwners(probe).flatMap(typeMembers).filter((o) => o.detail && o.kind === 'function');
  }

  /** Одразу після крапки показуються пояснені методи й головні властивості, решта за літерами. */
  const shown = (options, word) => (word ? options : options.filter((o) => o.detail || o.kind === 'module'));

  function typeMembers(owner) {
    const { methods, attrs } = table.types[owner];
    return members(Object.keys(methods).filter((m) => m !== '__call__'), attrs, typeLabel(owner));
  }

  /* ---------- Аргументи виклику ---------- */

  function argumentsAt(source, from) {
    const before = source.text.slice(0, from).trimEnd();
    if (!/[(,]$/.test(before)) return [];
    const call = base.call(source.tree, before.length);
    const found = call && base.at(source.text, source.tree, before.length);
    if (!found) return [];
    const used = new Set(keywordNames(call.args, source));
    const index = placedBefore(call.args, from);
    const out = new Map();
    for (const { label, name, params, placeOnly } of found.variants) {
      const note = noteFor(label, name);
      const star = params.findIndex((p) => p.startsWith('*'));
      const own = params.filter((p, i) => i >= (placeOnly ?? 0) && !p.startsWith('*') && (i >= index || (star >= 0 && i > star)));
      const hidden = params.some((p) => p.startsWith('**')) ? Object.keys(note.params).map((key) => `${key}=…`) : [];
      const mine = placeOnly === undefined;
      for (const p of [...own, ...hidden]) {
        const key = paramName(p);
        const fallback = p.split('=')[1];
        const text = paramNote(note, key);
        // Обов'язковий аргумент бібліотечної функції пишуть за місцем; з іменем лише пояснені, як bins=.
        if (used.has(key) || out.has(key) || key.startsWith('_') || !(fallback || mine || (text && p !== params[0]))) continue;
        out.set(key, { ...byName('argument', `${key}=`, text || (fallback && fallback !== '…' ? `типово ${fallback}` : '')), explained: Boolean(text) });
      }
    }
    const options = [...out.values()];
    return [...options.filter((o) => o.explained), ...options.filter((o) => !o.explained)];
  }

  /** Скільки аргументів передано за місцем, без імені. */
  function placedBefore(args, pos) {
    let count = 0;
    for (let c = args.firstChild; c && c.to <= pos; c = c.nextSibling) {
      if (c.name === 'AssignOp') return count;
      if (c.name === ',') count += 1;
    }
    return count;
  }

  /* ---------- Ключі словника і колонки таблиці в лапках ---------- */

  function keysAt(node, source, pos) {
    const typed = /^(["'])([^"'\\\n]*)$/.exec(source.text.slice(node.from, pos));
    if (!typed || !/^(["'\n]|$)/.test(source.text.slice(pos, pos + 1))) return null;
    const frame = columnOwner(node, source, pos);
    const object = frame ? null : keyOwner(node, source);
    if (!frame && !object) return null;
    const names = frame ? columnsOf(frame, source, node) : keysOf(object, source, node);
    return pick(names.map((name) => byName('key', name)), typed[2], node.from + 1, true);
  }

  /** Об'єкт, чий ключ пишуть: df["…"], df[["a", "…"]], df.groupby("…"), df.sort_values(by="…"). */
  function keyOwner(node, source) {
    const listed = node.parent?.name === 'ArrayExpression' || node.parent?.name === 'DictionaryExpression';
    if (node.parent?.name === 'DictionaryExpression' && node.prevSibling?.name === ':') return null;
    const outer = listed ? node.parent : node;
    const parent = outer.parent;
    if (parent?.name === 'MemberExpression' && parent.firstChild.from !== outer.from) return parent.firstChild;
    if (parent?.name !== 'ArgList') return null;
    const callee = parent.parent.firstChild;
    if (callee?.name !== 'MemberExpression') return null;
    const keyword = outer.prevSibling?.name === 'AssignOp' ? slice(outer.prevSibling.prevSibling, source) : null;
    return (keyword ? KEY_ARGS.has(keyword) : KEY_METHODS.has(slice(callee.lastChild, source))) ? callee.firstChild : null;
  }

  /** Назва колонки в PySpark: { table } це таблиця, чий метод викликають, або null, коли її не видно (F.col окремим рядком). */
  function columnOwner(node, source, pos) {
    const call = base.call(source.tree, pos);
    if (!call || (node.parent !== null && !['ArgList', 'ArrayExpression'].includes(node.parent.name))) return null;
    const [found] = base.at(source.text, source.tree, pos)?.variants ?? [];
    if (!found || !COLUMN_LABELS.has(found.label) || NOT_COLUMNS.has(found.label + found.name) || !COLUMN_PARAMS.has(paramName(found.params[found.active] ?? ''))) return null;
    for (let n = call.node; n; n = n.parent) {
      if (n.name !== 'CallExpression' || n.firstChild.name !== 'MemberExpression') continue;
      const table = base.valuesOf(n.firstChild.firstChild, source).find((v) => v.kind === 'type' && ['SparkFrame', 'GroupedData'].includes(v.name));
      if (table) return { table };
    }
    return { table: null };
  }

  const columnsOf = ({ table: frame }, source, current) => frame?.columns ?? [...new Set(collectKeys(source, current).map((k) => k.key))];

  function keysOf(object, source, current) {
    const found = base.valuesOf(object, source).filter((v) => v.kind === 'type');
    const owner = found.find((v) => v.entries || v.columns);
    const all = collectKeys(source, current);
    const name = slice(object, source).replace(/\.(loc|at)$/, '');
    const added = all.filter((k) => k.assigned && k.object === name).map((k) => k.key);
    if (owner) return [...new Set([...(owner.entries?.keys() ?? owner.columns), ...added])];
    if (found.length && !found.some((v) => /^(dict|defaultdict|Counter|DataFrame|Series|.*GroupBy|.*\.loc|SparkFrame|Row)$/.test(v.name))) return [];
    return [...new Set([...added, ...all.map((k) => k.key)])];
  }

  /** Усі ключі й колонки, що вже названі в коді: { key, object, assigned }. */
  function collectKeys(source, current) {
    const out = [];
    for (let s = source; s; s = s.outer) {
      s.tree.iterate({
        enter({ node }) {
          if (node.name !== 'String' || (s === source && node.from === current.from)) return;
          const key = stringValue(slice(node, s));
          if (!key) return;
          const outer = node.parent.name === 'ArrayExpression' ? node.parent : node;
          const parent = outer.parent;
          if (node.parent.name === 'DictionaryExpression') {
            if (node.nextSibling?.name === ':') out.push({ key });
          } else if (parent?.name === 'ArgList' && NAMES_COLUMNS.has(slice(parent.parent.firstChild.lastChild ?? parent.parent.firstChild, s))) {
            out.push({ key });
          } else if (parent?.name === 'MemberExpression' && parent.firstChild.from !== outer.from) {
            out.push({ key, object: slice(parent.firstChild, s), assigned: parent.parent.name === 'AssignStatement' && parent.nextSibling?.name === 'AssignOp' });
          }
        },
      });
    }
    return out;
  }

  /* ---------- Відбір ---------- */

  function pick(options, word, from, empty = false) {
    if (!word && !empty) return null;
    const best = (typed) => {
      const seen = new Set();
      return options
        .map((o, i) => ({ ...o, i, rank: o.name === typed ? -1 : fit(o.name, typed) }))
        .filter((o) => (o.rank >= 0 || o.name === typed) && !seen.has(o.name) && seen.add(o.name))
        .sort((a, b) => a.rank - b.rank || a.i - b.i)
        .slice(0, MAX)
        .map(({ name, kind, detail }) => ({ name, kind, detail }));
    };
    let typed = word;
    let found = best(word);
    if (!found.length && CYRILLIC.test(word)) {
      typed = retype(word);
      found = best(typed);
    }
    return found.length ? { from, word: typed, options: found } : null;
  }

  /* ---------- Невідомі імена ---------- */

  function unknown(text, tree) {
    const source = base.sourceOf(text, tree);
    if (/\bimport\s*\*/.test(`${source.outer?.text ?? ''}\n${text}`)) return [];
    const mine = [...bindings(source), ...(source.outer ? bindings(source.outer) : [])].map((b) => b.name);
    const exists = new Set([...mine, ...givenNames(source), ...Object.keys(builtins), ...Object.keys(table.modules.builtins.attrs), '__name__', '__file__', '__doc__', '_']);
    const out = [];
    tree.iterate({
      enter({ node }) {
        if (['ImportStatement', 'ScopeStatement', 'TypeParamList', 'KeywordPattern'].includes(node.name)) return false;
        if (node.name !== 'VariableName') return undefined;
        const name = slice(node, source);
        if (exists.has(name) || (node.parent.name === 'ArgList' && node.nextSibling?.name === 'AssignOp')) return undefined;
        out.push({ from: node.from, to: node.to, name, note: adviceFor(name, new Set(mine)) });
        return undefined;
      },
    });
    return out;
  }

  function adviceFor(name, mine) {
    const source = ALIASES[name] ?? (table.modules[name] && name !== 'datetime' ? `import ${name}` : null);
    if (source) return `Спершу імпорт: ${source}`;
    const module = FROM_MODULES.find((m) => Object.hasOwn(table.modules[m].functions, name));
    if (module) return `Спершу імпорт: from ${module} import ${name}`;
    const near = nearest(name, mine);
    if (near) return `Такого імені немає. ${CYRILLIC.test(name) ? 'Набрано кирилицею, може' : 'Може'}, ${near}?`;
    return CYRILLIC.test(name) ? 'Такого імені немає. Текст пишуть у лапках' : 'Такого імені в коді ще немає';
  }

  function nearest(name, mine) {
    const known = [...mine, ...course, ...KEYWORDS, 'spark'];
    const typed = CYRILLIC.test(name) ? retype(name) : name;
    if (known.includes(typed)) return typed;
    const limit = name.length < 3 ? 0 : name.length < 6 ? 1 : 2;
    const close = known
      .map((other, i) => ({ other, i, d: other.toLowerCase() === name.toLowerCase() ? 0 : distance(other, name) }))
      .filter((c) => c.d <= limit && c.other.length > 1)
      .sort((a, b) => a.d - b.d || a.i - b.i);
    return close[0]?.other ?? null;
  }

  /* ---------- Та сама змінна ---------- */

  function same(text, tree, pos) {
    const source = base.sourceOf(text, tree);
    const at = [tree.resolveInner(pos, -1), tree.resolveInner(pos, 1)].find((n) => n.name === 'VariableName');
    if (!at || isKeyword(at)) return [];
    const name = slice(at, source);
    const all = bindings(source).filter((b) => b.name === name);
    if (!all.length && !(source.outer && bindings(source.outer).some((b) => b.name === name))) return [];
    // Параметр функції і зовнішня змінна з тим самим іменем це різні змінні.
    const scopeAt = (n) => Math.max(-1, ...all.filter((b) => b.scope && b.scope.from <= n.from && n.to <= b.scope.to).map((b) => b.scope.from));
    const own = scopeAt(at);
    const out = [];
    tree.iterate({
      enter({ node }) {
        if (node.name === 'VariableName' && slice(node, source) === name && !isKeyword(node) && scopeAt(node) === own) out.push({ from: node.from, to: node.to });
      },
    });
    return out.length > 1 ? out : [];
  }

  const isKeyword = (node) => node.parent?.name === 'ArgList' && node.nextSibling?.name === 'AssignOp';

  return { ...base, suggest, unknown, same };
}
