"""DataFrame: план, а не дані. Рядки рахуються лише тоді, коли їх просять: show, count, collect."""

import itertools
import unicodedata

from ..errors import AnalysisException, PySparkAttributeError, PySparkTypeError, PySparkValueError, unsupported
from ._known import DATAFRAME, GROUPED
from .catalog import nth
from .column import Column, bare, lit, named, to_col
from .engine import C, Attr, Scope, aggregate, compile, convert, find, project, resolve, sort_by, sort_keys, sql_type, totals_in
from .expr import DOUBLE, LONG, STR, Node, common, is_number, key_of, pretty, text_of
from .types import (
    ArrayType, BooleanType, DecimalType, DoubleType, FloatType, MapType, Row, StringType, StructField,
    StructType, TimestampType,
)

uids = itertools.count(1)
JOINS = {
    "inner": "inner", "cross": "cross", "outer": "outer", "full": "outer", "fullouter": "outer", "left": "left", "leftouter": "left", "right": "right", "rightouter": "right",
    "semi": "semi", "leftsemi": "semi", "anti": "anti", "leftanti": "anti",
}
JOIN_NAMES = ("inner", "outer", "full", "fullouter", "full_outer", "leftouter", "left", "left_outer", "rightouter", "right", "right_outer", "leftsemi", "left_semi", "semi", "leftanti", "left_anti", "anti", "cross")


def flat(cols):
    return list(cols[0]) if len(cols) == 1 and isinstance(cols[0], (list, tuple)) else list(cols)


def attr_col(attr, origin):
    return Column(Node("attr", (), (attr.id, origin)))


class DataFrame:
    def __init__(self, session, attrs, run, base=None, line=()):
        self._session, self._attrs, self._run, self._base = session, attrs, run, base
        self._uid = next(uids)
        self._group = None  # (таблиця, ключі, підсумки, набори): звідки взялась згрупована
        self._line = frozenset(line) | {self._uid}  # від яких таблиць пішла ця: потрібно для df.колонка після join
        self._cache = None

    def _rows(self):
        if self._cache is None:
            self._cache = self._run()
        return self._cache

    def _child(self, attrs, step, base=None):
        return DataFrame(self._session, attrs, lambda: step(self._rows()), base, self._line)

    # ---- назви й типи ----

    @property
    def columns(self):
        return [a.name for a in self._attrs]

    @property
    def schema(self):
        return StructType([StructField(a.name, a.type, a.nullable) for a in self._attrs])

    @property
    def dtypes(self):
        return [(a.name, a.type.simpleString()) for a in self._attrs]

    @property
    def sparkSession(self):
        return self._session

    @property
    def na(self):
        return DataFrameNaFunctions(self)

    @property
    def stat(self):
        return DataFrameStatFunctions(self)

    @property
    def write(self):
        from .readwriter import DataFrameWriter

        return DataFrameWriter(self)

    def printSchema(self, level=None):
        lines = ["root"]

        def branch(name, kind, note, depth):
            lines.append(f"{' |   ' * depth} |-- {name}: {kind.typeName() if not isinstance(kind, DecimalType) else kind.simpleString()} ({note})")
            inside(kind, depth + 1)

        def inside(kind, depth):
            if level is not None and depth >= level:
                return
            if isinstance(kind, StructType):
                for f in kind:
                    branch(f.name, f.dataType, f"nullable = {str(f.nullable).lower()}", depth)
            elif isinstance(kind, ArrayType):
                branch("element", kind.elementType, f"containsNull = {str(kind.containsNull).lower()}", depth)
            elif isinstance(kind, MapType):
                branch("key", kind.keyType, "", depth)
                lines[-1 - 0] = lines[-1].replace(" ()", "") if lines[-1].endswith(" ()") else lines[-1]
                branch("value", kind.valueType, f"valueContainsNull = {str(kind.valueContainsNull).lower()}", depth)

        inside(self.schema, 0)
        print("\n".join(lines) + "\n")

    def __repr__(self):
        return f"DataFrame[{', '.join(f'{n}: {t}' for n, t in self.dtypes)}]"

    def _find(self, name, every=False):
        """Колонка за назвою для методів, що перевіряють назву одразу; підказка в порядку таблиці."""
        try:
            return resolve(named(name)._e, self._attrs)
        except AnalysisException as e:
            if "UNRESOLVED_COLUMN" not in str(e):
                raise
            shown = ".".join(f"`{p}`" for p in name.split("."))
            hint = ", ".join(f"`{c}`" for c in self.columns[:None if every else 5])
            raise AnalysisException(
                f"[UNRESOLVED_COLUMN.WITH_SUGGESTION] A column, variable, or function parameter with name {shown} cannot be resolved. Did you mean one of the following? [{hint}]. SQLSTATE: 42703"
            ) from None

    def __getitem__(self, item):
        if isinstance(item, str):
            if item == "*":
                return named(item)
            n = self._find(item)
            return Column(Node("attr", (), (n.info, self._uid))) if n.op == "attr" else Column(n)
        if isinstance(item, Column):
            return self.filter(item)
        if isinstance(item, (list, tuple)):
            return self.select(*item)
        if isinstance(item, int) and not isinstance(item, bool):
            if not -len(self._attrs) <= item < len(self._attrs):
                raise IndexError("list index out of range")
            return attr_col(self._attrs[item], self._uid)
        raise PySparkTypeError(f"[NOT_COLUMN_OR_FLOAT_OR_INT_OR_LIST_OR_STR] Argument `item` should be a Column, float, int, list or str, got {type(item).__name__}.")

    def __getattr__(self, name):
        if name.startswith("_"):
            raise AttributeError(name)
        if name in self.columns:
            return self[name]
        if name in DATAFRAME:
            raise unsupported(f"DataFrame.{name}")
        raise PySparkAttributeError(f"[ATTRIBUTE_NOT_SUPPORTED] Attribute `{name}` is not supported.")

    def __dir__(self):
        return sorted({*object.__dir__(self), *self.columns})

    # ---- вибір і нові колонки ----

    def _items(self, cols):
        """Колонки select -> [(назва, вираз)], зірочка розгорнута."""
        items = []
        for c in cols:
            c = to_col(c)
            e = bare(c._e)
            if e.op == "star":
                chosen = [a for a in self._attrs if e.info is None or e.info.lower() in (q.lower() for q in a.quals)]
                box = next((a for a in self._attrs if e.info and a.name.lower() == e.info.lower() and isinstance(a.type, StructType)), None)
                if not chosen and box:
                    items += [(f.name, Node("field", (Node("attr", (), box.id),), f.name)) for f in box.type]
                    continue
                if not chosen:
                    raise AnalysisException(f"[CANNOT_RESOLVE_STAR_EXPAND] Cannot resolve `{e.info}`.* given input columns {', '.join(f'`{n}`' for n in self.columns)}. Please check that the specified table or struct exists and is accessible in the input columns. SQLSTATE: 42704")
                items += [(a.name, Node("attr", (), a.id)) for a in chosen]
            else:
                n = resolve(e, self._attrs)
                items.append((pretty(n) if c._as is None and e.info == "getitem" else c._out, n))
        return items

    def _project(self, items):
        attrs, step = project(Scope(self._attrs), items)
        return self._child(attrs, step, (self, items, attrs))

    def select(self, *cols):
        items = self._items(flat(cols))
        if any(True for _, n in items for _ in totals_in(n)):
            return self._child(*aggregate(self._attrs, [], items))
        return self._project(items)

    def selectExpr(self, *expr):
        from .functions import expr as parse

        return self.select(*[parse(e) if e.strip() != "*" else "*" for e in flat(expr)])

    def withColumns(self, *colsMap):
        fresh = dict(colsMap[0])
        for c in fresh.values():
            if not isinstance(c, Column):
                raise PySparkTypeError(f"[NOT_COLUMN] Argument `col` should be a Column, got {type(c).__name__}.")
        new, items = {k.lower(): (k, resolve(bare(c._e), self._attrs)) for k, c in fresh.items()}, []
        for a in self._attrs:
            items.append(new.pop(a.name.lower()) if a.name.lower() in new else (a.name, Node("attr", (), a.id)))
        items += new.values()
        if any(True for _, n in items for _ in totals_in(n)):
            return self._child(*aggregate(self._attrs, [], items))
        return self._project([(k, Node("alias", (n,), k) if k.lower() in {f.lower() for f in fresh} and n.op == "attr" else n) for k, n in items])

    def withColumn(self, colName, col):
        if not isinstance(col, Column):
            raise PySparkTypeError(f"[NOT_COLUMN] Argument `col` should be a Column, got {type(col).__name__}.")
        return self.withColumns({colName: col})

    def withColumnsRenamed(self, colsMap):
        new = {k.lower(): v for k, v in colsMap.items()}
        return self._project([(new[a.name.lower()], Node("alias", (Node("attr", (), a.id),), new[a.name.lower()])) if a.name.lower() in new else (a.name, Node("attr", (), a.id)) for a in self._attrs])

    def withColumnRenamed(self, existing, new):
        return self.withColumnsRenamed({existing: new})

    def toDF(self, *cols):
        if len(cols) != len(self._attrs):
            raise AnalysisException(f"[ASSIGNMENT_ARITY_MISMATCH] The number of columns or variables assigned or aliased: {len(self._attrs)} does not match the number of source expressions: {len(cols)}. SQLSTATE: 42802")
        return self._project([(name, Node("alias", (Node("attr", (), a.id),), name)) for name, a in zip(cols, self._attrs)])

    def drop(self, *cols):
        gone = set()
        for c in cols:
            if not isinstance(c, (str, Column)):
                raise PySparkTypeError(f"[NOT_COLUMN_OR_STR] Argument `col` should be a Column or str, got {type(c).__name__}.")
            if isinstance(c, str):
                gone |= {a.id for a in self._attrs if a.name.lower() == c.lower()}
            else:
                try:
                    gone.add(resolve(c._e, self._attrs).info)
                except AnalysisException:
                    pass
        return self._project([(a.name, Node("attr", (), a.id)) for a in self._attrs if a.id not in gone])

    def alias(self, alias):
        return self._child([a.copy(quals=(alias,)) for a in self._attrs], lambda rows: rows)

    def transform(self, func, *args, **kwargs):
        return func(self, *args, **kwargs)

    def _wide(self):
        """Таблиця до select, де ще є колонки, яких select не лишив: Spark шукає їх і там."""
        parent, items, attrs = self._base
        kept = {a.id for a in parent._attrs}
        wide = parent._project([(a.name, Node("attr", (), a.id)) for a in parent._attrs] + [i for i, a in zip(items, attrs) if a.id not in kept])
        ids = [a.id for a in parent._attrs] + [a.id for a in attrs if a.id not in kept]
        wide._attrs = [a.copy(id=i) for a, i in zip(wide._attrs, ids)]
        wide._line |= self._line
        return wide

    def _regroup(self, nodes):
        """Вирази, яких у згрупованій таблиці немає (sum("amount"), upper("city")), рахує разом із групами."""
        df, keys, items, sets = self._group
        ready = {name.lower(): n for name, n in items}

        def known(n):
            if n.op == "col" and len(n.info) == 1 and n.info[0].lower() in ready:
                return ready[n.info[0].lower()]
            return n._replace(args=tuple(a if n.op == "agg" else known(a) for a in n.args)) if n.args else n

        more = [resolve(known(n), df._attrs) for n in nodes]
        wide = df._child(*aggregate(df._attrs, keys, [*items, *((f"__{i}", n.args[0] if n.op == "sort" else n) for i, n in enumerate(more))], sets))
        size = len(items)
        return wide, [n._replace(args=(Node("attr", (), a.id),)) if n.op == "sort" else Node("attr", (), a.id) for n, a in zip(more, wide._attrs[size:])], size

    def _reach(self, nodes, act):
        """Виконує act, а колонку, якої вже немає, дістає з попередньої таблиці."""
        if self._group:
            try:
                return act(self, [resolve(n, self._attrs) for n in nodes])
            except AnalysisException as problem:
                try:
                    wide, ready, size = self._regroup(nodes)
                    done = act(wide, ready)
                except AnalysisException:
                    raise problem from None
                return done._child(self._attrs, lambda rows: [r[:size] for r in rows])
        try:
            return act(self, [resolve(n, self._attrs) for n in nodes])
        except AnalysisException as problem:
            if self._base is None or "UNRESOLVED_COLUMN" not in str(problem) and "MISSING_ATTRIBUTES" not in str(problem):
                raise
            wide = self._wide()
            own = {a.name.lower(): a.id for a in self._attrs}
            try:
                near = [self._prefer(n, own) for n in nodes]
                done = act(wide, [resolve(n, wide._attrs) for n in near])
            except AnalysisException:
                raise problem from None
            return done._project([(a.name, Node("attr", (), a.id)) for a in self._attrs])

    def _prefer(self, n, own):
        """Назва з самої таблиці важливіша за однойменну з попередньої."""
        if n.op == "col" and len(n.info) == 1 and n.info[0].lower() in own:
            return Node("attr", (), (own[n.info[0].lower()], self._uid))
        return n._replace(args=tuple(self._prefer(a, own) for a in n.args)) if n.args else n

    # ---- відбір і порядок ----

    def filter(self, condition):
        from .functions import expr

        if isinstance(condition, str):
            condition = expr(condition)
        elif not isinstance(condition, Column):
            raise PySparkTypeError(f"[NOT_COLUMN_OR_STR] Argument `condition` should be a Column or str, got {type(condition).__name__}.")
        shown = pretty(bare(condition._e))

        def act(df, nodes):
            n = bare(nodes[0])
            wrong = list(totals_in(n))
            if wrong:
                raise AnalysisException(
                    f'[INVALID_WHERE_CONDITION] The WHERE condition "{shown}" contains invalid expressions: {", ".join(map(pretty, wrong))}.\n'
                    "Rewrite the query to avoid window functions, aggregate functions, and generator functions in the WHERE clause. SQLSTATE: 42903;"
                )
            if any(True for _ in find(n, "win")):
                raise AnalysisException("It is not allowed to use window functions inside WHERE clause.")
            c = compile(n, Scope(df._attrs))
            if not isinstance(c.type, BooleanType) and c.type.simpleString() != "void":
                raise AnalysisException(f'[DATATYPE_MISMATCH.FILTER_NOT_BOOLEAN] Cannot resolve "{shown}" due to data type mismatch: Filter expression "{shown}" of type {sql_type(c.type)} is not a boolean. SQLSTATE: 42K09;')
            f = c.f
            return df._child(df._attrs, lambda rows: [r for r in rows if f(r)])

        return self._reach([condition._e], act)

    where = filter

    def orderBy(self, *cols, **kwargs):
        cols = flat(cols)
        if not cols:
            raise PySparkValueError("[CANNOT_BE_EMPTY] At least one column must be specified.")
        up = kwargs.get("ascending", True)
        ups = up if isinstance(up, (list, tuple)) else [up] * len(cols)
        nodes = []
        for c, asc in zip(cols, ups):
            c = attr_col(self._attrs[abs(c) - 1], self._uid) if isinstance(c, int) else to_col(c)
            nodes.append((c if c._e.op == "sort" else c.asc() if asc else c.desc())._e if asc or c._e.op != "sort" else Column(c._e.args[0]).desc()._e)

        def act(df, nodes):
            wrong = [t for n in nodes for t in totals_in(n)]
            if wrong:
                raise AnalysisException("[MISSING_GROUP_BY] The query does not include a GROUP BY clause. Add GROUP BY or turn it into the window functions using OVER clauses. SQLSTATE: 42803;")
            if any(True for n in nodes for _ in find(n, "win")):
                size = len(df._attrs)
                wide = df._project([(a.name, Node("attr", (), a.id)) for a in df._attrs] + [(f"_{i}", n.args[0]) for i, n in enumerate(nodes)])
                keys = [(lambda r, i=size + i: r[i], *n.info) for i, n in enumerate(nodes)]
                return wide._child(df._attrs, lambda rows: [r[:size] for r in sort_by(list(rows), keys)])
            keys = sort_keys(nodes, Scope(df._attrs))
            return df._child(df._attrs, lambda rows: sort_by(list(rows), keys))

        return self._reach(nodes, act)

    sort = orderBy
    sortWithinPartitions = orderBy

    def limit(self, num):
        if not isinstance(num, int) or isinstance(num, bool):
            raise PySparkTypeError(f"[NOT_INT] Argument `num` should be an int, got {type(num).__name__}.")
        if num < 0:
            raise AnalysisException(f'[INVALID_LIMIT_LIKE_EXPRESSION.IS_NEGATIVE] The limit like expression "{num}" is invalid. The limit expression must be equal to or greater than 0, but got {num}. SQLSTATE: 42K0E;')
        return self._child(self._attrs, lambda rows: rows[:num])

    def offset(self, num):
        return self._child(self._attrs, lambda rows: rows[num:])

    def distinct(self):
        return self.dropDuplicates()

    def dropDuplicates(self, subset=None):
        if subset is not None and not isinstance(subset, (list, tuple)):
            raise PySparkTypeError(f"[NOT_LIST_OR_TUPLE] Argument `subset` should be a list or tuple, got {type(subset).__name__}.")
        spots = range(len(self._attrs)) if subset is None else [self._spot(name) for name in subset]

        def step(rows):
            seen = {}
            for r in rows:
                seen.setdefault(tuple(key_of(r[i]) for i in spots), r)
            return list(seen.values())

        return self._child(self._attrs, step)

    drop_duplicates = dropDuplicates

    def _spot(self, name, among=None):
        names = [c.lower() for c in self.columns]
        if name.lower() not in names:
            raise AnalysisException(f'Cannot resolve column name "{name}" among ({", ".join(self.columns)}).')
        return names.index(name.lower())

    # ---- пропуски ----

    def dropna(self, how="any", thresh=None, subset=None):
        if how not in ("any", "all"):
            raise PySparkValueError(f"[VALUE_NOT_ANY_OR_ALL] Value for `how` must be 'any' or 'all', got '{how}'.")
        names = self.columns if subset is None else [subset] if isinstance(subset, str) else list(subset)
        scope = Scope(self._attrs)
        fs = [compile(self._find(n), scope).f for n in names]
        need = thresh if thresh is not None else len(fs) if how == "any" else 1
        return self._child(self._attrs, lambda rows: [r for r in rows if sum((v := f(r)) is not None and v == v for f in fs) >= need])

    def fillna(self, value, subset=None):
        if not isinstance(value, (int, float, str, bool, dict)):
            raise PySparkTypeError(f"[NOT_BOOL_OR_DICT_OR_FLOAT_OR_INT_OR_STR] Argument `value` should be a bool, dict, float, int or str, got {type(value).__name__}.")
        if isinstance(value, dict):
            fill = {self._find(k, True).info: v for k, v in value.items()}
        else:
            chosen = None if subset is None else {self._find(n, True).info for n in ([subset] if isinstance(subset, str) else subset)}
            fits = BooleanType if isinstance(value, bool) else StringType if isinstance(value, str) else None
            fill = {a.id: value for a in self._attrs if (chosen is None or a.id in chosen) and (is_number(a.type) if fits is None else isinstance(a.type, fits))}
        attrs, fixes = [], []
        for i, a in enumerate(self._attrs):
            if a.id not in fill:
                attrs.append(a)
                continue
            c = lit(fill[a.id])._e
            fixes.append((i, convert(C(lambda row, v=c.info[0]: v, c.info[1], False), a.type, c).f(None)))
            attrs.append(a.fresh(nullable=not isinstance(value, dict) and not isinstance(a.type, (DoubleType, FloatType, StringType, BooleanType)) and a.nullable))

        def step(rows):
            out = []
            for r in rows:
                r = list(r)
                for i, v in fixes:
                    if r[i] is None or r[i] != r[i]:
                        r[i] = v
                out.append(tuple(r))
            return out

        return self._child(attrs, step)

    def replace(self, to_replace, value=None, subset=None):
        if isinstance(to_replace, dict):
            pairs = dict(to_replace)
        else:
            old = to_replace if isinstance(to_replace, (list, tuple)) else [to_replace]
            pairs = dict(zip(old, value if isinstance(value, (list, tuple)) else [value] * len(old)))
        text = isinstance(next(iter(pairs), None), str)
        spots = {i for i, a in enumerate(self._attrs) if (subset is None or a.name in ([subset] if isinstance(subset, str) else subset)) and (isinstance(a.type, StringType) if text else is_number(a.type))}
        casts = {i: (lambda v, t=self._attrs[i].type: v if v is None or isinstance(v, str) else type_of(t)(v)) for i in spots}
        return self._child(self._attrs, lambda rows: [tuple(casts[i](pairs[v]) if i in spots and v in pairs else v for i, v in enumerate(r)) for r in rows])

    # ---- групи ----

    def _keys(self, cols):
        cols = [attr_col(self._attrs[c - 1], self._uid) if isinstance(c, int) else to_col(c) for c in flat(cols)]
        return [(c._out, resolve(bare(c._e), self._attrs)) for c in cols]

    def groupBy(self, *cols):
        return GroupedData(self, self._keys(cols))

    groupby = groupBy

    def rollup(self, *cols):
        size = len(flat(cols))
        return GroupedData(self, self._keys(cols), [range(n) for n in range(size, -1, -1)], "Rollup")

    def cube(self, *cols):
        size = len(flat(cols))
        return GroupedData(self, self._keys(cols), [s for n in range(size, -1, -1) for s in itertools.combinations(range(size), n)], "Cube")

    def agg(self, *exprs):
        return self.groupBy().agg(*exprs)

    # ---- з'єднання ----

    def join(self, other, on=None, how=None):
        if not isinstance(other, DataFrame):
            raise PySparkTypeError(f"[NOT_DATAFRAME] Argument `other` should be a DataFrame, got {type(other).__name__}.")
        kind = JOINS.get((how or "inner").lower().replace("_", ""))
        if kind is None:
            raise AnalysisException(f"[UNSUPPORTED_JOIN_TYPE] Unsupported join type '{how}'. Supported join types include: {', '.join(repr(n) for n in JOIN_NAMES)}. SQLSTATE: 0A000")
        if isinstance(on, (str, Column)):
            on = [on]
        left, own = self._attrs, {a.id for a in self._attrs}
        clash = frozenset()
        if any(a.id in own for a in other._attrs):
            # Та сама таблиця з обох боків: праві колонки отримують нові номери й пам'ятають старі.
            only = other._line - self._line
            clash = other._line & self._line
            right = [a.copy(id=None, also=a.also | {(o, a.id) for o in only}) for a in other._attrs]
        else:
            right = other._attrs
        if on and isinstance(on[0], str):
            return self._join_using(other, left, right, list(on), kind)
        cond = None
        for c in on or []:
            if not isinstance(c, Column):
                raise PySparkTypeError(f"[NOT_COLUMN_OR_STR] Argument `on` should be a Column or str, got {type(c).__name__}.")
            cond = c if cond is None else cond & c
        both = [*left, *right]
        node = None if cond is None else resolve(_sides(bare(cond._e), left, right) if clash else bare(cond._e), both, clash)
        rows = self._matched(other, left, right, node, kind)
        if kind in ("semi", "anti"):
            return self._joined(other, left, rows)
        return self._joined(other, [a.copy(nullable=a.nullable or kind in ("right", "outer")) for a in left] + [a.copy(nullable=a.nullable or kind in ("left", "outer")) for a in right], rows)

    def crossJoin(self, other):
        return self.join(other, None, "cross")

    def _joined(self, other, attrs, run):
        return DataFrame(self._session, attrs, run, None, self._line | other._line)

    def _join_using(self, other, left, right, names, kind):
        def key(name, attrs, side, frame):
            try:
                return resolve(named(name)._e, attrs)
            except AnalysisException as e:
                if "AMBIGUOUS" in str(e):
                    raise
                raise AnalysisException(f"[UNRESOLVED_USING_COLUMN_FOR_JOIN] USING column `{name}` cannot be resolved on the {side} side of the join. The {side}-side columns: [{', '.join(f'`{c}`' for c in sorted(frame.columns))}]. SQLSTATE: 42703;") from None

        pairs = [(key(n, left, "left", self), key(n, right, "right", other)) for n in names]
        node = None
        for a, b in pairs:
            same = Node("fn", (a, b), "=")
            node = same if node is None else Node("fn", (node, same), "and")
        rows = self._matched(other, left, right, node, kind)
        if kind in ("semi", "anti"):
            spots = [next(i for i, x in enumerate(left) if x.id == a.info) for a, _ in pairs]
            order = spots + [i for i in range(len(left)) if i not in spots]
            return self._joined(other, [left[i] for i in order], lambda: [tuple(r[i] for i in order) for r in rows()])
        l_at, r_at = [next(i for i, x in enumerate(left) if x.id == a.info) for a, _ in pairs], [next(i for i, x in enumerate(right) if x.id == b.info) for _, b in pairs]
        size = len(left)
        keys = [right[j].copy(name=left[i].name) if kind == "right" else left[i].copy() if kind != "outer" else left[i].fresh() for i, j in zip(l_at, r_at)]
        l_rest, r_rest = [i for i in range(size) if i not in l_at], [j for j in range(len(right)) if j not in r_at]
        attrs = keys + [left[i].copy(nullable=left[i].nullable or kind in ("right", "outer")) for i in l_rest] + [right[j].copy(nullable=right[j].nullable or kind in ("left", "outer")) for j in r_rest]

        def run():
            out = []
            for r in rows():
                head = [r[size + j] if kind == "right" or kind == "outer" and r[i] is None else r[i] for i, j in zip(l_at, r_at)]
                out.append((*head, *(r[i] for i in l_rest), *(r[size + j] for j in r_rest)))
            return out

        return self._joined(other, attrs, run)

    def _matched(self, other, left, right, node, kind):
        """Рядки з'єднання. Рівності a = b шукаються за ключем, решта умови перевіряється на парі."""
        lefts, rights = {a.id for a in left}, {a.id for a in right}
        l_scope, r_scope, scope = Scope(left), Scope(right), Scope([*left, *right])
        if node is not None:
            whole = compile(node, scope)
            if not isinstance(whole.type, BooleanType):
                raise AnalysisException(f'[JOIN_CONDITION_IS_NOT_BOOLEAN_TYPE] The join condition "{pretty(node)}" has the invalid type {sql_type(whole.type)}, expected "BOOLEAN". SQLSTATE: 42K0E;')
        l_keys, r_keys, more, queue = [], [], [], [node] if node is not None else []
        while queue:
            n = queue.pop()
            if n.op == "fn" and n.info == "and":
                queue += n.args
                continue
            sides = [{x.info for x in find(a, "attr")} for a in n.args] if n.op == "fn" and n.info == "=" else []
            if sides and all(sides) and (sides[0] <= lefts and sides[1] <= rights or sides[0] <= rights and sides[1] <= lefts):
                a, b = n.args if sides[0] <= lefts else n.args[::-1]
                a, b = compile(a, l_scope), compile(b, r_scope)
                from .expr import comparable

                to = comparable(a.type, b.type)
                l_keys.append(convert(a, to, n).f)
                r_keys.append(convert(b, to, n).f)
            else:
                more.append(compile(n, scope).f)

        def run():
            ours, theirs, boxes = self._rows(), other._rows(), {}
            for j, r in enumerate(theirs):
                key = tuple(key_of(f(r)) for f in r_keys)
                if None not in key:
                    boxes.setdefault(key, []).append(j)
            out, seen, empty_left, empty_right = [], set(), (None,) * len(left), (None,) * len(right)
            pairs = []
            for i, l_row in enumerate(ours):
                key = tuple(key_of(f(l_row)) for f in l_keys)
                hits = [j for j in boxes.get(key, ()) if all(f((*l_row, *theirs[j])) for f in more)] if None not in key else []
                if kind in ("semi", "anti"):
                    if bool(hits) == (kind == "semi"):
                        out.append(l_row)
                    continue
                pairs += [(i, j) for j in hits]
                seen.update(hits)
                if not hits and kind in ("left", "outer"):
                    pairs.append((i, None))
            if kind in ("semi", "anti"):
                return out
            if kind == "right":
                found = {}
                for i, j in pairs:
                    found.setdefault(j, []).append(i)
                pairs = [(i, j) for j in range(len(theirs)) for i in found.get(j, [None])]
            elif kind == "outer":
                pairs += [(None, j) for j in range(len(theirs)) if j not in seen]
            return [(*(empty_left if i is None else ours[i]), *(empty_right if j is None else theirs[j])) for i, j in pairs]

        return run

    # ---- колонки в рядки, таблиці одна під одною ----

    def unpivot(self, ids, values, variableColumnName, valueColumnName):
        ids = [i for _, i in self._keys([ids] if isinstance(ids, (str, Column)) else ids or [])]
        chosen = self._keys([values] if isinstance(values, (str, Column)) else values) if values else [(a.name, Node("attr", (), a.id)) for a in self._attrs if a.id not in {i.info for i in ids}]
        scope = Scope(self._attrs)
        keys, cells = [compile(i, scope) for i in ids], [(name, compile(v, scope)) for name, v in chosen]
        kind = common([c.type for _, c in cells], False)
        if kind is None:
            shown = ", ".join(f'{sql_type(t)} ({", ".join(f"`{n}`" for n, c in cells if c.type == t)})' for t in dict.fromkeys(c.type for _, c in cells))
            raise AnalysisException(f"[UNPIVOT_VALUE_DATA_TYPE_MISMATCH] Unpivot value columns must share a least common type, some types do not: [{shown}]. SQLSTATE: 42K09;")
        cells = [(name, convert(c, kind).f) for name, c in cells]
        attrs = [next(a for a in self._attrs if a.id == i.info) for i in ids] + [Attr(variableColumnName, STR, False), Attr(valueColumnName, kind)]
        return self._child(attrs, lambda rows: [(*(k.f(r) for k in keys), name, f(r)) for r in rows for name, f in cells])

    melt = unpivot


    def union(self, other):
        return self._stack(other, range(len(other._attrs)), "UNION")

    unionAll = union

    def unionByName(self, other, allowMissingColumns=False):
        theirs = [c.lower() for c in other.columns]
        missing = [a for a in self._attrs if a.name.lower() not in theirs]
        extra = [a for a in other._attrs if a.name.lower() not in [c.lower() for c in self.columns]]
        if (missing or extra) and not allowMissingColumns:
            if missing:
                raise AnalysisException(f'Cannot resolve column name "{missing[0].name}" among ({", ".join(other.columns)}).')
            raise _column_count(len(self._attrs), len(other._attrs), "UNION")
        left = self
        for a in extra:
            left = left.withColumn(a.name, lit(None).cast(a.type))
        for a in missing:
            other = other.withColumn(a.name, lit(None).cast(a.type))
        names = [c.lower() for c in other.columns]
        return left._stack(other, [names.index(c.lower()) for c in left.columns], "UNION")

    def _stack(self, other, order, word):
        order = list(order)
        if len(order) != len(self._attrs):
            raise _column_count(len(self._attrs), len(order), word)
        attrs, ours, theirs = [], [], []
        for i, (a, j) in enumerate(zip(self._attrs, order)):
            b = other._attrs[j]
            kind = common([a.type, b.type])
            if kind is None:
                raise AnalysisException(f"[INCOMPATIBLE_COLUMN_TYPE] {word} can only be performed on tables with compatible column types. The {['first', 'second', 'third'][min(i, 2)]} column of the second table is {sql_type(b.type)} type which is not compatible with {sql_type(a.type)} at the same column of the first table. SQLSTATE: 42825;")
            attrs.append(a.copy(type=kind, nullable=a.nullable or b.nullable))
            ours.append(convert(C(lambda r, i=i: r[i], a.type, True), kind).f)
            theirs.append(convert(C(lambda r, j=j: r[j], b.type, True), kind).f)
        return DataFrame(self._session, attrs, lambda: [tuple(f(r) for f in ours) for r in self._rows()] + [tuple(f(r) for f in theirs) for r in other._rows()], None, self._line)

    def _sets(self, other, word, pick):
        both = self._stack(other, range(len(other._attrs)), word)

        def run():
            rows = both._rows()
            split = len(self._rows())
            return pick(rows[:split], rows[split:])

        return DataFrame(self._session, both._attrs, run, None, self._line)

    def intersect(self, other):
        def pick(a, b):
            keys = {key_of(r) for r in map(list, b)}
            return list({k: r for r in reversed(a) if (k := key_of(list(r))) in keys}.values())[::-1]

        return self._sets(other, "INTERSECT", pick)

    def subtract(self, other):
        def pick(a, b):
            keys = {key_of(list(r)) for r in b}
            return list({k: r for r in reversed(a) if (k := key_of(list(r))) not in keys}.values())[::-1]

        return self._sets(other, "EXCEPT", pick)

    def _counted(self, other, word, keep):
        def pick(a, b):
            left = {}
            for r in b:
                k = key_of(list(r))
                left[k] = left.get(k, 0) + 1
            out = []
            for r in a:
                k = key_of(list(r))
                hit = left.get(k, 0) > 0
                left[k] = left.get(k, 0) - hit
                if hit == keep:
                    out.append(r)
            return out

        return self._sets(other, word, pick)

    def exceptAll(self, other):
        return self._counted(other, "EXCEPT ALL", False)

    def intersectAll(self, other):
        return self._counted(other, "INTERSECT ALL", True)

    # ---- дії: тут план справді виконується ----

    def count(self):
        return len(self._rows())

    def isEmpty(self):
        return not self._rows()

    def _as_rows(self, rows):
        names = self.columns
        return [Row._of(names, r) for r in rows]

    def collect(self):
        return self._as_rows(self._rows())

    def toLocalIterator(self, prefetchPartitions=False):
        return iter(self.collect())

    def take(self, num):
        return self._as_rows(self._rows()[:num])

    def tail(self, num):
        return self._as_rows(self._rows()[-num:] if num else [])

    def head(self, n=None):
        if n is None:
            return self.first()
        return self.take(n)

    def first(self):
        rows = self.take(1)
        return rows[0] if rows else None

    def show(self, n=20, truncate=True, vertical=False):
        if not isinstance(n, int) or isinstance(n, bool):
            raise PySparkTypeError(f"[NOT_INT] Argument `n` should be an int, got {type(n).__name__}.")
        if not isinstance(vertical, bool):
            raise PySparkTypeError(f"[NOT_BOOL] Argument `vertical` should be a bool, got {type(vertical).__name__}.")
        print(self._table(n, 20 if truncate is True else int(truncate), vertical))

    def _table(self, n, cut, vertical=False):
        rows = self._rows()
        clean = lambda s: s.translate({10: "\\n", 13: "\\r", 9: "\\t", 12: "\\f", 8: "\\b", 11: "\\v", 7: "\\a"})  # noqa: E731

        def cell(v, t):
            s = clean(text_of(v, t))
            return s if cut <= 0 or len(s) <= cut else s[:cut] if cut < 4 else s[:cut - 3] + "..."

        body = [[cell(v, a.type) for v, a in zip(r, self._attrs)] for r in rows[:n]]
        head = [clean(c) for c in self.columns]
        more = f"only showing top {n} row{'' if n == 1 else 's'}" if len(rows) > n else ""
        if vertical:
            if not body:
                return "(0 rows)" if not more else more
            names, values = max(3, *map(wide, head)) if head else 3, max(3, *(wide(c) for r in body for c in r))
            lines = []
            for i, r in enumerate(body):
                lines.append(f"-RECORD {i}".ljust(names + values + 5, "-") if len(f"-RECORD {i}") < names + 2 else f"-RECORD {i}".ljust(names + values + 5, "-"))
                lines += [f" {c}{' ' * (names - wide(c))} | {v}{' ' * (values - wide(v))} " for c, v in zip(head, r)]
            return "\n".join(lines) + "\n" + more
        sizes = [max([3, wide(h), *(wide(r[i]) for r in body)]) for i, h in enumerate(head)]
        if not sizes:
            return "\n".join(["++", "||", "++", *["||"] * len(body), "++"]) + "\n" + more
        edge = "+" + "".join("-" * s + "+" for s in sizes)
        put = lambda r: "|" + "".join((" " * (s - wide(c)) + c if cut > 0 else c + " " * (s - wide(c))) + "|" for c, s in zip(r, sizes))  # noqa: E731
        return "\n".join([edge, put(head), edge, *map(put, body), edge]) + "\n" + more

    def toPandas(self):
        import pandas as pd

        out = {}
        for i, a in enumerate(self._attrs):
            values = [r[i] for r in self._rows()]
            empty = None in values
            if is_number(a.type) and not isinstance(a.type, DecimalType):
                whole = {"byte": "int8", "short": "int16", "integer": "int32", "long": "int64"}.get(a.type.typeName(), "float32" if isinstance(a.type, FloatType) else "float64")
                kind = "float64" if empty and whole.startswith("int") else whole
                out[i] = pd.Series([float("nan") if v is None else v for v in values], dtype=kind)
            elif isinstance(a.type, TimestampType):
                out[i] = pd.Series(pd.to_datetime(pd.Series(values, dtype="object"))).astype("datetime64[ns]")
            elif isinstance(a.type, BooleanType):
                out[i] = pd.Series(values, dtype="object" if empty else "bool")
            else:
                out[i] = pd.Series(values, dtype="str" if isinstance(a.type, StringType) else "object")
        table = pd.DataFrame(out, index=range(len(self._rows())) if not out else None)
        table.columns = self.columns
        return table

    # ---- зведення ----

    def summary(self, *statistics):
        return self._describe(self.columns, statistics or ("count", "mean", "stddev", "min", "25%", "50%", "75%", "max"))

    def describe(self, *cols):
        cols = flat(cols)
        for c in cols:
            self._find(c)
        return self._describe(cols or self.columns, ("count", "mean", "stddev", "min", "max"))

    def _describe(self, names, stats):
        chosen = [a for a in self._attrs if a.name in names and (is_number(a.type) or isinstance(a.type, StringType))]
        chosen.sort(key=lambda a: list(names).index(a.name))

        def run():
            from .catalog import TOTALS

            columns = []
            for a in chosen:
                spot = self._attrs.index(a)
                values = [r[spot] for r in self._rows() if r[spot] is not None]
                numbers = [v for x in values if (v := convert(C(lambda r: r, a.type, True), DOUBLE).f(x)) is not None]
                cells = []
                for s in stats:
                    if s == "count":
                        v, t = len(values), LONG
                    elif s in ("mean", "stddev", "stddev_pop"):
                        v, t = TOTALS[s].f(numbers), DOUBLE
                    elif s in ("min", "max"):
                        v, t = TOTALS[s].f(values), a.type
                    else:
                        v = nth(numbers, float(s.rstrip("%")) / 100)
                        v, t = (int(v) if v is not None and is_number(a.type) and not isinstance(a.type, (DoubleType, FloatType)) else v), DOUBLE
                    cells.append(None if v is None else text_of(v, t))
                columns.append(cells)
            return [(s, *(c[i] for c in columns)) for i, s in enumerate(stats)]

        return DataFrame(self._session, [Attr("summary", STR), *(Attr(a.name, STR) for a in chosen)], run, None, self._line)

    def corr(self, col1, col2, method=None):
        from . import functions as F

        zero = lambda c: F.coalesce(F.col(c).cast("double"), F.lit(0.0))  # noqa: E731  порожнє тут рахується як 0, на відміну від F.corr
        return self.select(F.corr(zero(col1), zero(col2))).first()[0]

    def approxQuantile(self, col, probabilities, relativeError):
        spots = [self._spot(c) for c in ([col] if isinstance(col, str) else col)]
        out = [[float(nth([r[i] for r in self._rows() if r[i] is not None], p)) for p in probabilities] for i in spots]
        return out[0] if isinstance(col, str) else out

    # ---- сесія ----

    def createOrReplaceTempView(self, name):
        self._session._views[name.lower()] = (name, self)

    def createTempView(self, name):
        if name.lower() in self._session._views:
            raise AnalysisException(f"[TEMP_TABLE_OR_VIEW_ALREADY_EXISTS] Cannot create the temporary view `{name}` because it already exists.\nChoose a different name, drop or replace the existing view, or add the IF NOT EXISTS clause to tolerate pre-existing views. SQLSTATE: 42P07")
        self.createOrReplaceTempView(name)

    def cache(self):
        return self

    def persist(self, storageLevel=None):
        return self

    def unpersist(self, blocking=False):
        return self

    def repartition(self, numPartitions, *cols):
        return self

    def coalesce(self, numPartitions):
        return self

    def hint(self, name, *parameters):
        return self


def _sides(n, left, right):
    """df.id == other.id, де обидві таблиці пішли від однієї: ліворуч ліва, праворуч права."""
    if n.op == "fn" and n.info in ("=", "<=>") and all(a.op == "attr" for a in n.args) and n.args[0].info[0] == n.args[1].info[0]:
        old = n.args[0].info[0]
        a, b = next((x for x in left if x.id == old), None), next((x for x in right if any(i == old for _, i in x.also)), None)
        if a and b:
            return Node("fn", (Node("attr", (), a.id), Node("attr", (), b.id)), n.info)
    return n._replace(args=tuple(_sides(x, left, right) for x in n.args)) if n.op == "fn" and n.info == "and" else n


def _column_count(a, b, word):
    return AnalysisException(f"[NUM_COLUMNS_MISMATCH] {word} can only be performed on inputs with the same number of columns, but the first input has {a} columns and the second input has {b} columns. SQLSTATE: 42826;")


def wide(text):
    """Ширина в знаках: ієрогліф займає два місця."""
    return sum(2 if unicodedata.east_asian_width(ch) in "WF" else 1 for ch in text) if not text.isascii() else len(text)


def type_of(t):
    return float if isinstance(t, (DoubleType, FloatType)) else int


class DataFrameNaFunctions:
    def __init__(self, df):
        self._df = df

    def drop(self, how="any", thresh=None, subset=None):
        return self._df.dropna(how, thresh, subset)

    def fill(self, value, subset=None):
        return self._df.fillna(value, subset)

    def replace(self, to_replace, value=None, subset=None):
        return self._df.replace(to_replace, value, subset)


class DataFrameStatFunctions:
    def __init__(self, df):
        self._df = df

    def corr(self, col1, col2, method=None):
        return self._df.corr(col1, col2)

    def approxQuantile(self, col, probabilities, relativeError):
        return self._df.approxQuantile(col, probabilities, relativeError)


class GroupedData:
    """Таблиця, розкладена на групи; чекає, що порахувати в кожній."""

    def __init__(self, df, keys, sets=None, kind="GroupBy", pivot=None):
        self._df, self._keys, self._sets, self._kind, self._pivot = df, keys, sets, kind, pivot

    def __repr__(self):
        fields = [f"{n}: {t}" for n, t in self._df.dtypes]
        rest = f" ... {len(fields) - 2} more field{'s' if len(fields) > 3 else ''}" if len(fields) > 2 else ""
        return f"GroupedData[grouping expressions: [{', '.join(n for n, _ in self._keys)}], value: [{', '.join(fields[:2])}{rest}], type: {self._kind}]"

    def __getattr__(self, name):
        if name in GROUPED:
            raise unsupported(f"GroupedData.{name}")
        raise AttributeError(f"'GroupedData' object has no attribute '{name}'")

    def agg(self, *exprs):
        from .parser import Parser

        if not exprs:
            raise PySparkValueError("[CANNOT_BE_EMPTY] At least one exprs must be specified.")
        if len(exprs) == 1 and isinstance(exprs[0], dict):
            exprs = [Parser(f"{f}({c if c == '*' else f'`{c}`'})").expression() for c, f in exprs[0].items()]
        for c in exprs:
            if not isinstance(c, Column):
                raise PySparkTypeError(f"[NOT_LIST_OF_COLUMN] Argument `exprs` should be a list[Column], got {type(c).__name__}.")
        return self._total([(c._out, bare(c._e)) for c in exprs], [c._as is not None for c in exprs])

    def _total(self, items, titled=()):
        df = self._df
        if self._pivot:
            return self._pivoted(items, titled)
        items = [*self._keys, *((name, resolve(e, df._attrs)) for name, e in items)]
        keys = [k for _, k in self._keys]
        out = df._child(*aggregate(df._attrs, keys, items, self._sets))
        out._group = df, keys, items, self._sets
        return out

    def _pivoted(self, items, titled):
        """Кожне значення колонки pivot стає окремою колонкою: той самий підсумок лише з його рядків."""
        df, (column, values) = self._df, self._pivot
        if any(pretty(t) == "count(1)" for _, e in items for t in totals_in(e)) and titled:
            raise AnalysisException("[INVALID_USAGE_OF_STAR_OR_REGEX] Invalid usage of '*' in Pivot. SQLSTATE: 42000;")
        spot = compile(column, Scope(df._attrs))
        if values is None:
            values = [r[0] for r in sort_by(df._child([Attr("v", spot.type)], lambda rows: [(spot.f(r),) for r in rows]).distinct()._rows(), [(lambda r: r[0], False, True)])]

        def only(n, value):
            if n.op != "agg":
                return n._replace(args=tuple(only(a, value) for a in n.args)) if n.args else n
            test = Node("fn", (column, lit(value)._e), "<=>")
            return n._replace(args=(Node("case", (test, n.args[0])), *n.args[1:]))

        out = list(self._keys)
        for v in values:
            title = "null" if v is None else text_of(v, spot.type)
            for name, e in items:
                e = only(resolve(e, df._attrs), v)
                if any(t.info[0] == "count" for t in totals_in(e)):  # немає жодного рядка: порожньо, а не 0
                    here = Node("agg", (Node("case", (Node("fn", (column, lit(v)._e), "<=>"), lit(1)._e)),), ("count", False, False))
                    e = Node("case", (Node("fn", (here, lit(0)._e), ">"), e))
                out.append((title if len(items) == 1 else f"{title}_{name}", e))
        return df._child(*aggregate(df._attrs, [k for _, k in self._keys], out, self._sets))

    def pivot(self, pivot_col, values=None):
        if self._pivot:
            raise unsupported("Повторний pivot")
        return GroupedData(self._df, self._keys, self._sets, "Pivot", (resolve(bare(to_col(pivot_col)._e), self._df._attrs), values))

    def count(self):
        return self._total([("count", Node("agg", (lit(1)._e,), ("count", False, False)))])

    def _each(self, name, cols):
        df = self._df
        cols = flat(cols)
        for c in cols:
            n = df._find(c)
            kind = compile(n, Scope(df._attrs)).type
            if not is_number(kind):
                raise AnalysisException(f'"{c}" is not a numeric column. Aggregation function can only be applied on a numeric column.')
        if not cols:
            used = {k.info for _, k in self._keys if k.op == "attr"}
            cols = [a.name for a in df._attrs if is_number(a.type) and a.id not in used]
        return self._total([(f"{name}({c})", Node("agg", (named(c)._e,), (name, False, False))) for c in cols])

    def sum(self, *cols):
        return self._each("sum", cols)

    def avg(self, *cols):
        return self._each("avg", cols)

    def mean(self, *cols):
        return self._each("avg", cols)

    def min(self, *cols):
        return self._each("min", cols)

    def max(self, *cols):
        return self._each("max", cols)
