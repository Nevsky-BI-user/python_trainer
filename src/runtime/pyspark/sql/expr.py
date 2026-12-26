"""Дерево виразу, його назви й приведення значень між типами.

Вузол: (що це, вкладені вузли, подробиця). Дві форми запису беруться з одного дерева:
pretty: як Spark підписує колонку, (amount * 2);  shown: як її друкує print, *(amount, 2).
"""

import datetime
import decimal
import math
import re
from collections import namedtuple

from .types import (
    ArrayType, BooleanType, ByteType, DateType, DecimalType, DoubleType, FloatType, IntegerType, LongType, MapType, NullType, Row, ShortType, StringType, StructType, TimestampType,
)

Node = namedtuple("Node", "op args info", defaults=((), None))

ATTR_NAMES = {}  # номер колонки таблиці -> її назва
INFIX = {"+", "-", "*", "/", "%", "=", "<", "<=", ">", ">=", "<=>", "and", "or", "div", "&", "|", "^"}
RANKS = {"rank": "RANK", "dense_rank": "DENSE_RANK", "percent_rank": "PERCENT_RANK"}
FAR = 1 << 62


def java_double(x):
    """Дробове число так, як його друкує Java."""
    if math.isnan(x):
        return "NaN"
    if math.isinf(x):
        return "Infinity" if x > 0 else "-Infinity"
    if x == 0:
        return "-0.0" if math.copysign(1, x) < 0 else "0.0"
    text = repr(float(x))
    if 1e-3 <= abs(x) < 1e7:
        return format(decimal.Decimal(text), "f") if "e" in text else text
    number = decimal.Decimal(text)
    digits = "".join(map(str, number.as_tuple().digits)).rstrip("0") or "0"
    return f"{'-' if x < 0 else ''}{digits[0]}.{digits[1:] or '0'}E{number.adjusted()}"


# ---- назви ----


def _lit_text(value, kind):
    if value is None:
        return "NULL"
    if isinstance(kind, DateType):
        return f"DATE '{value}'"
    if isinstance(kind, TimestampType):
        return f"TIMESTAMP '{value}'"
    return text_of(value, kind)


def _edge(value):
    if value <= -FAR:
        return "UNBOUNDED PRECEDING"
    if value >= FAR:
        return "UNBOUNDED FOLLOWING"
    return "CURRENT ROW" if value == 0 else f"{value} FOLLOWING"


def _over(n, show, full):
    fn, parts, sorts = window_parts(n)
    frame, name = n.info[1], fn.info if fn.op == "rank" else None
    if name in ("lag", "lead"):
        step = fn.args[1].info[0] * (-1 if name == "lag" else 1)
        frame = ("ROWS", step, step)
    elif name:
        frame = ("RANGE" if name == "cume_dist" else "ROWS", -FAR, 0)
    bits = []
    if parts:
        bits.append("PARTITION BY " + ", ".join(map(show, parts)))
    if sorts:
        bits.append("ORDER BY " + ", ".join(map(show, sorts)))
    if full or n.info[1]:
        kind, start, end = frame or (("RANGE", -FAR, 0) if sorts else ("ROWS", -FAR, FAR))
        bits.append(f"{kind} BETWEEN {_edge(start)} AND {_edge(end)}")
    head = show(fn)
    return f"{head.replace(name, RANKS[name], 1) if full and name in RANKS else head} OVER ({' '.join(bits)})"


def window_parts(n):
    """Вузол вікна -> (функція, поділ, порядок)."""
    parts = n.info[0]
    return n.args[0], n.args[1:1 + parts], n.args[1 + parts:]


def _case(n, show):
    pairs = list(zip(n.args[::2], n.args[1::2]))
    tail = f" ELSE {show(n.args[-1])}" if len(n.args) % 2 else ""
    return "CASE " + " ".join(f"WHEN {show(c)} THEN {show(v)}" for c, v in pairs) + tail + " END"


def _common(n, show, name):
    """Те, що однакове в обох формах запису."""
    op = n.op
    if op == "col":
        return n.info[-1] if show is pretty else ".".join(n.info)
    if op == "attr":
        return ATTR_NAMES[n.info[0] if isinstance(n.info, tuple) else n.info]
    if op == "star":
        return f"{n.info}.*" if n.info else "*"
    if op == "case":
        return _case(n, show)
    if op == "cast":
        return f"CAST({show(n.args[0])} AS {n.info.simpleString().upper()})"
    if op == "sort":
        return f"{show(n.args[0])} {'DESC' if n.info[0] else 'ASC'} NULLS {'FIRST' if n.info[1] else 'LAST'}"
    if op == "alias":
        return f"{show(n.args[0])} AS {n.info}"
    if op == "sql":
        return n.info if show is shown else pretty(n.args[0])
    if op in ("sub", "exists"):
        return "scalarsubquery()" if op == "sub" else "exists()"
    if op == "insub":
        return f"({show(n.args[0])} IN (listquery()))"
    if op == "udf":
        name = n.info[0].__name__
    return f"{name}({', '.join(map(show, n.args))})"


def pretty(n):
    op, args, info = n
    if op == "lit":
        return _lit_text(*info)
    if op == "win":
        return _over(n, pretty, True)
    if op == "field":
        return f"{pretty(args[0])}.{info}"
    if op == "agg":
        return f"{info[0]}({'DISTINCT ' if info[1] else ''}{', '.join(map(pretty, args))})"
    if op == "fn":
        if info in INFIX:
            return f"({pretty(args[0])} {info.upper() if info != 'div' else info} {pretty(args[1])})"
        if info in ("minus", "plus"):
            return f"({'-' if info == 'minus' else '+'} {pretty(args[0])})"
        if info == "not":
            return f"(NOT {pretty(args[0])})"
        if info in ("isnull", "isnotnull"):
            return f"({pretty(args[0])} IS {'NOT ' if info == 'isnotnull' else ''}NULL)"
        if info == "in":
            return f"({pretty(args[0])} IN ({', '.join(map(pretty, args[1:]))}))"
        if info == "like":
            return f"{pretty(args[0])} LIKE {pretty(args[1])}"
        if info == "if":
            return f"(IF({', '.join(map(pretty, args))}))"
        if info == "getitem":
            return f"{pretty(args[0])}[{pretty(args[1])}]"
    return _common(n, pretty, info)


def shown(n):
    op, args, info = n
    if op == "lit":
        return f"'{info[0]}'" if isinstance(info[0], str) else _lit_text(*info)
    if op == "win":
        return _over(n, shown, False)
    if op == "field":
        return f"{shown(args[0])}['{info}']"
    if op == "agg":
        return "count(*)" if info[0] == "count" and args[0] == ONE else f"{info[0]}({', '.join(map(shown, args))})"
    if op == "fn":
        if info == "not":
            return f"!({shown(args[0])})"
        if info == "getitem":
            return f"{shown(args[0])}[{shown(args[1])}]"
        info = {"isnull": "isNull", "isnotnull": "isNotNull"}.get(info, info)
    return _common(n, shown, info)


ONE = Node("lit", (), (1, IntegerType()))


# ---- типи ----

INTS = (ByteType, ShortType, IntegerType, LongType)
NUMBERS = (*INTS, FloatType, DoubleType, DecimalType)
STR, INT, LONG, DOUBLE, BOOL, DATE, TIME, NULL = StringType(), IntegerType(), LongType(), DoubleType(), BooleanType(), DateType(), TimestampType(), NullType()
DIGITS = {ByteType: 3, ShortType: 5, IntegerType: 10, LongType: 20}


def is_number(t):
    return isinstance(t, NUMBERS)


def as_decimal(t):
    return t if isinstance(t, DecimalType) else DecimalType(DIGITS[type(t)], 0)


def bounded(p, s):
    """Точність не більша за 38 знаків: Spark жертвує дробовими, але лишає щонайменше 6."""
    return DecimalType(p, s) if p <= 38 else DecimalType(38, max(38 - (p - s), min(s, 6)))


def wider(a, b):
    """Спільний тип двох чисел."""
    if isinstance(a, DoubleType) or isinstance(b, DoubleType):
        return DOUBLE
    if isinstance(a, FloatType) or isinstance(b, FloatType):
        return DOUBLE if isinstance(a, DecimalType) or isinstance(b, DecimalType) else FloatType()
    if isinstance(a, DecimalType) or isinstance(b, DecimalType):
        a, b = as_decimal(a), as_decimal(b)
        scale = max(a.scale, b.scale)
        return bounded(max(a.precision - a.scale, b.precision - b.scale) + scale, scale)
    return a if INTS.index(type(a)) >= INTS.index(type(b)) else b


def common(types, strings=True):
    """Спільний тип значень: coalesce, when, union. Немає спільного: None."""
    out = NULL
    for t in types:
        if isinstance(t, NullType) or t == out:
            continue
        if isinstance(out, NullType):
            out = t
        elif is_number(t) and is_number(out):
            out = wider(out, t)
        elif {type(t), type(out)} == {DateType, TimestampType}:
            out = TIME
        elif isinstance(t, ArrayType) and isinstance(out, ArrayType):
            inner = common([t.elementType, out.elementType], strings)
            if inner is None:
                return None
            out = ArrayType(inner, t.containsNull or out.containsNull)
        elif strings and isinstance(t, StringType) != isinstance(out, StringType) and not isinstance(t, (ArrayType, MapType, StructType)) and not isinstance(out, (ArrayType, MapType, StructType)):
            if BooleanType in (type(t), type(out)):
                return None
            out = STR
        else:
            return None
    return out


def comparable(a, b):
    """До якого типу звести дві сторони порівняння."""
    if isinstance(a, StringType) != isinstance(b, StringType):
        other = b if isinstance(a, StringType) else a
        if isinstance(other, NullType):
            return STR
        return DOUBLE if isinstance(other, (DecimalType, FloatType)) else other if not isinstance(other, (ArrayType, MapType, StructType)) else None
    return common([a, b], False)


# ---- приведення значень ----

_NUMBER = re.compile(r"\s*([+-]?\d+)(?:\.\d*)?\s*\Z")
_DATE = re.compile(r"\s*(\d{4})(?:-(\d{1,2})(?:-(\d{1,2})(?:[ T].*)?)?)?\s*\Z", re.S)
_TIME = re.compile(r"\s*(\d{4})(?:-(\d{1,2})(?:-(\d{1,2})(?:[ T](\d{1,2}):(\d{1,2})(?::(\d{1,2})(?:\.(\d{1,9}))?)?(Z)?)?)?)?\s*\Z")
_BOOLS = {**dict.fromkeys(("t", "true", "y", "yes", "1"), True), **dict.fromkeys(("f", "false", "n", "no", "0"), False)}
EPOCH = datetime.datetime(1970, 1, 1)
BITS = {ByteType: 8, ShortType: 16, IntegerType: 32, LongType: 64}


def to_float(text):
    text = text.strip()
    if "_" in text or text.lower() in ("inf", "+inf", "-inf", "infinity", "+infinity", "-infinity", "nan"):
        return {"nan": math.nan, "-": -math.inf}.get(text.lower() if text.lower() == "nan" else text[:1], math.inf) if "_" not in text else None
    try:
        return float(text)
    except ValueError:
        return None


def to_day(text):
    m = _DATE.match(text)
    try:
        return m and datetime.date(int(m[1]), int(m[2] or 1), int(m[3] or 1))
    except ValueError:
        return None


def to_time(text):
    m = _TIME.match(text)
    try:
        return m and datetime.datetime(int(m[1]), int(m[2] or 1), int(m[3] or 1), int(m[4] or 0), int(m[5] or 0), int(m[6] or 0), int((m[7] or "")[:6].ljust(6, "0")))
    except ValueError:
        return None


def seconds(t):
    return (t - EPOCH).total_seconds()


def _to_int(t):
    bits = BITS[type(t)]
    low, high = -(1 << bits - 1), (1 << bits - 1) - 1

    def convert(v):
        if isinstance(v, str):
            m = _NUMBER.match(v)
            v = int(m[1]) if m else None
            return v if v is not None and low <= v <= high else None
        if isinstance(v, datetime.datetime):
            return math.floor(seconds(v))
        if isinstance(v, float):
            return 0 if math.isnan(v) else high if v > high else low if v < low else int(v)
        v = int(v)
        return v if low <= v <= high else (v - low) % (1 << bits) + low

    return convert


def _to_decimal(t):
    unit = decimal.Decimal(1).scaleb(-t.scale)

    def convert(v):
        try:
            v = decimal.Decimal(v.strip() if isinstance(v, str) else repr(v) if isinstance(v, float) else int(v) if isinstance(v, bool) else v)
            with decimal.localcontext(prec=60):
                v = v.quantize(unit, decimal.ROUND_HALF_UP)
        except (decimal.InvalidOperation, ValueError):
            return None
        return v if v.is_finite() and v.adjusted() < t.precision - t.scale else None if v else v

    return convert


def text_of(v, t):
    """Значення як текст: cast("string"), show()."""
    if v is None:
        return "NULL"
    if isinstance(v, str):
        return v
    if isinstance(v, bool):
        return "true" if v else "false"
    if isinstance(v, float):
        return java_double(v)
    if isinstance(v, decimal.Decimal):
        return format(v, "f")
    if isinstance(v, datetime.datetime):
        return v.strftime("%Y-%m-%d %H:%M:%S") + (f".{v.microsecond:06d}".rstrip("0") if v.microsecond else "")
    if isinstance(v, (bytes, bytearray)):
        return v.decode("utf-8", "replace")
    if isinstance(t, ArrayType):
        return f"[{', '.join(text_of(x, t.elementType) for x in v)}]"
    if isinstance(t, MapType):
        return "{" + ", ".join(f"{text_of(k, t.keyType)} -> {text_of(x, t.valueType)}" for k, x in v.items()) + "}"
    if isinstance(t, StructType):
        return "{" + ", ".join(text_of(x, f.dataType) for x, f in zip(v, t)) + "}"
    return str(v)


def caster(a, b):
    """Перетворення значення типу a на тип b. Однакові типи: None, немає перетворення: False."""
    if a == b or isinstance(a, NullType):
        return None
    if isinstance(b, StringType):
        return lambda v: text_of(v, a)
    if isinstance(a, (ArrayType, MapType, StructType)) or isinstance(b, (ArrayType, MapType, StructType, NullType)):
        if isinstance(a, ArrayType) and isinstance(b, ArrayType):
            inner = caster(a.elementType, b.elementType)
            return None if inner is None else inner and (lambda v: [None if x is None else inner(x) for x in v])
        return None if a.simpleString() == b.simpleString() else False
    if type(b) in BITS:
        return False if isinstance(a, DateType) else _to_int(b)
    if isinstance(b, (DoubleType, FloatType)):
        return False if isinstance(a, DateType) else to_float if isinstance(a, StringType) else seconds if isinstance(a, TimestampType) else float
    if isinstance(b, DecimalType):
        return False if isinstance(a, (DateType, TimestampType)) else _to_decimal(b)
    if isinstance(b, BooleanType):
        return (lambda v: _BOOLS.get(v.strip().lower())) if isinstance(a, StringType) else bool if is_number(a) else False
    if isinstance(b, DateType):
        return to_day if isinstance(a, StringType) else (lambda v: v.date()) if isinstance(a, TimestampType) else False
    if isinstance(b, TimestampType):
        if isinstance(a, StringType):
            return to_time
        if isinstance(a, DateType):
            return lambda v: datetime.datetime(v.year, v.month, v.day)
        return (lambda v: EPOCH + datetime.timedelta(seconds=float(v))) if is_number(a) else False
    return False


def key_of(v):
    """Значення як ключ групи: списки стають кортежами, NaN дорівнює NaN."""
    if isinstance(v, float) and v != v:
        return "\0NaN"
    if isinstance(v, (list, Row)):
        return tuple(key_of(x) for x in v)
    if isinstance(v, dict):
        return tuple((key_of(k), key_of(x)) for k, x in v.items())
    return v


def order_of(v):
    """Значення як ключ сортування: NaN більший за всі числа."""
    if isinstance(v, float):
        return (1, 0.0) if v != v else (0, v)
    if isinstance(v, (list, Row)):
        return [(x is not None, 0 if x is None else order_of(x)) for x in v]
    return v
