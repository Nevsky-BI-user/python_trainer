"""Що робить кожна функція з одним рядком: тип результату і саме обчислення.

Рядок таблиці: назви, типи аргументів, тип результату, дія.
Типи аргументів: s текст, n число, d дробове, i ціле, D дата, T час, b так/ні, a масив,
. будь-що, = усі до спільного типу; зірочка повторює останній.
Порожній аргумент дає порожній результат, якщо не вказано raw.
"""

import calendar
import datetime
import decimal
import json
import math
import re
from collections import namedtuple

from ..errors import AnalysisException, IllegalArgumentException
from .expr import BOOL, DATE, DOUBLE, EPOCH, INT, LONG, STR, TIME, common, key_of, order_of, seconds
from .types import ArrayType, DecimalType, DoubleType, FloatType, MapType, Row

Rule = namedtuple("Rule", "codes out f raw nullable")
RULES = {}


def rule(names, codes, out, f, raw=False, nullable=None):
    """nullable: True завжди може бути порожнім, False ніколи, None як аргументи, функція: за списком аргументів."""
    for name in names.split():
        RULES[name] = Rule(codes, out, f, raw, nullable)


def same(types, nodes=None):
    return types[0]


def shared(types, nodes=None):
    return common(types)


# ---- числа ----


def _decimal(x):
    return x if isinstance(x, decimal.Decimal) else decimal.Decimal(repr(x) if isinstance(x, float) else x)


def _rounder(mode):
    def f(x, scale):
        if isinstance(x, float) and not math.isfinite(x):
            return x
        with decimal.localcontext(prec=60):
            return type(x)(_decimal(x).quantize(decimal.Decimal(1).scaleb(-scale), mode) + 0)

    return f


def _round_type(types, nodes):
    t = types[0]
    if isinstance(t, DecimalType):
        scale = min(t.scale, max(0, nodes[1].info[0]))
        return DecimalType(min(38, t.precision - t.scale + scale + 1), scale)
    return t


def _whole(f):
    """floor і ceil: ціле, а з другим аргументом десяткове."""
    def go(x, scale=None):
        if scale is None:
            return None if isinstance(x, float) and not math.isfinite(x) else int(f(x))
        with decimal.localcontext(prec=60):
            return _decimal(x).quantize(decimal.Decimal(1).scaleb(-scale), decimal.ROUND_FLOOR if f is math.floor else decimal.ROUND_CEILING)

    return go


def _whole_type(types, nodes):
    return LONG if len(types) == 1 else DecimalType(30, max(0, nodes[1].info[0]))


def _log(x, base=None):
    if x <= 0:
        return None
    return math.log(x) if base is None else math.log10(x) if base == 10 else math.log(x) / math.log(base)


def _pow(x, y):
    try:
        out = math.pow(x, y)
    except OverflowError:
        return math.inf
    except ValueError:
        return math.nan
    return out


def _exp(x):
    try:
        return math.exp(x)
    except OverflowError:
        return math.inf


rule("abs", "n", same, abs)
rule("negative minus", "n", same, lambda x: -x)
rule("positive plus", "n", same, lambda x: x)
rule("round", "ni", _round_type, _rounder(decimal.ROUND_HALF_UP), nullable=True)
rule("bround", "ni", _round_type, _rounder(decimal.ROUND_HALF_EVEN), nullable=True)
rule("floor FLOOR", "ni", _whole_type, _whole(math.floor), nullable=True)
rule("ceil CEIL ceiling", "ni", _whole_type, _whole(math.ceil), nullable=True)
rule("SQRT sqrt", "d", DOUBLE, lambda x: math.sqrt(x) if x >= 0 else math.nan, nullable=True)
rule("POWER power pow", "dd", DOUBLE, _pow, nullable=True)
rule("EXP exp", "d", DOUBLE, _exp, nullable=True)
rule("ln", "d", DOUBLE, _log, nullable=True)
rule("LOG log", "dd", DOUBLE, lambda a, b=None: _log(a) if b is None else _log(b, a), nullable=True)
rule("LOG10 log10", "d", DOUBLE, lambda x: _log(x, 10), nullable=True)
rule("SIGNUM signum sign", "d", DOUBLE, lambda x: float((x > 0) - (x < 0)), nullable=True)
rule("isnan", "d", BOOL, lambda x: x is not None and x != x, raw=True, nullable=False)
rule("greatest", "=*", shared, lambda *v: max((x for x in v if x is not None), key=order_of, default=None), raw=True, nullable=all)
rule("least", "=*", shared, lambda *v: min((x for x in v if x is not None), key=order_of, default=None), raw=True, nullable=all)

# ---- пропуски ----


def _first(*values):
    return next((v for v in values if v is not None), None)


rule("coalesce ifnull nvl", "=*", shared, _first, raw=True, nullable=all)
rule("zeroifnull", "=*", shared, lambda x: 0 if x is None else x, raw=True, nullable=False)
rule("nvl2", ".==", lambda t, n: common(t[1:]), lambda a, b, c: c if a is None else b, raw=True, nullable=lambda n: n[1] or n[2])
rule("nullif", "==", same, lambda a, b: None if a == b else a, raw=True, nullable=True)
rule("if", "b==", lambda t, n: common(t[1:]), lambda c, a, b: a if c else b, raw=True, nullable=lambda n: n[1] or n[2])
rule("isnull", ".", BOOL, lambda x: x is None, raw=True, nullable=False)
rule("isnotnull", ".", BOOL, lambda x: x is not None, raw=True, nullable=False)

# ---- рядки ----


def _substring(s, pos, size=None):
    start = pos - 1 if pos > 0 else len(s) + pos if pos < 0 else 0
    return s[max(start, 0):None if size is None else max(start + size, 0)]


def _pad(left):
    def f(s, size, pad=" "):
        if len(s) >= size or not pad:
            return s[:max(size, 0)]
        fill = (pad * size)[:size - len(s)]
        return fill + s if left else s + fill

    return f


def _regex(pattern):
    try:
        return re.compile(pattern)
    except re.error:
        raise IllegalArgumentException(f"[INVALID_PARAMETER_VALUE.PATTERN] The value of parameter(s) `regexp` is invalid: '{pattern}'. SQLSTATE: 22023") from None


def _split(s, pattern, limit=-1):
    out, start = [], 0
    for m in _regex(pattern).finditer(s):
        if limit > 0 and len(out) == limit - 1:
            break
        if m.end() == 0:
            continue
        out.append(s[start:m.start()])
        start = m.end()
    out.append(s[start:])
    return out[:-1] if out[-1] == "" and pattern == "" else out


def _like(pattern):
    out, i = "", 0
    while i < len(pattern):
        ch = pattern[i]
        if ch == "\\" and i + 1 < len(pattern):
            i += 1
            out += re.escape(pattern[i])
        else:
            out += ".*" if ch == "%" else "." if ch == "_" else re.escape(ch)
        i += 1
    return out


def _extract(s, pattern, idx=1):
    regex = _regex(pattern)
    if idx > regex.groups:
        raise IllegalArgumentException(f"[INVALID_PARAMETER_VALUE.REGEX_GROUP_INDEX] The value of parameter(s) `idx` in `regexp_extract` is invalid: Expects group index between 0 and {regex.groups}, but got {idx}. SQLSTATE: 22023")
    m = regex.search(s)
    return (m[idx] or "") if m else ""


def _format(pattern, *values):
    out, values = "", list(values)
    for part in re.split(r"(%[-+0, #]*\d*(?:\.\d+)?[a-zA-Z%])", pattern):
        if not re.fullmatch(r"%[-+0, #]*\d*(?:\.\d+)?[a-zA-Z%]", part):
            out += part
        elif part[-1] in "%n":
            out += "%" if part[-1] == "%" else "\n"
        else:
            v = values.pop(0) if values else None
            if v is None:
                out += ("%" + re.sub(r"\.\d+|[^\d-]", "", part[:-1]).lstrip("0") + "s") % "null"
            elif part[-1] in "sS":
                out += part % _text(v)
            elif "," in part:
                spec = part[1:].replace("-", "<")
                out += format(v, ("," + spec.replace(",", "")) if not spec[0].isdigit() else spec.replace(",", "").rstrip("fd").split(".")[0] + "," + ("." + spec.split(".")[1] if "." in spec else part[-1]))
            else:
                out += part % v
    return out


def _text(v):
    from .expr import text_of

    return text_of(v, None) if not isinstance(v, (list, dict, Row)) else str(v)


def _format_number(x, digits):
    if isinstance(digits, str):
        raise AnalysisException("format_number з текстовим шаблоном тренажер не виконує: вкажи кількість знаків числом")
    with decimal.localcontext(prec=60):
        return None if digits < 0 else f"{_decimal(x).quantize(decimal.Decimal(1).scaleb(-digits), decimal.ROUND_HALF_EVEN):,f}"


def _concat_ws(sep, *values):
    if sep is None:
        return None
    parts = []
    for v in values:
        parts += [x for x in v if x is not None] if isinstance(v, list) else [] if v is None else [v]
    return sep.join(parts)


def _path(text, path):
    try:
        value = json.loads(text)
    except ValueError:
        return None
    if not path.startswith("$"):
        return None
    for name, index in re.findall(r"\.([^.\[]+)|\[(\d+)\]", path[1:]):
        try:
            value = value[name] if name else value[int(index)]
        except (KeyError, IndexError, TypeError):
            return None
    return value if isinstance(value, str) or value is None else json.dumps(value, ensure_ascii=False, separators=(",", ":"))


rule("upper ucase", "s", STR, str.upper)
rule("lower lcase", "s", STR, str.lower)
rule("initcap", "s", STR, lambda s: re.sub(r"(^|\s)(\S)", lambda m: m[1] + m[2].upper(), s.lower()))
rule("length len char_length character_length", "s", INT, len)
rule("trim", "ss", STR, lambda s, what=" ": s.strip(what))
rule("ltrim", "ss", STR, lambda s, what=" ": s.lstrip(what))
rule("rtrim", "ss", STR, lambda s, what=" ": s.rstrip(what))
rule("repeat", "si", STR, lambda s, n: s * max(n, 0))
rule("lpad", "sis", STR, _pad(True))
rule("rpad", "sis", STR, _pad(False))
rule("left", "si", STR, lambda s, n: s[:max(n, 0)])
rule("right", "si", STR, lambda s, n: s[-n:] if n > 0 else "")
rule("concat", "s*", STR, lambda *v: "".join(v))
rule("concat_ws", "s+*", STR, _concat_ws, raw=True, nullable=lambda n: n[0])
rule("substring substr", "sii", STR, _substring)
rule("split", "ssi", ArrayType(STR, False), _split)
rule("replace", "sss", STR, lambda s, a, b="": s.replace(a, b) if a else s)
rule("translate", "sss", STR, lambda s, a, b: s.translate({ord(x): b[i] if i < len(b) else None for i, x in reversed(list(enumerate(a)))}))
rule("regexp_replace", "sssi", STR, lambda s, p, r, pos=1: s[:pos - 1] + _regex(p).sub(re.sub(r"\$(\d)", r"\\g<\1>", r.replace("\\", "\\\\")), s[pos - 1:]))
rule("regexp_extract", "ssi", STR, _extract)
rule("instr", "ss", INT, lambda s, what: s.find(what) + 1)
rule("locate position", "ssi", INT, lambda what, s, pos=1: s.find(what, pos - 1) + 1 if pos > 0 else 0)
rule("contains", "ss", BOOL, lambda s, what: what in s)
rule("startswith", "ss", BOOL, str.startswith)
rule("endswith", "ss", BOOL, str.endswith)
rule("like", "ss", BOOL, lambda s, p: re.fullmatch(_like(p), s, re.S) is not None)
rule("ilike", "ss", BOOL, lambda s, p: re.fullmatch(_like(p), s, re.S | re.I) is not None)
rule("RLIKE rlike regexp regexp_like", "ss", BOOL, lambda s, p: _regex(p).search(s) is not None)
rule("format_number", "n.", STR, _format_number, nullable=True)
rule("format_string printf", "s.*", STR, _format, raw=True, nullable=lambda n: n[0])
rule("get_json_object", "ss", STR, _path, nullable=True)

# ---- дати ----

MONTHS, DAYS = calendar.month_name, ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"]
_TOKEN = re.compile(r"'((?:[^']|'')*)'|([A-Za-z])\2*|[^A-Za-z']+")
_FORMATS = {
    "y": lambda t, n: f"{t.year % 100:02d}" if n == 2 else f"{t.year:0{n}d}",
    "M": lambda t, n: MONTHS[t.month] if n == 4 else MONTHS[t.month][:3] if n == 3 else f"{t.month:0{n}d}",
    "d": lambda t, n: f"{t.day:0{n}d}", "H": lambda t, n: f"{t.hour:0{n}d}", "h": lambda t, n: f"{t.hour % 12 or 12:0{n}d}",
    "m": lambda t, n: f"{t.minute:0{n}d}", "s": lambda t, n: f"{t.second:0{n}d}", "S": lambda t, n: f"{t.microsecond:06d}".ljust(n, "0")[:n],
    "E": lambda t, n: DAYS[t.weekday()] if n == 4 else DAYS[t.weekday()][:3], "a": lambda t, n: "PM" if t.hour > 11 else "AM",
    "D": lambda t, n: f"{t.timetuple().tm_yday:0{n}d}", "Q": lambda t, n: f"Q{(t.month + 2) // 3}" if n == 3 else f"{(t.month + 2) // 3:0{n}d}",
}
_FORMATS["L"] = _FORMATS["M"]
_NAMED = {"M": "month", "d": "day", "H": "hour", "h": "half", "m": "minute", "s": "second", "S": "fraction", "a": "noon"}


def _tokens(pattern):
    for m in _TOKEN.finditer(pattern):
        if m[2] is None:
            yield None, (m[1].replace("''", "'") or "'") if m[1] is not None else m[0]
        elif m[2] not in _FORMATS:
            raise IllegalArgumentException(f"[INVALID_DATETIME_PATTERN.ILLEGAL_CHARACTER] Unrecognized datetime pattern: '{pattern}'. Illegal pattern character found in datetime pattern: '{m[2]}'. SQLSTATE: 22007")
        else:
            yield m[2], len(m[0])


def date_format(t, pattern):
    return "".join(size if letter is None else _FORMATS[letter](t, size) for letter, size in _tokens(pattern))


def parse_time(text, pattern):
    """Текст за шаблоном Java -> час; не збігається: None."""
    regex, names = "", {}
    for letter, size in _tokens(pattern):
        if letter is None:
            regex += re.escape(size)
            continue
        if letter == "y":
            regex += f"(?P<year>{r'\d{2}' if size == 2 else r'\d{4}'})"
            names["short"] = size == 2
        elif letter in "ML" and size > 2:
            regex += r"(?P<word>[A-Za-z]+)"
            names["full"] = size == 4
        elif letter == "a":
            regex += r"(?P<noon>[AaPp][Mm])"
        elif letter in _NAMED:
            regex += f"(?P<{_NAMED['M' if letter == 'L' else letter]}>\\d{{{size if size > 1 else '1,2' if letter != 'S' else '1,9'}}})"
        else:
            regex += r"[A-Za-z]+" if letter == "E" else r"\d+"
    m = re.fullmatch(regex, text)
    if not m:
        return None
    g = m.groupdict()
    year, month = int(g.get("year") or 1970) + (2000 if names.get("short") else 0), int(g.get("month") or 1)
    if g.get("word"):
        known = [n.lower() if names["full"] else n[:3].lower() for n in MONTHS]
        if g["word"].lower() not in known:
            return None
        month = known.index(g["word"].lower())
    hour = int(g.get("hour") or 0)
    if g.get("half"):
        hour = int(g["half"]) % 12 + (12 if (g.get("noon") or "").lower() == "pm" else 0)
    try:
        return datetime.datetime(year, month, int(g.get("day") or 1), hour, int(g.get("minute") or 0), int(g.get("second") or 0), int((g.get("fraction") or "")[:6].ljust(6, "0")))
    except ValueError:
        return None


def _to_date(value, pattern=None):
    if pattern is None or not isinstance(value, str):
        return value.date() if isinstance(value, datetime.datetime) else value
    t = parse_time(value, pattern)
    return t and t.date()


def _to_time(value, pattern=None):
    return parse_time(value, pattern) if pattern is not None and isinstance(value, str) else value


def _months(day, n):
    total = day.year * 12 + day.month - 1 + n
    year, month = total // 12, total % 12 + 1
    return datetime.date(year, month, min(day.day, calendar.monthrange(year, month)[1]))


def _last(day):
    return day.replace(day=calendar.monthrange(day.year, day.month)[1])


def _between(a, b, rounded=True):
    whole = (a.year - b.year) * 12 + a.month - b.month
    if a.day == b.day or (a.date() == _last(a.date()) and b.date() == _last(b.date())):
        return float(whole)
    inside = lambda t: t.day * 86400 + t.hour * 3600 + t.minute * 60 + t.second  # noqa: E731
    out = whole + (inside(a) - inside(b)) / (31 * 86400)
    return float(decimal.Decimal(repr(out)).quantize(decimal.Decimal("1e-8"), decimal.ROUND_HALF_UP)) if rounded else out


_UNITS = {"year": "year", "yyyy": "year", "yy": "year", "quarter": "quarter", "month": "month", "mon": "month", "mm": "month", "week": "week",
          "day": "day", "dd": "day", "hour": "hour", "minute": "minute", "second": "second"}


def _floor_time(unit, t):
    unit = _UNITS.get(unit.lower())
    if unit is None:
        return None
    if unit in ("hour", "minute", "second"):
        return t.replace(microsecond=0, second=t.second if unit == "second" else 0, minute=0 if unit == "hour" else t.minute)
    t = t.replace(hour=0, minute=0, second=0, microsecond=0)
    if unit == "week":
        return t - datetime.timedelta(days=t.weekday())
    if unit != "day":
        t = t.replace(day=1, month={"year": 1, "quarter": (t.month - 1) // 3 * 3 + 1}.get(unit, t.month))
    return t


def _floor_date(day, unit):
    unit = _UNITS.get(unit.lower())
    return None if unit in (None, "day", "hour", "minute", "second") else _floor_time(unit, datetime.datetime(day.year, day.month, day.day)).date()


def _next_day(day, name):
    known = [d[:n].lower() for d in DAYS for n in (2, 3, len(d))]
    if name.lower() not in known:
        return None
    return day + datetime.timedelta(days=(known.index(name.lower()) // 3 - day.weekday() - 1) % 7 + 1)


def _make_date(y, m, d):
    try:
        return datetime.date(y, m, d)
    except ValueError:
        return None


rule("current_date curdate", "", DATE, datetime.date.today)
rule("current_timestamp now", "", TIME, lambda: datetime.datetime.now(datetime.timezone.utc).replace(tzinfo=None))
rule("to_date", "@s", DATE, _to_date, nullable=True)
rule("date", "D", DATE, lambda d: d)
rule("to_timestamp", "%s", TIME, _to_time, nullable=True)
rule("year", "D", INT, lambda d: d.year)
rule("quarter", "D", INT, lambda d: (d.month + 2) // 3)
rule("month", "D", INT, lambda d: d.month)
rule("day dayofmonth", "D", INT, lambda d: d.day)
rule("dayofweek", "D", INT, lambda d: d.isoweekday() % 7 + 1)
rule("weekday", "D", INT, lambda d: d.weekday())
rule("dayofyear", "D", INT, lambda d: d.timetuple().tm_yday)
rule("weekofyear", "D", INT, lambda d: d.isocalendar()[1])
rule("hour", "T", INT, lambda t: t.hour)
rule("minute", "T", INT, lambda t: t.minute)
rule("second", "T", INT, lambda t: t.second)
rule("date_add dateadd", "Di", DATE, lambda d, n: d + datetime.timedelta(days=n))
rule("date_sub", "Di", DATE, lambda d, n: d - datetime.timedelta(days=n))
rule("datediff date_diff", "DD", INT, lambda a, b: (a - b).days)
rule("add_months", "Di", DATE, _months)
rule("months_between", "TTb", DOUBLE, _between)
rule("last_day", "D", DATE, _last)
rule("next_day", "Ds", DATE, _next_day, nullable=True)
rule("trunc", "Ds", DATE, _floor_date, nullable=True)
rule("date_trunc", "sT", TIME, _floor_time, nullable=True)
rule("date_format", "Ts", STR, date_format)
rule("make_date", "iii", DATE, _make_date, nullable=True)
rule("unix_timestamp to_unix_timestamp", "%s", LONG, lambda v, p="yyyy-MM-dd HH:mm:ss": (lambda t: None if t is None else math.floor(seconds(t)))(_to_time(v, p)), nullable=True)
rule("from_unixtime", "ls", STR, lambda n, p="yyyy-MM-dd HH:mm:ss": date_format(EPOCH + datetime.timedelta(seconds=n), p))

# ---- масиви ----


def _item(types, nodes):
    t = types[0]
    return t.elementType if isinstance(t, ArrayType) else t.valueType if isinstance(t, MapType) else None


def _get(box, key):
    if isinstance(box, dict):
        return box.get(key)
    return box[key] if 0 <= key < len(box) else None


def _element(box, key):
    if isinstance(box, dict):
        return box.get(key)
    if key == 0:
        raise AnalysisException("[INVALID_INDEX_OF_ZERO] The index 0 is invalid. An index shall be either < 0 or > 0 (the first element has index 1). SQLSTATE: 22003")
    return _get(box, key - 1 if key > 0 else len(box) + key)


def _has(box, value):
    return True if any(x is not None and key_of(x) == key_of(value) for x in box) else None if None in box else False


def _distinct(box):
    seen = {}
    for x in box:
        seen.setdefault(key_of(x), x)
    return list(seen.values())


def _sorted(box, up=True):
    full = sorted((x for x in box if x is not None), key=order_of, reverse=not up)
    empty = [None] * (len(box) - len(full))
    return empty + full if up else full + empty


rule("array", "=*", lambda t, n: ArrayType(common(t), False), lambda *v: list(v), raw=True, nullable=False)
rule("map", ".*", lambda t, n: MapType(common(t[::2]), common(t[1::2])), lambda *v: dict(zip(v[::2], v[1::2])), raw=True, nullable=False)
rule("size cardinality", ".", INT, lambda x: -1 if x is None else len(x), raw=True, nullable=False)
rule("reverse", "?", same, lambda x: x[::-1])
rule("getitem", "..", _item, _get, nullable=True)
rule("element_at", "..", _item, _element, nullable=True)
rule("array_contains", "a.", BOOL, _has)
rule("array_distinct", "a", same, _distinct)
rule("array_join", "ass", STR, lambda box, sep, empty=None: sep.join(empty if x is None else _text(x) for x in box if x is not None or empty is not None))
rule("sort_array", "ab", same, _sorted)
rule("array_max", "a", _item, lambda box: max((x for x in box if x is not None), key=order_of, default=None), nullable=True)
rule("array_min", "a", _item, lambda box: min((x for x in box if x is not None), key=order_of, default=None), nullable=True)

# ---- підсумки: з усіх непорожніх значень групи одне ----


def total(values):
    out = None
    for v in values:
        out = v if out is None else out + v
    return out


def _avg(values):
    return total(values) / len(values) if values else None


def _spread(power, sample):
    """Дисперсія тим самим покроковим способом, що у Spark: збігаються й останні знаки."""
    def f(values):
        n, mean, m2 = 0, 0.0, 0.0
        for v in values:
            n += 1
            delta = v - mean
            step = delta / n
            mean += step
            m2 += delta * (delta - step)
        if n <= sample:
            return None
        return math.pow(m2 / (n - sample), power)

    return f


def _corr(pairs):
    n, mx, my, ck, xk, yk = 0, 0.0, 0.0, 0.0, 0.0, 0.0
    for x, y in pairs:
        if x is None or y is None:
            continue
        n += 1
        dx, dy = x - mx, y - my
        mx, my = mx + dx / n, my + dy / n
        ck, xk, yk = ck + dx * (y - my), xk + dx * (x - mx), yk + dy * (y - my)
    return ck / math.sqrt(xk * yk) if xk * yk > 0 else None


def _median(values):
    if not values:
        return None
    values = sorted(values)
    at = (len(values) - 1) * 0.5
    low, high = math.floor(at), math.ceil(at)
    return values[low] if low == high else (high - at) * values[low] + (at - low) * values[high]


def nth(values, share):
    """Значення, до якого доходить частка share впорядкованого ряду."""
    if not values:
        return None
    values = sorted(values, key=order_of)
    return values[max(math.ceil(share * len(values)) - 1, 0)]


def _percentile(rows):
    share = rows[0][1] if rows else 0.5
    values = [r[0] for r in rows if r[0] is not None]
    return [nth(values, s) for s in share] if isinstance(share, list) else nth(values, share)


def _by(pick):
    def f(pairs):
        pairs = [p for p in pairs if p[1] is not None]
        return pick(pairs, key=lambda p: order_of(p[1]))[0] if pairs else None

    return f


def _sum_type(types):
    t = types[0]
    return DecimalType(min(38, t.precision + 10), t.scale) if isinstance(t, DecimalType) else DOUBLE if isinstance(t, (DoubleType, FloatType)) else LONG


Total = namedtuple("Total", "codes out f nullable whole")  # whole: дія бачить усі рядки групи, разом із порожніми
TOTALS = {
    "count": Total(".*", LONG, len, False, False),
    "approx_count_distinct": Total(".", LONG, lambda v: len({key_of(x) for x in v}), False, False),
    "sum": Total("n", _sum_type, total, True, False),
    "avg": Total("n", lambda t: DecimalType(min(38, t[0].precision + 4), min(38, t[0].scale + 4)) if isinstance(t[0], DecimalType) else DOUBLE, _avg, True, False),
    "min": Total(".", same, lambda v: min(v, key=order_of, default=None), True, False),
    "max": Total(".", same, lambda v: max(v, key=order_of, default=None), True, False),
    "median": Total("d", DOUBLE, _median, True, False),
    "stddev": Total("d", DOUBLE, _spread(0.5, 1), True, False),
    "stddev_pop": Total("d", DOUBLE, _spread(0.5, 0), True, False),
    "variance": Total("d", DOUBLE, _spread(1, 1), True, False),
    "var_pop": Total("d", DOUBLE, _spread(1, 0), True, False),
    "corr": Total("dd", DOUBLE, _corr, True, True),
    "percentile_approx": Total("n..", lambda t: ArrayType(t[0], False) if isinstance(t[1], ArrayType) else t[0], _percentile, True, True),
    "first": Total(".", same, lambda v: v[0][0] if v else None, True, True),
    "last": Total(".", same, lambda v: v[-1][0] if v else None, True, True),
    "max_by": Total("..", same, _by(max), True, True),
    "min_by": Total("..", same, _by(min), True, True),
    "collect_list": Total(".", lambda t: ArrayType(t[0], False), list, False, False),
    "collect_set": Total(".", lambda t: ArrayType(t[0], False), _distinct, False, False),
}
for _new, _old in {"mean": "avg", "std": "stddev", "stddev_samp": "stddev", "var_samp": "variance", "approx_percentile": "percentile_approx", "any_value": "first",
                   "first_value": "first", "last_value": "last", "array_agg": "collect_list"}.items():
    TOTALS[_new] = TOTALS[_old]
RANKED = {"row_number", "rank", "dense_rank", "percent_rank", "cume_dist", "ntile", "lag", "lead"}
