"""Помилки з тими самими назвами й текстами, що в PySpark."""


class PySparkException(Exception):
    def getErrorClass(self):
        text = str(self).lstrip()
        return text[1:].split("]")[0] if text.startswith("[") else None

    getCondition = getErrorClass


class AnalysisException(PySparkException):
    """Запит не має змісту: немає такої колонки, таблиці, функції."""


class ParseException(AnalysisException):
    """Текст SQL не розібрати."""


class IllegalArgumentException(PySparkException):
    pass


class SparkRuntimeException(PySparkException):
    """Запит впав під час обчислення."""


class PythonException(PySparkException):
    """Впала Python-функція, загорнута в udf."""


class PySparkValueError(PySparkException, ValueError):
    pass


class PySparkTypeError(PySparkException, TypeError):
    pass


class PySparkAttributeError(PySparkException, AttributeError):
    pass


class PySparkIndexError(PySparkException, IndexError):
    pass


class PySparkKeyError(PySparkException, KeyError):
    __str__ = Exception.__str__


class UnsupportedInTrainer(NotImplementedError):
    """Команда є у справжньому Spark, але тренажер її не виконує."""


for _cls in (AnalysisException, ParseException, IllegalArgumentException, SparkRuntimeException, PythonException):
    _cls.__module__ = "pyspark.errors.exceptions.captured"
for _cls in (PySparkValueError, PySparkTypeError, PySparkAttributeError, PySparkIndexError, PySparkKeyError):
    _cls.__module__ = "pyspark.errors.exceptions.base"


def unsupported(what):
    return UnsupportedInTrainer(f"{what} є у справжньому Spark, але тренажер цього не виконує")


def levenshtein(a, b):
    a, b = a.encode(), b.encode()  # Spark рахує відстань у байтах
    row = list(range(len(b) + 1))
    for i, x in enumerate(a, 1):
        prev, row[0] = row[0], i
        for j, y in enumerate(b, 1):
            prev, row[j] = row[j], min(row[j] + 1, row[j - 1] + 1, prev + (x != y))
    return row[-1]


def unresolved_column(name, candidates):
    """name: як написав учень; candidates: назви колонок, що є."""
    shown = ".".join(f"`{p}`" for p in name.split("."))
    head = f"A column, variable, or function parameter with name {shown} cannot be resolved."
    if not candidates:
        return AnalysisException(f"[UNRESOLVED_COLUMN.WITHOUT_SUGGESTION] {head} SQLSTATE: 42703")
    # Порядок підказок у Spark: найменша відстань від написаного до назви в лапках, далі за абеткою.
    quoted = [".".join(f"`{p}`" for p in c.split(".")) for c in candidates]
    hint = ", ".join(sorted(quoted, key=lambda c: (levenshtein(name, c), c))[:5])
    return AnalysisException(f"[UNRESOLVED_COLUMN.WITH_SUGGESTION] {head} Did you mean one of the following? [{hint}]. SQLSTATE: 42703")


def missing_table(name):
    shown = ".".join(f"`{p}`" for p in name.split("."))
    return AnalysisException(
        f"[TABLE_OR_VIEW_NOT_FOUND] The table or view {shown} cannot be found. Verify the spelling and correctness of the schema and catalog.\n"
        "If you did not qualify the name with a schema, verify the current_schema() output, or qualify the name with the correct schema and catalog.\n"
        "To tolerate the error on drop use DROP VIEW IF EXISTS or DROP TABLE IF EXISTS. SQLSTATE: 42P01"
    )
