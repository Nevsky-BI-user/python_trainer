"""Функції над колонками. Імена аргументів ті самі, що у справжньому PySpark."""

import functools

from ..errors import PySparkTypeError
from .column import Column, call, lit, to_col
from .expr import Node
from .types import DataType, StringType, parse_type


def _many(cols):
    return [to_col(c) for c in (cols[0] if len(cols) == 1 and isinstance(cols[0], (list, tuple, set)) else cols)]


def _agg(name, *cols, distinct=False, ignorenulls=False):
    return Column(Node("agg", tuple(c._e for c in cols), (name, distinct, ignorenulls)))


def _rank(name, *cols):
    return Column(Node("rank", tuple(c._e for c in cols), name))


# ---- колонка й стала ----


def col(col):
    return to_col(col)


def column(col):
    return to_col(col)


def expr(str):
    from .parser import parse_expression

    return parse_expression(str)


def broadcast(df):
    return df


def asc(col):
    return to_col(col).asc()


def desc(col):
    return to_col(col).desc()


def asc_nulls_first(col):
    return to_col(col).asc_nulls_first()


def asc_nulls_last(col):
    return to_col(col).asc_nulls_last()


def desc_nulls_first(col):
    return to_col(col).desc_nulls_first()


def desc_nulls_last(col):
    return to_col(col).desc_nulls_last()


# ---- умови й пропуски ----


def when(condition, value):
    if not isinstance(condition, Column):
        raise PySparkTypeError(f"[NOT_COLUMN] Argument `condition` should be a Column, got {type(condition).__name__}.")
    return Column(Node("case", (condition._e, lit(value)._e)))


def coalesce(*cols):
    return call("coalesce", *map(to_col, cols))


def ifnull(col1, col2):
    return call("ifnull", to_col(col1), to_col(col2))


def nvl(col1, col2):
    return call("nvl", to_col(col1), to_col(col2))


def nvl2(col1, col2, col3):
    return call("nvl2", to_col(col1), to_col(col2), to_col(col3))


def nullif(col1, col2):
    return call("nullif", to_col(col1), to_col(col2))


def zeroifnull(col):
    return call("zeroifnull", to_col(col))


def isnull(col):
    return to_col(col).isNull()


def isnotnull(col):
    return to_col(col).isNotNull()


def isnan(col):
    return call("isnan", to_col(col))


def greatest(*cols):
    return call("greatest", *map(to_col, cols))


def least(*cols):
    return call("least", *map(to_col, cols))


# ---- числа ----


def abs(col):
    return call("abs", to_col(col))


def round(col, scale=None):
    return call("round", to_col(col), lit(0 if scale is None else scale))


def bround(col, scale=None):
    return call("bround", to_col(col), lit(0 if scale is None else scale))


def ceil(col, scale=None):
    return call("CEIL", to_col(col)) if scale is None else call("ceil", to_col(col), lit(scale))


def floor(col, scale=None):
    return call("FLOOR", to_col(col)) if scale is None else call("floor", to_col(col), lit(scale))


def sqrt(col):
    return call("SQRT", to_col(col))


def pow(col1, col2):
    return call("POWER", *[to_col(c) if isinstance(c, str) else lit(c) for c in (col1, col2)])


def exp(col):
    return call("EXP", to_col(col))


def ln(col):
    return call("ln", to_col(col))


def log(arg1, arg2=None):
    return ln(arg1) if arg2 is None else call("LOG", lit(arg1), to_col(arg2))


def log10(col):
    return call("LOG10", to_col(col))


def signum(col):
    return call("SIGNUM", to_col(col))


def try_divide(left, right):
    return call("try_divide", to_col(left), to_col(right))


def monotonically_increasing_id():
    return Column(Node("rowid", (), "monotonically_increasing_id"))


# ---- рядки ----


def upper(col):
    return call("upper", to_col(col))


def lower(col):
    return call("lower", to_col(col))


def initcap(col):
    return call("initcap", to_col(col))


def length(col):
    return call("length", to_col(col))


def char_length(str):
    return call("char_length", to_col(str))


def trim(col, trim=None):
    return call("trim", to_col(col), *([] if trim is None else [to_col(trim)]))


def ltrim(col, trim=None):
    return call("ltrim", to_col(col), *([] if trim is None else [to_col(trim)]))


def rtrim(col, trim=None):
    return call("rtrim", to_col(col), *([] if trim is None else [to_col(trim)]))


def reverse(col):
    return call("reverse", to_col(col))


def repeat(col, n):
    return call("repeat", to_col(col), lit(n))


def lpad(col, len, pad):
    return call("lpad", to_col(col), lit(len), lit(pad))


def rpad(col, len, pad):
    return call("rpad", to_col(col), lit(len), lit(pad))


def concat(*cols):
    return call("concat", *map(to_col, cols))


def concat_ws(sep, *cols):
    return call("concat_ws", lit(sep), *map(to_col, cols))


def substring(str, pos, len):
    return call("substring", to_col(str), lit(pos), lit(len))


def split(str, pattern, limit=-1):
    return call("split", to_col(str), lit(pattern), lit(limit))


def replace(src, search, replace=None):
    return call("replace", to_col(src), to_col(search), lit("") if replace is None else to_col(replace))


def translate(srcCol, matching, replace):
    return call("translate", to_col(srcCol), lit(matching), lit(replace))


def regexp_replace(string, pattern, replacement):
    return call("regexp_replace", to_col(string), lit(pattern), lit(replacement), lit(1))


def regexp_extract(str, pattern, idx):
    return call("regexp_extract", to_col(str), lit(pattern), lit(idx))


def instr(str, substr):
    return call("instr", to_col(str), lit(substr))


def locate(substr, str, pos=1):
    return call("locate", lit(substr), to_col(str), lit(pos))


def contains(left, right):
    return call("contains", to_col(left), to_col(right))


def format_number(col, d):
    return call("format_number", to_col(col), lit(d))


def format_string(format, *cols):
    return call("format_string", lit(format), *map(to_col, cols))


# ---- дати ----


def current_date():
    return call("current_date")


def current_timestamp():
    return call("current_timestamp")


def to_date(col, format=None):
    return call("to_date", to_col(col), *([] if format is None else [lit(format)]))


def to_timestamp(col, format=None):
    return call("to_timestamp", to_col(col), *([] if format is None else [lit(format)]))


def year(col):
    return call("year", to_col(col))


def quarter(col):
    return call("quarter", to_col(col))


def month(col):
    return call("month", to_col(col))


def day(col):
    return call("day", to_col(col))


def dayofmonth(col):
    return call("dayofmonth", to_col(col))


def dayofweek(col):
    return call("dayofweek", to_col(col))


def dayofyear(col):
    return call("dayofyear", to_col(col))


def weekofyear(col):
    return call("weekofyear", to_col(col))


def weekday(col):
    return call("weekday", to_col(col))


def hour(col):
    return call("hour", to_col(col))


def minute(col):
    return call("minute", to_col(col))


def second(col):
    return call("second", to_col(col))


def _days(days):
    return to_col(days) if isinstance(days, str) else lit(days)


def date_add(start, days):
    return call("date_add", to_col(start), _days(days))


def dateadd(start, days):
    return date_add(start, days)


def date_sub(start, days):
    return call("date_sub", to_col(start), _days(days))


def datediff(end, start):
    return call("datediff", to_col(end), to_col(start))


def date_diff(end, start):
    return call("date_diff", to_col(end), to_col(start))


def add_months(start, months):
    return call("add_months", to_col(start), _days(months))


def months_between(date1, date2, roundOff=True):
    return call("months_between", to_col(date1), to_col(date2), lit(roundOff))


def last_day(date):
    return call("last_day", to_col(date))


def next_day(date, dayOfWeek):
    return call("next_day", to_col(date), lit(dayOfWeek))


def trunc(date, format):
    return call("trunc", to_col(date), lit(format))


def date_trunc(format, timestamp):
    return call("date_trunc", lit(format), to_col(timestamp))


def date_format(date, format):
    return call("date_format", to_col(date), lit(format))


def make_date(year, month, day):
    return call("make_date", to_col(year), to_col(month), to_col(day))


def unix_timestamp(timestamp=None, format="yyyy-MM-dd HH:mm:ss"):
    return call("unix_timestamp", current_timestamp() if timestamp is None else to_col(timestamp), lit(format))


# ---- підсумки ----


def count(col):
    return _agg("count", lit(1) if isinstance(col, str) and col == "*" else to_col(col))


def count_distinct(col, *cols):
    return _agg("count", *map(to_col, (col, *cols)), distinct=True)


def countDistinct(col, *cols):
    return count_distinct(col, *cols)


def approx_count_distinct(col, rsd=None):
    return _agg("approx_count_distinct", to_col(col))


def sum(col):
    return _agg("sum", to_col(col))


def sum_distinct(col):
    return _agg("sum", to_col(col), distinct=True)


def avg(col):
    return _agg("avg", to_col(col))


def mean(col):
    return avg(col)


def min(col):
    return _agg("min", to_col(col))


def max(col):
    return _agg("max", to_col(col))


def median(col):
    return _agg("median", to_col(col))


def percentile_approx(col, percentage, accuracy=10000):
    return _agg("percentile_approx", to_col(col), lit(percentage), lit(accuracy))


def stddev(col):
    return _agg("stddev", to_col(col))


def stddev_samp(col):
    return _agg("stddev_samp", to_col(col))


def stddev_pop(col):
    return _agg("stddev_pop", to_col(col))


def variance(col):
    return _agg("variance", to_col(col))


def var_samp(col):
    return _agg("var_samp", to_col(col))


def var_pop(col):
    return _agg("var_pop", to_col(col))


def corr(col1, col2):
    return _agg("corr", to_col(col1), to_col(col2))


def first(col, ignorenulls=False):
    return _agg("first", to_col(col), ignorenulls=ignorenulls)


def last(col, ignorenulls=False):
    return _agg("last", to_col(col), ignorenulls=ignorenulls)


def max_by(col, ord):
    return _agg("max_by", to_col(col), to_col(ord))


def min_by(col, ord):
    return _agg("min_by", to_col(col), to_col(ord))


def collect_list(col):
    return _agg("collect_list", to_col(col))


def collect_set(col):
    return _agg("collect_set", to_col(col))


# ---- вікна ----


def row_number():
    return _rank("row_number")


def rank():
    return _rank("rank")


def dense_rank():
    return _rank("dense_rank")


def percent_rank():
    return _rank("percent_rank")


def cume_dist():
    return _rank("cume_dist")


def ntile(n):
    return _rank("ntile", lit(n))


def lag(col, offset=1, default=None):
    return _rank("lag", to_col(col), lit(offset), lit(default))


def lead(col, offset=1, default=None):
    return _rank("lead", to_col(col), lit(offset), lit(default))


# ---- масиви й вкладені значення ----


def array(*cols):
    return call("array", *_many(cols))


def struct(*cols):
    return call("struct", *_many(cols))


def create_map(*cols):
    return call("map", *_many(cols))


def size(col):
    return call("size", to_col(col))


def explode(col):
    return Column(Node("gen", (to_col(col)._e,), "explode"), "col")


def explode_outer(col):
    return Column(Node("gen", (to_col(col)._e,), "explode_outer"), "col")


def array_contains(col, value):
    return call("array_contains", to_col(col), lit(value))


def array_distinct(col):
    return call("array_distinct", to_col(col))


def array_join(col, delimiter, null_replacement=None):
    return call("array_join", to_col(col), lit(delimiter), *([] if null_replacement is None else [lit(null_replacement)]))


def element_at(col, extraction):
    return call("element_at", to_col(col), lit(extraction))


def sort_array(col, asc=True):
    return call("sort_array", to_col(col), lit(asc))


def get_json_object(col, path):
    return call("get_json_object", to_col(col), lit(path))


# ---- власна функція ----


def udf(f=None, returnType=StringType(), *, useArrow=None):
    """F.udf(функція, тип), @F.udf(тип) або @F.udf без дужок."""
    if f is None or isinstance(f, (str, DataType)):
        return functools.partial(udf, returnType=returnType if f is None else f)
    kind = parse_type(returnType) if isinstance(returnType, str) else returnType

    @functools.wraps(f)
    def apply(*cols):
        return Column(Node("udf", tuple(to_col(c)._e for c in cols), (f, kind)))

    apply.returnType, apply.func = kind, f
    return apply


def __getattr__(name):
    from ._known import FUNCTIONS
    from ..errors import unsupported

    if name in FUNCTIONS:
        raise unsupported(f"F.{name}()")
    raise AttributeError(f"module 'pyspark.sql.functions' has no attribute '{name}'")
