"""Колонка: не дані, а рецепт обчислення. Рахується, лише коли таблицю показують."""

import datetime
import decimal

from ..errors import IllegalArgumentException, ParseException, PySparkTypeError, PySparkValueError
from .expr import BOOL, DATE, DOUBLE, INT, LONG, NULL, STR, TIME, Node, pretty, shown
from .types import DataType, DecimalType, parse_type


class Column:
    __slots__ = ("_e", "_as")

    def __init__(self, e, name=None):
        self._e, self._as = e, name

    @property
    def _out(self):
        """Назва колонки в таблиці."""
        if self._as is not None:
            return self._as
        # Приведена колонка зберігає назву, приведений вираз ні.
        e = self._e
        while e.op == "cast" and e.args[0].op in ("cast", "col", "attr"):
            e = e.args[0]
        return pretty(e if e.op in ("col", "attr") else self._e)

    def __repr__(self):
        return f"Column<'{shown(self._e)}'>"

    # ---- дії ----

    def _infix(self, other, sign, flip=False):
        a, b = self._e, lit(other)._e
        return Column(Node("fn", (b, a) if flip else (a, b), sign))

    def __add__(self, other):
        return self._infix(other, "+")

    def __radd__(self, other):
        return self._infix(other, "+")

    def __sub__(self, other):
        return self._infix(other, "-")

    def __rsub__(self, other):
        return self._infix(other, "-", flip=True)

    def __mul__(self, other):
        return self._infix(other, "*")

    def __rmul__(self, other):
        return self._infix(other, "*")

    def __truediv__(self, other):
        return self._infix(other, "/")

    def __rtruediv__(self, other):
        return self._infix(other, "/", flip=True)

    def __mod__(self, other):
        return self._infix(other, "%")

    def __rmod__(self, other):
        return self._infix(other, "%", flip=True)

    def __pow__(self, other):
        return call("POWER", self, lit(other))

    def __rpow__(self, other):
        return call("POWER", lit(other), self)

    def __neg__(self):
        return call("negative", self)

    def __eq__(self, other):
        return self._infix(other, "=")

    def __ne__(self, other):
        return ~(self == other)

    def __lt__(self, other):
        return self._infix(other, "<")

    def __le__(self, other):
        return self._infix(other, "<=")

    def __gt__(self, other):
        return self._infix(other, ">")

    def __ge__(self, other):
        return self._infix(other, ">=")

    def __and__(self, other):
        return self._infix(other, "and")

    def __rand__(self, other):
        return self._infix(other, "and")

    def __or__(self, other):
        return self._infix(other, "or")

    def __ror__(self, other):
        return self._infix(other, "or")

    def __invert__(self):
        return call("not", self)

    __hash__ = None

    def __bool__(self):
        raise PySparkValueError(
            "[CANNOT_CONVERT_COLUMN_INTO_BOOL] Cannot convert column into bool: please use '&' for 'and', '|' for 'or', '~' for 'not' when building DataFrame boolean expressions."
        )

    def __contains__(self, item):
        raise PySparkValueError(
            "[CANNOT_APPLY_IN_FOR_COLUMN] Cannot apply 'in' operator against a column: please use 'contains' in a string column or 'array_contains' function for an array column."
        )

    def __iter__(self):
        raise PySparkTypeError("[NOT_ITERABLE] Column is not iterable.")

    def __getitem__(self, key):
        return self.substr(key.start, key.stop) if isinstance(key, slice) else self.getItem(key)

    def __getattr__(self, item):
        if item.startswith("__"):
            raise AttributeError(item)
        return self.getField(item)

    # ---- порівняння й перевірки ----

    def isNull(self):
        return call("isnull", self)

    def isNotNull(self):
        return call("isnotnull", self)

    def isNaN(self):
        return call("isnan", self)

    def eqNullSafe(self, other):
        return self._infix(other, "<=>")

    def isin(self, *cols):
        if len(cols) == 1 and isinstance(cols[0], (list, set, tuple)):
            cols = cols[0]
        return call("in", self, *map(lit, cols))

    def between(self, lowerBound, upperBound):
        return (self >= lowerBound) & (self <= upperBound)

    def like(self, other):
        return call("like", self, lit(other))

    def ilike(self, other):
        return call("ilike", self, lit(other))

    def rlike(self, other):
        return call("RLIKE", self, lit(other))

    def contains(self, other):
        return call("contains", self, lit(other))

    def startswith(self, other):
        return call("startswith", self, lit(other))

    def endswith(self, other):
        return call("endswith", self, lit(other))

    # ---- частини значення ----

    def substr(self, startPos, length):
        return call("substr", self, lit(startPos), lit(length))

    def getItem(self, key):
        return call("getitem", self, lit(key))

    def getField(self, name):
        return Column(Node("field", (self._e,), name if isinstance(name, str) else pretty(lit(name)._e)))

    # ---- назва, тип, порядок ----

    def alias(self, *alias, **kwargs):
        if not isinstance(alias[0], str):
            raise PySparkTypeError(f"[NOT_STR] Argument `alias` should be a str, got {type(alias[0]).__name__}.")
        return Column(Node("alias", (self._e,), alias[0]), alias[0])

    name = alias

    def cast(self, dataType):
        kind = dataType
        if isinstance(dataType, str):
            kind = parse_type(dataType)
            if kind is None:
                word = dataType.strip()
                raise ParseException(f'\n[UNSUPPORTED_DATATYPE] Unsupported data type "{word.upper()}". SQLSTATE: 0A000 (line 1, pos 0)\n\n== SQL ==\n{word}\n^^^\n')
        elif not isinstance(dataType, DataType):
            raise PySparkTypeError(f"[NOT_DATATYPE_OR_STR] Argument `dataType` should be a DataType or str, got {type(dataType).__name__}.")
        return Column(Node("cast", (self._e,), kind))

    astype = cast
    try_cast = cast

    def _ordered(self, desc, nulls_first):
        return Column(Node("sort", (self._e,), (desc, nulls_first)))

    def asc(self):
        return self._ordered(False, True)

    def desc(self):
        return self._ordered(True, False)

    asc_nulls_first = asc
    desc_nulls_last = desc

    def asc_nulls_last(self):
        return self._ordered(False, False)

    def desc_nulls_first(self):
        return self._ordered(True, True)

    # ---- when, over ----

    def _open_case(self, name):
        if self._e.op != "case" or len(self._e.args) % 2:
            raise IllegalArgumentException(f"{name}() can only be applied on a Column previously generated by when() function")
        return self._e.args

    def when(self, condition, value):
        args = self._open_case("when")
        if not isinstance(condition, Column):
            raise PySparkTypeError(f"[NOT_COLUMN] Argument `condition` should be a Column, got {type(condition).__name__}.")
        return Column(Node("case", (*args, condition._e, lit(value)._e)))

    def otherwise(self, value):
        return Column(Node("case", (*self._open_case("otherwise"), lit(value)._e)))

    def over(self, window):
        from .window import WindowSpec

        if not isinstance(window, WindowSpec):
            raise PySparkTypeError(f"[NOT_WINDOWSPEC] Argument `window` should be a WindowSpec, got {type(window).__name__}.")
        return Column(Node("win", (self._e, *window._parts, *window._order), (len(window._parts), window._frame)))


def lit(value):
    """Значення Python як колонка; колонка лишається собою."""
    if isinstance(value, Column):
        return value
    if hasattr(value, "item") and not isinstance(value, (str, bytes)):  # число numpy
        value = value.item()
    if isinstance(value, (list, tuple)):
        return call("array", *map(lit, value))
    if value is None:
        kind = NULL
    elif isinstance(value, bool):
        kind = BOOL
    elif isinstance(value, int):
        kind = INT if -(1 << 31) <= value < 1 << 31 else LONG
    elif isinstance(value, decimal.Decimal):
        scale = max(0, -value.as_tuple().exponent)
        kind = DecimalType(max(len(value.as_tuple().digits), scale), scale)
    else:
        kind = next((k for py, k in ((float, DOUBLE), (str, STR), (datetime.datetime, TIME), (datetime.date, DATE)) if isinstance(value, py)), None)
    if kind is None:
        raise PySparkTypeError(f"[UNSUPPORTED_LITERAL] Unsupported Literal '{value}'.")
    return Column(Node("lit", (), (value, kind)))


def split_name(name):
    """'a.city' -> ('a', 'city'), '`a.b`' -> ('a.b',)."""
    parts, rest = [], name
    while rest:
        if rest[0] == "`" and "`" in rest[1:]:
            end = rest.index("`", 1)
            parts.append(rest[1:end])
            rest = rest[end + 1:].removeprefix(".")
        else:
            head, _, rest = rest.partition(".")
            parts.append(head)
    return tuple(parts) or (name,)


def named(name):
    if name == "*" or name.endswith(".*"):
        return Column(Node("star", (), name[:-2] or None))
    return Column(Node("col", (), split_name(name)))


def to_col(value, arg="col"):
    if isinstance(value, Column):
        return value
    if isinstance(value, str):
        return named(value)
    raise PySparkTypeError(f"[NOT_COLUMN_OR_STR] Argument `{arg}` should be a Column or str, got {type(value).__name__}.")


def bare(e):
    """Вираз без назви: alias усередині іншого виразу Spark відкидає."""
    while e.op in ("alias", "sql"):
        e = e.args[0]
    return e


def call(fn, *args):
    return Column(Node("fn", tuple(a._e for a in args), fn))
