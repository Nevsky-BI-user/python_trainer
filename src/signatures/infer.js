// Яку функцію викликають і який аргумент зараз під курсором.
// Тип виразу визначається за текстом коду: імпорти, присвоєння, методи pandas. Коду не виконує,
// тому працює на недописаному рядку і до завантаження Python. Таблиця сигнатур: table.json.
import { pythonLanguage } from '@codemirror/lang-python';
import { usesSpark } from '../runtime/spark.js';

const MODULE_LABEL = { builtins: '', datetime: '', collections: '', io: '', numpy: 'np.', 'numpy.random': 'np.random.', pandas: 'pd.', 'matplotlib.pyplot': 'plt.', 'pyspark.sql': '', 'pyspark.sql.functions': 'F.', 'pyspark.sql.window': '', 'pyspark.sql.types': '' };
const TYPE_LABEL = { StringMethods: 'Series.str', DatetimeProperties: 'Series.dt', TimedeltaProperties: 'Series.dt', PlotAccessor: 'df.plot', Generator: 'rng', Axes: 'ax', Figure: 'fig', SeriesRolling: 'Rolling', SeriesExpanding: 'Expanding', SeriesResampler: 'Resampler', SparkSession: 'spark', SparkFrame: 'df', DataFrameReader: 'spark.read', DataFrameWriter: 'df.write', Catalog: 'spark.catalog' };
export const typeLabel = (name) => `${TYPE_LABEL[name] ?? name}.`;
export const moduleLabel = (name) => MODULE_LABEL[name] ?? `${name}.`;
const LITERALS = {
  String: 'str', FormatString: 'str', ContinuedString: 'str', Number: 'float', ArrayExpression: 'list', ArrayComprehensionExpression: 'list',
  DictionaryExpression: 'dict', DictionaryComprehensionExpression: 'dict', SetExpression: 'set', SetComprehensionExpression: 'set', TupleExpression: 'tuple',
};
// Де шукати метод, коли тип невідомий. Аксесори (.str, .dt, .plot) видно з самого коду.
const COMMON = {
  builtins: ['str', 'list', 'dict', 'set', 'tuple'],
  datetime: ['datetime', 'date', 'timedelta'],
  pandas: ['Series', 'DataFrame', 'SeriesGroupBy', 'DataFrameGroupBy', 'Timestamp', 'DatetimeIndex', 'Index'],
  numpy: ['ndarray'],
  matplotlib: ['Axes', 'Figure'],
  spark: ['SparkFrame', 'Column', 'GroupedData'],
};
const VECTORS = ['Column', 'DataFrame', 'Series', 'ndarray', 'Index', 'DatetimeIndex'];
// Після цих методів у таблиці ті самі колонки.
const SAME_COLUMNS = new Set(['copy', 'head', 'tail', 'sample', 'query', 'sort_values', 'sort_index', 'dropna', 'fillna', 'drop_duplicates', 'reset_index', 'nlargest', 'nsmallest', 'groupby', 'assign']);
const SPARK_SAME_COLUMNS = new Set(['filter', 'where', 'orderBy', 'sort', 'limit', 'distinct', 'dropDuplicates', 'dropna', 'fillna', 'alias', 'cache', 'union', 'unionByName', 'groupBy', 'pivot']);
const MAX_VARIANTS = 3;
const MAX_DEPTH = 40;

// Значення виразу: { kind: 'type' | 'class' | 'module' | 'function' | 'def' | 'tuple', ... }
// Словник, записаний у коді, несе entries (ключ -> вузол значення), таблиця з відомими колонками columns.
const type = (name, of) => ({ kind: 'type', name, of });
// Імена, які дає середовище Spark (ноутбук Fabric і тренажер): їх не імпортують.
const SPARK_NAMES = { spark: type('SparkSession'), display: { kind: 'function', label: '', name: 'display', entry: [[['df']], []] } };
export const givenNames = (source) => (usesSpark(`${source.outer?.text ?? ''}\n${source.text}`) ? Object.keys(SPARK_NAMES) : []);
const isScalar = (node) => ['String', 'Number', 'UnaryExpression'].includes(node?.name);
const isType = (v, ...names) => v.kind === 'type' && names.includes(v.name);

/** prelude: код, що виконується перед кодом учня (дані задачі, попередні кроки). */
export function createSignatures(table, prelude = '') {
  const outer = prelude ? { text: prelude, tree: pythonLanguage.parser.parse(prelude), outer: null } : null;

  /** { from, keyword, variants: [{ label, name, params, active }] } або null, якщо курсор не в дужках виклику. */
  function at(text, tree, pos) {
    const call = enclosingCall(tree, pos);
    if (!call) return null;
    const source = { text, tree, outer };
    const place = argumentAt(call.args, source, pos);
    const variants = signaturesOf(call.node, source)
      .map((s) => ({ ...s, active: activeParam(s.params, place) }))
      .filter((s, _i, all) => s.active !== null || all.every((other) => other.active === null));
    return variants.length ? { from: call.args.from, keyword: place.keyword, variants } : null;
  }

  /** Сигнатура функції, на імені якої стоїть вказівник. */
  function hover(text, tree, pos, side = 1) {
    let node = tree.resolveInner(pos, side);
    if (node.name !== 'VariableName' && node.name !== 'PropertyName') return null;
    const { from, to } = node;
    if (node.name === 'PropertyName') node = node.parent;
    const call = node.parent;
    if (call?.name !== 'CallExpression' || call.firstChild.from !== node.from || call.firstChild.to !== node.to) return null;
    const variants = signaturesOf(call, { text, tree, outer }).map((s) => ({ ...s, active: -1 }));
    return variants.length ? { from, to, variants } : null;
  }

  function signaturesOf(call, source) {
    const callee = call.firstChild;
    let found = values(callee, source).flatMap(callable);
    if (!found.length && callee.name === 'MemberExpression') found = byMethodName(slice(callee.lastChild, source), source);
    const seen = new Set();
    return found
      .filter(({ params }) => !seen.has(params.join()) && seen.add(params.join()))
      .slice(0, MAX_VARIANTS);
  }

  function callable(value) {
    if (value.kind === 'function' || value.kind === 'class') return value.entry[0].map((params) => ({ label: value.label, name: value.name, ...byPlace(params) }));
    if (value.kind === 'def') return [{ label: '', name: value.name, params: value.params }];
    const entry = value.kind === 'type' && table.types[value.name]?.methods.__call__;
    return entry ? entry[0].map((params) => ({ label: 'df.', name: 'plot', ...byPlace(params) })) : [];
  }

  /** «/» у сигнатурі це не параметр, а межа: перші placeOnly параметрів імені не приймають. */
  function byPlace(params) {
    return { params: params.filter((p) => p !== '/'), placeOnly: Math.max(0, params.indexOf('/')) };
  }

  /** Тип невідомий (параметр функції, елемент циклу): типи імпортованих бібліотек, що мають такий метод. */
  function byMethodName(name, source) {
    return commonOwners(source)
      .flatMap((owner) => method(owner, name))
      .flatMap(callable);
  }

  function commonOwners(source) {
    const used = `${source.outer?.text ?? ''}\n${source.text}`;
    return Object.entries(COMMON).flatMap(([module, owners]) => (module === 'builtins' || used.includes(module) ? owners : []));
  }

  function method(owner, name) {
    const entry = Object.hasOwn(table.types[owner].methods, name) && table.types[owner].methods[name];
    return entry ? [{ kind: 'function', label: typeLabel(owner), name, entry }] : [];
  }

  /* ---------- Значення виразу ---------- */

  function values(node, source, depth = 0) {
    if (!node || depth > MAX_DEPTH) return [];
    const next = (n) => values(n, source, depth + 1);
    if (node.name === 'VariableName') return lookup(slice(node, source), source, node.from, depth);
    if (node.name === 'TupleExpression') return [{ kind: 'tuple', items: children(node).map(next) }];
    if (node.name === 'ArrayExpression') return [type('list', next(children(node)[0]))];
    if (node.name === 'LambdaExpression') return [{ kind: 'def', name: 'lambda', params: paramList(node.getChild('ParamList'), source) }];
    if (node.name === 'DictionaryExpression') return [{ ...type('dict'), entries: dictEntries(node, source) }];
    if (LITERALS[node.name]) return [type(LITERALS[node.name])];
    if (node.name === 'ParenthesizedExpression') return next(children(node)[0]);
    if (node.name === 'ConditionalExpression') return next(node.firstChild);
    if (node.name === 'UnaryExpression') return next(node.lastChild);
    if (node.name === 'BinaryExpression') return binary(next(node.firstChild), next(node.lastChild));
    if (node.name === 'CallExpression') {
      // groupby(..., as_index=False): підсумок однієї колонки лишається таблицею.
      const flat = /\bas_index\s*=\s*False\b/.test(slice(node.lastChild, source));
      return next(node.firstChild)
        .flatMap((f) => result(f).map((v) => ({ ...v, columns: columnsAfter(f, node.lastChild, source, next) })))
        .map((v) => (flat ? { ...v, flat } : v));
    }
    if (node.name !== 'MemberExpression') return [];
    const object = next(node.firstChild);
    return node.lastChild.name === 'PropertyName' ? object.flatMap((v) => member(v, slice(node.lastChild, source))) : object.flatMap((v) => item(v, node, next, source, depth));
  }

  function binary(left, right) {
    const both = [...left, ...right];
    for (const name of VECTORS) if (both.some((v) => isType(v, name))) return [type(name)];
    return left.some((v) => isType(v, 'str')) ? [type('str')] : [];
  }

  function result(value) {
    if (value.kind === 'class') return [type(value.name)];
    if (value.kind === 'type' && value.name === 'PlotAccessor') return [type('Axes')];
    if (value.kind !== 'function') return [];
    if (value.entry[1][0] === '(Figure, Axes)') return [{ kind: 'tuple', items: [[type('Figure')], [type('Axes')]] }];
    return value.entry[1].map((name) => {
      const items = /^list\[(\w+)\]$/.exec(name);
      return items ? type('list', [type(items[1])]) : type(value.flat && name === 'Series' ? 'DataFrame' : name);
    });
  }

  /** Колонки таблиці після виклику, коли їх видно з коду; undefined: невідомі. */
  function columnsAfter(callee, args, source, next) {
    if (callee.kind === 'class' && callee.name === 'DataFrame') {
      const [data] = next(children(args)[0]);
      const entries = data?.entries ?? data?.of?.[0]?.entries;
      return entries && [...entries.keys()];
    }
    if (callee.label === typeLabel('SparkSession') || callee.label === typeLabel('SparkFrame')) return sparkColumns(callee, args, source);
    if (!callee.columns || !SAME_COLUMNS.has(callee.name)) return undefined;
    return callee.name === 'assign' ? [...callee.columns, ...keywordNames(args, source)] : callee.columns;
  }

  /** Колонки таблиці Spark: зі списку чи рядка схеми, з назв у select, withColumn, withColumnRenamed, drop. */
  function sparkColumns({ name, columns }, args, source) {
    const given = children(args).filter((n) => n.name !== 'AssignOp' && n.nextSibling?.name !== 'AssignOp');
    const texts = given.map((n) => (n.name === 'String' ? stringValue(slice(n, source)) : null));
    if (name === 'createDataFrame') {
      if (given[1]?.name === 'ArrayExpression') return children(given[1]).map((n) => stringValue(slice(n, source))).filter(Boolean);
      return texts[1]?.split(',').map((part) => part.trim().split(/[\s:]/)[0]);
    }
    if (name === 'select' && texts.length && texts.every((t) => t && t !== '*')) return texts;
    if (!columns) return undefined;
    if (name === 'withColumn') return texts[0] ? [...new Set([...columns, texts[0]])] : columns;
    if (name === 'withColumnRenamed') return columns.map((c) => (c === texts[0] ? (texts[1] ?? c) : c));
    if (name === 'drop') return columns.filter((c) => !texts.includes(c));
    return SPARK_SAME_COLUMNS.has(name) ? columns : undefined;
  }

  function member(value, name) {
    if (value.kind === 'module') {
      const inner = `${value.name}.${name}`;
      return table.modules[inner] ? [{ kind: 'module', name: inner }] : fromModule(value.name, name);
    }
    if (value.kind === 'class') return [...method(value.name, name), ...(table.types[value.name]?.attrs[name] ?? []).map((n) => type(n))];
    if (value.kind !== 'type' || !table.types[value.name]) return [];
    const { attrs } = table.types[value.name];
    if (Object.hasOwn(attrs, name)) return attrs[name].map((n) => ({ ...type(n), columns: value.columns }));
    const found = method(value.name, name).map((f) => ({ ...f, flat: value.flat, columns: value.columns }));
    if (found.length) return found;
    if (value.name === 'DataFrame') return [type('Series')]; // df.price
    if (value.name === 'SparkFrame') return [type('Column')];
    return value.name === 'DataFrameGroupBy' ? [type('SeriesGroupBy')] : [];
  }

  function fromModule(module, name) {
    const { functions, attrs } = table.modules[module];
    if (Object.hasOwn(attrs, name)) return attrs[name].map((n) => type(n));
    const entry = Object.hasOwn(functions, name) && functions[name];
    if (!entry) return [];
    return [{ kind: table.types[name] ? 'class' : 'function', label: moduleLabel(module), name, entry }];
  }

  /** Значення виразу з квадратними дужками: df['a'], df[['a', 'b']], df[mask], df.loc[mask, 'a']. */
  function item(value, node, next, source, depth) {
    if (value.kind === 'tuple') return value.items.flat();
    if (value.kind !== 'type') return [];
    const index = children(node).slice(1);
    if (value.entries) {
      const entry = index[0]?.name === 'String' && value.entries.get(stringValue(slice(index[0], source)));
      return entry ? values(entry.node, entry.source, depth + 1) : [];
    }
    const isList = (n) => n?.name === 'ArrayExpression';
    if (value.name === 'DataFrame' || value.name === 'DataFrameGroupBy') {
      const column = { ...type(value.name === 'DataFrame' ? 'Series' : 'SeriesGroupBy'), flat: value.flat };
      if (isList(index[0]) || node.getChild(':')) return [value];
      const key = next(index[0]);
      if (index[0]?.name === 'Number' || key.some((v) => isType(v, 'str'))) return [column];
      return key.some((v) => isType(v, 'list', ...VECTORS)) ? [value] : [column, value];
    }
    if (value.name === 'SparkFrame') return index[0]?.name === 'String' ? [type('Column')] : [value];
    if (value.name === 'DataFrame.loc') {
      const comma = node.getChild(',');
      if (!comma) return isScalar(index[0]) ? [type('Series')] : [type('DataFrame')];
      const column = index.find((n) => n.from > comma.from);
      return isScalar(column) ? [type('Series')] : [type('DataFrame')];
    }
    if (value.name === 'Series.loc' || value.name === 'Series') return isScalar(index[0]) ? [] : [type('Series')];
    if (value.name === 'Resampler') return [type('SeriesGroupBy')];
    if (value.name === 'Rolling') return [type('SeriesRolling')];
    if (value.name === 'list' && index[0]?.name === 'Number') return value.of ?? [];
    // axes[0] після fig, axes = plt.subplots(1, 2)
    return ['str', 'ndarray', 'Axes', 'Index', 'DatetimeIndex', 'PeriodIndex'].includes(value.name) || (value.name === 'list' && node.getChild(':')) ? [value] : [];
  }

  /* ---------- Імена ---------- */

  function lookup(name, source, pos, depth) {
    const visible = bindings(source).filter((b) => b.name === name && (!b.scope || (b.scope.from <= pos && pos <= b.scope.to)));
    const found = visible.findLast((b) => b.pos < pos) ?? visible[0];
    if (found) return bound(found, source, depth + 1);
    if (source.outer) return lookup(name, source.outer, Infinity, depth + 1);
    return Object.hasOwn(SPARK_NAMES, name) ? [SPARK_NAMES[name]] : fromModule('builtins', name);
  }

  function bound({ kind, node, path, name, params }, source, depth) {
    if (kind === 'def') return [{ kind, name, params }];
    if (kind === 'module') return table.modules[path] ? [{ kind, name: path }] : [];
    if (kind === 'import') return table.modules[path.module] ? member({ kind: 'module', name: path.module }, path.name) : [];
    if (kind === 'each') return values(node, source, depth).flatMap((v) => (isType(v, 'Axes', 'str') ? [v] : v.kind === 'tuple' ? v.items[0] ?? [] : (v.of ?? [])));
    if (kind !== 'value') return [];
    const named = (v) => (v.kind === 'def' ? { ...v, name } : v);
    // Число: місце в розпакуванні, як у fig, ax = plt.subplots().
    return path === null ? values(node, source, depth).map(named) : values(node, source, depth).flatMap((v) => (v.kind === 'tuple' ? (v.items[path] ?? v.items.flat()) : []));
  }

  /** Імена, видимі в цьому місці, найближчі першими: спершу з коду учня, потім із коду перед ним. */
  function names(source, pos) {
    const found = new Map();
    const inFunction = enclosingFunction(source.tree.resolveInner(pos, -1)) !== null;
    const add = (binding, from, own) => {
      if (found.has(binding.name)) return;
      const lazy = () => (binding.kind === 'unknown' ? [] : bound(binding, from, 0));
      found.set(binding.name, { name: binding.name, own, values: lazy });
    };
    const visible = (b) => (b.scope ? b.scope.from <= pos && pos <= b.scope.to && b.pos < pos : b.pos < pos || inFunction);
    for (const b of bindings(source).filter(visible).reverse()) add(b, source, true);
    if (source.outer) for (const b of bindings(source.outer).filter((o) => !o.scope).reverse()) add(b, source.outer, false);
    for (const name of givenNames(source)) if (!found.has(name)) found.set(name, { name, own: false, values: () => [SPARK_NAMES[name]] });
    return [...found.values()];
  }

  return { at, hover, names, commonOwners, call: enclosingCall, sourceOf: (text, tree) => ({ text, tree, outer }), valuesOf: (node, source) => values(node, source) };
}

/* ---------- Дерево коду ---------- */

export const slice = (node, source) => source.text.slice(node.from, node.to);
const PUNCTUATION = new Set(['(', ')', '[', ']', '{', '}', ',', ':', '.', '*', 'Comment', '⚠']);

/** Вміст звичайного рядка в лапках; f-рядки, екрановані й багаторядкові не розбираються: null. */
export const stringValue = (text) => /^(["'])([^"'\\\n]*)\1$/.exec(text)?.[2] ?? null;

function dictEntries(node, source) {
  const out = new Map();
  for (let c = node.firstChild; c; c = c.nextSibling) {
    const key = c.name === 'String' && c.nextSibling?.name === ':' ? stringValue(slice(c, source)) : null;
    if (key !== null) out.set(key, { node: c.nextSibling.nextSibling, source });
  }
  return out;
}

/** Імена іменованих аргументів виклику: f(a, key=len) -> ['key']. */
export function keywordNames(args, source) {
  return args.getChildren('VariableName').filter((n) => n.nextSibling?.name === 'AssignOp').map((n) => slice(n, source));
}

export function children(node) {
  const out = [];
  for (let c = node.firstChild; c; c = c.nextSibling) if (!PUNCTUATION.has(c.name)) out.push(c);
  return out;
}

const cache = new WeakMap();

/** Усі імена, що їх створює код: { name, pos, scope, kind, ... }. */
export function bindings(source) {
  if (cache.has(source.tree)) return cache.get(source.tree);
  const out = [];
  source.tree.iterate({
    enter({ node }) {
      const add = (name, binding) => out.push({ name, pos: node.to, scope: enclosingFunction(node), ...binding });
      if (node.name === 'AssignStatement') assign(node, source, add);
      else if (node.name === 'ImportStatement') imports(node, source, add);
      else if (node.name === 'FunctionDefinition') {
        const params = paramList(node.getChild('ParamList'), source);
        const name = node.getChild('VariableName');
        if (name) add(slice(name, source), { kind: 'def', params, pos: name.from });
        for (const p of params) add(paramName(p), { kind: 'unknown', pos: node.from, scope: node });
      } else if (node.name === 'ClassDefinition') {
        const name = node.getChild('VariableName');
        const init = node.getChild('Body')?.getChildren('FunctionDefinition').find((f) => f.getChild('VariableName') && slice(f.getChild('VariableName'), source) === '__init__');
        if (name) add(slice(name, source), { kind: 'def', params: init ? paramList(init.getChild('ParamList'), source).slice(1) : [], pos: name.from });
      } else if (['ForStatement', 'LambdaExpression', 'ArrayComprehensionExpression', 'ComprehensionExpression', 'DictionaryComprehensionExpression', 'SetComprehensionExpression'].includes(node.name)) {
        loopNames(node, source, (name, binding) => add(name, { pos: node.from, scope: enclosingFunction(node), ...binding }));
      } else if (node.name === 'ArgList' && node.getChild('for')) {
        loopNames(node, source, (name, binding) => add(name, { pos: node.from, ...binding })); // sum(x for x in nums)
      } else if (node.name === 'WithStatement' || node.name === 'TryStatement') {
        for (const as of node.getChildren('as')) {
          const value = node.name === 'WithStatement' ? { kind: 'value', node: as.prevSibling, path: null } : { kind: 'unknown' };
          for (const n of targetNames(as.nextSibling)) add(slice(n, source), { ...value, pos: node.from });
        }
      } else if (node.name === 'NamedExpression' && node.firstChild.name === 'VariableName') {
        add(slice(node.firstChild, source), { kind: 'value', node: node.lastChild, path: null });
      } else if (['CapturePattern', 'AsPattern', 'StarPattern'].includes(node.name)) {
        for (const n of node.getChildren('VariableName')) add(slice(n, source), { kind: 'unknown' });
      }
    },
  });
  cache.set(source.tree, out);
  return out;
}

/** Імена в лівій частині присвоєння чи після for, у вкладених дужках теж. */
function targetNames(node) {
  if (!node) return [];
  if (node.name === 'VariableName') return [node];
  return ['TupleExpression', 'ArrayExpression', 'ParenthesizedExpression'].includes(node.name) ? children(node).flatMap(targetNames) : [];
}

export function enclosingFunction(node) {
  for (let n = node.parent; n; n = n.parent) if (n.name === 'FunctionDefinition') return n;
  return null;
}

function assign(node, source, add) {
  const parts = [[]];
  let value = null;
  for (let c = node.firstChild; c; c = c.nextSibling) {
    if (c.name === 'AssignOp') {
      parts.push([]);
      value = c.nextSibling;
    } else parts.at(-1).push(c);
  }
  if (!value) return;
  const packed = parts.at(-1).filter((n) => !PUNCTUATION.has(n.name)).length > 1;
  for (const targets of parts.slice(0, -1)) {
    const names = targets.flatMap((n) => (n.name === 'TupleExpression' ? children(n) : [n])).filter((n) => !PUNCTUATION.has(n.name));
    const single = names.filter((n) => n.name !== 'TypeDef').length === 1;
    const items = parts.at(-1).filter((n) => !PUNCTUATION.has(n.name));
    names.forEach((n, i) => {
      if (n.name !== 'VariableName') return targetNames(n).forEach((inner) => add(slice(inner, source), { kind: 'unknown' }));
      if (single) add(slice(n, source), packed ? { kind: 'unknown' } : { kind: 'value', node: value, path: null });
      else if (packed) add(slice(n, source), { kind: 'value', node: items[i], path: null });
      else add(slice(n, source), { kind: 'value', node: value, path: i });
    });
  }
}

function imports(node, source, add) {
  const text = slice(node, source).replace(/[()\\\n]/g, ' ');
  const from = /^from\s+([\w.]+)\s+import\s+(.*)$/.exec(text);
  for (const part of (from ? from[2] : text.replace(/^import\s+/, '')).split(',')) {
    const m = /^\s*([\w.]+)(?:\s+as\s+(\w+))?\s*$/.exec(part);
    if (!m) continue;
    if (from) add(m[2] ?? m[1], { kind: 'import', path: { module: from[1], name: m[1] } });
    else add(m[2] ?? m[1].split('.')[0], { kind: 'module', path: m[2] ? m[1] : m[1].split('.')[0] });
  }
}

function loopNames(node, source, add) {
  if (node.name === 'LambdaExpression') {
    for (const p of paramList(node.getChild('ParamList'), source)) add(paramName(p), { kind: 'unknown', scope: node });
    return;
  }
  const scope = node.name === 'ForStatement' ? {} : { scope: node };
  let targets = null;
  for (let c = node.firstChild; c; c = c.nextSibling) {
    if (c.name === 'for') targets = [];
    else if (c.name === 'in' && targets) {
      const names = targets.flatMap(targetNames);
      for (const n of names) add(slice(n, source), { ...scope, ...(names.length === 1 ? { kind: 'each', node: c.nextSibling } : { kind: 'unknown' }) });
      targets = null;
    } else targets?.push(c);
  }
}

/** Параметри def, як вони написані: ['a', 'b=2', '*args']. */
function paramList(node, source) {
  if (!node) return [];
  const out = [''];
  for (let c = node.firstChild; c; c = c.nextSibling) {
    if (c.name === '(' || c.name === ')' || c.name === 'Comment') continue;
    if (c.name === ',') out.push('');
    else out[out.length - 1] += slice(c, source);
  }
  return out.map((p) => p.replace(/\s+/g, ' ').trim()).filter((p) => p && p !== '/');
}

/* ---------- Аргумент під курсором ---------- */

function enclosingCall(tree, pos) {
  for (let n = tree.resolveInner(pos, -1); n; n = n.parent) {
    if (n.name === 'Comment') return null;
    if (n.name !== 'ArgList' || n.parent.name !== 'CallExpression') continue;
    const closed = n.lastChild?.name === ')';
    if (pos > n.from && (!closed || pos < n.to)) return { node: n.parent, args: n };
  }
  return null;
}

/** { index, keyword, count, named }: номер аргументу, його ім'я, скільки їх, чи був перед ним іменований. */
function argumentAt(args, source, pos) {
  let index = 0;
  let keyword = null;
  let named = false;
  for (let c = args.firstChild; c; c = c.nextSibling) {
    if (c.name === ',') {
      if (c.to > pos) break;
      index += 1;
      named ||= keyword !== null;
      keyword = null;
    } else if (c.name === 'AssignOp' && c.prevSibling?.name === 'VariableName') {
      keyword = slice(c.prevSibling, source);
    }
  }
  return { index, keyword, named };
}

/** Номер параметра; -1, якщо підсвітити нема чого; null, якщо для аргументу немає місця. */
export function activeParam(params, { index, keyword, named }) {
  const rest = params.findIndex((p) => p.startsWith('**'));
  if (keyword) {
    const own = params.findIndex((p) => paramName(p) === keyword);
    return own >= 0 ? own : rest >= 0 ? rest : null;
  }
  if (named) return -1;
  let left = index;
  for (const [i, p] of params.entries()) {
    if (p === '*' || p.startsWith('**')) break;
    if (p.startsWith('*') || left === 0) return i;
    left -= 1;
  }
  return index === 0 ? -1 : null;
}

export const paramName = (param) => param.replace(/^\*+|[=:].*$/gs, '');
