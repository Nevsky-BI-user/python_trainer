"""Таблиця сигнатур для підказок редактора, знята з бібліотек, що працюють у тренажері.

Формат: { "types": {тип: {"methods": {ім'я: [варіанти, повертає]}, "attrs": {ім'я: [типи]}}},
          "modules": {модуль: {"functions": {...}, "attrs": {...}}} }
Варіант: список параметрів, як вони пишуться в def: ["by=None", "*", "sort=True"]. Перед "/" стоять
ті, що їх Python приймає лише за місцем, без імені.
"""

import inspect
import io
import json
import os
import re
import types

os.environ["MPLBACKEND"] = "Agg"

import collections
import datetime
import importlib

import matplotlib.axes
import matplotlib.figure
import matplotlib.pyplot as plt
import numpy as np
import pandas as pd
import pyspark.sql as spark
from pandas.api.typing import DataFrameGroupBy, Expanding, Resampler, Rolling, SeriesGroupBy
from pyspark.sql import _known as known_spark
from pyspark.sql.session import Catalog

_dates = pd.Series(pd.to_datetime(["2026-01-01"]))

TYPES = {
    "str": str, "list": list, "dict": dict, "set": set, "tuple": tuple, "int": int, "float": float,
    "datetime": datetime.datetime, "date": datetime.date, "timedelta": datetime.timedelta,
    "Counter": collections.Counter, "defaultdict": collections.defaultdict, "deque": collections.deque,
    "Pattern": re.Pattern, "Match": re.Match, "StringIO": io.StringIO,
    "ndarray": np.ndarray, "Generator": np.random.Generator,
    "DataFrame": pd.DataFrame, "Series": pd.Series, "Index": pd.Index, "DatetimeIndex": pd.DatetimeIndex,
    "PeriodIndex": pd.PeriodIndex, "Timestamp": pd.Timestamp, "Timedelta": pd.Timedelta, "Period": pd.Period,
    "DataFrameGroupBy": DataFrameGroupBy, "SeriesGroupBy": SeriesGroupBy,
    "Rolling": Rolling, "SeriesRolling": Rolling, "Expanding": Expanding, "SeriesExpanding": Expanding,
    "Resampler": Resampler, "SeriesResampler": Resampler,
    "StringMethods": type(pd.Series(["a"]).str), "DatetimeProperties": type(_dates.dt),
    "TimedeltaProperties": type((_dates - _dates).dt), "PlotAccessor": pd.Series.plot,
    "Axes": matplotlib.axes.Axes, "Figure": matplotlib.figure.Figure,
    # Таблиця Spark має власну назву: DataFrame це pandas.
    "SparkSession": spark.SparkSession, "SparkFrame": spark.DataFrame, "Column": spark.Column, "GroupedData": spark.GroupedData,
    "Window": spark.Window, "WindowSpec": spark.WindowSpec, "Row": spark.Row, "Catalog": Catalog,
    "DataFrameReader": spark.DataFrameReader, "DataFrameWriter": spark.DataFrameWriter,
}

MODULES = [
    "builtins", "math", "statistics", "random", "datetime", "re", "json", "collections", "itertools",
    "functools", "io", "csv", "time", "string", "numpy", "numpy.random", "pandas", "matplotlib.pyplot",
    "pyspark", "pyspark.sql", "pyspark.sql.functions", "pyspark.sql.window", "pyspark.sql.types",
]

# Модулі pyspark тренажера мають і внутрішні імена: у таблицю йдуть лише ті, що є у справжньому PySpark.
PUBLIC = {
    "pyspark": lambda name: False,
    "pyspark.sql": lambda name: name in spark.__all__ and name != "DataFrame",
    "pyspark.sql.functions": lambda name: name in known_spark.FUNCTIONS,
    "pyspark.sql.window": lambda name: name in ("Window", "WindowSpec"),
    "pyspark.sql.types": lambda name: name.endswith("Type") or name in ("StructField", "Row"),
}

# Python не віддає їхніх сигнатур, або віддає лише (*args, **kwargs). Взято з документації.
# Ключ: «тип.метод» або «модуль:функція».
FIXED = {
    "builtins:range": ["stop, /", "start, stop, step=1, /"],
    "builtins:int": ["x=0, /", "x, /, base=10"],
    "builtins:str": ["object=''"],
    "builtins:dict": ["iterable=(), /, **kwargs"],
    "builtins:max": ["iterable, *, key=None, default=…", "arg1, arg2, *args, key=None"],
    "builtins:min": ["iterable, *, key=None, default=…", "arg1, arg2, *args, key=None"],
    "builtins:iter": ["iterable", "callable, sentinel"],
    "builtins:next": ["iterator, default=…, /"],
    "builtins:type": ["object"],
    "builtins:slice": ["stop, /", "start, stop, step=None, /"],
    "builtins:getattr": ["object, name, default=…, /"],
    "builtins:zip": ["*iterables, strict=False"],
    "builtins:map": ["function, iterable, *iterables, strict=False"],
    "builtins:filter": ["function, iterable"],
    "builtins:bytes": ["source=b'', encoding='utf-8'"],
    "builtins:vars": ["object=…, /"],
    "builtins:dir": ["object=…, /"],
    "math:log": ["x, base=e, /"],
    "math:hypot": ["*coordinates"],
    "collections:defaultdict": ["default_factory=None, /, **kwargs"],
    "collections:Counter": ["iterable=None, /, **kwargs"],
    "datetime:timedelta": ["days=0, seconds=0, microseconds=0, milliseconds=0, minutes=0, hours=0, weeks=0"],
    "datetime:datetime": ["year, month, day, hour=0, minute=0, second=0, microsecond=0, tzinfo=None, *, fold=0"],
    "datetime:date": ["year, month, day"],
    "datetime:time": ["hour=0, minute=0, second=0, microsecond=0, tzinfo=None, *, fold=0"],
    "datetime.strptime": ["date_string, format"],
    "datetime.strftime": ["format"],
    "date.strftime": ["format"],
    "str.count": ["sub, start=…, end=…, /"],
    "str.find": ["sub, start=…, end=…, /"],
    "str.rfind": ["sub, start=…, end=…, /"],
    "str.index": ["sub, start=…, end=…, /"],
    "str.startswith": ["prefix, start=…, end=…, /"],
    "str.endswith": ["suffix, start=…, end=…, /"],
    "str.format": ["*args, **kwargs"],
    "dict.pop": ["key, default=…, /"],
    "dict.update": ["other, /, **kwargs"],
    "Counter.update": ["iterable=None, /, **kwargs"],
    "numpy:arange": ["stop", "start, stop, step=1, dtype=None"],
    "numpy.random:uniform": ["low=0.0, high=1.0, size=None"],
    "PlotAccessor.__call__": ["x=None, y=None, kind='line', ax=None, subplots=False, sharex=None, sharey=False, layout=None, figsize=None, use_index=True, title=None, grid=None, legend=True, style=None, logx=False, logy=False, xticks=None, yticks=None, xlim=None, ylim=None, xlabel=None, ylabel=None, rot=None, fontsize=None, colormap=None, **kwargs"],
    "Axes.plot": ["x, y, fmt='', **kwargs"],
    "matplotlib.pyplot:plot": ["x, y, fmt='', **kwargs"],
    "Axes.legend": ["handles=…, labels=…, **kwargs"],
    "matplotlib.pyplot:legend": ["handles=…, labels=…, **kwargs"],
    "matplotlib.pyplot:subplots": ["nrows=1, ncols=1, *, sharex=False, sharey=False, squeeze=True, width_ratios=None, height_ratios=None, **fig_kw"],
}

# Що повертає виклик, коли анотації немає або вона розмита.
SELF = "Self"
RETURNS = {
    "builtins": {"str": "str", "input": "str", "repr": "str", "chr": "str", "format": "str", "hex": "str", "bin": "str",
                 "int": "int", "len": "int", "ord": "int", "hash": "int", "float": "float", "list": "list", "sorted": "list",
                 "dict": "dict", "set": "set", "tuple": "tuple", "divmod": "tuple"},
    "str": {**dict.fromkeys(["split", "rsplit", "splitlines"], "list"), **dict.fromkeys(["partition", "rpartition"], "tuple"),
            **dict.fromkeys(["count", "find", "rfind", "index", "rindex"], "int"),
            **dict.fromkeys(["capitalize", "casefold", "center", "expandtabs", "format", "join", "ljust", "lower", "lstrip",
                             "removeprefix", "removesuffix", "replace", "rjust", "rstrip", "strip", "swapcase", "title",
                             "translate", "upper", "zfill"], "str")},
    "list": {"copy": "list", "count": "int", "index": "int"},
    "dict": {"copy": "dict", "fromkeys": "dict"},
    "set": dict.fromkeys(["copy", "union", "intersection", "difference", "symmetric_difference"], "set"),
    "Counter": {"most_common": "list"},
    "datetime": {"strptime": "datetime", "now": "datetime", "today": "datetime", "fromisoformat": "datetime", "combine": "datetime",
                 "replace": "datetime", "date": "date", "strftime": "str", "isoformat": "str"},
    "date": {"today": "date", "fromisoformat": "date", "replace": "date", "strftime": "str", "isoformat": "str"},
    "timedelta": {"total_seconds": "float"},
    "Pattern": {"search": "Match", "match": "Match", "fullmatch": "Match", "findall": "list", "split": "list", "sub": "str"},
    "Match": {"group": "str", "groups": "tuple", "groupdict": "dict"},
    "StringIO": {"getvalue": "str", "read": "str", "readline": "str", "readlines": "list"},
    "re": {"compile": "Pattern", "search": "Match", "match": "Match", "fullmatch": "Match", "findall": "list", "split": "list", "sub": "str"},
    "json": {"dumps": "str"},
    "math": {"floor": "int", "ceil": "int"},
    "ndarray": {"tolist": "list", **dict.fromkeys(["reshape", "astype", "copy", "flatten", "ravel", "transpose", "round", "clip",
                                                  "cumsum", "cumprod", "argsort", "repeat", "take", "sum", "mean", "std", "var",
                                                  "min", "max", "argmax", "argmin", "any", "all"], "ndarray")},
    "Generator": {"*": "ndarray"},
    "numpy.random": {"default_rng": "Generator", "*": "ndarray"},
    "numpy": {"*": "ndarray"},
    "Timestamp": {"date": "date", "strftime": "str", "to_period": "Period", "normalize": "Timestamp", "replace": "Timestamp"},
    "Rolling": {"*": "DataFrame"},
    "SeriesRolling": {"*": "Series"},
    "Expanding": {"*": "DataFrame"},
    "SeriesExpanding": {"*": "Series"},
    "Resampler": {"*": "DataFrame", "size": "Series"},
    "SeriesResampler": {"*": "Series"},
    "PlotAccessor": {"*": "Axes"},
    "Series": {"groupby": "SeriesGroupBy", "resample": "SeriesResampler", "rolling": "SeriesRolling", "expanding": "SeriesExpanding",
               "tolist": "list", "to_list": "list", "to_dict": "dict", "to_numpy": "ndarray", "unique": "ndarray", "items": None, "map": SELF, "apply": SELF,
               "agg": None, "aggregate": None, "unstack": "DataFrame",
               **dict.fromkeys(["sum", "mean", "median", "min", "max", "std", "var", "quantile", "prod", "skew", "kurt", "sem"], None)},
    "DataFrame": {"groupby": "DataFrameGroupBy", "resample": "Resampler", "rolling": "Rolling", "expanding": "Expanding",
                  "to_dict": "dict", "to_numpy": "ndarray", "to_markdown": "str", "stack": "Series",
                  **dict.fromkeys(["sum", "mean", "median", "min", "max", "std", "var", "prod", "nunique", "count", "idxmax", "idxmin", "any", "all"], "Series")},
    "SeriesGroupBy": {"rolling": "SeriesRolling", "agg": ["Series", "DataFrame"], "aggregate": ["Series", "DataFrame"], "*": "Series"},
    "DataFrameGroupBy": {"rolling": "Rolling", "size": ["Series", "DataFrame"], "apply": ["Series", "DataFrame"], "*": "DataFrame"},
    "StringMethods": {"extract": "DataFrame", "*": "Series"},
    "DatetimeProperties": {"*": "Series"},
    "TimedeltaProperties": {"*": "Series"},
    "Index": {"tolist": "list", "to_list": "list", "to_series": "Series"},
    "DatetimeIndex": {"tolist": "list", "strftime": "Index", "to_period": "PeriodIndex"},
    "PeriodIndex": {"tolist": "list", "strftime": "Index", "to_timestamp": "DatetimeIndex"},
    "pandas": {"DataFrame": "DataFrame", "Series": "Series", "read_csv": "DataFrame", "to_datetime": "Series",
               "to_numeric": "Series", "concat": ["DataFrame", "Series"], "cut": "Series", "qcut": "Series", "date_range": "DatetimeIndex",
               "period_range": "PeriodIndex", "Timestamp": "Timestamp", "Timedelta": "Timedelta", "to_timedelta": "Series", "Index": "Index"},
    "matplotlib.pyplot": {"subplots": ["(Figure, Axes)"], "figure": "Figure", "gca": "Axes", "gcf": "Figure", "subplot": "Axes"},
    "Axes": {"twinx": "Axes", "twiny": "Axes", "get_figure": "Figure"},
    "Figure": {"add_subplot": "Axes", "gca": "Axes"},
    "SparkSession": {**dict.fromkeys(["createDataFrame", "sql", "table", "range"], "SparkFrame"), "*": None},
    "SparkFrame": {"count": "int", "first": "Row", "head": "Row", **dict.fromkeys(["collect", "take", "tail"], "list[Row]"), "toPandas": "DataFrame",
                   **dict.fromkeys(["groupBy", "groupby", "rollup", "cube"], "GroupedData"), "isEmpty": None,
                   **dict.fromkeys(["show", "printSchema", "explain", "createOrReplaceTempView", "createTempView", "createGlobalTempView", "createOrReplaceGlobalTempView", "foreach"], None),
                   "*": "SparkFrame"},
    "Column": {"*": "Column"},
    "GroupedData": {"pivot": "GroupedData", "*": "SparkFrame"},
    "Window": {"*": "WindowSpec"},
    "WindowSpec": {"*": "WindowSpec"},
    "Row": {"asDict": "dict", "count": "int", "index": "int"},
    "DataFrameReader": {**dict.fromkeys(["csv", "json", "parquet", "table", "load"], "SparkFrame"), "*": SELF},
    "DataFrameWriter": {**dict.fromkeys(["csv", "json", "parquet", "save", "saveAsTable", "insertInto"], None), "*": SELF},
    "pyspark.sql.functions": {"broadcast": "SparkFrame", "udf": None, "*": "Column"},
}

ATTRS = {
    "DataFrame": {"columns": "Index", "index": "Index", "values": "ndarray", "T": "DataFrame", "shape": "tuple", "dtypes": "Series",
                  "plot": "PlotAccessor", "loc": "DataFrame.loc", "iloc": "DataFrame.loc"},
    "Series": {"index": "Index", "values": "ndarray", "str": "StringMethods", "dt": ["DatetimeProperties", "TimedeltaProperties"],
               "plot": "PlotAccessor", "loc": "Series.loc", "iloc": "Series.loc", "name": "str"},
    "ndarray": {"T": "ndarray", "shape": "tuple"},
    "Index": {"str": "StringMethods", "values": "ndarray"},
    "DatetimeProperties": dict.fromkeys(["year", "month", "day", "hour", "minute", "second", "date", "time", "dayofweek", "weekday",
                                         "day_of_week", "day_of_year", "quarter", "days_in_month"], "Series"),
    "TimedeltaProperties": dict.fromkeys(["days", "seconds"], "Series"),
    "Axes": {"figure": "Figure"},
    "SparkSession": {"read": "DataFrameReader", "catalog": "Catalog", "version": "str"},
    "SparkFrame": {"columns": "list", "dtypes": "list", "write": "DataFrameWriter"},
}


def _param(p):
    if p.kind is p.VAR_POSITIONAL:
        return "*" + p.name
    if p.kind is p.VAR_KEYWORD:
        return "**" + p.name
    if p.default is p.empty:
        return p.name
    text = repr(p.default)
    if text.startswith("<") or len(text) > 24:
        text = "…"
    return f"{p.name}={text}"


def _from_signature(sig, drop_self):
    params = list(sig.parameters.values())
    if drop_self and params and params[0].name in ("self", "cls"):
        params = params[1:]
    out, star = [], False
    last_positional = sum(p.kind is p.POSITIONAL_ONLY for p in params)
    for i, p in enumerate(params):
        if i and i == last_positional:
            out.append("/")
        if p.kind is p.KEYWORD_ONLY and not star:
            out.append("*")
        star = star or p.kind in (p.KEYWORD_ONLY, p.VAR_POSITIONAL)
        out.append(_param(p))
    if params and last_positional == len(params):
        out.append("/")
    return out


def split(text):
    parts, depth, quote, current = [], 0, "", ""
    for ch in text:
        if quote:
            quote = "" if ch == quote else quote
        elif ch in "'\"":
            quote = ch
        elif ch in "([{":
            depth += 1
        elif ch in ")]}":
            depth -= 1
        elif ch == "," and depth == 0:
            parts.append(current.strip())
            current = ""
            continue
        current += ch
    return [p for p in [*parts, current.strip()] if p]


def _from_doc(obj, name):
    """Перший рядок документації C-функцій numpy: «a.sum(axis=None, dtype=None)»."""
    doc = (obj.__doc__ or "").strip().split("\n\n")[0].replace("\n", " ")
    m = re.match(rf"(?:\w+\.)*{re.escape(name)}\((.*?)\)(?:\s|$|->)", doc)
    if not m or "[" in m[1]:
        return None
    return split(re.sub(r"\s+", " ", m[1]))


def _returns(owner, name, obj):
    rules = RETURNS.get(owner, {})
    if name in rules:
        found = rules[name]
        return [found] if isinstance(found, str) else found or []
    if "*" in rules:
        found = rules["*"]
        return [found] if isinstance(found, str) else found or []
    note = getattr(obj, "__annotations__", {}).get("return")
    if not isinstance(note, str):
        return []
    names = [owner if t in ("Self", "NDFrameT") else t for t in re.findall(r"\w+", re.sub(r"\[.*\]", "", note))]
    return [t for t in dict.fromkeys(names) if t in TYPES]


def _entry(owner, name, obj, method, drop_self):
    fixed = FIXED.get(f"{owner}{'.' if method else ':'}{name}")
    if fixed:
        variants = [split(v) for v in fixed]
    else:
        try:
            params = _from_signature(inspect.signature(obj), drop_self)
        except (ValueError, TypeError):
            params = None
        if params is None or params == ["*args", "**kwargs"]:
            params = _from_doc(obj, name) or params
        if params is None:
            return None
        variants = [params]
    returns = [owner if r == SELF else r for r in _returns(owner, name, obj)]
    return [variants, returns]


def _collect(owner, holder, method):
    out = {}
    for name in dir(holder):
        if name.startswith("_") and not (owner == "PlotAccessor" and name == "__call__") or owner in PUBLIC and not PUBLIC[owner](name):
            continue
        raw = inspect.getattr_static(holder, name, None)
        obj = getattr(holder, name, None)
        if not callable(obj) or isinstance(obj, types.ModuleType) or isinstance(raw, property):
            continue
        if owner == "builtins" and isinstance(obj, type) and issubclass(obj, BaseException):
            out[name] = [[["message"]], []]
            continue
        bound = isinstance(raw, (classmethod, staticmethod, types.ClassMethodDescriptorType))
        entry = _entry(owner, name, obj, method, method and not bound)
        if entry:
            out[name] = entry
    return out


def _values(holder, known):
    """Властивості типу і сталі модуля: df.empty, math.pi. Тип лише там, де його видно з самого значення."""
    out = {}
    for name in dir(holder):
        raw = inspect.getattr_static(holder, name, None)
        if name.startswith("_") or name in known or isinstance(raw, types.ModuleType):
            continue
        if isinstance(holder, types.ModuleType):
            value = getattr(holder, name, None)
            if callable(value) or type(value).__module__ in ("__future__", "typing"):
                continue
            out[name] = [type(value).__name__] if type(value).__name__ in TYPES else []
        elif isinstance(raw, property) or inspect.isgetsetdescriptor(raw) or inspect.ismemberdescriptor(raw) or not callable(getattr(holder, name, raw)):
            out[name] = []
    return out


def build():
    as_list = lambda attrs: {k: [v] if isinstance(v, str) else v for k, v in attrs.items()}  # noqa: E731
    table = {"types": {}, "modules": {}}
    for name, cls in TYPES.items():
        table["types"][name] = {"methods": _collect(name, cls, True), "attrs": {**(known := as_list(ATTRS.get(name, {}))), **_values(cls, known)}}
    for name in MODULES:
        module = importlib.import_module(name)
        table["modules"][name] = {"functions": _collect(name, module, False), "attrs": {} if name in PUBLIC else _values(module, {})}
    return json.dumps(table, ensure_ascii=False, separators=(",", ":"))
