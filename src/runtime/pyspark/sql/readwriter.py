"""Читання файлів і збереження таблиць. Записане живе в пам'яті до кінця запуску."""

import csv
import datetime
import os
import re

from ..errors import AnalysisException, IllegalArgumentException, unsupported
from ._known import READER, WRITER
from .catalog import parse_time
from .engine import Attr
from .expr import BOOL, DATE, DOUBLE, INT, LONG, STR, TIME, caster, to_day, to_float, to_time
from .types import DateType, StringType, TimestampType, parse_schema

MODES = {"overwrite": "overwrite", "append": "append", "ignore": "ignore", "error": "error", "errorifexists": "error", "default": "error"}
INTEGER = re.compile(r"[+-]?\d{1,18}\Z")
STAMP = re.compile(r"\d{4}-\d{1,2}-\d{1,2}[ T]\d{1,2}:\d{1,2}(:\d{1,2}(\.\d+)?)?\Z")
DAY = re.compile(r"\d{4}-\d{1,2}-\d{1,2}\Z")


def yes(value):
    return str(value).lower() == "true"


class _Options:
    def __init__(self):
        self._options, self._format = {}, None

    def format(self, source):
        self._format = source.lower()
        return self

    def option(self, key, value):
        self._options[key.lower()] = value
        return self

    def options(self, **options):
        for k, v in options.items():
            self.option(k, v)
        return self


class DataFrameReader(_Options):
    def __init__(self, session):
        super().__init__()
        self._session, self._schema = session, None

    def __getattr__(self, name):
        if name in READER:
            raise unsupported(f"spark.read.{name}")
        raise AttributeError(f"'DataFrameReader' object has no attribute '{name}'")

    def schema(self, schema):
        self._schema = parse_schema(schema) if isinstance(schema, str) else schema
        return self

    def table(self, tableName):
        return self._session.table(tableName)

    def load(self, path=None, format=None, schema=None, **options):
        self.options(**options)
        if schema is not None:
            self.schema(schema)
        kind = (format or self._format or "delta").lower()
        if kind == "csv":
            return self.csv(path)
        if kind not in ("delta", "parquet"):
            raise unsupported(f'spark.read.format("{kind}")')
        version = self._options.get("versionasof")
        return self._session._load(path, None if version is None else int(version))

    def parquet(self, *paths, **options):
        return self._session._load(paths[0])

    def csv(self, path, schema=None, sep=None, encoding=None, quote=None, escape=None, comment=None, header=None, inferSchema=None, nullValue=None, dateFormat=None, timestampFormat=None, **options):
        for k, v in dict(sep=sep, encoding=encoding, quote=quote, escape=escape, comment=comment, header=header, inferSchema=inferSchema, nullValue=nullValue, dateFormat=dateFormat,
                         timestampFormat=timestampFormat, **options).items():
            if v is not None:
                self.option(k, v)
        if schema is not None:
            self.schema(schema)
        get = self._options.get
        paths = path if isinstance(path, (list, tuple)) else [path]
        names, rows = None, []
        for one in paths:
            text = self._session._read_text(one, get("encoding", "utf-8"))
            lines = [r for r in csv.reader(text.splitlines(), delimiter=str(get("sep", get("delimiter", ","))), quotechar=str(get("quote", '"')) or None) if r]
            if get("comment"):
                lines = [r for r in lines if not r[0].startswith(get("comment"))]
            if yes(get("header", False)) and lines:
                names, lines = names or lines[0], lines[1:]
            rows += lines
        size = len(names) if names else max((len(r) for r in rows[:1]), default=0)
        names = [n or f"_c{i}" for i, n in enumerate(names or [""] * size)]
        empty = get("nullvalue", "")
        strip = yes(get("ignoreleadingwhitespace", False))
        cells = [[None if i >= len(r) or r[i] in ("", empty) else r[i].strip() if strip else r[i] for r in rows] for i in range(size)]
        day, stamp = get("dateformat"), get("timestampformat")
        if self._schema is not None:
            fields = [(f.name, f.dataType) for f in self._schema]
        else:
            fields = [(n, guess(c, day, stamp) if yes(get("inferschema", False)) else STR) for n, c in zip(names, cells)]
        columns = []
        for i, (_, kind) in enumerate(fields):
            cast = reader(kind, day, stamp)
            columns.append([None if v is None else cast(v) for v in cells[i]] if i < size else [None] * len(rows))
        return self._session._frame([Attr(n, k) for n, k in fields], list(zip(*columns)))


def reader(kind, day, stamp):
    if isinstance(kind, StringType):
        return lambda v: v
    if isinstance(kind, DateType) and day:
        return lambda v: (t := parse_time(v, day)) and t.date()
    if isinstance(kind, TimestampType) and stamp:
        return lambda v: parse_time(v, stamp)
    return caster(STR, kind)


def guess(cells, day=None, stamp=None):
    """inferSchema: найвужчий тип, у який вміщаються всі значення колонки."""
    values = [v for v in cells if v is not None]
    if not values:
        return STR
    if all(INTEGER.match(v) for v in values):
        return INT if all(-(1 << 31) <= int(v) < 1 << 31 for v in values) else LONG
    tests = (
        (DOUBLE, lambda v: to_float(v) is not None and not v[-1:].isalpha() or v in ("NaN", "Inf", "-Inf")),
        (DATE, lambda v: parse_time(v, day) is not None if day else bool(DAY.match(v)) and to_day(v) is not None),
        (TIME, lambda v: parse_time(v, stamp) is not None if stamp else bool(STAMP.match(v) or DAY.match(v)) and to_time(v) is not None),
        (BOOL, lambda v: v.lower() in ("true", "false")),
    )
    return next((kind for kind, fits in tests if all(map(fits, values))), STR)


class DataFrameWriter(_Options):
    def __init__(self, df):
        super().__init__()
        self._df, self._mode = df, "error"

    def __getattr__(self, name):
        if name in WRITER:
            raise unsupported(f"df.write.{name}")
        raise AttributeError(f"'DataFrameWriter' object has no attribute '{name}'")

    def mode(self, saveMode):
        kind = MODES.get(saveMode.lower())
        if kind is None:
            raise IllegalArgumentException(f"[INVALID_SAVE_MODE] The specified save mode \"{saveMode}\" is invalid. Valid save modes include \"append\", \"overwrite\", \"ignore\", \"error\", \"errorifexists\", and \"default\". SQLSTATE: 42000")
        self._mode = kind
        return self

    def partitionBy(self, *cols):
        for c in cols[0] if len(cols) == 1 and isinstance(cols[0], (list, tuple)) else cols:
            self._df._find(c)
        return self

    def _save(self, name, folder, mode=None):
        session = self._df._session
        session._store(name, self._df, self._mode if mode is None else mode, yes(self._options.get("mergeschema", False)), yes(self._options.get("overwriteschema", False)), folder)

    def saveAsTable(self, name, format=None, mode=None, partitionBy=None, **options):
        self.options(**options)
        if mode:
            self.mode(mode)
        self._save(name, False)

    def insertInto(self, tableName, overwrite=None):
        self._df._session._insert(tableName, self._df, None, bool(overwrite))

    def save(self, path=None, format=None, mode=None, partitionBy=None, **options):
        self.options(**options)
        if mode:
            self.mode(mode)
        kind = (format or self._format or "delta").lower()
        if kind not in ("delta", "parquet"):
            if kind != "csv":
                raise unsupported(f'df.write.format("{kind}")')
            return self.csv(path)
        self._save(path, True)

    def parquet(self, path, mode=None, partitionBy=None, compression=None):
        if mode:
            self.mode(mode)
        self._save(path, True)

    def csv(self, path, mode=None, header=None, sep=None, **options):
        from .expr import text_of

        if mode:
            self.mode(mode)
        for k, v in dict(header=header, sep=sep, **options).items():
            if v is not None:
                self.option(k, v)
        session, df = self._df._session, self._df
        key = session._path(path)
        if self._mode == "error" and key in session._texts:
            raise _exists(path)
        if self._mode == "ignore" and key in session._texts:
            return

        import io

        box = io.StringIO()
        out = csv.writer(box, delimiter=str(self._options.get("sep", ",")), lineterminator="\n")
        if yes(self._options.get("header", False)):
            out.writerow(df.columns)
        for r in df._rows():
            out.writerow(["" if v is None else text_of(v, a.type) if not isinstance(v, datetime.datetime) else v.strftime("%Y-%m-%dT%H:%M:%S.000Z") for v, a in zip(r, df._attrs)])
        text = box.getvalue()
        old = session._texts.get(key, "") if self._mode == "append" else ""
        session._texts[key] = old + (text.split("\n", 1)[1] if old and yes(self._options.get("header", False)) else text)


def _exists(path):
    return AnalysisException(f"[PATH_ALREADY_EXISTS] Path {path} already exists. Set mode as \"overwrite\" to overwrite the existing path. SQLSTATE: 42K04")


def find_file(path):
    """Files/shop.csv у Lakehouse це файл shop.csv тренажера."""
    clean = re.sub(r"^(abfss?://[^/]+/[^/]+/|/lakehouse/default/|\./|/)", "", str(path).replace("\\", "/"))
    for option in (str(path), clean, clean.removeprefix("Files/"), os.path.basename(clean)):
        if os.path.isfile(option):
            return option
    return None
