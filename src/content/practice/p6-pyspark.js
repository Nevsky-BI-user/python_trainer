export default {
  id: 'p6',
  level: 6,
  title: 'PySpark у роботі',
  description: 'Три справжні набори даних: групи й зведені таблиці, віконні функції, шлях від сирого файлу до таблиць для звіту.',
  tasks: [
    {
      id: 'p6-1',
      title: 'Прокат: рік до року',
      after: 'l10-6',
      question: 'Прокат виріс за рік. Завдяки кому і хто першим зникає в погану погоду?',
      files: ['bikes.csv'],
      source: { name: 'Bike Sharing, Fanaee-T, Gama, 2013, UCI', url: 'https://archive.ics.uci.edu/dataset/275/bike+sharing+dataset', license: 'CC BY 4.0', changes: 'відібрано сім колонок, пори року й погоду підписано словами, температуру переведено в градуси Цельсія' },
      skills: ['spark.read.csv', 'withColumn', 'groupBy', 'agg', 'pivot'],
      story: `<p>Файл <code>bikes.csv</code>: справжні дані міського прокату у Вашингтоні, рядок на кожен день 2011 і 2012 років. <code>date</code> дата, <code>season</code> пора року, <code>workday</code> 1 у робочий день, <code>weather</code> погода, <code>temp</code> температура, <code>casual</code> поїздки випадкових людей, <code>member</code> поїздки тих, хто має абонемент.</p>
<p>Прокат хоче знати, на кого робити ставку наступного року: на туристів чи на постійних клієнтів. Рахуємо в PySpark, як рахували б у Fabric на даних усіх міст одразу.</p>`,
      steps: [
        {
          title: 'Прочитай файл',
          task: `<p>Прочитай <code>bikes.csv</code> у таблицю Spark <code>df</code>. Виведи схему і кількість рядків.</p>
<p><strong>Нове тут:</strong> <code>spark.read.csv("bikes.csv", header=True, inferSchema=True)</code> читає файл одразу в таблицю Spark. <code>header=True</code> бере назви колонок з першого рядка, <code>inferSchema=True</code> визначає типи: без нього все було б текстом.</p>`,
          starter: `# df = spark.read.csv(...)
`,
          hint: 'Не забудь обидва параметри: header і inferSchema. Далі df.printSchema() і df.count().',
          solution: `df = spark.read.csv("bikes.csv", header=True, inferSchema=True)
df.printSchema()
print(df.count())`,
          check: `import pandas as pd
raw = pd.read_csv("bikes.csv")
df = need("df")
expect(hasattr(df, "dtypes") and hasattr(df, "printSchema"), "df має бути таблицею Spark: spark.read.csv(...)")
expect(df.columns == list(raw.columns), f"Колонки мають бути {list(raw.columns)}, а зараз {df.columns}: чи є header=True?")
expect(dict(df.dtypes)["member"] == "int", "member має бути числом: додай inferSchema=True")
expect(df.count() == len(raw), f"Рядків має бути {len(raw)}")`,
        },
        {
          title: 'Рік і всі поїздки',
          task: `<p>Є таблиця <code>df</code>. Створи <code>trips</code>: ті самі колонки плюс <code>year</code> (рік з <code>date</code>) і <code>total</code> (<code>casual</code> плюс <code>member</code>).</p>
<p>Покажи <code>date</code>, <code>year</code>, <code>total</code> для трьох днів, коли поїздок було найбільше.</p>`,
          starter: `from pyspark.sql import functions as F
# trips = df...
`,
          hint: 'Два withColumn: F.year("date") і сума двох колонок. Для трьох найбільших: orderBy з F.desc, select, limit.',
          solution: `from pyspark.sql import functions as F

trips = df.withColumn("year", F.year("date")).withColumn("total", F.col("casual") + F.col("member"))
trips.select("date", "year", "total").orderBy(F.desc("total")).limit(3).show()`,
          check: `import pandas as pd
raw = pd.read_csv("bikes.csv")
trips = need("trips")
expect({"year", "total"} <= set(trips.columns), "У trips мають бути колонки year і total")
expect(trips.count() == len(raw), "У trips мають бути всі дні")
got = trips.toPandas()
expect(int(got["total"].sum()) == int((raw["casual"] + raw["member"]).sum()), "total має бути сумою casual і member")
expect(sorted(got["year"].unique()) == [2011, 2012], "year має бути роком з дати: 2011 або 2012")`,
        },
        {
          title: 'Хто дав ріст',
          task: `<p>Є таблиця <code>trips</code>. Порахуй для кожного року суму поїздок випадкових людей (<code>casual</code>) і власників абонементів (<code>member</code>). Результат <code>years</code>: колонки <code>year</code>, <code>casual</code>, <code>member</code>, порядок за роком.</p>
<p>Забери підсумок двома рядками Python і виведи, у скільки разів виросла кожна група, з двома знаками: рядок <code>casual</code> і число, рядок <code>member</code> і число.</p>`,
          starter: `from pyspark.sql import functions as F
# years = trips.groupBy(...)
# before, after = years.collect()
`,
          hint: 'years.collect() дає список з двох рядків, їх можна одразу розкласти на дві змінні. З рядка беруть значення за назвою: after["casual"] / before["casual"].',
          solution: `from pyspark.sql import functions as F

years = (
    trips.groupBy("year")
    .agg(F.sum("casual").alias("casual"), F.sum("member").alias("member"))
    .orderBy("year")
)
years.show()

before, after = years.collect()
for name in ["casual", "member"]:
    print(name, round(after[name] / before[name], 2))`,
          check: `import pandas as pd
raw = pd.read_csv("bikes.csv")
raw["year"] = raw["date"].str[:4].astype(int)
want = raw.groupby("year")[["casual", "member"]].sum()
years = need("years")
got = {row["year"]: row for row in years.collect()}
expect(sorted(got) == [2011, 2012], "У years має бути два рядки: 2011 і 2012")
for year in want.index:
    for name in ["casual", "member"]:
        expect(got[year][name] == want.loc[year, name], f"{name} за {year} має бути {want.loc[year, name]}, а зараз {got[year][name]}")
for name in ["casual", "member"]:
    ratio = round(want.loc[2012, name] / want.loc[2011, name], 2)
    expect(f"{name} {ratio}" in OUTPUT, f"Виведи ріст {name} з двома знаками")`,
        },
        {
          title: 'Погода',
          task: `<p>Є таблиця <code>trips</code>. Для кожної погоди порахуй: <code>days</code> скільки було таких днів, <code>casual</code> і <code>member</code> середню кількість поїздок за день, округлену до цілого (<code>F.round(..., 0)</code>). Результат <code>weather</code>, порядок: від найбільших <code>casual</code>.</p>
<p>Порівняй рядки «ясно» й «опади»: хто швидше відмовляється від велосипеда?</p>`,
          starter: `from pyspark.sql import functions as F
# weather = ...
`,
          hint: 'В agg три підсумки: F.count("*"), F.round(F.avg("casual"), 0), F.round(F.avg("member"), 0), кожен з alias.',
          solution: `from pyspark.sql import functions as F

weather = (
    trips.groupBy("weather")
    .agg(
        F.count("*").alias("days"),
        F.round(F.avg("casual"), 0).alias("casual"),
        F.round(F.avg("member"), 0).alias("member"),
    )
    .orderBy(F.desc("casual"))
)
weather.show()`,
          check: `import pandas as pd
raw = pd.read_csv("bikes.csv")
want = raw.groupby("weather").agg(days=("date", "size"), casual=("casual", "mean"), member=("member", "mean"))
weather = need("weather")
rows = weather.collect()
expect(len(rows) == len(want), f"Рядків має бути {len(want)}: по одному на погоду")
for row in rows:
    name = row["weather"]
    expect(row["days"] == want.loc[name, "days"], f"Днів з погодою «{name}» має бути {want.loc[name, 'days']}")
    for col in ["casual", "member"]:
        expect(abs(row[col] - want.loc[name, col]) <= 0.5, f"{col} для «{name}» має бути середнім, округленим до цілого")
expect([r["casual"] for r in rows] == sorted((r["casual"] for r in rows), reverse=True), "Порядок: від найбільших casual")`,
        },
        {
          title: 'Пори року поруч',
          task: `<p>Є таблиця <code>trips</code>. Побудуй зведену <code>seasons</code>: рядки <code>season</code>, колонки роки, у клітинках сума <code>total</code>. Додай колонку <code>growth</code>: у скільки разів 2012 рік більший за 2011, два знаки. Порядок: від найбільшого росту.</p>
<p>Колонки зведеної називаються <code>"2011"</code> і <code>"2012"</code>, це текст, тож звертайся до них через <code>F.col("2012")</code>.</p>`,
          starter: `from pyspark.sql import functions as F
# seasons = trips.groupBy(...).pivot(...)...
`,
          hint: 'groupBy("season").pivot("year").sum("total"), тоді withColumn("growth", F.round(F.col("2012") / F.col("2011"), 2)).',
          solution: `from pyspark.sql import functions as F

seasons = (
    trips.groupBy("season")
    .pivot("year")
    .sum("total")
    .withColumn("growth", F.round(F.col("2012") / F.col("2011"), 2))
    .orderBy(F.desc("growth"))
)
seasons.show()`,
          check: `import pandas as pd
raw = pd.read_csv("bikes.csv")
raw["total"] = raw["casual"] + raw["member"]
want = raw.pivot_table(index="season", columns=raw["date"].str[:4], values="total", aggfunc="sum")
seasons = need("seasons")
expect(seasons.columns == ["season", "2011", "2012", "growth"], f"Колонки мають бути season, 2011, 2012, growth, а зараз {seasons.columns}")
rows = seasons.collect()
expect(len(rows) == 4, "Рядків має бути 4, по одному на пору року")
for row in rows:
    line = want.loc[row["season"]]
    expect(row["2011"] == line["2011"] and row["2012"] == line["2012"], f"Перевір суму поїздок для «{row['season']}»")
    expect(approx(row["growth"], round(line["2012"] / line["2011"], 2)), "growth це 2012 рік поділити на 2011, два знаки")
expect([r["growth"] for r in rows] == sorted((r["growth"] for r in rows), reverse=True), "Порядок: від найбільшого росту")`,
        },
      ],
    },
    {
      id: 'p6-2',
      title: 'Найважчі місяці гривні',
      after: 'l10-8',
      question: 'Який місяць кожного року був для гривні найважчим?',
      files: ['usd.csv'],
      source: { name: 'Національний банк України, офіційний курс', url: 'https://bank.gov.ua/ua/open-data/api-dev' },
      skills: ['to_date', 'groupBy', 'Window', 'lag', 'row_number'],
      story: `<p>Файл <code>usd.csv</code>: офіційний курс Нацбанку на кожен день з 1 січня 2021 до 31 грудня 2025 року. Колонки: <code>date</code> у вигляді <code>01.01.2021</code> і <code>rate</code>, гривень за долар.</p>
<p>Компанія планує закупівлі за кордоном і питає, чи є в році місяці, коли долар дорожчає найбільше. Щоденний курс надто дрібний для такої відповіді, тож порівнюємо середній курс місяця з попереднім місяцем.</p>`,
      setup: `raw = spark.read.csv("usd.csv", header=True, inferSchema=True)`,
      steps: [
        {
          title: 'Справжні дати',
          task: `<p>У таблиці <code>raw</code> колонка <code>date</code> це текст. Створи <code>days</code>: <code>date</code> справжня дата, <code>rate</code> без змін, і нова колонка <code>month</code> вигляду <code>2021-01</code>. Виведи схему.</p>
<p>Нижче виведи, скільки рядків після перетворення лишилося без дати: має бути <code>0</code>.</p>`,
          starter: `from pyspark.sql import functions as F
raw.show(3)
# days = ...
`,
          hint: 'F.to_date("date", "dd.MM.yyyy"), далі F.date_format("date", "yyyy-MM"). Порожні рахує filter з isNull() і count().',
          solution: `from pyspark.sql import functions as F

days = raw.withColumn("date", F.to_date("date", "dd.MM.yyyy")).withColumn("month", F.date_format("date", "yyyy-MM"))
days.printSchema()
print(days.filter(F.col("date").isNull()).count())`,
          check: `days = need("days")
kinds = dict(days.dtypes)
expect(kinds.get("date") == "date", f"date має бути датою, а зараз {kinds.get('date')}")
expect("month" in kinds, "У days має бути колонка month")
got = days.toPandas()
expect(len(got) == raw.count(), "У days мають лишитись усі дні")
expect(got["month"].nunique() == 60 and got["month"].min() == "2021-01" and got["month"].max() == "2025-12", "month має бути текстом на кшталт 2021-01, усього 60 місяців")
expect(OUTPUT.strip().endswith("0"), "Останнім виведи кількість рядків без дати")`,
        },
        {
          title: 'Місяць до місяця',
          task: `<p>Є таблиця <code>days</code>. Згорни її до місяців: <code>month</code> і середній курс <code>rate</code>, округлений до 2 знаків. Потім додай <code>change</code>: на скільки відсотків курс виріс проти попереднього місяця, два знаки. Результат <code>months</code>.</p>
<p>Покажи перші чотири місяці. У січня 2021 року <code>change</code> порожній: порівнювати нема з чим.</p>`,
          starter: `from pyspark.sql import functions as F
from pyspark.sql.window import Window
# months = days.groupBy(...)
# w = Window...
`,
          hint: 'Вікно на всю таблицю: Window.partitionBy(F.lit(1)).orderBy("month"). Зміна: (rate / F.lag("rate").over(w) - 1) * 100.',
          solution: `from pyspark.sql import functions as F
from pyspark.sql.window import Window

months = days.groupBy("month").agg(F.round(F.avg("rate"), 2).alias("rate"))
w = Window.partitionBy(F.lit(1)).orderBy("month")
months = months.withColumn("change", F.round((F.col("rate") / F.lag("rate").over(w) - 1) * 100, 2))
months.orderBy("month").show(4)`,
          check: `months = need("months")
expect(months.count() == 60, "У months має бути 60 рядків, по одному на місяць")
expect({"month", "rate", "change"} <= set(months.columns), "Колонки: month, rate, change")
rows = sorted(months.collect(), key=lambda r: r["month"])
expect(rows[0]["change"] is None, "У першого місяця change має бути порожнім")
for before, now in zip(rows, rows[1:]):
    expect(abs(now["change"] - (now["rate"] / before["rate"] - 1) * 100) < 0.01, f"Перевір change за {now['month']}")`,
        },
        {
          title: 'Найважчий місяць року',
          task: `<p>Є таблиця <code>months</code>. Для кожного року знайди місяць з найбільшим <code>change</code>. Результат <code>worst</code>: колонки <code>year</code>, <code>month</code>, <code>change</code>, один рядок на рік, порядок за роком.</p>
<p><strong>Нове тут:</strong> <code>F.substring("month", 1, 4)</code> бере з тексту 4 символи, починаючи з першого. У Spark лічба символів починається з одиниці, а не з нуля.</p>`,
          starter: `from pyspark.sql import functions as F
from pyspark.sql.window import Window
# worst = ...
`,
          hint: 'Додай year, пронумеруй місяці в межах року від найбільшого change через F.row_number(), лиши перші, допоміжну колонку прибери.',
          solution: `from pyspark.sql import functions as F
from pyspark.sql.window import Window

w = Window.partitionBy("year").orderBy(F.desc("change"))
worst = (
    months.withColumn("year", F.substring("month", 1, 4))
    .withColumn("n", F.row_number().over(w))
    .filter(F.col("n") == 1)
    .select("year", "month", "change")
    .orderBy("year")
)
worst.show()`,
          check: `worst = need("worst")
expect(worst.columns == ["year", "month", "change"], f"Колонки мають бути year, month, change, а зараз {worst.columns}")
rows = worst.collect()
expect([str(r["year"]) for r in rows] == ["2021", "2022", "2023", "2024", "2025"], "Має бути по одному рядку на рік з 2021 до 2025, за порядком")
known = [r for r in months.collect() if r["change"] is not None]
for row in rows:
    top = max((r for r in known if r["month"].startswith(str(row["year"]))), key=lambda r: r["change"])
    expect(row["month"] == top["month"], f"У {row['year']} році найбільший ріст був не в {row['month']}")`,
        },
        {
          title: 'Скільки місяців долар дорожчав',
          task: `<p>Є таблиця <code>months</code>. Порахуй для кожного року: <code>up</code> скільки місяців курс ріс (<code>change</code> більший за 0) і <code>down</code> скільки падав (менший за 0). Результат <code>moves</code>: <code>year</code>, <code>up</code>, <code>down</code>, порядок за роком.</p>
<p>Місяці без змін і перший місяць, де порівнювати нема з чим, не потрапляють у жодну з колонок.</p>`,
          starter: `from pyspark.sql import functions as F
# moves = ...
`,
          hint: 'Сума з умовою: F.sum(F.when(F.col("change") > 0, 1).otherwise(0)). Рік візьми з month через F.substring.',
          solution: `from pyspark.sql import functions as F

moves = (
    months.withColumn("year", F.substring("month", 1, 4))
    .groupBy("year")
    .agg(
        F.sum(F.when(F.col("change") > 0, 1).otherwise(0)).alias("up"),
        F.sum(F.when(F.col("change") < 0, 1).otherwise(0)).alias("down"),
    )
    .orderBy("year")
)
moves.show()`,
          check: `moves = need("moves")
expect({"year", "up", "down"} <= set(moves.columns), "Колонки: year, up, down")
known = [r for r in months.collect() if r["change"] is not None]
rows = moves.collect()
expect(len(rows) == 5, "Має бути 5 рядків, по одному на рік")
for row in rows:
    own = [r["change"] for r in known if r["month"].startswith(str(row["year"]))]
    expect(row["up"] == sum(c > 0 for c in own), f"up за {row['year']} має бути {sum(c > 0 for c in own)}, а зараз {row['up']}")
    expect(row["down"] == sum(c < 0 for c in own), f"down за {row['year']} має бути {sum(c < 0 for c in own)}, а зараз {row['down']}")`,
        },
      ],
    },
    {
      id: 'p6-3',
      title: 'Від сирого файлу до звіту',
      after: 'l10-10',
      question: 'Як перетворити вивантаження магазину на таблиці для Power BI і не загубити жодного рядка?',
      files: ['shop.csv'],
      source: { name: 'Online Retail, Chen, 2015, UCI', url: 'https://archive.ics.uci.edu/dataset/352/online+retail', license: 'CC BY 4.0', changes: 'взято один день, 28 червня 2011 року, колонки й значення не змінено' },
      skills: ['schema', 'saveAsTable', 'when', 'dropDuplicates', 'Window', 'bronze, silver, gold'],
      story: `<p>Файл <code>shop.csv</code>: справжнє вивантаження британського магазину подарунків за 28 червня 2011 року. Рядок це товар у чеку: <code>InvoiceNo</code> номер чека, <code>StockCode</code> код товару, <code>Description</code> назва, <code>Quantity</code> кількість, <code>InvoiceDate</code> час, <code>UnitPrice</code> ціна у фунтах, <code>CustomerID</code> клієнт, <code>Country</code> країна.</p>
<p>Такий файл приходить щоночі. Твій ноутбук має зберегти його як є (bronze), лишити чисті продажі (silver) і порахувати підсумки (gold). Фінансисти ставлять одну умову: кожен відкинутий рядок має причину, і кількість рядків сходиться.</p>`,
      steps: [
        {
          title: 'Bronze: як прийшло',
          task: `<p>Прочитай <code>shop.csv</code> у <code>raw</code> з готовою схемою <code>SCHEMA</code> (назви й типи вже записані) і збережи як таблицю <code>bronze_sales</code>, замінивши стару. Виведи кількість рядків у збереженій таблиці.</p>
<p>У Fabric шлях був би <code>Files/shop.csv</code>, решта така сама.</p>`,
          starter: `SCHEMA = "InvoiceNo STRING, StockCode STRING, Description STRING, Quantity INT, InvoiceDate STRING, UnitPrice DOUBLE, CustomerID STRING, Country STRING"
# raw = spark.read.csv(...)
`,
          hint: 'spark.read.csv(шлях, header=True, schema=SCHEMA), тоді write.mode("overwrite").saveAsTable(назва). Рахуй spark.read.table(назва).count().',
          solution: `SCHEMA = "InvoiceNo STRING, StockCode STRING, Description STRING, Quantity INT, InvoiceDate STRING, UnitPrice DOUBLE, CustomerID STRING, Country STRING"
raw = spark.read.csv("shop.csv", header=True, schema=SCHEMA)
raw.write.mode("overwrite").saveAsTable("bronze_sales")
print(spark.read.table("bronze_sales").count())`,
          check: `import pandas as pd
expect(spark.catalog.tableExists("bronze_sales"), "Таблиці bronze_sales ще немає: потрібен saveAsTable")
bronze = spark.read.table("bronze_sales")
expect(bronze.count() == len(pd.read_csv("shop.csv")), "У bronze_sales мають бути всі рядки файлу")
expect(dict(bronze.dtypes)["CustomerID"] == "string", "Типи мають бути зі схеми SCHEMA: передай schema=SCHEMA")`,
        },
        {
          title: 'Причина для кожного рядка',
          task: `<p>Прочитай <code>bronze_sales</code>, прибери повні повтори рядків і додай колонку <code>reason</code>. Перевіряй у такому порядку:</p>
<ul>
<li>номер чека починається з <code>C</code>: <code>"cancel"</code>, це скасування;</li>
<li>ціна нуль або менша: <code>"no price"</code>;</li>
<li>код товару не починається з цифри: <code>"service"</code>, це доставка чи комісія;</li>
<li>решта: <code>"ok"</code>.</li>
</ul>
<p>Результат <code>marked</code>. Покажи, скільки рядків з кожною причиною: колонка <code>rows</code>, від найбільшої.</p>
<p><strong>Нове тут:</strong> <code>F.col("StockCode").rlike("^[0-9]")</code> перевіряє текст за шаблоном регулярного виразу: <code>^</code> це початок, <code>[0-9]</code> будь-яка цифра.</p>`,
          starter: `from pyspark.sql import functions as F
# marked = ...
`,
          hint: 'dropDuplicates() без списку порівнює рядки цілком. Далі F.when(...).when(...).when(...).otherwise("ok"). «Не» перед умовою це ~.',
          solution: `from pyspark.sql import functions as F

reason = (
    F.when(F.col("InvoiceNo").startswith("C"), "cancel")
    .when(F.col("UnitPrice") <= 0, "no price")
    .when(~F.col("StockCode").rlike("^[0-9]"), "service")
    .otherwise("ok")
)
marked = spark.read.table("bronze_sales").dropDuplicates().withColumn("reason", reason)
marked.groupBy("reason").agg(F.count("*").alias("rows")).orderBy(F.desc("rows"), "reason").show()`,
          check: `import pandas as pd
flat = pd.read_csv("shop.csv", dtype={"InvoiceNo": str, "StockCode": str, "CustomerID": str}).drop_duplicates()
def kind(r):
    if r.InvoiceNo.startswith("C"): return "cancel"
    if r.UnitPrice <= 0: return "no price"
    return "ok" if r.StockCode[0].isdigit() else "service"
want = flat.apply(kind, axis=1).value_counts()
marked = need("marked")
expect("reason" in marked.columns, "У marked має бути колонка reason")
expect(marked.count() == len(flat), f"Без повних повторів має бути {len(flat)} рядків, а зараз {marked.count()}")
got = {r["reason"]: r["count"] for r in marked.groupBy("reason").count().collect()}
for name, n in want.items():
    expect(got.get(name, 0) == n, f"Рядків з причиною {name} має бути {n}, а зараз {got.get(name, 0)}")`,
        },
        {
          title: 'Silver: чисті продажі',
          task: `<p>Є таблиця <code>marked</code>. Збери <code>silver</code>: лише рядки з <code>reason</code> <code>"ok"</code>, без самої колонки <code>reason</code>, і нова колонка <code>total</code>: кількість на ціну, тип <code>decimal(10,2)</code>. Збережи як <code>silver_sales</code>, а решту рядків як <code>rejected_sales</code>.</p>
<p>Виведи три числа одним <code>print</code>: рядків у silver, рядків у rejected і їхню суму. Сума має дорівнювати кількості рядків у <code>marked</code>.</p>`,
          starter: `from pyspark.sql import functions as F
# silver = ...
# rejected = ...
`,
          hint: 'Два filter: reason == "ok" і reason != "ok". Тип міняє .cast("decimal(10,2)"). Дві таблиці, дві команди saveAsTable.',
          solution: `from pyspark.sql import functions as F

silver = (
    marked.filter(F.col("reason") == "ok")
    .drop("reason")
    .withColumn("total", (F.col("Quantity") * F.col("UnitPrice")).cast("decimal(10,2)"))
)
rejected = marked.filter(F.col("reason") != "ok")
silver.write.mode("overwrite").saveAsTable("silver_sales")
rejected.write.mode("overwrite").saveAsTable("rejected_sales")
print(silver.count(), rejected.count(), silver.count() + rejected.count())`,
          check: `for name in ["silver_sales", "rejected_sales"]:
    expect(spark.catalog.tableExists(name), f"Таблиці {name} ще немає: потрібен saveAsTable")
good, bad = spark.read.table("silver_sales"), spark.read.table("rejected_sales")
expect("reason" not in good.columns, "У silver_sales колонка reason не потрібна")
expect(dict(good.dtypes).get("total") == "decimal(10,2)", f"total має бути decimal(10,2), а зараз {dict(good.dtypes).get('total')}")
expect(good.count() + bad.count() == marked.count(), "Рядки не сходяться: silver_sales разом з rejected_sales мають дати всі рядки marked")
expect(good.count() == marked.filter("reason = 'ok'").count(), "У silver_sales мають бути лише рядки з reason ok")
pairs = [(r["Quantity"] * r["UnitPrice"], float(r["total"])) for r in good.collect()]
expect(all(abs(a - b) < 0.011 for a, b in pairs), "total це Quantity помножити на UnitPrice")`,
        },
        {
          title: 'Gold: виручка за годинами',
          task: `<p>Є таблиця <code>silver_sales</code>. Для графіка «коли купують» порахуй для кожної години: <code>hour</code>, кількість різних чеків <code>invoices</code>, виручку <code>revenue</code>. Збережи як <code>gold_hours</code> і покажи за порядком годин.</p>
<p>Можна ланцюжком, можна одним запитом SQL.</p>
<p><strong>Нове тут:</strong> <code>F.hour("InvoiceDate")</code> бере з часу годину. У SQL це <code>HOUR(InvoiceDate)</code>.</p>`,
          starter: `from pyspark.sql import functions as F
# hours = ...
`,
          hint: 'Додай hour через withColumn, далі groupBy("hour") і agg з F.countDistinct("InvoiceNo") та F.sum("total").',
          solution: `from pyspark.sql import functions as F

hours = (
    spark.read.table("silver_sales")
    .withColumn("hour", F.hour("InvoiceDate"))
    .groupBy("hour")
    .agg(F.countDistinct("InvoiceNo").alias("invoices"), F.sum("total").alias("revenue"))
)
hours.write.mode("overwrite").saveAsTable("gold_hours")
spark.read.table("gold_hours").orderBy("hour").show()`,
          check: `expect(spark.catalog.tableExists("gold_hours"), "Таблиці gold_hours ще немає: потрібен saveAsTable")
gold = spark.read.table("gold_hours")
expect({"hour", "invoices", "revenue"} <= set(gold.columns), f"Колонки: hour, invoices, revenue, а зараз {gold.columns}")
want = {}
for r in spark.read.table("silver_sales").collect():
    slot = want.setdefault(int(r["InvoiceDate"][11:13]), [set(), 0])
    slot[0].add(r["InvoiceNo"])
    slot[1] += r["total"]
rows = {r["hour"]: r for r in gold.collect()}
expect(sorted(rows) == sorted(want), f"Години мають бути {sorted(want)}, а зараз {sorted(rows)}")
for hour, (invoices, revenue) in want.items():
    expect(rows[hour]["invoices"] == len(invoices), f"Чеків о {hour} годині має бути {len(invoices)}: рахуй різні номери")
    expect(abs(float(rows[hour]["revenue"]) - float(revenue)) < 0.01, f"Виручка о {hour} годині має бути {revenue}")`,
        },
        {
          title: 'Gold: головний товар країни',
          task: `<p>Є таблиця <code>silver_sales</code>. Для кожної країни знайди товар, який приніс найбільше виручки. Збережи як <code>gold_top</code>: <code>Country</code>, <code>StockCode</code>, <code>revenue</code>. Покажи від найбільшої виручки.</p>
<p>Якщо виручка однакова, перемагає менший <code>StockCode</code>: інакше після кожного запуску переможець міг би бути інший.</p>`,
          starter: `from pyspark.sql import functions as F
from pyspark.sql.window import Window
# top = ...
`,
          hint: 'Спершу згорни до пари країна і товар, тоді F.row_number() для кожної країни з порядком F.desc("revenue"), "StockCode", і лиши перші.',
          solution: `from pyspark.sql import functions as F
from pyspark.sql.window import Window

w = Window.partitionBy("Country").orderBy(F.desc("revenue"), "StockCode")
top = (
    spark.read.table("silver_sales")
    .groupBy("Country", "StockCode")
    .agg(F.sum("total").alias("revenue"))
    .withColumn("n", F.row_number().over(w))
    .filter(F.col("n") == 1)
    .drop("n")
)
top.write.mode("overwrite").saveAsTable("gold_top")
spark.read.table("gold_top").orderBy(F.desc("revenue")).show()`,
          check: `expect(spark.catalog.tableExists("gold_top"), "Таблиці gold_top ще немає: потрібен saveAsTable")
gold = spark.read.table("gold_top")
expect({"Country", "StockCode", "revenue"} <= set(gold.columns), f"Колонки: Country, StockCode, revenue, а зараз {gold.columns}")
sums = {}
for r in spark.read.table("silver_sales").collect():
    key = (r["Country"], r["StockCode"])
    sums[key] = sums.get(key, 0) + r["total"]
best = {}
for (country, code), revenue in sums.items():
    if country not in best or (-revenue, code) < (-best[country][1], best[country][0]):
        best[country] = (code, revenue)
rows = gold.collect()
expect(len(rows) == len(best), f"Має бути {len(best)} рядків, по одному на країну, а зараз {len(rows)}")
for r in rows:
    expect(r["StockCode"] == best[r["Country"]][0], f"Для {r['Country']} найбільше дав товар {best[r['Country']][0]}")`,
        },
      ],
    },
  ],
};
