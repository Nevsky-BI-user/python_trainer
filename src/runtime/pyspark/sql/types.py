"""Типи колонок і рядок таблиці (Row)."""

import datetime
import decimal
import re

from ..errors import PySparkAttributeError, PySparkTypeError, PySparkValueError


class DataType:
    _name = "data"
    _simple = None

    def simpleString(self):
        return self._simple or self._name

    def typeName(self):
        return self._name

    def __repr__(self):
        return f"{type(self).__name__}()"

    def __eq__(self, other):
        return isinstance(other, DataType) and repr(self) == repr(other)

    def __hash__(self):
        return hash(repr(self))


def _simple_type(cls_name, name, simple=None):
    return type(cls_name, (DataType,), {"_name": name, "_simple": simple, "__module__": __name__})


NullType = _simple_type("NullType", "void")
StringType = _simple_type("StringType", "string")
BinaryType = _simple_type("BinaryType", "binary")
BooleanType = _simple_type("BooleanType", "boolean")
DateType = _simple_type("DateType", "date")
TimestampType = _simple_type("TimestampType", "timestamp")
TimestampNTZType = _simple_type("TimestampNTZType", "timestamp_ntz")
DoubleType = _simple_type("DoubleType", "double")
FloatType = _simple_type("FloatType", "float")
ByteType = _simple_type("ByteType", "byte", "tinyint")
ShortType = _simple_type("ShortType", "short", "smallint")
IntegerType = _simple_type("IntegerType", "integer", "int")
LongType = _simple_type("LongType", "long", "bigint")


class DecimalType(DataType):
    _name = "decimal"

    def __init__(self, precision=10, scale=0):
        self.precision, self.scale = precision, scale

    def simpleString(self):
        return f"decimal({self.precision},{self.scale})"

    def __repr__(self):
        return f"DecimalType({self.precision},{self.scale})"


class ArrayType(DataType):
    _name = "array"

    def __init__(self, elementType, containsNull=True):
        self.elementType, self.containsNull = elementType, containsNull

    def simpleString(self):
        return f"array<{self.elementType.simpleString()}>"

    def __repr__(self):
        return f"ArrayType({self.elementType!r}, {self.containsNull})"


class MapType(DataType):
    _name = "map"

    def __init__(self, keyType, valueType, valueContainsNull=True):
        self.keyType, self.valueType, self.valueContainsNull = keyType, valueType, valueContainsNull

    def simpleString(self):
        return f"map<{self.keyType.simpleString()},{self.valueType.simpleString()}>"

    def __repr__(self):
        return f"MapType({self.keyType!r}, {self.valueType!r}, {self.valueContainsNull})"


class StructField(DataType):
    def __init__(self, name, dataType, nullable=True, metadata=None):
        if not isinstance(dataType, DataType):
            raise PySparkTypeError(f"[NOT_DATATYPE] Argument `dataType` should be a DataType, got {type(dataType).__name__}.")
        self.name, self.dataType, self.nullable, self.metadata = name, dataType, nullable, metadata or {}

    def simpleString(self):
        return f"{self.name}:{self.dataType.simpleString()}"

    def __repr__(self):
        return f"StructField('{self.name}', {self.dataType!r}, {self.nullable})"


class StructType(DataType):
    _name = "struct"

    def __init__(self, fields=None):
        self.fields = list(fields or [])

    def add(self, field, data_type=None, nullable=True):
        if not isinstance(field, StructField):
            field = StructField(field, parse_type(data_type) if isinstance(data_type, str) else data_type, nullable)
        self.fields.append(field)
        return self

    @property
    def names(self):
        return [f.name for f in self.fields]

    def fieldNames(self):
        return self.names

    def simpleString(self):
        return f"struct<{','.join(f.simpleString() for f in self.fields)}>"

    def __iter__(self):
        return iter(self.fields)

    def __len__(self):
        return len(self.fields)

    def __getitem__(self, key):
        if isinstance(key, str):
            for f in self.fields:
                if f.name == key:
                    return f
            raise KeyError(f"No StructField named {key}")
        return self.fields[key] if isinstance(key, int) else StructType(self.fields[key])

    def __repr__(self):
        return f"StructType([{', '.join(map(repr, self.fields))}])"


NAMES = {
    "string": StringType, "str": StringType, "varchar": StringType, "char": StringType, "binary": BinaryType, "boolean": BooleanType, "bool": BooleanType,
    "date": DateType, "timestamp": TimestampType, "timestamp_ltz": TimestampType, "timestamp_ntz": TimestampNTZType, "double": DoubleType,
    "float": FloatType, "real": FloatType, "byte": ByteType, "tinyint": ByteType, "short": ShortType, "smallint": ShortType,
    "int": IntegerType, "integer": IntegerType, "long": LongType, "bigint": LongType, "void": NullType,
}


def _split_top(text):
    """Ділить за комами, не заходячи в дужки."""
    parts, depth, start = [], 0, 0
    for i, ch in enumerate(text):
        depth += (ch in "<(") - (ch in ">)")
        if ch == "," and depth == 0:
            parts.append(text[start:i])
            start = i + 1
    return [p.strip() for p in [*parts, text[start:]] if p.strip()]


def parse_type(text):
    """Тип за назвою: 'int', 'decimal(10,2)', 'array<string>'; невідома назва: None."""
    s = text.strip()
    low = s.lower()
    if low in NAMES:
        return NAMES[low]()
    m = re.fullmatch(r"(?:decimal|dec|numeric)\s*(?:\(\s*(\d+)\s*(?:,\s*(\d+)\s*)?\))?", low)
    if m:
        return DecimalType(int(m[1] or 10), int(m[2] or 0))
    m = re.fullmatch(r"(array|map|struct)\s*<(.*)>", s, re.I | re.S)
    if not m:
        return None
    kind, inner = m[1].lower(), _split_top(m[2])
    if kind == "struct":
        return parse_schema(m[2])
    types = [parse_type(p) for p in inner]
    if None in types or len(types) != (1 if kind == "array" else 2):
        return None
    return ArrayType(*types) if kind == "array" else MapType(*types)


def parse_schema(text):
    """'id INT, name STRING' або 'id: int, name: string'; не схема: None."""
    fields = []
    for part in _split_top(text):
        m = re.fullmatch(r"(`[^`]+`|[^\s:]+)\s*[:\s]\s*(.+?)(\s+not\s+null)?", part, re.I | re.S)
        kind = m and parse_type(m[2])
        if not kind:
            return None
        fields.append(StructField(m[1].strip("`"), kind, not m[3]))
    return StructType(fields) if fields else None


def infer_type(value):
    """Тип Spark для значення Python."""
    if value is None:
        return NullType()
    for py, spark in ((bool, BooleanType), (int, LongType), (float, DoubleType), (str, StringType), (bytes, BinaryType), (bytearray, BinaryType),
                      (datetime.datetime, TimestampType), (datetime.date, DateType)):
        if isinstance(value, py):
            return spark()
    if isinstance(value, decimal.Decimal):
        return DecimalType(38, 18)
    if isinstance(value, Row) and hasattr(value, "__fields__"):
        return StructType([StructField(n, infer_type(v)) for n, v in zip(value.__fields__, value)])
    if isinstance(value, dict):
        for k, v in value.items():
            if k is not None and v is not None:
                return MapType(infer_type(k), infer_type(v))
        return MapType(NullType(), NullType())
    if isinstance(value, (list, tuple)):
        kind = NullType()
        for v in value:
            kind = merge_types(kind, infer_type(v))
        return ArrayType(kind)
    if hasattr(value, "item"):  # числа numpy
        return infer_type(value.item())
    raise PySparkTypeError(f"[CANNOT_INFER_SCHEMA_FOR_TYPE] Can not infer schema for type: `{type(value).__name__}`.")


def merge_types(a, b, name=None):
    if isinstance(a, NullType):
        return b
    if isinstance(b, NullType) or a == b:
        return a
    if isinstance(a, ArrayType) and isinstance(b, ArrayType):
        return ArrayType(merge_types(a.elementType, b.elementType))
    if isinstance(a, MapType) and isinstance(b, MapType):
        return MapType(merge_types(a.keyType, b.keyType), merge_types(a.valueType, b.valueType))
    if isinstance(a, StringType) != isinstance(b, StringType) and not isinstance(a, (ArrayType, MapType, StructType)) and not isinstance(b, (ArrayType, MapType, StructType)):
        return StringType()
    one, two = type(a).__name__, type(b).__name__
    if name is not None:
        raise PySparkTypeError(f"[CANNOT_MERGE_TYPE] {name}: Can not merge type `{one}` and `{two}`.") from None
    raise PySparkTypeError(f"[CANNOT_MERGE_TYPE] Can not merge type `{one}` and `{two}`.") from None


class Row(tuple):
    """Рядок таблиці: значення за назвою колонки (row["city"], row.city) або за номером."""

    def __new__(cls, *args, **kwargs):
        if args and kwargs:
            raise PySparkValueError("[CANNOT_SET_TOGETHER] args and kwargs should not be set together.")
        if kwargs:
            row = tuple.__new__(cls, list(kwargs.values()))
            row.__fields__ = list(kwargs)
            return row
        return tuple.__new__(cls, args)

    @classmethod
    def _of(cls, names, values):
        row = tuple.__new__(cls, values)
        row.__fields__ = names
        return row

    def asDict(self, recursive=False):
        if not hasattr(self, "__fields__"):
            raise PySparkTypeError("[CANNOT_CONVERT_TYPE] Cannot convert a Row class into `dict`.")
        inner = lambda v: v.asDict(True) if recursive and isinstance(v, Row) and hasattr(v, "__fields__") else v  # noqa: E731
        return {n: inner(v) for n, v in zip(self.__fields__, self)}

    def __contains__(self, item):
        return item in self.__fields__ if hasattr(self, "__fields__") else super().__contains__(item)

    def __call__(self, *args):
        return Row._of(list(self), args)

    def __getitem__(self, item):
        if isinstance(item, (int, slice)):
            return super().__getitem__(item)
        try:
            return super().__getitem__(self.__fields__.index(item))
        except (IndexError, AttributeError):
            raise PySparkValueError(f"[KEY_NOT_EXISTS] Key `{item}` is not exists.") from None
        except ValueError:
            raise PySparkValueError(item) from None

    def __getattr__(self, item):
        if item.startswith("__"):
            raise PySparkAttributeError(f"[ATTRIBUTE_NOT_SUPPORTED] Attribute `{item}` is not supported.")
        try:
            return self[self.__fields__.index(item)]
        except (IndexError, ValueError):
            raise PySparkAttributeError(f"[ATTRIBUTE_NOT_SUPPORTED] Attribute `{item}` is not supported.") from None

    def __reduce__(self):
        return (Row._of, (self.__fields__, tuple(self))) if hasattr(self, "__fields__") else tuple.__reduce__(self)

    def __repr__(self):
        if hasattr(self, "__fields__"):
            return f"Row({', '.join(f'{k}={v!r}' for k, v in zip(self.__fields__, tuple(self)))})"
        return f"<Row({', '.join(repr(v) for v in self)})>"
