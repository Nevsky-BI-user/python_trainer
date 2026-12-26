"""Рушій: назви колонок -> місця в рядку, дерево виразу -> функція від рядка, групи й вікна.

Таблиця тут список кортежів. Перевірка назв і типів іде одразу, рахується все пізніше.
"""

import datetime
import decimal
import itertools
import math
from collections import namedtuple
from operator import itemgetter

from ..errors import AnalysisException, PythonException, unresolved_column
from .catalog import RANKED, RULES, TOTALS
from .expr import (
    ATTR_NAMES, BOOL, DATE, DOUBLE, FAR, INT, INTS, LONG, NULL, STR, TIME, Node, as_decimal, bounded, caster,
    common, comparable, is_number, key_of, order_of, pretty, wider, window_parts, _to_int, _to_decimal,
)
from .types import ArrayType, BooleanType, DateType, DecimalType, DoubleType, FloatType, MapType, NullType, Row, StringType, StructField, StructType, TimestampType

C = namedtuple("C", "f type nullable")
ids = itertools.count(1)


class Attr:
    """Колонка таблиці. id лишається тим самим, поки колонку передають далі без змін."""

    __slots__ = ("id", "name", "type", "nullable", "quals", "also")

    def __init__(self, name, type, nullable=True, id=None, quals=(), also=frozenset()):
        self.id = next(ids) if id is None else id
        self.name, self.type, self.nullable, self.quals, self.also = name, type, nullable, quals, also
        ATTR_NAMES[self.id] = name

    def copy(self, **changes):
        return Attr(**{**{k: getattr(self, k) for k in self.__slots__}, **changes})

    def fresh(self, **changes):
        return Attr(**{"name": self.name, "type": self.type, "nullable": self.nullable, **changes})


def sql_type(t):
    return f'"{t.simpleString().upper()}"'


def mismatch(kind, n, why):
    return AnalysisException(f'[DATATYPE_MISMATCH.{kind}] Cannot resolve "{pretty(n)}" due to data type mismatch: {why}. SQLSTATE: 42K09;')


def wrong_input(n, i, want, got, arg):
    place = ("first", "second", "third", "fourth", "fifth")[min(i, 4)]
    return mismatch("UNEXPECTED_INPUT_TYPE", n, f'The {place} parameter requires the {want} type, however "{pretty(arg)}" has the type {sql_type(got)}')


def find(n, op, inside=()):
    """Вузли виду op; у вузли видів inside не заходить."""
    if n.op == op:
        yield n
    if n.op not in inside:
        for a in n.args:
            yield from find(a, op, inside)


def totals_in(n):
    """Підсумки (sum, count), що рахуються групуванням, а не вікном."""
    if n.op == "agg":
        yield n
    for a in n.args[0].args + n.args[1:] if n.op == "win" else n.args:
        yield from totals_in(a)


# ---- назви ----


def candidates(attrs, single):
    quals = {a.quals for a in attrs}
    plain = single and len(quals) == 1
    return [a.name if plain or not a.quals else f"{a.quals[-1]}.{a.name}" for a in attrs]


def look_up(parts, attrs):
    """Колонка за назвою: city, a.city або поле структури s.city."""
    name = parts[-1].lower()
    hits = [a for a in attrs if a.name.lower() == name and (len(parts) == 1 or parts[-2].lower() in (q.lower() for q in a.quals))]
    if not hits and len(parts) > 1:
        try:
            inner = look_up(parts[:-1], attrs)
        except AnalysisException:
            inner = None
        if inner is not None:
            return Node("field", (inner,), parts[-1])
    if not hits:
        raise unresolved_column(".".join(parts), candidates(attrs, len(parts) == 1))
    if len({a.id for a in hits}) > 1:
        options = ", ".join(sorted(".".join(f"`{p}`" for p in (*a.quals[-1:], a.name)) for a in hits))
        raise AnalysisException(f"[AMBIGUOUS_REFERENCE] Reference `{'`.`'.join(parts)}` is ambiguous, could be: [{options}]. SQLSTATE: 42704")
    ATTR_NAMES[hits[0].id] = hits[0].name  # у цій таблиці колонку могли назвати інакше
    return Node("attr", (), hits[0].id)


def resolve(n, attrs, clash=frozenset()):
    """Замінює назви номерами колонок. clash: таблиці, які є з обох боків з'єднання."""
    if n.op == "col":
        return look_up(n.info, attrs)
    if n.op == "attr" and isinstance(n.info, tuple):
        for a in attrs:
            if n.info[::-1] in a.also:
                return Node("attr", (), a.id)
        if n.info[1] in clash:
            raise AnalysisException(
                f"Column {pretty(n)} are ambiguous. It's probably because you joined several Datasets together, and some of these Datasets are the same. This column points to one of the "
                "Datasets but Spark is unable to figure out which one. Please alias the Datasets with different names via `Dataset.as` before joining them, and specify the column using "
                'qualified name, e.g. `df.as("a").join(df.as("b"), $"a.id" > $"b.id")`. You can also set spark.sql.analyzer.failAmbiguousSelfJoin to false to disable this check.'
            )
        if all(a.id != n.info[0] for a in attrs):
            same = [a.name for a in attrs if a.name == pretty(n)]
            raise AnalysisException(
                f'[MISSING_ATTRIBUTES.RESOLVED_ATTRIBUTE_{"APPEAR_IN_OPERATION" if same else "MISSING_FROM_INPUT"}] Resolved attribute(s) "{pretty(n)}" missing from '
                + ", ".join(f'"{a.name}"' for a in attrs) + (f' in operator. Attribute(s) with the same name appear in the operation: "{same[0]}".\nPlease check if the right attribute(s) are used' if same else " in operator")
                + ". SQLSTATE: XX000;"
            )
        return Node("attr", (), n.info[0])
    if n.op == "sql":
        return resolve(n.args[0], attrs, clash)
    if any(a.op == "star" for a in n.args):
        n = n._replace(args=tuple(b for a in n.args for b in ([Node("attr", (), x.id) for x in attrs] if a.op == "star" else [a])))
    if n.op == "fn" and n.info == "getitem" and n.args[1].op == "lit" and isinstance(n.args[1].info[0], str):
        box = resolve(n.args[0], attrs, clash)
        if box.op == "attr" and isinstance(next(a for a in attrs if a.id == box.info).type, StructType):
            return Node("field", (box,), n.args[1].info[0])
    return n._replace(args=tuple(resolve(a, attrs, clash) for a in n.args)) if n.args else n


# ---- вираз -> функція ----


class Scope:
    """Звідки вираз бере значення: колонки рядка й уже пораховані підсумки та вікна."""

    def __init__(self, attrs, slots=None, width=None, source=None, grouped=None):
        self.attrs = {a.id: (i, a.type, a.nullable) for i, a in reversed(list(enumerate(attrs)))}
        self.source = source or {a.id: a for a in attrs}
        self.slots, self.width, self.grouped = dict(slots or {}), len(attrs) if width is None else width, grouped

    def add(self, n, type, nullable):
        self.slots[n] = (self.width, type, nullable)
        self.width += 1


def convert(c, to, n=None):
    """Те саме значення, зведене до типу to."""
    cast = caster(c.type, to)
    if cast is None:
        return c if isinstance(c.type, type(to)) else c._replace(type=to)
    if cast is False:
        raise mismatch("CAST_WITHOUT_SUGGESTION", n, f"cannot cast {sql_type(c.type)} to {sql_type(to)}")
    f = c.f

    def go(row):
        v = f(row)
        return None if v is None else cast(v)

    return C(go, to, c.nullable or isinstance(c.type, StringType) and not isinstance(to, StringType))


def compile(n, scope):
    if n in scope.slots:
        i, kind, nullable = scope.slots[n]
        return C(itemgetter(i), kind, nullable)
    return HANDLERS[n.op](n, scope)


def _attr(n, scope):
    if n.info not in scope.attrs:
        if scope.grouped == "all":
            raise AnalysisException("[MISSING_GROUP_BY] The query does not include a GROUP BY clause. Add GROUP BY or turn it into the window functions using OVER clauses. SQLSTATE: 42803;")
        name = pretty(n)
        raise AnalysisException(
            f'[MISSING_AGGREGATION] The non-aggregating expression "{name}" is based on columns which are not participating in the GROUP BY clause.\n'
            f'Add the columns or the expression to the GROUP BY, aggregate the expression, or use "any_value({name})" if you do not care which of the values within a group is returned. SQLSTATE: 42803;'
        )
    i, kind, nullable = scope.attrs[n.info]
    return C(itemgetter(i), kind, nullable)


def _lit(n, scope):
    value, kind = n.info
    return C(lambda row: value, kind, value is None)


def _cast(n, scope):
    return convert(compile(n.args[0], scope), n.info, n)


def _case(n, scope):
    args = [compile(a, scope) for a in n.args]
    pairs, last = len(args) // 2, args[-1] if len(args) % 2 else None
    values = [args[2 * i + 1] for i in range(pairs)] + ([last] if last else [])
    for i in range(pairs):
        if not isinstance(args[2 * i].type, (BooleanType, NullType)):
            raise mismatch("UNEXPECTED_INPUT_TYPE", n, f'The {("first", "second", "third")[min(2 * i, 2)]} parameter requires the "BOOLEAN" type, however "{pretty(n.args[2 * i])}" has the type {sql_type(args[2 * i].type)}')
    kind = common([v.type for v in values])
    if kind is None:
        raise mismatch("DATA_DIFF_TYPES", n, f"Input to `casewhen` should all be the same type, but it's [{', '.join(sql_type(v.type) for v in values)}]")
    values = [convert(v, kind, n).f for v in values]
    tests, nullable = [args[2 * i].f for i in range(pairs)], any(v.nullable for v in args[1::2]) or last is None or last.nullable
    branches, other = list(zip(tests, values)), values[-1] if last else lambda row: None

    def go(row):
        for test, value in branches:
            if test(row):
                return value(row)
        return other(row)

    return C(go, kind, nullable)


def _field(n, scope):
    c, name = compile(n.args[0], scope), n.info
    if not isinstance(c.type, StructType):
        raise AnalysisException(f'[INVALID_EXTRACT_BASE_FIELD_TYPE] Can\'t extract a value from "{pretty(n.args[0])}". Need a complex type [STRUCT, ARRAY, MAP] but got {sql_type(c.type)}. SQLSTATE: 42000;')
    names = [f.name.lower() for f in c.type]
    if name.lower() not in names:
        raise AnalysisException(f"[FIELD_NOT_FOUND] No such struct field `{name}` in {', '.join(f'`{f.name}`' for f in c.type)}. SQLSTATE: 42704;")
    i, f = names.index(name.lower()), c.f
    return C(lambda row: None if (v := f(row)) is None else v[i], c.type.fields[i].dataType, True)


def _udf(n, scope):
    (f, kind), args = n.info, [compile(a, scope).f for a in n.args]
    accept = {int: INTS, bool: (BooleanType,), float: (DoubleType, FloatType), datetime.datetime: (TimestampType,), datetime.date: (DateType,), decimal.Decimal: (DecimalType,), list: (ArrayType,), dict: (MapType, StructType), tuple: (StructType,)}

    def go(row):
        try:
            v = f(*[a(row) for a in args])
        except Exception as e:
            raise PythonException(f"\n  An exception was thrown from the Python worker. Please see the stack trace below.\n{type(e).__name__}: {e}") from None
        if v is None:
            return None
        if hasattr(v, "item"):
            v = v.item()
        if isinstance(kind, StringType):
            return v if isinstance(v, str) else str(v).lower() if isinstance(v, bool) else str(v)
        # Значення не того типу, що оголошено, Spark мовчки робить порожнім.
        return v if isinstance(kind, accept.get(type(v), ())) else None

    return C(go, kind, True)


def _scalar(n, scope):
    df = n.info

    def go(row):
        rows = df._rows()
        if len(rows) > 1:
            raise AnalysisException("[SCALAR_SUBQUERY_TOO_MANY_ROWS] More than one row returned by a subquery used as an expression. SQLSTATE: 21000")
        return rows[0][0] if rows else None

    return C(go, df._attrs[0].type, True)


def _listed(n, scope):
    c, df = compile(n.args[0], scope), n.info
    kind = common([c.type, df._attrs[0].type])
    left, right, box = convert(c, kind, n).f, convert(C(itemgetter(0), df._attrs[0].type, True), kind, n).f, []

    def go(row):
        if not box:
            values = [right(r) for r in df._rows()]
            box.extend((set(map(key_of, values)), None in values))
        v = left(row)
        return None if v is None and box[0] else key_of(v) in box[0] or (None if box[1] else False)

    return C(go, BOOL, True)


def _no_window(n, scope):
    raise AnalysisException(f'[WINDOW_FUNCTION_WITHOUT_OVER_CLAUSE] Window function "{pretty(n)}" requires an OVER clause. SQLSTATE: 42601;')


def _misplaced(n, scope):
    if n.op == "agg":
        raise AnalysisException(f"[MISSING_GROUP_BY] The query does not include a GROUP BY clause. Add GROUP BY or turn it into the window functions using OVER clauses. SQLSTATE: 42803;")
    raise AnalysisException(f'[UNSUPPORTED_GENERATOR.NESTED_IN_EXPRESSIONS] The generator is not supported: nested in expressions "{pretty(n)}". SQLSTATE: 42K0E;')


# ---- дії й порівняння ----


def _arith(n, a, b):
    op, (x, y) = n.info, n.args
    if op in "+-" and isinstance(a.type, DateType) and isinstance(b.type, INTS):
        f, g, sign = a.f, b.f, 1 if op == "+" else -1
        return C(lambda row: None if (d := f(row)) is None or (k := g(row)) is None else d + datetime.timedelta(days=sign * k), DATE, a.nullable or b.nullable)
    a, b = (convert(c, DOUBLE, n) if isinstance(c.type, (StringType, NullType)) else c for c in (a, b))
    if not is_number(a.type) or not is_number(b.type):
        if a.type == b.type:
            raise mismatch("BINARY_OP_WRONG_TYPE", n, f'the binary operator requires the input type "NUMERIC", not {sql_type(a.type)}')
        raise mismatch("BINARY_OP_DIFF_TYPES", n, f"the left and right operands of the binary operator have incompatible types ({sql_type(a.type)} and {sql_type(b.type)})")
    kind, fit = wider(a.type, b.type), None
    if isinstance(kind, DecimalType):
        p, q = (DecimalType(len(str(abs(e.info[0]))), 0) if e.op == "lit" and not isinstance(c.type, DecimalType) else as_decimal(c.type) for e, c in ((x, a), (y, b)))
        whole = max(p.precision - p.scale, q.precision - q.scale)
        if op == "*":
            kind = bounded(p.precision + q.precision + 1, p.scale + q.scale)
        elif op == "/":
            scale = max(6, p.scale + q.precision + 1)
            kind = bounded(p.precision - p.scale + q.scale + scale, scale)
        elif op == "%":
            kind = bounded(min(p.precision - p.scale, q.precision - q.scale) + max(p.scale, q.scale), max(p.scale, q.scale))
        else:
            kind = bounded(whole + max(p.scale, q.scale) + 1, max(p.scale, q.scale))
        a, b, fit = convert(a, p, n), convert(b, q, n), _to_decimal(kind)
        if op == "div":
            kind, fit = LONG, _to_int(LONG)
    elif op == "/":
        kind = DOUBLE
    elif op == "div":
        kind, fit = LONG, _to_int(LONG)
    elif isinstance(kind, INTS):
        fit = _to_int(kind)
    if isinstance(kind, (DoubleType, FloatType)):
        a, b = convert(a, DOUBLE, n), convert(b, DOUBLE, n)
    act, f, g = ACTIONS[op], a.f, b.f

    def go(row):
        u = f(row)
        v = g(row)
        if u is None or v is None:
            return None
        try:
            out = act(u, v)
        except OverflowError:
            return math.inf
        return fit(out) if fit and out is not None else out

    return C(go, kind, a.nullable or b.nullable or op in ("/", "%", "div"))


def _divide(u, v):
    if v == 0:
        return None
    if isinstance(u, decimal.Decimal):
        with decimal.localcontext(prec=60):
            return u / v
    return u / v


def _rest(u, v):
    if v == 0:
        return None
    return math.fmod(u, v) if isinstance(u, float) else abs(u) % abs(v) * (-1 if u < 0 else 1)


def _exact(act):
    def f(u, v):
        if isinstance(u, decimal.Decimal):
            with decimal.localcontext(prec=80):
                return act(u, v)
        return act(u, v)

    return f


ACTIONS = {
    "+": _exact(lambda u, v: u + v), "-": _exact(lambda u, v: u - v), "*": _exact(lambda u, v: u * v), "/": _divide, "%": _rest,
    "div": lambda u, v: None if v == 0 else abs(u) // abs(v) * (1 if (u < 0) == (v < 0) else -1),
}
TESTS = {"=": lambda u, v: u == v, "<": lambda u, v: u < v, "<=": lambda u, v: u <= v, ">": lambda u, v: u > v, ">=": lambda u, v: u >= v, "<=>": lambda u, v: u == v}


def _compare(n, a, b):
    kind = comparable(a.type, b.type)
    if kind is None:
        raise mismatch("BINARY_OP_DIFF_TYPES", n, f"the left and right operands of the binary operator have incompatible types ({sql_type(a.type)} and {sql_type(b.type)})")
    f, g, test = convert(a, kind, n).f, convert(b, kind, n).f, TESTS[n.info]
    floats, safe = isinstance(kind, (DoubleType, FloatType)), n.info == "<=>"

    def go(row):
        u = f(row)
        v = g(row)
        if u is None or v is None:
            return (u is None and v is None) if safe else None
        return test(order_of(u), order_of(v)) if floats else test(u, v)

    return C(go, BOOL, not safe and (a.nullable or b.nullable))


def _logic(n, a, b):
    if any(not isinstance(c.type, (BooleanType, NullType)) for c in (a, b)):
        if a.type != b.type:
            raise mismatch("BINARY_OP_DIFF_TYPES", n, f"the left and right operands of the binary operator have incompatible types ({sql_type(a.type)} and {sql_type(b.type)})")
        raise mismatch("BINARY_OP_WRONG_TYPE", n, f'the binary operator requires the input type "BOOLEAN", not {sql_type(a.type)}')
    f, g, stop = a.f, b.f, n.info == "or"

    def go(row):
        u = f(row)
        if u is stop:
            return stop
        v = g(row)
        return stop if v is stop else None if u is None or v is None else not stop

    return C(go, BOOL, a.nullable or b.nullable)


def _bits(n, a, b):
    kind, act = wider(a.type, b.type), {"&": int.__and__, "|": int.__or__, "^": int.__xor__}[n.info]
    f, g = a.f, b.f
    return C(lambda row: None if (u := f(row)) is None or (v := g(row)) is None else act(u, v), kind, a.nullable or b.nullable)


def _within(n, args):
    kind = common([a.type for a in args])
    if kind is None:
        raise mismatch("DATA_DIFF_TYPES", n, f"Input to `in` should all be the same type, but it's [{', '.join(sql_type(a.type) for a in args)}]")
    first, *rest = [convert(a, kind, n).f for a in args]

    def go(row):
        v = first(row)
        if v is None:
            return None
        values = [r(row) for r in rest]
        return True if v in values else None if None in values else False

    return C(go, BOOL, any(a.nullable for a in args))


WANT = {"n": '"NUMERIC"', "b": '"BOOLEAN"', "d": '"DOUBLE"', "i": '"INT"', "l": '"BIGINT"', "s": '"STRING"', "D": '"DATE"', "T": '"TIMESTAMP"', "a": '"ARRAY"'}
TARGET = {"s": STR, "d": DOUBLE, "i": INT, "l": LONG, "D": DATE, "T": TIME, "b": BOOL}


def _fit(code, c, n, i, more):
    """Аргумент функції, зведений до того типу, якого вона чекає."""
    t = c.type
    if code == "+" or code == "?":
        code = "." if isinstance(t, ArrayType) else "s"
    if code in "@%":
        code = "." if more and isinstance(t, StringType) or not isinstance(t, (StringType, NullType)) and code == "@" else "T" if code == "%" else "D"
    if code == "n":
        if is_number(t):
            return c
        if isinstance(t, (StringType, NullType)):
            return convert(c, DOUBLE, n)
    elif code == "a":
        if isinstance(t, (ArrayType, NullType)):
            return c
    elif code in ".=":
        return c
    elif code == "b":
        if isinstance(t, (BooleanType, NullType)):
            return convert(c, BOOL, n)
    elif not (code in "il" and isinstance(t, (BooleanType, DateType, TimestampType)) or code == "d" and isinstance(t, (BooleanType, DateType, TimestampType)) or code in "DT" and (is_number(t) or isinstance(t, BooleanType))) and caster(t, TARGET[code]) is not False:
        return convert(c, TARGET[code], n)
    want = '("NUMERIC" or "ANSI INTERVAL")' if n.info in ("abs", "negative") and code == "n" else WANT[code]
    raise wrong_input(n, i, want, t, n.args[i])


def _fn(n, scope):
    name = n.info
    if name == "struct":
        return _struct(n, scope)
    args = [compile(a, scope) for a in n.args]
    if name in ACTIONS:
        return _arith(n, *args)
    if name in TESTS:
        return _compare(n, *args)
    if name in ("and", "or"):
        return _logic(n, *args)
    if name in ("&", "|", "^"):
        return _bits(n, *args)
    if name == "in":
        return _within(n, args)
    if name == "try_divide":
        return _arith(n._replace(info="/"), *args)
    if name == "between":
        a, b, c = n.args
        return _logic(Node("fn", (), "and"), _compare(Node("fn", (a, b), ">="), args[0], args[1]), _compare(Node("fn", (a, c), "<="), args[0], args[2]))
    if name == "not":
        c = _fit("b", args[0], n, 0, False)
        f = c.f
        return C(lambda row: None if (v := f(row)) is None else not v, BOOL, c.nullable)
    codes, out, act, raw, nullable = RULES[name]
    codes = codes[:-1] + codes[-2] * (len(args) - len(codes) + 1) if codes.endswith("*") else codes
    if len(args) != len(codes):
        optional = len(getattr(act, "__defaults__", None) or ())
        if not len(codes) - optional <= len(args) <= len(codes):
            want = f"[{', '.join(map(str, range(len(codes) - optional, len(codes) + 1)))}]" if optional else len(codes)
            raise AnalysisException(f"[WRONG_NUM_ARGS.WITHOUT_SUGGESTION] The `{name}` requires {want} parameters but the actual number is {len(args)}. Please, refer to 'https://spark.apache.org/docs/latest/sql-ref-functions.html' for a fix. SQLSTATE: 42605;")
    args = [_fit(code, c, n, i, len(args) > 1) for i, (code, c) in enumerate(zip(codes, args))]
    together = [c.type for code, c in zip(codes, args) if code == "="]
    if together:
        kind = common(together)
        if kind is None:
            raise mismatch("DATA_DIFF_TYPES", n, f"Input to `{name}` should all be the same type, but it's ({' or '.join(map(sql_type, dict.fromkeys(together)))})")
        args = [convert(c, kind, n) if code == "=" else c for code, c in zip(codes, args)]
    kind = out([c.type for c in args], n.args) if callable(out) else out
    if kind is None:
        raise mismatch("UNEXPECTED_INPUT_TYPE", n, f'The first parameter requires the ("ARRAY" or "MAP") type, however "{pretty(n.args[0])}" has the type {sql_type(args[0].type)}')
    empty = [c.nullable for c in args]
    nullable = any(empty) if nullable is None else nullable(empty) if callable(nullable) else nullable
    fs = [c.f for c in args]
    if raw:
        return C(lambda row: act(*[f(row) for f in fs]), kind, nullable)
    if len(fs) == 1:
        only = fs[0]
        return C(lambda row: None if (v := only(row)) is None else act(v), kind, nullable)

    def go(row):
        values = [f(row) for f in fs]
        return None if None in values else act(*values)

    return C(go, kind, nullable)


def _struct(n, scope):
    args = [compile(a, scope) for a in n.args]
    names = [a.info if a.op in ("alias", "field") else pretty(a) if a.op == "attr" else f"col{i}" for i, a in enumerate(n.args, 1)]
    fs = [c.f for c in args]
    return C(lambda row: Row._of(names, [f(row) for f in fs]), StructType([StructField(k, c.type, c.nullable) for k, c in zip(names, args)]), False)


HANDLERS = {
    "attr": _attr, "lit": _lit, "cast": _cast, "case": _case, "field": _field, "udf": _udf, "fn": _fn, "sub": _scalar, "insub": _listed,
    "exists": lambda n, s: C(lambda row: bool(n.info._rows()), BOOL, False), "rank": _no_window, "agg": _misplaced, "gen": _misplaced,
    "alias": lambda n, s: compile(n.args[0], s), "sort": lambda n, s: compile(n.args[0], s),
}


# ---- сортування ----


def sort_by(items, keys):
    """Стійке сортування: keys це (функція, спадання, порожні спершу)."""
    for f, desc, first in reversed(keys):
        def key(x, f=f, empty=2 if first == desc else 0):
            v = f(x)
            return (empty, 0) if v is None else (1, order_of(v))

        items.sort(key=key, reverse=desc)
    return items


def sort_keys(nodes, scope):
    return [(compile(s.args[0], scope).f, *s.info) for s in nodes]


# ---- підсумки ----


def compile_total(n, scope):
    name, distinct, skip = n.info
    if any(t not in scope.slots for a in n.args for t in totals_in(a)):
        raise AnalysisException("[NESTED_AGGREGATE_FUNCTION] It is not allowed to use an aggregate function in the argument of another aggregate function. Please use the inner aggregate function in a sub-query. SQLSTATE: 42607;")
    codes, out, act, nullable, whole = TOTALS[name]
    args = [compile(a, scope) for a in n.args]
    if codes == "n" and not (is_number(args[0].type) or isinstance(args[0].type, (StringType, NullType))):
        raise wrong_input(n, 0, '"NUMERIC" or "ANSI INTERVAL"', args[0].type, n.args[0])
    args = [_fit(codes[min(i, len(codes) - 1)] if codes != ".*" else ".", c, n, i, False) for i, c in enumerate(args)]
    kind = out([c.type for c in args]) if callable(out) else out
    fs = [c.f for c in args]
    single = fs[0] if len(fs) == 1 and not whole else None
    step = decimal.Decimal(1).scaleb(-kind.scale) if isinstance(kind, DecimalType) else None

    def go(rows):
        if single:
            values = [v for r in rows if (v := single(r)) is not None]
        else:
            values = [tuple(f(r) for f in fs) for r in rows]
            values = [v for v in values if v[0] is not None] if whole and skip else values if whole else [v for v in values if None not in v]
        if distinct:
            values = list({key_of(v): v for v in reversed(values)}.values())[::-1]
        out = act(values)
        return out if step is None or out is None else out.quantize(step, decimal.ROUND_HALF_UP)

    return C(go, kind, nullable)


# ---- вікна ----


def compile_window(n, scope):
    """Функція від усіх рядків: значення вікна для кожного з них."""
    fn, parts, sorts = window_parts(n)
    parts = [compile(p, scope).f for p in parts]
    keys = sort_keys(sorts, scope)
    ranked = fn.op == "rank"
    if not ranked and fn.op != "agg":
        raise AnalysisException(f'[UNSUPPORTED_EXPR_FOR_WINDOW] Expression "{pretty(fn)}" not supported within a window function. SQLSTATE: 42P20;')
    if ranked and not sorts:
        name = pretty(fn) if fn.info not in ("lag", "lead") else f"{fn.info}({pretty(fn.args[0])}, {fn.args[1].info[0] * (-1 if fn.info == 'lag' else 1)}, {'null' if fn.args[2].info[0] is None else pretty(fn.args[2])})"
        raise AnalysisException(
            f"Window function {name} requires window to be ordered, please add ORDER BY clause. For example SELECT {name}(value_expr) OVER (PARTITION BY window_partition ORDER BY window_ordering) from table."
        )
    if ranked:
        c = C(None, *RANK_TYPES.get(fn.info, (None, False)))
        if fn.info in ("lag", "lead"):
            value = compile(fn.args[0], scope)
            default = convert(compile(fn.args[2], scope), value.type, fn)
            step, c = fn.args[1].info[0] * (-1 if fn.info == "lag" else 1), C(None, value.type, value.nullable or default.nullable)
            act = lambda rows, groups: _shifted(rows, value.f, default.f, step)  # noqa: E731
        else:
            tiles = fn.args[0].info[0] if fn.args else None
            act = lambda rows, groups: RANKING[fn.info](len(rows), groups, tiles)  # noqa: E731
    else:
        c = compile_total(fn, scope)
        frame = n.info[1] or (("RANGE", -FAR, 0) if sorts else ("ROWS", -FAR, FAR))
        act = lambda rows, groups: _framed(rows, groups, c.f, frame, keys)  # noqa: E731

    def go(rows):
        boxes, out = {}, [None] * len(rows)
        for i, row in enumerate(rows):
            boxes.setdefault(tuple(key_of(p(row)) for p in parts), []).append(i)
        for box in boxes.values():
            sort_by(box, [(lambda i, f=f: f(rows[i]), desc, first) for f, desc, first in keys])
            inside = [rows[i] for i in box]
            # Номер групи рядків, рівних за порядком: спільне місце в rank, спільна межа RANGE.
            groups, last = [], object()
            for row in inside:
                mark = tuple(key_of(f(row)) for f, _, _ in keys)
                groups.append(groups[-1] + (mark != last) if groups else 0)
                last = mark
            for i, v in zip(box, act(inside, groups)):
                out[i] = v
        return out

    return C(go, c.type, c.nullable)


def _shifted(rows, value, default, step):
    return [value(rows[i + step]) if 0 <= i + step < len(rows) else default(row) for i, row in enumerate(rows)]


def _tiles(size, groups, count):
    small, extra = divmod(size, count)
    edges = [b for b in range(count) for _ in range(small + (b < extra))]
    return [b + 1 for b in edges]


RANKING = {
    "row_number": lambda size, groups, _: range(1, size + 1),
    "rank": lambda size, groups, _: [groups.index(g) + 1 for g in groups],
    "dense_rank": lambda size, groups, _: [g + 1 for g in groups],
    "percent_rank": lambda size, groups, _: [groups.index(g) / (size - 1) if size > 1 else 0.0 for g in groups],
    "cume_dist": lambda size, groups, _: [sum(x <= g for x in groups) / size for g in groups],
    "ntile": _tiles,
}
RANK_TYPES = {name: (DOUBLE if name in ("percent_rank", "cume_dist") else INT, False) for name in RANKED - {"lag", "lead"}}


def _framed(rows, groups, total, frame, keys):
    kind, start, end = frame
    size, out, seen = len(rows), [], {}
    for i in range(size):
        if kind == "ROWS":
            low, high = max(0, i + start) if start > -FAR else 0, min(size, i + end + 1) if end < FAR else size
        elif start in (0,) or start <= -FAR:
            low = 0 if start <= -FAR else groups.index(groups[i])
            high = size if end >= FAR else size - groups[::-1].index(groups[i]) if end == 0 else _reach(rows, i, keys, end) + 1
        else:
            low = _reach(rows, i, keys, start, True)
            high = size if end >= FAR else size - groups[::-1].index(groups[i]) if end == 0 else _reach(rows, i, keys, end) + 1
        if (low, high) not in seen:
            seen[low, high] = total(rows[low:max(high, low)])
        out.append(seen[low, high])
    return out


def _reach(rows, i, keys, offset, first=False):
    """Межа RANGE за значенням: рядки, що відстоять не більше ніж на offset."""
    f, desc, _ = keys[0]
    here = f(rows[i])
    if here is None:
        same = [j for j, r in enumerate(rows) if f(r) is None]
        return same[0] if first else same[-1]
    far = [(j, (f(r) - here) * (-1 if desc else 1)) for j, r in enumerate(rows) if f(r) is not None]
    return min((j for j, d in far if d >= offset), default=len(rows)) if first else max((j for j, d in far if d <= offset), default=-1)


# ---- вибір колонок і групування ----


def unique(nodes):
    return list(dict.fromkeys(nodes))


def project(scope, items):
    """items: [(назва, вираз)] -> колонки результату й функція «рядки -> рядки»."""
    extra, gens = [], unique(g for _, n in items for g in find(n, "gen"))
    for win in unique(w for _, n in items for w in find(n, "win")):
        c = compile_window(win, scope)
        extra.append((win, c))
    for win, c in extra:
        scope.add(win, c.type, c.nullable)
    if any(True for _, n in items for _ in find(n, "rowid")):
        extra.append((None, C(lambda rows: range(len(rows)), LONG, False)))
        scope.add(Node("rowid", (), "monotonically_increasing_id"), LONG, False)
    if len(gens) > 1:
        raise AnalysisException(f"[UNSUPPORTED_GENERATOR.MULTI_GENERATOR] The generator is not supported: only one generator allowed per SELECT clause but found {len(gens)}: {', '.join(chr(34) + pretty(g) + chr(34) for g in gens)}. SQLSTATE: 42K0E;")
    box = None
    if gens:
        gen = gens[0]
        c = compile(gen.args[0], scope)
        if not isinstance(c.type, (ArrayType, NullType)):
            raise wrong_input(gen, 0, '("ARRAY" or "MAP")', c.type, gen.args[0])
        box, outer = c.f, gen.info == "explode_outer"
        scope.add(gen, c.type.elementType if isinstance(c.type, ArrayType) else NULL, outer or getattr(c.type, "containsNull", True))
    attrs, fs = [], []
    for name, n in items:
        c = compile(n, scope)
        fs.append(c.f)
        known = scope.source.get(n.info) if n.op == "attr" else None
        attrs.append(known.copy(name=name, nullable=c.nullable) if known else Attr(name, c.type, c.nullable))
    columns = [c.f for _, c in extra]

    def step(rows):
        if columns:
            ready = [f(rows) for f in columns]
            rows = [(*r, *more) for r, more in zip(rows, zip(*ready))]
        if box:
            rows = [(*r, v) for r in rows for v in (box(r) or ([None] if outer else ()))]
        return [tuple([f(r) for f in fs]) for r in rows]

    return attrs, step


def aggregate(attrs, keys, items, sets=None):
    """Групує за keys (вирази) і рахує items. sets: набори ключів для rollup і cube."""
    scope = Scope(attrs)
    marks = [compile(k, scope) for k in keys]
    totals = unique(t for _, n in items for t in totals_in(n))
    ready = [compile_total(t, scope) for t in totals]
    slots = {n: (i, c.type, c.nullable or sets is not None and i < len(keys)) for i, (n, c) in enumerate(zip([*keys, *totals], [*marks, *ready]))}
    if keys and not totals and sets is None and not items:
        raise AnalysisException("At least one aggregate expression is required")
    out, step = project(Scope([], slots, len(slots), scope.source, "some" if keys else "all"), items)

    def run(rows):
        done = []
        for used in sets or [range(len(keys))]:
            used, groups = set(used), {}
            for row in rows:
                values = tuple(m.f(row) if i in used else None for i, m in enumerate(marks))
                groups.setdefault(tuple(map(key_of, values)), (values, []))[1].append(row)
            if not used and not groups:
                groups[()] = (tuple(None for _ in keys), [])
            done += [(*values, *(t.f(inside) for t in ready)) for values, inside in groups.values()]
        return step(done)

    return out, run
