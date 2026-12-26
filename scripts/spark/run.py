"""Виконує програми з JSON одним із рушіїв і записує їхній вивід та помилки.

python scripts/spark/run.py real|ours <програми.json> <результат.json>
Запускає compare.py. Обидва рушії бачать ті самі файли в робочій теці й у теці Files.
"""
import ast
import contextlib
import io
import json
import os
import pathlib
import shutil
import sys
import tempfile

ROOT = pathlib.Path(__file__).resolve().parents[2]
DATA = ROOT / "src" / "content" / "data"


def lakehouse_files():
    tree = ast.parse((ROOT / "src" / "runtime" / "harness.py").read_text(encoding="utf-8"))
    return next(ast.literal_eval(n.value) for n in tree.body if isinstance(n, ast.Assign) and getattr(n.targets[0], "id", "") == "LAKEHOUSE_FILES")


def fill(folder):
    (folder / "Files").mkdir(exist_ok=True)
    for file in DATA.glob("*.csv"):
        shutil.copy(file, folder / file.name)
        shutil.copy(file, folder / "Files" / file.name)
    for name, text in lakehouse_files().items():
        (folder / "Files" / name).write_text(text, encoding="utf-8", newline="\n")


def ours():
    sys.path.insert(0, str(ROOT / "src" / "runtime"))
    from pyspark.sql.session import start

    return start


def real(work):
    """Справжній Spark з налаштуваннями Fabric: ansi вимкнено, час у UTC."""
    os.environ["PYSPARK_PYTHON"] = os.environ["PYSPARK_DRIVER_PYTHON"] = sys.executable
    from pyspark.sql import DataFrameWriter, SparkSession
    from pyspark.sql.classic.dataframe import DataFrame
    from pyspark.sql.readwriter import DataFrameWriter as ClassicWriter

    spark = (
        SparkSession.builder.master("local[2]").appName("oracle")
        .config("spark.ui.enabled", "false").config("spark.sql.ansi.enabled", "false")
        .config("spark.sql.shuffle.partitions", "1").config("spark.sql.session.timeZone", "UTC")
        .config("spark.driver.extraJavaOptions", "-Dfile.encoding=UTF-8")
        .config("spark.sql.warehouse.dir", (work / "wh").as_uri()).getOrCreate()
    )
    spark.sparkContext.setLogLevel("OFF")
    create = spark.createDataFrame
    plain = (str, int, float, bool, type(None))

    def quick(data, schema=None, **options):
        """Прості рядки йдуть одразу в JVM: на Windows кожен запуск Python-воркера це секунди."""
        simple = isinstance(data, list) and data and isinstance(schema, list) and not options
        if simple and all(isinstance(r, tuple) and len(r) == len(schema) and all(type(v) in plain and v == v for v in r) for r in data):
            types = spark._inferSchemaFromList(data, schema)
            for field, name in zip(types.fields, schema):
                field.name = name
            lines = spark._jvm.java.util.ArrayList()
            for row in data:
                lines.add(json.dumps(dict(zip(schema, row))))
            texts = spark._jsparkSession.createDataset(lines, spark._jvm.org.apache.spark.sql.Encoders.STRING())
            reader = spark._jsparkSession.read().schema(spark._jsparkSession.parseDataType(types.json()))
            return DataFrame(reader.json(texts), spark)
        frame = create(data, schema, **options)
        try:
            return frame.localCheckpoint()
        except Exception:  # noqa: BLE001 - помилку даних покаже сама програма
            return frame

    spark.createDataFrame = quick

    # Без winutils Spark на Windows не пише таблиць на диск: запис замінює тимчасове подання.
    set_mode = ClassicWriter.mode

    def mode(self, name):
        self._kept_mode = name
        return set_mode(self, name)

    def save(self, name, *_args, **_options):
        frame = self._df
        if getattr(self, "_kept_mode", None) == "append" and spark.catalog.tableExists(name):
            frame = spark.table(name).unionByName(frame)
        frame.localCheckpoint().createOrReplaceTempView(name)

    for writer in {ClassicWriter, DataFrameWriter}:
        writer.mode, writer.saveAsTable = mode, save
    return lambda: spark


def main(engine, source, target):
    programs = json.loads(pathlib.Path(source).read_text(encoding="utf-8"))
    target = pathlib.Path(target).resolve()
    work = pathlib.Path(tempfile.mkdtemp(prefix="spark-"))
    os.chdir(work)
    session = real(work) if engine == "real" else ours()
    results = {}
    for name, code in programs.items():
        fill(work)
        out, error = io.StringIO(), None
        scope = {"__name__": "__main__", "spark": session()}
        try:
            with contextlib.redirect_stdout(out):
                exec(compile(code, name, "exec"), scope)
        except BaseException as exc:  # noqa: BLE001 - помилка це теж результат
            error = f"{type(exc).__name__}: {exc}"
        results[name] = {"out": out.getvalue(), "err": error}
    target.write_text(json.dumps(results, ensure_ascii=False), encoding="utf-8")
    if engine == "real":
        session().stop()
    os.chdir(ROOT)
    shutil.rmtree(work, ignore_errors=True)


if __name__ == "__main__":
    main(*sys.argv[1:])
