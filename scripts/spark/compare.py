"""Навчальний PySpark (src/runtime/pyspark) проти справжнього Spark: той самий код, той самий вивід.

Потрібні Java 17 або 21 (змінна JAVA_HOME) і Python 3.13 з пакетами: pyspark==4.1.4 pandas pyarrow.
Їх ставлять в окреме середовище поза проєктом, програмі вони не потрібні. Запускати тим самим Python:

  <середовище>/python scripts/spark/compare.py            увесь код уроків і практикуму
  <середовище>/python scripts/spark/compare.py --cases    ще й програми з cases.json: функції, SQL, помилки
  ... --only l10-7                                        лише програми, чия назва так починається

Код виходу 1, якщо є розбіжність поза переліком ACCEPTED.
"""
import argparse
import difflib
import json
import pathlib
import re
import subprocess
import sys
import tempfile

HERE = pathlib.Path(__file__).resolve().parent
PARTS = 4

# Розбіжності, які переглянуто й лишено свідомо: на код уроків вони не впливають.
ACCEPTED = {
    **dict.fromkeys(["l10-10/x3", "l10-10/e6"], "MERGE у справжньому Spark потребує таблиць Delta, у звірці їх немає"),
    **dict.fromkeys(["err_notable", "err_notable2", "err_exists", "errs2"], "Windows без winutils: Spark не відкриває теки таблиць; limit('a') у нас має зрозумілішу помилку"),
    **dict.fromkeys(["types", "misc", "time"], "дата й час із Python: у нас час сесії завжди UTC"),
    **dict.fromkeys(["rnd0", "rnd1", "rnd2", "rnd3", "rnd4", "rnd5", "rnd6", "sqlerr", "dfmisc", "stats", "stats2"], "порядок рівних рядків без повного orderBy довільний, остання цифра дробу, .rdd"),
    "err_nofile": "у тексті помилки шлях без диска й теки",
    "fn_num": "monotonically_increasing_id у нас іде підряд",
    "sql3": "SHOW TABLES бачить подання інших програм звірки: сесія там одна",
    "errs3": "порожні рядки й уточнення в тексті помилки SQL",
    "sqlnames": "перелік підказок у тексті помилки",
    "dferr": "номери колонок у тексті помилки; хибний формат дати в нас це помилка, а не NULL",
}


def normal(text):
    text = re.sub(r"(SQLSTATE: \w+)(; line \d+ pos \d+)?;?(?=\s|$)", r"\1", text)
    text = re.sub(r"Column [\w#, ]+ are ambiguous", "Column are ambiguous", text)
    plan = re.compile(r"\s*(\+- |:|'?[A-Z]\w+ .*#\d|'?Project |'Aggregate |'Filter )")  # друк плану рушій не повторює
    return "\n".join(line for line in text.split("\n") if not plan.match(line))


def head(error):
    return normal((error or "").split("\n")[0].replace(":", "", 1))


def run(engine, programs, folder, index=0):
    source, target = folder / f"{engine}{index}.json", folder / f"{engine}{index}.out.json"
    source.write_text(json.dumps(programs, ensure_ascii=False), encoding="utf-8")
    log = open(folder / f"{engine}{index}.log", "w", encoding="utf-8")
    return subprocess.Popen([sys.executable, str(HERE / "run.py"), engine, str(source), str(target)], stdout=log, stderr=log), target


def collect(started):
    out = {}
    for process, target in started:
        process.wait(timeout=600)
        if not target.exists():
            sys.exit(f"Рушій не дав результату, журнал: {str(target).replace('.out.json', '.log')}")
        out.update(json.loads(target.read_text(encoding="utf-8")))
    return out


def main():
    sys.stdout.reconfigure(encoding="utf-8")
    args = argparse.ArgumentParser()
    args.add_argument("--cases", action="store_true")
    args.add_argument("--only", default="")
    options = args.parse_args()

    exported = subprocess.run(["node", str(HERE / "export.mjs")], capture_output=True, check=True)
    programs = json.loads(exported.stdout.decode("utf-8"))
    if options.cases:
        programs.update(json.loads((HERE / "cases.json").read_text(encoding="utf-8")))
    programs = {name: code for name, code in programs.items() if name.startswith(options.only)}

    folder = pathlib.Path(tempfile.mkdtemp(prefix="spark-compare-"))
    names = list(programs)
    started = [run("real", {n: programs[n] for n in names[i::PARTS]}, folder, i) for i in range(PARTS) if names[i::PARTS]]
    mine = collect([run("ours", programs, folder)])
    spark = collect(started)

    differ = [n for n in names if normal(spark[n]["out"]) != normal(mine[n]["out"]) or head(spark[n]["err"]) != head(mine[n]["err"])]
    new = [n for n in differ if n not in ACCEPTED]
    for name in new:
        print("=" * 20, name)
        lines = difflib.unified_diff(normal(spark[name]["out"]).splitlines(), normal(mine[name]["out"]).splitlines(), "Spark", "наш", lineterm="", n=0)
        print("\n".join(list(lines)[:40]))
        if head(spark[name]["err"]) != head(mine[name]["err"]):
            print("Spark:", head(spark[name]["err"])[:300], "\nнаш:  ", head(mine[name]["err"])[:300])
    print(f"Програм {len(names)}, збіглось {len(names) - len(differ)}, відомих розбіжностей {len(differ) - len(new)}, нових {len(new)}")
    return 1 if new else 0


if __name__ == "__main__":
    sys.exit(main())
