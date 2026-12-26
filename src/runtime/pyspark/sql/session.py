"""SparkSession: створює таблиці, читає файли, виконує SQL і пам'ятає збережене."""

import datetime

from ..errors import (
    AnalysisException, IllegalArgumentException, PySparkTypeError, PySparkValueError, SparkRuntimeException,
    missing_table, unsupported,
)
from ._known import SESSION
from .column import Column, bare
from .dataframe import DataFrame
from .engine import C, Attr, Scope, compile, convert, resolve
from .expr import BOOL, LONG, STR, TIME, Node, caster, common, text_of
from .types import (
    ArrayType, BooleanType, ByteType, DataType, DateType, DecimalType, DoubleType, FloatType, IntegerType, LongType, MapType, NullType, Row, ShortType, StringType, StructField, StructType,
    TimestampType, infer_type, merge_types, parse_schema, parse_type,
)

ACCEPT = {
    ByteType: int, ShortType: int, IntegerType: int, LongType: int, FloatType: float, DoubleType: float, DecimalType: "Decimal", BooleanType: bool, DateType: (datetime.date, datetime.datetime),
    TimestampType: datetime.datetime, ArrayType: (list, tuple), MapType: dict, StructType: (tuple, list, dict),
}


class Table:
    """Збережена таблиця: колонки, рядки й попередні версії, як у Delta."""

    def __init__(self, name, folder):
        self.name, self.folder, self.versions = name, folder, []

    def add(self, fields, rows, operation):
        self.versions.append((fields, rows, operation, datetime.datetime.now().replace(microsecond=0)))

    @property
    def fields(self):
        return self.versions[-1][0]

    @property
    def rows(self):
        return self.versions[-1][1]


class SparkSession:
    _active = None

    class Builder:
        def __getattr__(self, name):
            if name in ("appName", "master", "config", "enableHiveSupport", "remote"):
                return lambda *args, **kwargs: self
            raise AttributeError(name)

        def getOrCreate(self):
            SparkSession._active = SparkSession._active or SparkSession()
            return SparkSession._active

    builder = Builder()
    version = "4.1.1"

    def __init__(self):
        self._views, self._tables, self._texts, self._settings, self._udfs = {}, {}, {}, {"spark.sql.ansi.enabled": "false", "spark.sql.shuffle.partitions": "200"}, {}

    def __getattr__(self, name):
        if name in SESSION:
            raise unsupported(f"spark.{name}")
        raise AttributeError(f"'SparkSession' object has no attribute '{name}'")

    def __repr__(self):
        return f"<pyspark.sql.session.SparkSession object at 0x{id(self):016X}>"

    @classmethod
    def getActiveSession(cls):
        return cls._active

    @property
    def read(self):
        from .readwriter import DataFrameReader

        return DataFrameReader(self)

    @property
    def catalog(self):
        return Catalog(self)

    @property
    def conf(self):
        return RuntimeConfig(self._settings)

    @property
    def udf(self):
        return UDFRegistration(self)

    def newSession(self):
        return self

    def stop(self):
        pass

    # ---- нова таблиця ----

    def _frame(self, attrs, rows):
        return DataFrame(self, attrs, lambda: rows)

    def _single(self):
        return self._frame([], [()])

    def range(self, start, end=None, step=1, numPartitions=None):
        numbers = range(start) if end is None else range(start, end, step)
        return DataFrame(self, [Attr("id", LONG, False)], lambda: [(n,) for n in numbers])

    def createDataFrame(self, data, schema=None, samplingRatio=None, verifySchema=True):
        if isinstance(data, DataFrame):
            raise PySparkTypeError("[INVALID_TYPE] Argument `data` should not be a DataFrame.")
        if hasattr(data, "itertuples"):
            data, schema = _from_pandas(data, schema)
        if isinstance(schema, str):
            text, schema = schema, parse_schema(schema) if parse_type(schema) is None else parse_type(schema)
            if schema is None:
                raise AnalysisException(f"[PARSE_SYNTAX_ERROR] Syntax error at or near '{text}'. SQLSTATE: 42601")
        data = list(data)
        if isinstance(schema, DataType) and not isinstance(schema, StructType):
            schema, data = StructType([StructField("value", schema)]), [(v,) for v in data]
        if not isinstance(schema, StructType):
            names = None if schema is None else list(schema)
            schema = _infer(data, names)
            for i, name in enumerate(names or []):
                schema.fields[i].name = name
            verifySchema = False
        rows = [_row(r, schema, verifySchema) for r in data]
        return self._frame([Attr(f.name, f.dataType, f.nullable) for f in schema], rows)

    # ---- таблиці ----

    def table(self, tableName):
        return self._table(tableName)

    def sql(self, sqlQuery, args=None, **kwargs):
        from .parser import Tables, parse_statement

        tables = {f"_pyspark_{k}": v for k, v in kwargs.items() if isinstance(v, DataFrame)}
        if kwargs:  # spark.sql("... FROM {t} WHERE city = {name}", t=df, name="Lviv")
            quoted = {k: "'" + v.replace("\\", "\\\\").replace("'", "\\'") + "'" for k, v in kwargs.items() if isinstance(v, str)}
            sqlQuery = sqlQuery.format(**{**kwargs, **quoted, **{k[9:]: k for k in tables}})
        out = parse_statement(sqlQuery, self._udfs, args)(Tables(self, tables))
        return out if isinstance(out, DataFrame) else self._frame([], [])

    @staticmethod
    def _key(name):
        """Таблицю звуть однаково: t, dbo.t і Tables/t."""
        text = str(name).replace("`", "").replace("\\", "/").rstrip("/")
        return text.split("/")[-1].split(".")[-1].lower()

    @staticmethod
    def _path(path):
        return str(path).replace("\\", "/").rstrip("/").lower()

    def _saved(self, name):
        if self._key(name) not in self._tables:
            raise missing_table(str(name).replace("`", ""))
        return self._tables[self._key(name)]

    def _view_of(self, table, version=None):
        if version is not None and not 0 <= version < len(table.versions):
            raise AnalysisException(f"[DELTA_VERSION_NOT_FOUND] Cannot time travel Delta table to version {version}. Available versions: [0, {len(table.versions) - 1}].")
        fields, rows, *_ = table.versions[-1 if version is None else version]
        return self._frame([Attr(n, k, True, quals=(table.name.split(".")[-1],)) for n, k in fields], rows)

    def _table(self, name, version=None):
        plain = str(name).replace("`", "")
        if "." not in plain and plain.lower() in self._views and version is None:
            title, df = self._views[plain.lower()]
            return df.alias(title)
        return self._view_of(self._saved(name), version)

    def _load(self, path, version=None):
        key = self._key(path) if self._path(path).split("/")[-2:-1] in (["tables"], ["dbo"]) else self._path(path)
        if key not in self._tables:
            raise AnalysisException(f"[PATH_NOT_FOUND] Path does not exist: {path}. SQLSTATE: 42K03")
        return DataFrame._child(df := self._view_of(self._tables[key], version), [a.copy(quals=()) for a in df._attrs], lambda rows: rows)

    def _read_text(self, path, encoding):
        from .readwriter import find_file

        if self._path(path) in self._texts:
            return self._texts[self._path(path)]
        found = find_file(path)
        if found is None:
            raise AnalysisException(f"[PATH_NOT_FOUND] Path does not exist: {path}. SQLSTATE: 42K03")
        with open(found, encoding="utf-8-sig" if encoding.lower().replace("-", "") == "utf8" else encoding, newline="") as f:
            return f.read()

    def _store(self, name, df, mode, merge=False, replace=False, folder=False):
        in_tables = not folder or self._path(name).split("/")[-2:-1] in (["tables"], ["dbo"])
        key = self._key(name) if in_tables else self._path(name)
        old = self._tables.get(key)
        names = [a.name.lower() for a in df._attrs]
        for n in names:
            if names.count(n) > 1:
                raise AnalysisException(f"[COLUMN_ALREADY_EXISTS] The column `{n}` already exists. Choose another name or rename the existing column. SQLSTATE: 42711")
        for a in df._attrs:
            if set(a.name) & set(" ,;{}()\n\t="):
                raise AnalysisException(f'[DELTA_INVALID_CHARACTERS_IN_COLUMN_NAMES] Found invalid character(s) among \' ,;{{}}()\\n\\t=\' in the column names of your schema. Invalid column names: {a.name}. Please use other characters and try again.')
        for a in df._attrs:
            if isinstance(a.type, NullType):
                raise AnalysisException(f"[DELTA_NULL_SCHEMA_IN_STREAMING_WRITE] Delta doesn't accept NullTypes in the schema for column {a.name}")
        fields, rows = [(a.name, a.type) for a in df._attrs], list(df._rows())
        if old is None:
            old = self._tables[key] = Table(str(name).replace("`", "").rstrip("/").split("/")[-1], folder and not in_tables)
            return old.add(fields, rows, "CREATE TABLE AS SELECT" if not folder else "WRITE")
        if mode == "error":
            if folder:
                raise AnalysisException(f"[DELTA_PATH_EXISTS] Cannot write to already existent path {name} without setting OVERWRITE = 'true'.")
            raise AnalysisException(f"[TABLE_OR_VIEW_ALREADY_EXISTS] Cannot create table or view `{'`.`'.join(str(name).replace('`', '').split('.'))}` because it already exists.\nChoose a different name, drop or replace the existing object, or add the IF NOT EXISTS clause to tolerate pre-existing objects. SQLSTATE: 42P07")
        if mode == "ignore":
            return None
        if mode == "overwrite" and replace:
            return old.add(fields, rows, "WRITE")
        fields, rows, extra = self._fit(old, df, merge)
        return old.add(fields, rows if mode == "overwrite" else [(*r, *(None,) * extra) for r in old.rows] + rows, "WRITE")

    def _fit(self, table, df, merge):
        """Рядки df у колонках таблиці; зайві колонки приймає лише mergeSchema."""
        have = {n.lower(): k for n, k in table.fields}
        extra = [(a.name, a.type) for a in df._attrs if a.name.lower() not in have]
        if extra and not merge:
            tree = lambda fields: "root\n" + "".join(f"-- {n}: {k.typeName()} (nullable = true)\n" for n, k in fields)  # noqa: E731
            raise AnalysisException(
                "[DELTA_SCHEMA_MISMATCH] A schema mismatch detected when writing to the Delta table.\nTo enable schema migration using DataFrameWriter or DataStreamWriter, please set:\n"
                f"'.option(\"mergeSchema\", \"true\")'.\n\nTable schema:\n{tree(table.fields)}\n\nData schema:\n{tree([(a.name, a.type) for a in df._attrs])}"
            )
        fields, spots = [*table.fields, *extra], {a.name.lower(): i for i, a in enumerate(df._attrs)}
        steps = []
        for name, kind in fields:
            i = spots.get(name.lower())
            if i is None:
                steps.append(lambda r: None)
                continue
            have = df._attrs[i].type
            shared = common([kind, have])
            if shared is None or isinstance(have, StringType) != isinstance(kind, StringType) and not isinstance(kind, StringType):
                raise AnalysisException(f"[DELTA_FAILED_TO_MERGE_FIELDS] Failed to merge fields '{name}' and '{df._attrs[i].name}'")
            steps.append(convert(C(lambda r, i=i: r[i], have, True), kind).f)
        return fields, [tuple(f(r) for f in steps) for r in df._rows()], len(extra)

    # ---- команди SQL ----

    def _info(self, columns, rows):
        return self._frame([Attr(n, k, False) for n, k in columns], rows)

    def _list_tables(self):
        saved = [("dbo", t.name.split(".")[-1], False) for t in self._tables.values() if not t.folder]
        views = [("", title, True) for title, _ in self._views.values()]
        return self._info([("namespace", STR), ("tableName", STR), ("isTemporary", BOOL)], sorted(saved, key=lambda r: r[1]) + sorted(views, key=lambda r: r[1]))

    def _history(self, name):
        rows = [(i, at, what) for i, (_, _, what, at) in enumerate(self._saved(name).versions)]
        return self._info([("version", LONG), ("timestamp", TIME), ("operation", STR)], rows[::-1])

    def _describe(self, name):
        df = self._table(name)
        return self._info([("col_name", STR), ("data_type", STR), ("comment", STR)], [(a.name, a.type.simpleString(), None) for a in df._attrs])

    def _make_view(self, name, df, replace):
        return df.createOrReplaceTempView(name) if replace else df.createTempView(name)

    def _create(self, name, fields, df, replace, quiet):
        key = self._key(name)
        if key in self._tables and not replace:
            if quiet:
                return None
        if df is not None:
            return self._store(name, df, "overwrite" if replace else "error", replace=True)
        empty = self._frame([Attr(n, k, null) for n, k, null in fields], [])
        return self._store(name, empty, "overwrite" if replace else "error", replace=True)

    def _drop(self, name, kind, quiet):
        plain = name.lower()
        if plain in self._views:
            del self._views[plain]
        elif kind == "table" and self._key(name) in self._tables:
            del self._tables[self._key(name)]
        elif not quiet:
            raise missing_table(name)

    def _insert(self, name, df, names, over):
        table = self._saved(name)
        titles = names or [n for n, _ in table.fields]
        if len(titles) != len(df._attrs):
            many = "TOO_MANY" if len(df._attrs) > len(titles) else "NOT_ENOUGH"
            raise AnalysisException(
                f"[INSERT_COLUMN_ARITY_MISMATCH.{many}_DATA_COLUMNS] Cannot write to `{name}`, the reason is {'too many' if many == 'TOO_MANY' else 'not enough'} data columns:\n"
                f"Table columns: {', '.join(f'`{n}`' for n in titles)}.\nData columns: {', '.join(f'`{c}`' for c in df.columns)}. SQLSTATE: 21S01"
            )
        named = df.toDF(*titles)
        kinds = {n.lower(): k for n, k in table.fields}
        for n in titles:
            if n.lower() not in kinds:
                named._find(n) if n not in named.columns else Table  # назви немає в таблиці
                raise self._view_of(table)._find(n)
        cast = named.select(*[Column(Node("col", (), (n,))).cast(kinds[n.lower()]).alias(n) for n in titles])
        self._store(name, cast, "overwrite" if over else "append")

    def _rows_where(self, table, nick, where):
        df = self._view_of(table)
        df = df.alias(nick) if nick else df
        test = compile(resolve(bare(where._e), df._attrs), Scope(df._attrs)).f if where is not None else lambda r: True
        return df, test

    def _setters(self, attrs, fields, values, scope):
        """{колонка: вираз} -> функція, що дає новий рядок таблиці."""
        titles = [n.lower() for n, _ in fields]
        for n in values:
            if n.lower() not in titles:
                resolve(Node("col", (), (n,)), attrs)
        new = {n.lower(): convert(compile(resolve(bare(v._e), attrs), scope), fields[titles.index(n.lower())][1], v._e).f for n, v in values.items()}
        return [new.get(t) for t in titles]

    def _update(self, name, nick, sets, where):
        table = self._saved(name)
        df, test = self._rows_where(table, nick, where)
        steps = self._setters(df._attrs, table.fields, sets, Scope(df._attrs))
        count, rows = 0, []
        for r in table.rows:
            if test(r):
                count, r = count + 1, tuple(r[i] if f is None else f(r) for i, f in enumerate(steps))
            rows.append(r)
        table.add(table.fields, rows, "UPDATE")
        return self._info([("num_affected_rows", LONG)], [(count,)])

    def _delete(self, name, where):
        table = self._saved(name)
        _, test = self._rows_where(table, None, where)
        rows = [r for r in table.rows if not test(r)]
        count = len(table.rows) - len(rows)
        table.add(table.fields, rows, "DELETE")
        return self._info([("num_affected_rows", LONG)], [(count,)])

    def _merge(self, target, nick, source, on, steps):
        table = self._saved(target)
        ours = self._view_of(table).alias(nick)
        theirs = source._child([a.fresh(quals=a.quals) for a in source._attrs], lambda rows: rows)
        both = [*ours._attrs, *theirs._attrs]
        scope, size = Scope(both), len(ours._attrs)
        test = compile(resolve(bare(on._e), both), scope).f

        def same_names():
            return {n: Column(Node("attr", (), (theirs._attrs[theirs._spot(n)].id, 0))) for n, _ in table.fields if n.lower() in [c.lower() for c in theirs.columns]}

        plan = {"matched": [], "target": [], "source": []}
        for side, only, act, values in steps:
            if act != "delete":
                if values is None:
                    for n, _ in table.fields:
                        if n.lower() not in [c.lower() for c in theirs.columns]:
                            raise AnalysisException(f"[DELTA_MERGE_UNRESOLVED_EXPRESSION] Cannot resolve {n} in {'UPDATE' if act == 'update' else 'INSERT'} clause given columns {', '.join(theirs.columns)}.")
                    values = same_names()
                values = self._setters(both, table.fields, values, scope)
            plan[side].append((None if only is None else compile(resolve(bare(only._e), both), scope).f, act, values))
        blank, rows, updated, deleted, added, used = (None,) * size, [], 0, 0, 0, set()
        news = theirs._rows()

        def choose(side, row):
            return next(((act, values) for only, act, values in plan[side] if only is None or only(row)), (None, None))

        for r in ours._rows():
            hits = [(j, (*r, *s)) for j, s in enumerate(news) if test((*r, *s))]
            used.update(j for j, _ in hits)
            pairs = [(row, *choose("matched", row)) for _, row in hits] if hits else [((*r, *(None,) * len(theirs._attrs)), *choose("source", (*r, *(None,) * len(theirs._attrs))))]
            pairs = [p for p in pairs if p[1]]
            if len(pairs) > 1 and not (len(steps) and all(p[1] == "delete" for p in pairs)):
                raise SparkRuntimeException(
                    "[DELTA_MULTIPLE_SOURCE_ROW_MATCHING_TARGET_ROW_IN_MERGE] Cannot perform Merge as multiple source rows matched and attempted to modify the same\n"
                    "target row in the Delta table in possibly conflicting ways."
                )
            if not pairs:
                rows.append(r)
            elif pairs[0][1] == "delete":
                deleted += 1
            else:
                row, _, values = pairs[0]
                updated += 1
                rows.append(tuple(r[i] if f is None else f(row) for i, f in enumerate(values)))
        for j, s in enumerate(news):
            if j not in used:
                act, values = choose("target", (*blank, *s))
                if act:
                    added += 1
                    rows.append(tuple(None if f is None else f((*blank, *s)) for f in values))
        table.add(table.fields, rows, "MERGE")
        return self._info([(n, LONG) for n in ("num_affected_rows", "num_updated_rows", "num_deleted_rows", "num_inserted_rows")], [(updated + deleted + added, updated, deleted, added)])


# ---- дані Python -> рядки Spark ----


def _from_pandas(data, schema):
    import pandas as pd

    names = [str(c) for c in data.columns]
    kinds = []
    columns = []
    for i in range(len(names)):
        s = data.iloc[:, i]
        kind = {"i": LONG, "u": LONG, "b": BOOL, "f": infer_type(1.0), "M": TIME}.get(s.dtype.kind)
        values = [None if v is pd.NaT or v is pd.NA else v.to_pydatetime() if isinstance(v, pd.Timestamp) else v.item() if hasattr(v, "item") else v for v in s]
        if kind is None:
            values = [None if isinstance(v, float) and v != v else v for v in values]
            kind = NullType()
            for v in values:
                kind = merge_types(kind, infer_type(v))
        kinds.append(kind)
        columns.append(values)
    rows = list(zip(*columns)) if columns else []
    if schema is None or not isinstance(schema, (str, DataType)):
        schema = StructType([StructField(n, k) for n, k in zip(names if schema is None else schema, kinds)])
    return rows, schema


def _infer(data, names):
    if not data:
        raise PySparkValueError("[CANNOT_INFER_EMPTY_SCHEMA] Can not infer schema from an empty dataset.")
    order, kinds = [], {}
    for r in data:
        if isinstance(r, dict):
            items = sorted(r.items())
        elif hasattr(r, "__fields__"):
            items = list(zip(r.__fields__, r))
        elif isinstance(r, (tuple, list)):
            items = [(names[i] if names and i < len(names) else f"_{i + 1}", v) for i, v in enumerate(r)]
        else:
            raise PySparkTypeError(f"[CANNOT_INFER_SCHEMA_FOR_TYPE] Can not infer schema for type: `{type(r).__name__}`.")
        for n, v in items:
            if n not in kinds:
                order.append(n)
                kinds[n] = NullType()
            kinds[n] = merge_types(kinds[n], infer_type(v))
    if any(isinstance(k, NullType) for k in kinds.values()):
        raise PySparkValueError("[CANNOT_DETERMINE_TYPE] Some of types cannot be determined after inferring.")
    if names and len(names) > len(order):
        raise IndexError("list index out of range")
    return StructType([StructField(n, kinds[n]) for n in order])


def _row(r, schema, verify):
    fields = schema.fields
    if isinstance(r, dict):
        r = [r.get(f.name) for f in fields]
    elif not isinstance(r, (tuple, list)):
        if verify:
            raise PySparkTypeError(f"[FIELD_STRUCT_LENGTH_MISMATCH] StructType() can not accept object {r!r} in type {type(r)}.")
        r = (r,)
    elif len(r) != len(fields):
        if verify:
            raise PySparkValueError(f"[LENGTH_SHOULD_BE_THE_SAME] obj and fields should be of the same length, got {len(r)} and {len(fields)}.")
        raise IllegalArgumentException(
            f"[STRUCT_ARRAY_LENGTH_MISMATCH] Input row doesn't have expected number of values required by the schema. {len(fields)} fields are required while {len(r)} values are provided. SQLSTATE: 2201E"
        )
    return tuple([_value(v, f.dataType, f.name if verify else None, f.nullable) for v, f in zip(r, fields)])


def _value(v, kind, name, nullable=True):
    if v is None:
        if name and not nullable:
            raise PySparkValueError(f"[FIELD_NOT_NULLABLE_WITH_NAME] field {name}: This field is not nullable, but got None.")
        return None
    if hasattr(v, "item"):
        v = v.item()
    if isinstance(kind, StringType):
        return v if isinstance(v, str) else text_of(v, infer_type(v))
    if name and not isinstance(kind, NullType):
        want = ACCEPT.get(type(kind))
        good = type(v).__name__ == "Decimal" if want == "Decimal" else want is None or isinstance(v, want) and not (isinstance(v, bool) and want in (int, float))
        if not good:
            raise PySparkTypeError(f"[FIELD_DATA_TYPE_UNACCEPTABLE_WITH_NAME] field {name}: {kind!r} can not accept object {v!r} in type {type(v)}.")
    if isinstance(kind, ArrayType):
        return [_value(x, kind.elementType, name and f"element in array field {name}") for x in v]
    if isinstance(kind, MapType):
        return {_value(k, kind.keyType, None): _value(x, kind.valueType, None) for k, x in v.items()}
    if isinstance(kind, StructType):
        return Row._of(kind.names, _row(v, kind, bool(name)))
    if isinstance(kind, DateType) and isinstance(v, datetime.datetime):
        return v.date()
    if isinstance(kind, TimestampType) and v.tzinfo is not None:
        return v.astimezone(datetime.timezone.utc).replace(tzinfo=None)
    if isinstance(kind, DecimalType):
        return caster(DecimalType(38, 37), kind)(v)
    if isinstance(kind, (ByteType, ShortType, IntegerType)):
        bits = {ByteType: 8, ShortType: 16, IntegerType: 32}[type(kind)]
        if not -(1 << bits - 1) <= v < 1 << bits - 1:
            raise PySparkValueError(f"[VALUE_OUT_OF_BOUNDS] Value for `obj` must be between {-(1 << bits - 1)} and {(1 << bits - 1) - 1} (inclusive), got {v}")
    return v


class RuntimeConfig:
    def __init__(self, settings):
        self._settings = settings

    def set(self, key, value):
        self._settings[key] = str(value).lower() if isinstance(value, bool) else str(value)

    def get(self, key, default=None):
        if key not in self._settings and default is None:
            raise AnalysisException(f"[SQL_CONF_NOT_FOUND] The SQL config \"{key}\" cannot be found. Please verify that the config exists. SQLSTATE: 42K0I")
        return self._settings.get(key, default)

    def unset(self, key):
        self._settings.pop(key, None)


class Catalog:
    def __init__(self, session):
        self._session = session

    def tableExists(self, tableName, dbName=None):
        return self._session._key(tableName) in self._session._tables or str(tableName).lower() in self._session._views

    def listTables(self, dbName=None, pattern=None):
        return [Row(name=r[1], isTemporary=r[2]) for r in self._session._list_tables()._rows()]

    def currentDatabase(self):
        return "dbo"

    def dropTempView(self, viewName):
        return self._session._views.pop(viewName.lower(), None) is not None


class UDFRegistration:
    def __init__(self, session):
        self._session = session

    def register(self, name, f, returnType=None):
        from . import functions as F

        ready = f if hasattr(f, "returnType") else F.udf(f, returnType or StringType())
        self._session._udfs[name.lower()] = ready
        return ready


def start():
    """Чиста сесія на кожен запуск коду."""
    SparkSession._active = SparkSession()
    return SparkSession._active
