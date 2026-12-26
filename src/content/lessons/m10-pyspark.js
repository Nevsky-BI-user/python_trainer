export default {
  id: 'm10',
  title: 'PySpark і Fabric',
  lessons: [
    {
      id: 'l10-1',
      title: 'Перша таблиця Spark',
      what: `Spark рахує таблиці, завеликі для одного комп'ютера: ділить рядки між кількома машинами, і кожна рахує свою частину. PySpark це Python, яким ним керують. Мова та сама, нові лише команди таблиці.`,
      where: `ноутбук у Microsoft Fabric, чеки мережі магазинів за п'ять років, журнал відвідувань сайту, нічна підготовка даних для звітів Power BI.`,
      theory: `<p>Усе, що ти вже знаєш, лишається: змінні, списки, функції, методи через крапку. З pandas переходить навіть спосіб мислення: таблиця, колонки, фільтр, групи. Міняються назви команд.</p>
<figure data-visual="words"></figure>
<p>Робота починається зі змінної <code>spark</code>. Це зв'язок із рушієм. У ноутбуці Fabric вона готова з першого рядка, тут так само: імпортувати нічого не треба. Таблицю зі списку робить <code>spark.createDataFrame(rows, ["city", "amount"])</code>.</p>
<figure data-visual="create"></figure>
<p>Подивитись на таблицю: <code>df.show()</code>. Він друкує перші 20 рядків, <code>df.show(3)</code> перші три. Текст, довший за 20 символів, обрізається трьома крапками; <code>df.show(truncate=False)</code> друкує повністю. А <code>print(df)</code> показує лише назви й типи колонок.</p>
<p><code>df.printSchema()</code> друкує <strong>схему</strong>: назву й тип кожної колонки. <code>string</code> це текст, <code>long</code> ціле число, <code>double</code> дробове, <code>boolean</code> правда чи хиба. Позначка <code>nullable = true</code> означає, що в колонці можуть бути порожні значення.</p>
<p><code>df.count()</code> рахує рядки, <code>df.columns</code> дає список назв. З таблиці pandas таблицю Spark робить та сама команда: <code>spark.createDataFrame(pdf)</code>.</p>
<p>Головна відмінність від pandas: <strong>індексу немає</strong>. Рядки лежать на різних машинах, тому в них немає ні номера, ні сталого порядку, і <code>df.iloc[0]</code> у Spark не існує.</p>
<p>Коли що брати: якщо дані вміщуються в пам'ять, pandas простіший і часто швидший. Spark потрібен, коли рядків мільйони або коли таблиці живуть у Lakehouse. У тренажері ці команди виконує маленький рушій, що повторює відповіді Spark: кластера в браузері немає. Код уроків так само працює в ноутбуці Fabric.</p>`,
      visuals: {
        words: {
          kind: 'table',
          title: 'Те саме двома мовами',
          code: 'spark.createDataFrame([("df.head(3)", "df.show(3)"), ("len(df)", "df.count()"), ("df.dtypes", "df.printSchema()"), ("df[df.price > 5]", "df.filter(df.price > 5)"), ("df.sort_values(\\"price\\")", "df.orderBy(\\"price\\")"), ("df.groupby(\\"city\\")", "df.groupBy(\\"city\\")")], ["pandas", "PySpark"])',
        },
        create: {
          kind: 'parts',
          setup: 'rows = [("Lviv", 40), ("Odesa", 75)]',
          code: 'spark.createDataFrame(rows, ["city", "amount"])',
          parts: [
            ['spark', 'зв\'язок із рушієм, готовий з самого початку'],
            ['rows', 'список рядків, кожен рядок це кортеж'],
            ['["city", "amount"]', 'назви колонок у тому ж порядку, що й значення'],
          ],
          result: true,
        },
      },
      examples: [
        {
          code: `rows = [("Kyiv", 120, 4.5), ("Lviv", 80, 4.8), ("Odesa", 60, 4.1)]
df = spark.createDataFrame(rows, ["city", "orders", "rating"])

df.show()
df.printSchema()
print(df.count(), df.columns)`,
          output: `+-----+------+------+
| city|orders|rating|
+-----+------+------+
| Kyiv|   120|   4.5|
| Lviv|    80|   4.8|
|Odesa|    60|   4.1|
+-----+------+------+

root
 |-- city: string (nullable = true)
 |-- orders: long (nullable = true)
 |-- rating: double (nullable = true)

3 ['city', 'orders', 'rating']`,
        },
        {
          code: `rows = [("Чайник електричний скляний", 899), ("Чашка", 120), ("Ложка чайна", 45)]
df = spark.createDataFrame(rows, ["product", "price"])

df.show(2)
df.show(2, truncate=False)
print(df)`,
          output: `+--------------------+-----+
|             product|price|
+--------------------+-----+
|Чайник електрични...|  899|
|               Чашка|  120|
+--------------------+-----+
only showing top 2 rows
+--------------------------+-----+
|product                   |price|
+--------------------------+-----+
|Чайник електричний скляний|899  |
|Чашка                     |120  |
+--------------------------+-----+
only showing top 2 rows
DataFrame[product: string, price: bigint]`,
        },
        {
          code: `import pandas as pd

pdf = pd.DataFrame({"city": ["Kyiv", "Lviv"], "amount": [120, 80]})
df = spark.createDataFrame(pdf)
df.show()`,
          output: `+----+------+
|city|amount|
+----+------+
|Kyiv|   120|
|Lviv|    80|
+----+------+`,
        },
      ],
      exercises: [
        {
          task: 'Зроби зі списку <code>rows</code> таблицю Spark <code>df</code> з колонками <code>product</code> і <code>price</code> та покажи її.',
          starter: `rows = [("tea", 85), ("coffee", 210), ("sugar", 42)]
# твій код
`,
          solution: `rows = [("tea", 85), ("coffee", 210), ("sugar", 42)]
df = spark.createDataFrame(rows, ["product", "price"])
df.show()`,
          expected: `+-------+-----+
|product|price|
+-------+-----+
|    tea|   85|
| coffee|  210|
|  sugar|   42|
+-------+-----+`,
          hint: 'spark.createDataFrame(рядки, список назв), далі df.show().',
        },
        {
          task: 'Виведи схему таблиці <code>df</code> і подивись, який тип Spark дав кожній колонці.',
          starter: `rows = [("Olena", 31, 1.68, True), ("Taras", 45, 1.82, False)]
df = spark.createDataFrame(rows, ["name", "age", "height", "member"])
# твій код
`,
          solution: `rows = [("Olena", 31, 1.68, True), ("Taras", 45, 1.82, False)]
df = spark.createDataFrame(rows, ["name", "age", "height", "member"])
df.printSchema()`,
          expected: `root
 |-- name: string (nullable = true)
 |-- age: long (nullable = true)
 |-- height: double (nullable = true)
 |-- member: boolean (nullable = true)`,
          hint: 'Метод називається printSchema, він друкує сам, print не потрібен.',
        },
        {
          task: 'Виведи одним <code>print</code> кількість рядків <code>df</code> і кількість колонок. Порахуй їх кодом, а не очима.',
          starter: `rows = [("A-1", "tea", 2), ("A-2", "coffee", 1), ("A-3", "tea", 5), ("A-4", "cocoa", 1)]
df = spark.createDataFrame(rows, ["order_id", "product", "qty"])
# твій код
`,
          solution: `rows = [("A-1", "tea", 2), ("A-2", "coffee", 1), ("A-3", "tea", 5), ("A-4", "cocoa", 1)]
df = spark.createDataFrame(rows, ["order_id", "product", "qty"])
print(df.count(), len(df.columns))`,
          expected: `4 3`,
          hint: 'Рядки рахує df.count(). df.columns це звичайний список, його довжину дає len.',
        },
        {
          task: 'Відгуки обрізаються до 20 символів. Покажи перші два рядки таблиці повністю.',
          starter: `rows = [
    (5, "Доставили за один день, усе ціле"),
    (2, "Коробка порвана, довелося повертати"),
    (4, "Добре, але дорого"),
]
df = spark.createDataFrame(rows, ["stars", "review"])
df.show(2)
`,
          solution: `rows = [
    (5, "Доставили за один день, усе ціле"),
    (2, "Коробка порвана, довелося повертати"),
    (4, "Добре, але дорого"),
]
df = spark.createDataFrame(rows, ["stars", "review"])
df.show(2, truncate=False)`,
          expected: `+-----+-----------------------------------+
|stars|review                             |
+-----+-----------------------------------+
|5    |Доставили за один день, усе ціле   |
|2    |Коробка порвана, довелося повертати|
+-----+-----------------------------------+
only showing top 2 rows`,
          hint: 'show приймає кількість рядків і truncate=False.',
        },
        {
          task: 'Дані вже лежать у таблиці pandas <code>pdf</code>. Зроби з неї таблицю Spark <code>df</code>, покажи її та виведи кількість рядків.',
          starter: `import pandas as pd
pdf = pd.DataFrame({"day": ["Mon", "Tue", "Wed"], "visits": [340, 415, 388]})
# твій код
`,
          solution: `import pandas as pd
pdf = pd.DataFrame({"day": ["Mon", "Tue", "Wed"], "visits": [340, 415, 388]})
df = spark.createDataFrame(pdf)
df.show()
print(df.count())`,
          expected: `+---+------+
|day|visits|
+---+------+
|Mon|   340|
|Tue|   415|
|Wed|   388|
+---+------+

3`,
          hint: 'createDataFrame приймає таблицю pandas так само, як список; назви колонок візьме з неї.',
        },
      ],
    },
    {
      id: 'l10-2',
      title: 'Колонки, фільтр, сортування',
      what: `Чотири дії, з яких складається більшість роботи з таблицею: взяти потрібні колонки, порахувати нову, відібрати рядки, впорядкувати їх.`,
      where: `замовлення дорожчі за тисячу, товари без залишку, десять найбільших рахунків місяця, ціна з ПДВ.`,
      theory: `<p>Функції для колонок лежать окремо, їх підключають під ім'ям <code>F</code>: <code>from pyspark.sql import functions as F</code>. Колонку за назвою дає <code>F.col("price")</code>. Це ще не числа, а <strong>вираз</strong>: вказівка, що порахувати, коли дійде до таблиці. З виразами працюють як зі звичайними значеннями: <code>F.col("price") * 2</code>, <code>F.col("price") > 100</code>.</p>
<figure data-visual="actions"></figure>
<p><code>df.select("city", "amount")</code> бере колонки. Туди ж можна дати вираз і назвати його через <code>alias</code>: <code>df.select("city", (F.col("price") * F.col("qty")).alias("total"))</code>.</p>
<p><code>df.withColumn("total", F.col("price") * F.col("qty"))</code> лишає всі колонки й додає нову. Якщо така назва вже є, колонку буде замінено. Назву міняє <code>df.withColumnRenamed("qty", "pieces")</code>, зайве прибирає <code>df.drop("note")</code>. Дробові числа округлює <code>F.round(вираз, 2)</code>, однакове значення в кожен рядок ставить <code>F.lit("UAH")</code>.</p>
<p><code>df.filter(умова)</code> лишає рядки, де умова правдива; <code>where</code> це те саме під іншою назвою. Дві умови поєднують як у pandas, через <code>&</code> і <code>|</code>, кожна у своїх дужках. Заперечення: <code>~</code>.</p>
<figure data-visual="where"></figure>
<p>Для частих умов є готові методи: <code>F.col("city").isin("Kyiv", "Lviv")</code> одне зі значень, <code>F.col("price").between(50, 100)</code> у межах, <code>F.col("name").startswith("A")</code> починається з.</p>
<p><code>df.orderBy("price")</code> сортує за зростанням, <code>df.orderBy(F.desc("price"))</code> за спаданням, <code>df.orderBy("city", F.desc("price"))</code> спершу за містом, тоді за ціною. <code>df.limit(3)</code> лишає три рядки. Без <code>orderBy</code> порядок рядків не обіцяно, тож «перші три» мають зміст лише після сортування.</p>
<p>Кожна дія повертає <strong>нову</strong> таблицю, стара не міняється. Тому дії пишуть ланцюжком у дужках, по одній на рядок.</p>`,
      visuals: {
        actions: {
          kind: 'frames',
          paint: 'item',
          setup: 'from pyspark.sql import functions as F\ndf = spark.createDataFrame([("lamp", 300, 2), ("desk", 900, 1), ("sofa", 700, 3)], ["item", "price", "qty"])',
          from: ['df'],
          ops: [
            'df.select("item", "price")',
            { code: 'df.withColumn("total", F.col("price") * F.col("qty"))', fresh: ['total'] },
            'df.orderBy(F.desc("price"))',
          ],
        },
        where: {
          kind: 'frames',
          paint: 'item',
          setup: 'from pyspark.sql import functions as F\ndf = spark.createDataFrame([("lamp", 300, 2), ("desk", 900, 1), ("sofa", 700, 3)], ["item", "price", "qty"])',
          from: ['df'],
          ops: [
            { code: 'df.filter(F.col("price") > 500)', mask: 'F.col("price") > 500' },
            { code: 'df.filter((F.col("price") > 500) & (F.col("qty") > 1))', mask: '(F.col("price") > 500) & (F.col("qty") > 1)' },
            { code: 'df.filter(F.col("item").isin("lamp", "sofa"))', mask: 'F.col("item").isin("lamp", "sofa")' },
          ],
        },
      },
      examples: [
        {
          code: `from pyspark.sql import functions as F

rows = [("Kyiv", "tea", 85, 4), ("Lviv", "coffee", 210, 2), ("Kyiv", "coffee", 210, 1), ("Odesa", "tea", 85, 10)]
df = spark.createDataFrame(rows, ["city", "product", "price", "qty"])

result = (
    df.withColumn("total", F.col("price") * F.col("qty"))
    .filter(F.col("total") > 300)
    .select("city", "product", "total")
    .orderBy(F.desc("total"))
)
result.show()`,
          output: `+-----+-------+-----+
| city|product|total|
+-----+-------+-----+
|Odesa|    tea|  850|
| Lviv| coffee|  420|
| Kyiv|    tea|  340|
+-----+-------+-----+`,
        },
        {
          code: `from pyspark.sql import functions as F

rows = [("tea", 85.0), ("coffee", 210.0), ("cocoa", 149.5)]
df = spark.createDataFrame(rows, ["product", "price"])

df.select(
    F.col("product").alias("name"),
    F.round(F.col("price") * 1.2, 2).alias("with_vat"),
    F.lit("UAH").alias("currency"),
).show()`,
          output: `+------+--------+--------+
|  name|with_vat|currency|
+------+--------+--------+
|   tea|   102.0|     UAH|
|coffee|   252.0|     UAH|
| cocoa|   179.4|     UAH|
+------+--------+--------+`,
        },
        {
          code: `from pyspark.sql import functions as F

rows = [("Kyiv", 120), ("Lviv", 80), ("Odesa", 60), ("Dnipro", 95)]
df = spark.createDataFrame(rows, ["city", "amount"])

df.filter(F.col("amount").between(70, 100)).show()
df.filter(~F.col("city").isin("Kyiv", "Lviv")).show()
df.orderBy(F.desc("amount")).limit(2).show()`,
          output: `+------+------+
|  city|amount|
+------+------+
|  Lviv|    80|
|Dnipro|    95|
+------+------+

+------+------+
|  city|amount|
+------+------+
| Odesa|    60|
|Dnipro|    95|
+------+------+

+------+------+
|  city|amount|
+------+------+
|  Kyiv|   120|
|Dnipro|    95|
+------+------+`,
        },
      ],
      exercises: [
        {
          task: 'Додай до <code>df</code> колонку <code>total</code>: ціна на кількість. Покажи лише <code>order_id</code> і <code>total</code>.',
          starter: `from pyspark.sql import functions as F
rows = [("A-1", 45, 3), ("A-2", 120, 1), ("A-3", 18, 10)]
df = spark.createDataFrame(rows, ["order_id", "price", "qty"])
# твій код
`,
          solution: `from pyspark.sql import functions as F
rows = [("A-1", 45, 3), ("A-2", 120, 1), ("A-3", 18, 10)]
df = spark.createDataFrame(rows, ["order_id", "price", "qty"])
df.withColumn("total", F.col("price") * F.col("qty")).select("order_id", "total").show()`,
          expected: `+--------+-----+
|order_id|total|
+--------+-----+
|     A-1|  135|
|     A-2|  120|
|     A-3|  180|
+--------+-----+`,
          hint: 'withColumn(назва, вираз), тоді select з двома назвами, тоді show.',
        },
        {
          task: 'Покажи товари, яких на складі менше 10 штук <strong>і</strong> які коштують понад 100. Порядок: за назвою.',
          starter: `from pyspark.sql import functions as F
rows = [("lamp", 340, 4), ("mug", 95, 3), ("chair", 1200, 25), ("shelf", 610, 7), ("vase", 280, 12)]
df = spark.createDataFrame(rows, ["item", "price", "stock"])
# твій код
`,
          solution: `from pyspark.sql import functions as F
rows = [("lamp", 340, 4), ("mug", 95, 3), ("chair", 1200, 25), ("shelf", 610, 7), ("vase", 280, 12)]
df = spark.createDataFrame(rows, ["item", "price", "stock"])
df.filter((F.col("stock") < 10) & (F.col("price") > 100)).orderBy("item").show()`,
          expected: `+-----+-----+-----+
| item|price|stock|
+-----+-----+-----+
| lamp|  340|    4|
|shelf|  610|    7|
+-----+-----+-----+`,
          hint: 'Кожна умова у своїх дужках, між ними &.',
        },
        {
          task: 'Знайди три найбільші рахунки: покажи їх від найбільшого.',
          starter: `from pyspark.sql import functions as F
rows = [("INV-1", 4200), ("INV-2", 15800), ("INV-3", 990), ("INV-4", 7300), ("INV-5", 12100)]
df = spark.createDataFrame(rows, ["invoice", "amount"])
# твій код
`,
          solution: `from pyspark.sql import functions as F
rows = [("INV-1", 4200), ("INV-2", 15800), ("INV-3", 990), ("INV-4", 7300), ("INV-5", 12100)]
df = spark.createDataFrame(rows, ["invoice", "amount"])
df.orderBy(F.desc("amount")).limit(3).show()`,
          expected: `+-------+------+
|invoice|amount|
+-------+------+
|  INV-2| 15800|
|  INV-5| 12100|
|  INV-4|  7300|
+-------+------+`,
          hint: 'Спершу orderBy з F.desc, тоді limit.',
        },
        {
          task: 'Код падає з помилкою: Spark не розуміє слова <code>and</code> між колонками. Виправ умову.',
          starter: `from pyspark.sql import functions as F
rows = [("Kyiv", 5, True), ("Lviv", 2, True), ("Odesa", 9, False), ("Dnipro", 7, True)]
df = spark.createDataFrame(rows, ["city", "couriers", "open"])
df.filter(F.col("couriers") > 3 and F.col("open")).orderBy("city").show()
`,
          solution: `from pyspark.sql import functions as F
rows = [("Kyiv", 5, True), ("Lviv", 2, True), ("Odesa", 9, False), ("Dnipro", 7, True)]
df = spark.createDataFrame(rows, ["city", "couriers", "open"])
df.filter((F.col("couriers") > 3) & F.col("open")).orderBy("city").show()`,
          expected: `+------+--------+----+
|  city|couriers|open|
+------+--------+----+
|Dnipro|       7|true|
|  Kyiv|       5|true|
+------+--------+----+`,
          hint: 'Замість and пиши &, а порівняння візьми в дужки.',
        },
        {
          task: 'Приведи таблицю до вигляду для звіту: колонку <code>amt</code> назви <code>amount</code>, колонку <code>tmp</code> прибери, додай <code>vat</code> (20% від суми, округлено до 2 знаків). Порядок: за <code>client</code>.',
          starter: `from pyspark.sql import functions as F
rows = [("Nova", 1250.5, "x"), ("Bila", 830.0, "y"), ("Dim", 99.99, "z")]
df = spark.createDataFrame(rows, ["client", "amt", "tmp"])
# твій код
`,
          solution: `from pyspark.sql import functions as F
rows = [("Nova", 1250.5, "x"), ("Bila", 830.0, "y"), ("Dim", 99.99, "z")]
df = spark.createDataFrame(rows, ["client", "amt", "tmp"])
(
    df.withColumnRenamed("amt", "amount")
    .drop("tmp")
    .withColumn("vat", F.round(F.col("amount") * 0.2, 2))
    .orderBy("client")
    .show()
)`,
          expected: `+------+------+-----+
|client|amount|  vat|
+------+------+-----+
|  Bila| 830.0|166.0|
|   Dim| 99.99| 20.0|
|  Nova|1250.5|250.1|
+------+------+-----+`,
          hint: 'withColumnRenamed(стара, нова), drop(назва), withColumn з F.round(..., 2).',
        },
      ],
    },
    {
      id: 'l10-3',
      title: 'План і дія',
      what: `Spark не рахує одразу. Він складає план з усіх кроків і виконує його лише тоді, коли треба показати результат.`,
      where: `як кухар, що спершу читає все замовлення, а вже тоді йде до холодильника: один похід замість п'яти. На мільярді рядків це різниця між хвилиною і годиною.`,
      theory: `<p>Команди таблиці бувають двох видів. <strong>Перетворення</strong> (<code>select</code>, <code>filter</code>, <code>withColumn</code>, <code>orderBy</code>) лише дописують крок у план і повертають нову таблицю. <strong>Дії</strong> (<code>show</code>, <code>count</code>, <code>first</code>, <code>collect</code>) запускають увесь план. Тому рядок з <code>filter</code> на мільярді рядків відпрацьовує миттєво, а чекати доводиться на <code>show</code>.</p>
<figure data-visual="plan"></figure>
<p>Навіщо так: бачачи план цілком, Spark його скорочує. Якщо в кінці потрібні дві колонки з п'ятдесяти, решту він навіть не читатиме з диска.</p>
<p>Дії, що повертають дані в Python:</p>
<ul>
<li><code>df.first()</code> перший рядок. Це <code>Row</code>: значення беруть за назвою, <code>row["city"]</code>.</li>
<li><code>df.take(5)</code> список з п'яти перших рядків.</li>
<li><code>df.collect()</code> список усіх рядків. По ньому йдуть звичайним циклом <code>for row in df.collect():</code>.</li>
<li><code>df.toPandas()</code> таблиця pandas: для графіка чи невеликого підсумку.</li>
</ul>
<figure data-visual="back"></figure>
<p><code>collect</code> і <code>toPandas</code> стягують усе на одну машину. На великій таблиці ноутбук упаде через брак пам'яті, тому спершу зменшують: фільтр, групування, <code>limit</code>, і лише тоді забирають.</p>
<p>Унікальні рядки лишає <code>df.distinct()</code>: <code>df.select("city").distinct()</code> дає перелік міст.</p>
<p>Таблиця незмінна. <code>df.filter(...)</code> без присвоєння нічого не робить: результат нікуди не збережено. Пишуть <code>df = df.filter(...)</code> або дають нове ім'я.</p>
<p>План рахується заново на кожну дію. Якщо з однієї таблиці беруть кілька підсумків, її тримають у пам'яті: <code>df.cache()</code>.</p>`,
      visuals: {
        plan: {
          kind: 'chain',
          label: 'df',
          setup: 'from pyspark.sql import functions as F\ndf = spark.createDataFrame([("Mon", 40), ("Tue", 90), ("Wed", 65), ("Thu", 20)], ["day", "visits"])',
          start: 'df',
          steps: ['.filter(F.col("visits") > 30)', '.withColumn("guests", F.col("visits") * 2)', '.select("day", "guests")', '.count()'],
        },
        back: {
          kind: 'flow',
          stack: true,
          setup: 'df = spark.createDataFrame([("Mon", 40), ("Tue", 90)], ["day", "visits"])',
          rows: [
            ['df', 'df.first()'],
            ['df', 'df.first()["visits"]'],
            ['df', 'df.collect()'],
          ],
        },
      },
      examples: [
        {
          code: `from pyspark.sql import functions as F

rows = [("Kyiv", 120), ("Lviv", 80), ("Odesa", 60)]
df = spark.createDataFrame(rows, ["city", "amount"])

big = df.filter(F.col("amount") > 70)   # лише план
print(big)
print(big.count())                      # дія: план виконано
big.show()                              # ще одна дія`,
          output: `DataFrame[city: string, amount: bigint]
2
+----+------+
|city|amount|
+----+------+
|Kyiv|   120|
|Lviv|    80|
+----+------+`,
        },
        {
          code: `from pyspark.sql import functions as F

rows = [("Kyiv", 120), ("Lviv", 80), ("Odesa", 60)]
df = spark.createDataFrame(rows, ["city", "amount"])

row = df.orderBy(F.desc("amount")).first()
print(row)
print(row["city"], row["amount"])

for row in df.orderBy("city").collect():
    print(f"{row['city']}: {row['amount']}")`,
          output: `Row(city='Kyiv', amount=120)
Kyiv 120
Kyiv: 120
Lviv: 80
Odesa: 60`,
        },
        {
          code: `rows = [("Kyiv", "tea"), ("Lviv", "tea"), ("Kyiv", "coffee"), ("Kyiv", "tea")]
df = spark.createDataFrame(rows, ["city", "product"])

df.distinct().orderBy("city", "product").show()
cities = [row["city"] for row in df.select("city").distinct().orderBy("city").collect()]
print(cities)
print(df.orderBy("city", "product").toPandas())`,
          output: `+----+-------+
|city|product|
+----+-------+
|Kyiv| coffee|
|Kyiv|    tea|
|Lviv|    tea|
+----+-------+

['Kyiv', 'Lviv']
   city product
0  Kyiv  coffee
1  Kyiv     tea
2  Kyiv     tea
3  Lviv     tea`,
        },
      ],
      exercises: [
        {
          task: 'Збережи в <code>late</code> замовлення, що їхали понад 60 хвилин, і виведи лише їхню кількість.',
          starter: `from pyspark.sql import functions as F
rows = [(1, 35), (2, 72), (3, 58), (4, 91), (5, 64)]
df = spark.createDataFrame(rows, ["order_id", "minutes"])
# твій код
`,
          solution: `from pyspark.sql import functions as F
rows = [(1, 35), (2, 72), (3, 58), (4, 91), (5, 64)]
df = spark.createDataFrame(rows, ["order_id", "minutes"])
late = df.filter(F.col("minutes") > 60)
print(late.count())`,
          expected: `3`,
          check: `late = need("late")
expect(hasattr(late, "columns") and late.columns == ["order_id", "minutes"], "late має бути таблицею з тими самими колонками, що й df")`,
          hint: 'filter лише складає план, число дає count().',
        },
        {
          task: 'Знайди найдорожчий товар і виведи рядок у форматі <code>sofa: 9400</code>. Значення візьми з таблиці.',
          starter: `from pyspark.sql import functions as F
rows = [("lamp", 340), ("sofa", 9400), ("chair", 1200)]
df = spark.createDataFrame(rows, ["item", "price"])
# твій код
`,
          solution: `from pyspark.sql import functions as F
rows = [("lamp", 340), ("sofa", 9400), ("chair", 1200)]
df = spark.createDataFrame(rows, ["item", "price"])
row = df.orderBy(F.desc("price")).first()
print(f"{row['item']}: {row['price']}")`,
          expected: `sofa: 9400`,
          hint: 'Відсортуй за спаданням, візьми first(), а з рядка значення за назвою.',
        },
        {
          task: 'Код мав лишити тільки оплачені замовлення, але друкує 4. Знайди, чого бракує, і виправ.',
          starter: `from pyspark.sql import functions as F
rows = [(1, "paid"), (2, "new"), (3, "paid"), (4, "canceled")]
df = spark.createDataFrame(rows, ["order_id", "status"])
df.filter(F.col("status") == "paid")
print(df.count())
`,
          solution: `from pyspark.sql import functions as F
rows = [(1, "paid"), (2, "new"), (3, "paid"), (4, "canceled")]
df = spark.createDataFrame(rows, ["order_id", "status"])
df = df.filter(F.col("status") == "paid")
print(df.count())`,
          expected: `2`,
          hint: 'filter повертає нову таблицю. Куди вона поділась?',
        },
        {
          task: 'Збери в список <code>names</code> унікальні назви складів за абеткою і виведи його.',
          starter: `rows = [("North", 5), ("East", 2), ("North", 8), ("West", 1), ("East", 4)]
df = spark.createDataFrame(rows, ["warehouse", "boxes"])
# твій код
`,
          solution: `rows = [("North", 5), ("East", 2), ("North", 8), ("West", 1), ("East", 4)]
df = spark.createDataFrame(rows, ["warehouse", "boxes"])
names = [row["warehouse"] for row in df.select("warehouse").distinct().orderBy("warehouse").collect()]
print(names)`,
          expected: `['East', 'North', 'West']`,
          hint: 'select однієї колонки, distinct, orderBy, collect; далі список по рядках.',
        },
        {
          task: 'Забери в pandas лише два найбільші дні: таблиця <code>top</code> має бути pandas. Виведи суму її колонки <code>visits</code>.',
          starter: `from pyspark.sql import functions as F
rows = [("Mon", 340), ("Tue", 415), ("Wed", 388), ("Thu", 290)]
df = spark.createDataFrame(rows, ["day", "visits"])
# твій код
`,
          solution: `from pyspark.sql import functions as F
rows = [("Mon", 340), ("Tue", 415), ("Wed", 388), ("Thu", 290)]
df = spark.createDataFrame(rows, ["day", "visits"])
top = df.orderBy(F.desc("visits")).limit(2).toPandas()
print(top["visits"].sum())`,
          expected: `803`,
          check: `import pandas as pd
top = need("top", pd.DataFrame)
expect(len(top) == 2, "У top має бути рівно два рядки: спершу limit(2), тоді toPandas()")`,
          hint: 'Спершу зменш таблицю (orderBy, limit), тоді toPandas().',
        },
      ],
    },
    {
      id: 'l10-4',
      title: 'Умови і порожні значення',
      what: `Порожнє значення у Spark називається <code>NULL</code>: число невідоме, а не нуль. Умова <code>when</code> дає кожному рядку своє значення: дорого чи дешево, вчасно чи із запізненням.`,
      where: `клієнт без пошти, замовлення без знижки, розмір клієнта «малий, середній, великий», статус доставки для звіту.`,
      theory: `<p>Аналог <code>if</code> для колонки: <code>F.when(умова, значення).otherwise(інше)</code>. Кількох випадків досягають ланцюжком, спрацьовує перша правдива умова:</p>
<figure data-visual="when"></figure>
<p>Без <code>otherwise</code> рядки, що не підійшли, отримають <code>NULL</code>. Рядок <code>if</code> з Python тут не допоможе: він перевіряє одне значення, а в колонці їх мільйон.</p>
<p>У даних, створених з Python, порожнє це <code>None</code>; <code>show()</code> друкує його як <code>NULL</code>. Правило одне: <strong>будь-яка дія з NULL дає NULL</strong>. <code>NULL + 5</code> це <code>NULL</code>, і навіть <code>NULL != "paid"</code> це не «так», а <code>NULL</code>. А <code>filter</code> лишає тільки рядки, де умова правдива.</p>
<figure data-visual="trap"></figure>
<p>Тому порожні перевіряють окремо: <code>F.col("status").isNull()</code> і <code>F.col("status").isNotNull()</code>.</p>
<p>Що робити з порожніми:</p>
<ul>
<li><code>df.fillna({"discount": 0, "channel": "unknown"})</code> заповнює, для кожної колонки своє значення.</li>
<li><code>df.dropna(subset=["email"])</code> прибирає рядки, де ця колонка порожня.</li>
<li><code>F.coalesce("mobile", "phone", F.lit("немає"))</code> бере перше непорожнє зліва направо.</li>
</ul>
<p>Заповнювати нулем можна лише там, де порожнє справді означає нуль. Невідома ціна не дорівнює нулю, і середнє з такими нулями буде хибним.</p>`,
      visuals: {
        when: {
          kind: 'frames',
          setup: 'from pyspark.sql import functions as F\ndf = spark.createDataFrame([("lamp", 40), ("desk", 900), ("rug", 320)], ["item", "price"])',
          from: ['df'],
          ops: [
            { code: 'df.withColumn("level", F.when(F.col("price") >= 500, "high").when(F.col("price") >= 100, "middle").otherwise("low"))', fresh: ['level'] },
            { code: 'df.withColumn("level", F.when(F.col("price") >= 500, "high"))', fresh: ['level'] },
          ],
        },
        trap: {
          kind: 'frames',
          setup: 'from pyspark.sql import functions as F\ndf = spark.createDataFrame([(1, "paid"), (2, "new"), (3, None)], ["id", "status"])',
          from: ['df'],
          ops: [
            { code: 'df.filter(F.col("status") != "paid")', mask: 'F.col("status") != "paid"' },
            { code: 'df.filter((F.col("status") != "paid") | F.col("status").isNull())', mask: '(F.col("status") != "paid") | F.col("status").isNull()' },
          ],
        },
      },
      examples: [
        {
          code: `from pyspark.sql import functions as F

rows = [(1, 15), (2, 45), (3, 130)]
df = spark.createDataFrame(rows, ["order_id", "minutes"])

df.withColumn(
    "speed",
    F.when(F.col("minutes") <= 30, "fast")
    .when(F.col("minutes") <= 60, "normal")
    .otherwise("late"),
).show()`,
          output: `+--------+-------+------+
|order_id|minutes| speed|
+--------+-------+------+
|       1|     15|  fast|
|       2|     45|normal|
|       3|    130|  late|
+--------+-------+------+`,
        },
        {
          code: `from pyspark.sql import functions as F

rows = [("Olena", 500, 50), ("Taras", 300, None), ("Iryna", None, None)]
df = spark.createDataFrame(rows, ["client", "amount", "discount"])

df.withColumn("to_pay", F.col("amount") - F.col("discount")).show()
df.fillna({"discount": 0}).withColumn("to_pay", F.col("amount") - F.col("discount")).show()
print(df.filter(F.col("amount").isNull()).count())`,
          output: `+------+------+--------+------+
|client|amount|discount|to_pay|
+------+------+--------+------+
| Olena|   500|      50|   450|
| Taras|   300|    NULL|  NULL|
| Iryna|  NULL|    NULL|  NULL|
+------+------+--------+------+

+------+------+--------+------+
|client|amount|discount|to_pay|
+------+------+--------+------+
| Olena|   500|      50|   450|
| Taras|   300|       0|   300|
| Iryna|  NULL|       0|  NULL|
+------+------+--------+------+

1`,
        },
        {
          code: `from pyspark.sql import functions as F

rows = [("Olena", None, "olena@mail.test"), ("Taras", "067-111", None), ("Iryna", None, None)]
df = spark.createDataFrame(rows, ["client", "phone", "email"])

df.select("client", F.coalesce("phone", "email", F.lit("no contact")).alias("contact")).show()
df.dropna(subset=["email"]).show()`,
          output: `+------+---------------+
|client|        contact|
+------+---------------+
| Olena|olena@mail.test|
| Taras|        067-111|
| Iryna|     no contact|
+------+---------------+

+------+-----+---------------+
|client|phone|          email|
+------+-----+---------------+
| Olena| NULL|olena@mail.test|
+------+-----+---------------+`,
        },
      ],
      exercises: [
        {
          task: 'Додай колонку <code>size</code>: <code>"big"</code>, якщо сума від 1000, інакше <code>"small"</code>. Покажи таблицю.',
          starter: `from pyspark.sql import functions as F
rows = [("A-1", 250), ("A-2", 1000), ("A-3", 4800)]
df = spark.createDataFrame(rows, ["order_id", "amount"])
# твій код
`,
          solution: `from pyspark.sql import functions as F
rows = [("A-1", 250), ("A-2", 1000), ("A-3", 4800)]
df = spark.createDataFrame(rows, ["order_id", "amount"])
df.withColumn("size", F.when(F.col("amount") >= 1000, "big").otherwise("small")).show()`,
          expected: `+--------+------+-----+
|order_id|amount| size|
+--------+------+-----+
|     A-1|   250|small|
|     A-2|  1000|  big|
|     A-3|  4800|  big|
+--------+------+-----+`,
          hint: 'F.when(умова, "big").otherwise("small") усередині withColumn. «Від 1000» включає саму тисячу.',
        },
        {
          task: 'Скільки клієнтів не залишили пошти? Виведи число.',
          starter: `from pyspark.sql import functions as F
rows = [("Olena", "o@mail.test"), ("Taras", None), ("Iryna", None), ("Maks", "m@mail.test"), ("Yulia", None)]
df = spark.createDataFrame(rows, ["client", "email"])
# твій код
`,
          solution: `from pyspark.sql import functions as F
rows = [("Olena", "o@mail.test"), ("Taras", None), ("Iryna", None), ("Maks", "m@mail.test"), ("Yulia", None)]
df = spark.createDataFrame(rows, ["client", "email"])
print(df.filter(F.col("email").isNull()).count())`,
          expected: `3`,
          hint: 'Порівняння з None не працює: потрібен isNull().',
        },
        {
          task: 'Порожня знижка тут означає нуль, порожній канал: <code>"unknown"</code>. Заповни обидві колонки й покажи таблицю.',
          starter: `from pyspark.sql import functions as F
rows = [(1, 10, "site"), (2, None, "app"), (3, 5, None), (4, None, None)]
df = spark.createDataFrame(rows, ["order_id", "discount", "channel"])
# твій код
`,
          solution: `from pyspark.sql import functions as F
rows = [(1, 10, "site"), (2, None, "app"), (3, 5, None), (4, None, None)]
df = spark.createDataFrame(rows, ["order_id", "discount", "channel"])
df.fillna({"discount": 0, "channel": "unknown"}).show()`,
          expected: `+--------+--------+-------+
|order_id|discount|channel|
+--------+--------+-------+
|       1|      10|   site|
|       2|       0|    app|
|       3|       5|unknown|
|       4|       0|unknown|
+--------+--------+-------+`,
          hint: 'fillna приймає словник: колонка і чим її заповнити.',
        },
        {
          task: 'Бухгалтерії потрібні всі <strong>неоплачені</strong> рахунки, а рахунок з невідомим статусом зник. Виправ умову, порядок за <code>invoice</code>.',
          starter: `from pyspark.sql import functions as F
rows = [(11, "paid"), (12, "sent"), (13, None), (14, "paid"), (15, "draft")]
df = spark.createDataFrame(rows, ["invoice", "status"])
df.filter(F.col("status") != "paid").orderBy("invoice").show()
`,
          solution: `from pyspark.sql import functions as F
rows = [(11, "paid"), (12, "sent"), (13, None), (14, "paid"), (15, "draft")]
df = spark.createDataFrame(rows, ["invoice", "status"])
df.filter((F.col("status") != "paid") | F.col("status").isNull()).orderBy("invoice").show()`,
          expected: `+-------+------+
|invoice|status|
+-------+------+
|     12|  sent|
|     13|  NULL|
|     15| draft|
+-------+------+`,
          hint: 'NULL != "paid" дає NULL, і filter такий рядок викидає. Додай другу умову через |.',
        },
        {
          task: 'Познач клієнтів за сумою покупок: від 10000 <code>"gold"</code>, від 3000 <code>"silver"</code>, решта <code>"basic"</code>, а де сума невідома, <code>"no data"</code>. Колонка <code>level</code>.',
          starter: `from pyspark.sql import functions as F
rows = [("Nova", 12500), ("Bila", 3000), ("Dim", 740), ("Vesna", None)]
df = spark.createDataFrame(rows, ["client", "spent"])
# твій код
`,
          solution: `from pyspark.sql import functions as F
rows = [("Nova", 12500), ("Bila", 3000), ("Dim", 740), ("Vesna", None)]
df = spark.createDataFrame(rows, ["client", "spent"])
level = (
    F.when(F.col("spent").isNull(), "no data")
    .when(F.col("spent") >= 10000, "gold")
    .when(F.col("spent") >= 3000, "silver")
    .otherwise("basic")
)
df.withColumn("level", level).show()`,
          expected: `+------+-----+-------+
|client|spent|  level|
+------+-----+-------+
|  Nova|12500|   gold|
|  Bila| 3000| silver|
|   Dim|  740|  basic|
| Vesna| NULL|no data|
+------+-----+-------+`,
          hint: 'Перевірку на порожнє став першою, далі від більшої межі до меншої.',
        },
      ],
    },
    {
      id: 'l10-5',
      title: 'Типи, дати, дублікати',
      what: `Дані з файлів приходять текстом: і ціна, і дата. Поки тип не виправлено, рахувати не можна. Заразом прибирають повтори.`,
      where: `вивантаження з каси чи облікової системи, дати на кшталт 31.12.2025, місто, записане трьома способами, замовлення, що прийшло двічі.`,
      theory: `<p>Тип міняє <code>cast</code>: <code>F.col("price").cast("double")</code>. Найчастіші назви: <code>"int"</code>, <code>"double"</code>, <code>"string"</code>, <code>"date"</code>. Для грошей беруть <code>"decimal(10,2)"</code>: рівно два знаки після коми, без похибок дробового числа. Якщо текст не схожий на число, у Fabric вийде <code>NULL</code>, а не помилка: після <code>cast</code> варто порахувати, скільки стало порожніх.</p>
<figure data-visual="types"></figure>
<p>Дату з тексту робить <code>F.to_date("day", "dd.MM.yyyy")</code>. Шаблон описує, як вона записана: <code>dd</code> день, <code>MM</code> місяць (великими, бо <code>mm</code> це хвилини), <code>yyyy</code> рік. Без шаблону <code>F.to_date("day")</code> чекає вигляду <code>2025-12-31</code>.</p>
<p>З дати беруть частини: <code>F.year("day")</code>, <code>F.month("day")</code>. Місяць для групування зручно мати текстом: <code>F.date_format("day", "yyyy-MM")</code> дає <code>2025-12</code>. Різницю в днях рахує <code>F.datediff("end", "start")</code>: спершу пізніша дата.</p>
<figure data-visual="dates"></figure>
<p>Текст чистять <code>F.trim</code> (пробіли по краях), <code>F.lower</code>, <code>F.upper</code>, <code>F.initcap</code> (перша літера велика) і <code>F.regexp_replace("price", " ", "")</code>, що міняє один шматок на інший. Функції вкладають одна в одну: <code>F.initcap(F.trim("city"))</code>.</p>
<p>Повтори прибирає <code>df.dropDuplicates(["order_id"])</code>: лишає по одному рядку на кожен номер. Без списку колонок порівнюються рядки цілком. Який саме з повторів залишиться, Spark не обіцяє. Коли це важливо, наприклад потрібен найсвіжіший, беруть віконну функцію: до неї дійдемо в уроці 10.8.</p>`,
      visuals: {
        types: {
          kind: 'frames',
          setup: 'from pyspark.sql import functions as F\ndf = spark.createDataFrame([("lamp", "340.50"), ("desk", "900"), ("rug", "немає")], ["item", "price"])',
          from: ['df'],
          ops: [
            { code: 'df.withColumn("number", F.col("price").cast("double"))', fresh: ['number'] },
            { code: 'df.withColumn("number", F.col("price").cast("int"))', fresh: ['number'] },
          ],
        },
        dates: {
          kind: 'frames',
          setup: 'from pyspark.sql import functions as F\nraw = spark.createDataFrame([("07.03.2025",), ("19.11.2025",)], ["text"])\ndf = raw.withColumn("day", F.to_date("text", "dd.MM.yyyy"))',
          from: ['raw'],
          ops: [
            { code: 'raw.withColumn("day", F.to_date("text", "dd.MM.yyyy"))', fresh: ['day'] },
            { code: 'df.withColumn("month", F.date_format("day", "yyyy-MM"))', fresh: ['month'] },
            { code: 'df.withColumn("year", F.year("day"))', fresh: ['year'] },
          ],
        },
      },
      examples: [
        {
          code: `from pyspark.sql import functions as F

rows = [("A-1", "120.50", "05.01.2025"), ("A-2", "80", "17.02.2025"), ("A-3", "?", "28.02.2025")]
raw = spark.createDataFrame(rows, ["order_id", "price", "day"])

df = (
    raw.withColumn("price", F.col("price").cast("double"))
    .withColumn("day", F.to_date("day", "dd.MM.yyyy"))
)
df.printSchema()
df.show()`,
          output: `root
 |-- order_id: string (nullable = true)
 |-- price: double (nullable = true)
 |-- day: date (nullable = true)

+--------+-----+----------+
|order_id|price|       day|
+--------+-----+----------+
|     A-1|120.5|2025-01-05|
|     A-2| 80.0|2025-02-17|
|     A-3| NULL|2025-02-28|
+--------+-----+----------+`,
        },
        {
          code: `from pyspark.sql import functions as F

rows = [("A-1", "2025-01-05", "2025-01-09"), ("A-2", "2025-02-27", "2025-03-02")]
df = spark.createDataFrame(rows, ["order_id", "ordered", "delivered"])

df.select(
    "order_id",
    F.date_format("ordered", "yyyy-MM").alias("month"),
    F.month("ordered").alias("n"),
    F.datediff("delivered", "ordered").alias("days"),
).show()`,
          output: `+--------+-------+---+----+
|order_id|  month|  n|days|
+--------+-------+---+----+
|     A-1|2025-01|  1|   4|
|     A-2|2025-02|  2|   3|
+--------+-------+---+----+`,
        },
        {
          code: `from pyspark.sql import functions as F

rows = [(1, " kyiv"), (2, "KYIV "), (2, "KYIV "), (3, "Lviv")]
df = spark.createDataFrame(rows, ["order_id", "city"])

clean = df.withColumn("city", F.initcap(F.trim("city"))).dropDuplicates(["order_id"])
clean.orderBy("order_id").show()
print(df.count(), clean.count())`,
          output: `+--------+----+
|order_id|city|
+--------+----+
|       1|Kyiv|
|       2|Kyiv|
|       3|Lviv|
+--------+----+

4 3`,
        },
      ],
      exercises: [
        {
          task: 'Ціна й кількість прийшли текстом. Переведи <code>price</code> у <code>double</code>, <code>qty</code> у <code>int</code> і додай <code>total</code>. Покажи таблицю.',
          starter: `from pyspark.sql import functions as F
rows = [("tea", "85.5", "4"), ("coffee", "210", "2")]
df = spark.createDataFrame(rows, ["product", "price", "qty"])
# твій код
`,
          solution: `from pyspark.sql import functions as F
rows = [("tea", "85.5", "4"), ("coffee", "210", "2")]
df = spark.createDataFrame(rows, ["product", "price", "qty"])
df = (
    df.withColumn("price", F.col("price").cast("double"))
    .withColumn("qty", F.col("qty").cast("int"))
    .withColumn("total", F.col("price") * F.col("qty"))
)
df.show()`,
          expected: `+-------+-----+---+-----+
|product|price|qty|total|
+-------+-----+---+-----+
|    tea| 85.5|  4|342.0|
| coffee|210.0|  2|420.0|
+-------+-----+---+-----+`,
          hint: 'withColumn з тією самою назвою замінює колонку: withColumn("price", F.col("price").cast("double")).',
        },
        {
          task: 'Переведи <code>day</code> у справжню дату (запис: день.місяць.рік) і додай колонку <code>month</code> вигляду <code>2025-04</code>. Порядок: за датою.',
          starter: `from pyspark.sql import functions as F
rows = [("21.04.2025", 300), ("02.03.2025", 150), ("09.04.2025", 90)]
df = spark.createDataFrame(rows, ["day", "amount"])
# твій код
`,
          solution: `from pyspark.sql import functions as F
rows = [("21.04.2025", 300), ("02.03.2025", 150), ("09.04.2025", 90)]
df = spark.createDataFrame(rows, ["day", "amount"])
df = df.withColumn("day", F.to_date("day", "dd.MM.yyyy")).withColumn("month", F.date_format("day", "yyyy-MM"))
df.orderBy("day").show()`,
          expected: `+----------+------+-------+
|       day|amount|  month|
+----------+------+-------+
|2025-03-02|   150|2025-03|
|2025-04-09|    90|2025-04|
|2025-04-21|   300|2025-04|
+----------+------+-------+`,
          hint: 'F.to_date(колонка, "dd.MM.yyyy"), далі F.date_format(колонка, "yyyy-MM").',
        },
        {
          task: 'Міста записані як завгодно. Приведи їх до вигляду <code>Lviv</code> і виведи, скільки різних міст є насправді.',
          starter: `from pyspark.sql import functions as F
rows = [("Lviv",), (" lviv",), ("LVIV ",), ("Odesa",), ("odesa",), ("Poltava ",)]
df = spark.createDataFrame(rows, ["city"])
# твій код
`,
          solution: `from pyspark.sql import functions as F
rows = [("Lviv",), (" lviv",), ("LVIV ",), ("Odesa",), ("odesa",), ("Poltava ",)]
df = spark.createDataFrame(rows, ["city"])
df = df.withColumn("city", F.initcap(F.trim("city")))
print(df.distinct().count())`,
          expected: `3`,
          hint: 'F.initcap(F.trim("city")), потім distinct і count.',
        },
        {
          task: 'У ціні пробіли між тисячами й кома замість крапки: <code>"1 299,50"</code>. Зроби з неї число в колонці <code>value</code> типу <code>decimal(10,2)</code> і покажи таблицю.',
          starter: `from pyspark.sql import functions as F
rows = [("sofa", "12 450,00"), ("lamp", "1 299,50"), ("mug", "95,90")]
df = spark.createDataFrame(rows, ["item", "price"])
# твій код
`,
          solution: `from pyspark.sql import functions as F
rows = [("sofa", "12 450,00"), ("lamp", "1 299,50"), ("mug", "95,90")]
df = spark.createDataFrame(rows, ["item", "price"])
text = F.regexp_replace(F.regexp_replace("price", " ", ""), ",", ".")
df.withColumn("value", text.cast("decimal(10,2)")).show()`,
          expected: `+----+---------+--------+
|item|    price|   value|
+----+---------+--------+
|sofa|12 450,00|12450.00|
|lamp| 1 299,50| 1299.50|
| mug|    95,90|   95.90|
+----+---------+--------+`,
          hint: 'Два regexp_replace один в одному: прибрати пробіл, замінити кому на крапку. Тоді cast.',
        },
        {
          task: 'Те саме замовлення могло прийти двічі. Лиши по одному рядку на <code>order_id</code> і порахуй для кожного <code>days</code>: скільки днів їхала посилка. Порядок: за номером.',
          starter: `from pyspark.sql import functions as F
rows = [
    (101, "2025-05-30", "2025-06-02"),
    (102, "2025-06-01", "2025-06-01"),
    (101, "2025-05-30", "2025-06-02"),
    (103, "2025-06-03", "2025-06-10"),
]
df = spark.createDataFrame(rows, ["order_id", "sent", "received"])
# твій код
`,
          solution: `from pyspark.sql import functions as F
rows = [
    (101, "2025-05-30", "2025-06-02"),
    (102, "2025-06-01", "2025-06-01"),
    (101, "2025-05-30", "2025-06-02"),
    (103, "2025-06-03", "2025-06-10"),
]
df = spark.createDataFrame(rows, ["order_id", "sent", "received"])
df.dropDuplicates(["order_id"]).withColumn("days", F.datediff("received", "sent")).orderBy("order_id").show()`,
          expected: `+--------+----------+----------+----+
|order_id|      sent|  received|days|
+--------+----------+----------+----+
|     101|2025-05-30|2025-06-02|   3|
|     102|2025-06-01|2025-06-01|   0|
|     103|2025-06-03|2025-06-10|   7|
+--------+----------+----------+----+`,
          hint: 'dropDuplicates(["order_id"]), тоді F.datediff(пізніша, раніша).',
        },
      ],
    },
    {
      id: 'l10-6',
      title: 'Групи й підсумки',
      what: `Згорнути мільйон рядків у десяток: виручка по містах, середній чек по каналах, кількість клієнтів по місяцях.`,
      where: `будь-який звіт керівнику. Саме цей крок найчастіше роблять у Spark: на вході мільярд чеків, на виході таблиця для Power BI.`,
      theory: `<p>Групи ті самі, що в pandas, лише літера велика: <code>df.groupBy("city")</code>. Підсумки перелічують в <code>agg</code>, кожному дають назву через <code>alias</code>: <code>df.groupBy("city").agg(F.sum("amount").alias("total"))</code>. Без <code>alias</code> колонка називатиметься <code>sum(amount)</code>.</p>
<figure data-visual="agg"></figure>
<p>Підсумки: <code>F.sum</code>, <code>F.avg</code> (середнє), <code>F.min</code>, <code>F.max</code>, <code>F.count("*")</code> (усі рядки групи), <code>F.count("email")</code> (лише непорожні), <code>F.countDistinct("client")</code> (різні значення). Порожні значення сума й середнє пропускають. Якщо потрібна тільки кількість, досить <code>df.groupBy("city").count()</code>.</p>
<p>Порядок груп після <code>groupBy</code> випадковий, тому далі майже завжди стоїть <code>orderBy</code>. Групувати можна за кількома колонками: <code>df.groupBy("city", "month")</code>.</p>
<p>Умова на сам підсумок пишеться після <code>agg</code>: <code>.filter(F.col("total") > 1000)</code>. Умова на рядки, до <code>groupBy</code>. Переставиш, вийде інше число.</p>
<p>Підсумок усієї таблиці: <code>df.agg(F.sum("amount").alias("total")).first()["total"]</code>. Це вже звичайне число Python, його можна підставити далі, наприклад щоб порахувати частку.</p>
<p>Сума з умовою: <code>F.sum(F.when(F.col("status") == "returned", F.col("amount")).otherwise(0))</code>. Так за один прохід рахують і всі продажі, і повернення.</p>
<p>Зведену таблицю робить <code>pivot</code> між <code>groupBy</code> і підсумком: <code>df.groupBy("city").pivot("month").sum("amount")</code>. Порожні клітинки заповнює <code>fillna(0)</code>.</p>
<figure data-visual="pivot"></figure>`,
      visuals: {
        agg: {
          kind: 'frames',
          paint: 'shop',
          setup: 'from pyspark.sql import functions as F\ndf = spark.createDataFrame([("A", "tea", 30), ("B", "tea", 50), ("A", "milk", 20), ("B", "milk", 10), ("A", "tea", 25)], ["shop", "product", "amount"])',
          from: ['df'],
          ops: [
            'df.groupBy("shop").agg(F.sum("amount").alias("total"), F.count("*").alias("orders"))',
            'df.groupBy("shop").agg(F.avg("amount").alias("average"))',
            'df.groupBy("shop").agg(F.countDistinct("product").alias("products"))',
          ],
        },
        pivot: {
          kind: 'frames',
          paint: 'shop',
          setup: 'from pyspark.sql import functions as F\ndf = spark.createDataFrame([("A", "Jan", 30), ("B", "Jan", 50), ("A", "Feb", 20), ("A", "Jan", 5)], ["shop", "month", "amount"])',
          from: ['df'],
          ops: ['df.groupBy("shop").pivot("month").sum("amount")', 'df.groupBy("shop").pivot("month", ["Jan", "Feb"]).sum("amount").fillna(0)'],
        },
      },
      examples: [
        {
          code: `from pyspark.sql import functions as F

rows = [
    ("Kyiv", "Olena", 120), ("Lviv", "Taras", 80), ("Kyiv", "Olena", 200),
    ("Kyiv", "Maks", 60), ("Lviv", "Iryna", 150), ("Odesa", "Yulia", 40),
]
df = spark.createDataFrame(rows, ["city", "client", "amount"])

(
    df.groupBy("city")
    .agg(
        F.sum("amount").alias("total"),
        F.round(F.avg("amount"), 1).alias("average"),
        F.count("*").alias("orders"),
        F.countDistinct("client").alias("clients"),
    )
    .orderBy(F.desc("total"))
    .show()
)`,
          output: `+-----+-----+-------+------+-------+
| city|total|average|orders|clients|
+-----+-----+-------+------+-------+
| Kyiv|  380|  126.7|     3|      2|
| Lviv|  230|  115.0|     2|      2|
|Odesa|   40|   40.0|     1|      1|
+-----+-----+-------+------+-------+`,
        },
        {
          code: `from pyspark.sql import functions as F

rows = [("Kyiv", 380), ("Lviv", 230), ("Odesa", 40), ("Dnipro", 150)]
df = spark.createDataFrame(rows, ["city", "total"])

grand = df.agg(F.sum("total").alias("all")).first()["all"]
print(grand)
df.withColumn("share", F.round(F.col("total") / grand * 100, 1)).orderBy(F.desc("share")).show()`,
          output: `800
+------+-----+-----+
|  city|total|share|
+------+-----+-----+
|  Kyiv|  380| 47.5|
|  Lviv|  230| 28.7|
|Dnipro|  150| 18.8|
| Odesa|   40|  5.0|
+------+-----+-----+`,
        },
        {
          code: `from pyspark.sql import functions as F

rows = [
    ("tea", "2025-01", 120), ("tea", "2025-02", 90), ("coffee", "2025-01", 300),
    ("tea", "2025-01", 60), ("cocoa", "2025-02", 45),
]
df = spark.createDataFrame(rows, ["product", "month", "amount"])

df.groupBy("product").pivot("month").sum("amount").fillna(0).orderBy("product").show()`,
          output: `+-------+-------+-------+
|product|2025-01|2025-02|
+-------+-------+-------+
|  cocoa|      0|     45|
| coffee|    300|      0|
|    tea|    180|     90|
+-------+-------+-------+`,
        },
      ],
      exercises: [
        {
          task: 'Порахуй виручку кожного каналу: колонка <code>total</code>, від найбільшої.',
          starter: `from pyspark.sql import functions as F
rows = [("site", 450), ("app", 700), ("shop", 320), ("site", 610), ("app", 90)]
df = spark.createDataFrame(rows, ["channel", "amount"])
# твій код
`,
          solution: `from pyspark.sql import functions as F
rows = [("site", 450), ("app", 700), ("shop", 320), ("site", 610), ("app", 90)]
df = spark.createDataFrame(rows, ["channel", "amount"])
df.groupBy("channel").agg(F.sum("amount").alias("total")).orderBy(F.desc("total")).show()`,
          expected: `+-------+-----+
|channel|total|
+-------+-----+
|   site| 1060|
|    app|  790|
|   shop|  320|
+-------+-----+`,
          hint: 'groupBy, agg з F.sum(...).alias("total"), orderBy з F.desc.',
        },
        {
          task: 'Для кожного кур\'єра: скільки доставок (<code>orders</code>) і середній час, округлений до 1 знака (<code>average</code>). Порядок: за іменем.',
          starter: `from pyspark.sql import functions as F
rows = [("Taras", 34), ("Olena", 51), ("Taras", 47), ("Olena", 29), ("Taras", 40), ("Maks", 62)]
df = spark.createDataFrame(rows, ["courier", "minutes"])
# твій код
`,
          solution: `from pyspark.sql import functions as F
rows = [("Taras", 34), ("Olena", 51), ("Taras", 47), ("Olena", 29), ("Taras", 40), ("Maks", 62)]
df = spark.createDataFrame(rows, ["courier", "minutes"])
(
    df.groupBy("courier")
    .agg(F.count("*").alias("orders"), F.round(F.avg("minutes"), 1).alias("average"))
    .orderBy("courier")
    .show()
)`,
          expected: `+-------+------+-------+
|courier|orders|average|
+-------+------+-------+
|   Maks|     1|   62.0|
|  Olena|     2|   40.0|
|  Taras|     3|   40.3|
+-------+------+-------+`,
          hint: 'В agg два підсумки через кому: F.count("*") і F.round(F.avg("minutes"), 1).',
        },
        {
          task: 'Покажи лише категорії, де продано <strong>понад 100</strong> штук разом: колонка <code>sold</code>, від найбільшої.',
          starter: `from pyspark.sql import functions as F
rows = [("toys", 60), ("books", 45), ("toys", 75), ("food", 210), ("books", 50), ("food", 15)]
df = spark.createDataFrame(rows, ["category", "qty"])
# твій код
`,
          solution: `from pyspark.sql import functions as F
rows = [("toys", 60), ("books", 45), ("toys", 75), ("food", 210), ("books", 50), ("food", 15)]
df = spark.createDataFrame(rows, ["category", "qty"])
(
    df.groupBy("category")
    .agg(F.sum("qty").alias("sold"))
    .filter(F.col("sold") > 100)
    .orderBy(F.desc("sold"))
    .show()
)`,
          expected: `+--------+----+
|category|sold|
+--------+----+
|    food| 225|
|    toys| 135|
+--------+----+`,
          hint: 'Умова стосується підсумку, тому filter стоїть після agg.',
        },
        {
          task: 'За один прохід порахуй для кожного магазину всі продажі (<code>sold</code>) і повернення (<code>returned</code>: сума рядків зі статусом <code>returned</code>). Порядок: за магазином.',
          starter: `from pyspark.sql import functions as F
rows = [
    ("North", "ok", 500), ("North", "returned", 120), ("South", "ok", 340),
    ("South", "ok", 260), ("North", "ok", 80), ("West", "returned", 75),
]
df = spark.createDataFrame(rows, ["shop", "status", "amount"])
# твій код
`,
          solution: `from pyspark.sql import functions as F
rows = [
    ("North", "ok", 500), ("North", "returned", 120), ("South", "ok", 340),
    ("South", "ok", 260), ("North", "ok", 80), ("West", "returned", 75),
]
df = spark.createDataFrame(rows, ["shop", "status", "amount"])
returned = F.when(F.col("status") == "returned", F.col("amount")).otherwise(0)
(
    df.groupBy("shop")
    .agg(F.sum("amount").alias("sold"), F.sum(returned).alias("returned"))
    .orderBy("shop")
    .show()
)`,
          expected: `+-----+----+--------+
| shop|sold|returned|
+-----+----+--------+
|North| 700|     120|
|South| 600|       0|
| West|  75|      75|
+-----+----+--------+`,
          hint: 'F.sum(F.when(умова, F.col("amount")).otherwise(0)).',
        },
        {
          task: 'Яку частку витрат забирає кожна стаття? Порахуй загальну суму числом у <code>grand</code>, а в таблиці колонку <code>share</code> у відсотках з 1 знаком. Порядок: від найбільшої частки.',
          starter: `from pyspark.sql import functions as F
rows = [("rent", 24000), ("salary", 91000), ("ads", 13500), ("taxes", 21500)]
df = spark.createDataFrame(rows, ["item", "cost"])
# твій код
`,
          solution: `from pyspark.sql import functions as F
rows = [("rent", 24000), ("salary", 91000), ("ads", 13500), ("taxes", 21500)]
df = spark.createDataFrame(rows, ["item", "cost"])
grand = df.agg(F.sum("cost").alias("all")).first()["all"]
df.withColumn("share", F.round(F.col("cost") / grand * 100, 1)).orderBy(F.desc("share")).show()`,
          expected: `+------+-----+-----+
|  item| cost|share|
+------+-----+-----+
|salary|91000| 60.7|
|  rent|24000| 16.0|
| taxes|21500| 14.3|
|   ads|13500|  9.0|
+------+-----+-----+`,
          check: `grand = need("grand", (int, float))
expect(approx(grand, 24000 + 91000 + 13500 + 21500), "grand має бути сумою всіх витрат, одним числом")`,
          hint: 'df.agg(F.sum("cost").alias("all")).first()["all"] дає число.',
        },
        {
          task: 'Побудуй зведену: рядки <code>city</code>, колонки <code>quarter</code>, у клітинках сума <code>amount</code>, порожні клітинки нулем. Порядок: за містом.',
          starter: `from pyspark.sql import functions as F
rows = [("Kyiv", "Q1", 900), ("Kyiv", "Q2", 1100), ("Lviv", "Q1", 400), ("Odesa", "Q2", 650), ("Kyiv", "Q1", 50)]
df = spark.createDataFrame(rows, ["city", "quarter", "amount"])
# твій код
`,
          solution: `from pyspark.sql import functions as F
rows = [("Kyiv", "Q1", 900), ("Kyiv", "Q2", 1100), ("Lviv", "Q1", 400), ("Odesa", "Q2", 650), ("Kyiv", "Q1", 50)]
df = spark.createDataFrame(rows, ["city", "quarter", "amount"])
df.groupBy("city").pivot("quarter").sum("amount").fillna(0).orderBy("city").show()`,
          expected: `+-----+---+----+
| city| Q1|  Q2|
+-----+---+----+
| Kyiv|950|1100|
| Lviv|400|   0|
|Odesa|  0| 650|
+-----+---+----+`,
          hint: 'groupBy("city").pivot("quarter").sum("amount"), далі fillna(0).',
        },
      ],
    },
    {
      id: 'l10-7',
      title: "З'єднання таблиць",
      what: `Дані лежать у різних таблицях: у замовленні лише номер клієнта, а місто клієнта в довіднику. З'єднання дописує одне до одного за спільною колонкою.`,
      where: `назва товару до рядка чека, менеджер до клієнта, план до факту, продажі січня і лютого в одну таблицю.`,
      theory: `<p>Команда: <code>orders.join(clients, on="client_id", how="left")</code>. <code>on</code> це спільна колонка, для кількох дають список: <code>on=["city", "month"]</code>. <code>how</code> каже, що робити з рядками без пари:</p>
<ul>
<li><code>"inner"</code> лишити тільки пари. Так буде, якщо <code>how</code> не писати.</li>
<li><code>"left"</code> лишити всі рядки лівої таблиці, бракує пари: <code>NULL</code>.</li>
<li><code>"full"</code> лишити все з обох боків.</li>
<li><code>"left_anti"</code> лишити рядки лівої, що пари <strong>не мають</strong>. Так шукають загублене.</li>
</ul>
<figure data-visual="kinds"></figure>
<p>У pandas <code>left_anti</code> немає, там це <code>merge</code> з <code>indicator=True</code> і фільтр. У Spark це один із найкорисніших способів перевірити дані: замовлення з невідомим клієнтом, товари без ціни.</p>
<p>Коли колонки називаються по-різному, пишуть умову: <code>orders.join(clients, orders["client"] == clients["id"])</code>. Тоді в результаті лишаються обидві колонки.</p>
<p>Небезпека та сама, що й скрізь: якщо в довіднику ключ повторюється, рядки замовлень розмножаться, і сума зросте. Після з'єднання порівнюй <code>count()</code> до і після.</p>
<p>Якщо довідник малий, а продажів мільярд, пишуть <code>orders.join(F.broadcast(clients), on="client_id")</code>. Spark роздасть копію довідника всім машинам, і великій таблиці не доведеться переїжджати між ними. Результат той самий, швидкість інша.</p>
<p>Дописати рядки знизу: <code>january.unionByName(february)</code>. Колонки зіставляються за назвою. Звичайний <code>union</code> зіставляє їх за порядком і мовчки кладе місто в колонку суми, якщо порядок різний.</p>
<figure data-visual="union"></figure>`,
      visuals: {
        kinds: {
          kind: 'frames',
          setup: 'orders = spark.createDataFrame([(1, 10, 300), (2, 20, 150), (3, 99, 80)], ["order_id", "client_id", "amount"])\nclients = spark.createDataFrame([(10, "Olena"), (20, "Taras"), (30, "Maks")], ["client_id", "name"])',
          from: ['orders', 'clients'],
          ops: [
            'orders.join(clients, on="client_id").orderBy("client_id")',
            'orders.join(clients, on="client_id", how="left").orderBy("client_id")',
            'orders.join(clients, on="client_id", how="full").orderBy("client_id")',
            'orders.join(clients, on="client_id", how="left_anti")',
          ],
        },
        union: {
          kind: 'frames',
          setup: 'jan = spark.createDataFrame([("lamp", 5), ("desk", 2)], ["item", "sold"])\nfeb = spark.createDataFrame([(7, "lamp")], ["sold", "item"])',
          from: ['jan', 'feb'],
          ops: ['jan.unionByName(feb)', 'jan.union(feb)'],
        },
      },
      examples: [
        {
          code: `orders = spark.createDataFrame(
    [(1, "C1", 300), (2, "C2", 150), (3, "C9", 80), (4, "C1", 40)],
    ["order_id", "client_id", "amount"],
)
clients = spark.createDataFrame([("C1", "Kyiv"), ("C2", "Lviv"), ("C3", "Odesa")], ["client_id", "city"])

orders.join(clients, on="client_id", how="left").orderBy("order_id").show()
orders.join(clients, on="client_id", how="left_anti").show()`,
          output: `+---------+--------+------+----+
|client_id|order_id|amount|city|
+---------+--------+------+----+
|       C1|       1|   300|Kyiv|
|       C2|       2|   150|Lviv|
|       C9|       3|    80|NULL|
|       C1|       4|    40|Kyiv|
+---------+--------+------+----+

+---------+--------+------+
|client_id|order_id|amount|
+---------+--------+------+
|       C9|       3|    80|
+---------+--------+------+`,
        },
        {
          code: `orders = spark.createDataFrame([(1, "tea", 3), (2, "milk", 1)], ["order_id", "product", "qty"])
prices = spark.createDataFrame([("tea", 85), ("milk", 42), ("milk", 45)], ["product", "price"])

joined = orders.join(prices, on="product")
print(orders.count(), joined.count())
joined.orderBy("order_id", "price").show()

fixed = orders.join(prices.dropDuplicates(["product"]), on="product")
print(fixed.count())`,
          output: `2 3
+-------+--------+---+-----+
|product|order_id|qty|price|
+-------+--------+---+-----+
|    tea|       1|  3|   85|
|   milk|       2|  1|   42|
|   milk|       2|  1|   45|
+-------+--------+---+-----+

2`,
        },
        {
          code: `from pyspark.sql import functions as F

sales = spark.createDataFrame([(1, 500), (2, 320)], ["shop", "amount"])
shops = spark.createDataFrame([(1, "Center"), (2, "Station")], ["id", "name"])

sales.join(F.broadcast(shops), sales["shop"] == shops["id"]).select("name", "amount").orderBy("name").show()`,
          output: `+-------+------+
|   name|amount|
+-------+------+
| Center|   500|
|Station|   320|
+-------+------+`,
        },
      ],
      exercises: [
        {
          task: 'Допиши до кожного рядка чека назву товару з довідника <code>products</code>. Покажи <code>check_id</code>, <code>name</code>, <code>qty</code>, порядок за <code>check_id</code>.',
          starter: `lines = spark.createDataFrame([(1, "P1", 2), (2, "P3", 1), (3, "P1", 5)], ["check_id", "product_id", "qty"])
products = spark.createDataFrame([("P1", "tea"), ("P2", "milk"), ("P3", "honey")], ["product_id", "name"])
# твій код
`,
          solution: `lines = spark.createDataFrame([(1, "P1", 2), (2, "P3", 1), (3, "P1", 5)], ["check_id", "product_id", "qty"])
products = spark.createDataFrame([("P1", "tea"), ("P2", "milk"), ("P3", "honey")], ["product_id", "name"])
lines.join(products, on="product_id").select("check_id", "name", "qty").orderBy("check_id").show()`,
          expected: `+--------+-----+---+
|check_id| name|qty|
+--------+-----+---+
|       1|  tea|  2|
|       2|honey|  1|
|       3|  tea|  5|
+--------+-----+---+`,
          hint: 'lines.join(products, on="product_id"), далі select і orderBy.',
        },
        {
          task: 'Знайди товари з каталогу, яких <strong>жодного разу</strong> не купили. Покажи їхні <code>sku</code> і <code>title</code>, порядок за <code>sku</code>.',
          starter: `catalog = spark.createDataFrame([("A1", "lamp"), ("A2", "vase"), ("A3", "rug"), ("A4", "clock")], ["sku", "title"])
sales = spark.createDataFrame([("A1", 3), ("A3", 1), ("A1", 2)], ["sku", "qty"])
# твій код
`,
          solution: `catalog = spark.createDataFrame([("A1", "lamp"), ("A2", "vase"), ("A3", "rug"), ("A4", "clock")], ["sku", "title"])
sales = spark.createDataFrame([("A1", 3), ("A3", 1), ("A1", 2)], ["sku", "qty"])
catalog.join(sales, on="sku", how="left_anti").orderBy("sku").show()`,
          expected: `+---+-----+
|sku|title|
+---+-----+
| A2| vase|
| A4|clock|
+---+-----+`,
          hint: 'Є вид з\'єднання саме для рядків без пари.',
        },
        {
          task: 'Збери продажі двох місяців в одну таблицю <code>both</code>. Порядок колонок у них різний. Покажи результат за порядком <code>city</code>, <code>amount</code>.',
          starter: `january = spark.createDataFrame([("Kyiv", 900), ("Lviv", 400)], ["city", "amount"])
february = spark.createDataFrame([(950, "Kyiv"), (380, "Lviv")], ["amount", "city"])
# твій код
`,
          solution: `january = spark.createDataFrame([("Kyiv", 900), ("Lviv", 400)], ["city", "amount"])
february = spark.createDataFrame([(950, "Kyiv"), (380, "Lviv")], ["amount", "city"])
both = january.unionByName(february)
both.orderBy("city", "amount").show()`,
          expected: `+----+------+
|city|amount|
+----+------+
|Kyiv|   900|
|Kyiv|   950|
|Lviv|   380|
|Lviv|   400|
+----+------+`,
          check: `both = need("both")
expect(both.columns == ["city", "amount"], "У both мають бути колонки city і amount")
expect(both.count() == 4, "У both мають бути рядки обох місяців")`,
          hint: 'union зіставляє колонки за порядком. Потрібен той, що дивиться на назви.',
        },
        {
          task: 'Порівняй план із фактом по містах: усі міста з плану, де продажів не було, факт 0. Додай <code>gap</code> (факт мінус план), порядок від найменшого <code>gap</code>.',
          starter: `from pyspark.sql import functions as F
plan = spark.createDataFrame([("Kyiv", 1000), ("Lviv", 600), ("Odesa", 500)], ["city", "plan"])
sales = spark.createDataFrame([("Kyiv", 700), ("Lviv", 250), ("Kyiv", 450), ("Lviv", 300)], ["city", "amount"])
# твій код
`,
          solution: `from pyspark.sql import functions as F
plan = spark.createDataFrame([("Kyiv", 1000), ("Lviv", 600), ("Odesa", 500)], ["city", "plan"])
sales = spark.createDataFrame([("Kyiv", 700), ("Lviv", 250), ("Kyiv", 450), ("Lviv", 300)], ["city", "amount"])
fact = sales.groupBy("city").agg(F.sum("amount").alias("fact"))
(
    plan.join(fact, on="city", how="left")
    .fillna({"fact": 0})
    .withColumn("gap", F.col("fact") - F.col("plan"))
    .orderBy("gap")
    .show()
)`,
          expected: `+-----+----+----+----+
| city|plan|fact| gap|
+-----+----+----+----+
|Odesa| 500|   0|-500|
| Lviv| 600| 550| -50|
| Kyiv|1000|1150| 150|
+-----+----+----+----+`,
          hint: 'Спершу згорни продажі до одного рядка на місто, тоді left join до плану, тоді fillna.',
        },
        {
          task: 'Після з\'єднання виручка зросла: у довіднику один клієнт записаний двічі. Виправ код так, щоб сума знову збіглася з <code>orders</code>.',
          starter: `from pyspark.sql import functions as F
orders = spark.createDataFrame([(1, "C1", 300), (2, "C2", 150), (3, "C1", 50)], ["order_id", "client_id", "amount"])
clients = spark.createDataFrame([("C1", "Kyiv"), ("C2", "Lviv"), ("C1", "Kyiv")], ["client_id", "city"])
joined = orders.join(clients, on="client_id")
joined.groupBy("city").agg(F.sum("amount").alias("total")).orderBy("city").show()
`,
          solution: `from pyspark.sql import functions as F
orders = spark.createDataFrame([(1, "C1", 300), (2, "C2", 150), (3, "C1", 50)], ["order_id", "client_id", "amount"])
clients = spark.createDataFrame([("C1", "Kyiv"), ("C2", "Lviv"), ("C1", "Kyiv")], ["client_id", "city"])
joined = orders.join(clients.dropDuplicates(["client_id"]), on="client_id")
joined.groupBy("city").agg(F.sum("amount").alias("total")).orderBy("city").show()`,
          expected: `+----+-----+
|city|total|
+----+-----+
|Kyiv|  350|
|Lviv|  150|
+----+-----+`,
          hint: 'Прибери повтори в довіднику до з\'єднання.',
        },
      ],
    },
    {
      id: 'l10-8',
      title: 'Віконні функції',
      what: `Групування згортає рядки. Вікно рахує те саме, але рядки лишає: поруч із кожним продажем стоїть його місце в місті, попередній місяць чи сума з початку року.`,
      where: `рейтинг товарів у кожній категорії, ріст до минулого місяця, виручка з початку року, останній статус замовлення.`,
      theory: `<p>Вікно описують окремо: на які групи поділити і в якому порядку стоять рядки всередині групи.</p>
<p><code>from pyspark.sql.window import Window</code><br><code>w = Window.partitionBy("city").orderBy(F.desc("amount"))</code></p>
<p>Далі функцію застосовують «над вікном»: <code>F.row_number().over(w)</code>. <code>partitionBy</code> це «в межах кожного міста», <code>orderBy</code> це порядок усередині.</p>
<figure data-visual="rank"></figure>
<p>Номери: <code>F.row_number()</code> 1, 2, 3 без повторів; <code>F.rank()</code> однаковим значенням дає однакове місце і потім пропускає (1, 1, 3); <code>F.dense_rank()</code> не пропускає (1, 1, 2).</p>
<p>Сусіди: <code>F.lag("amount")</code> значення з попереднього рядка, <code>F.lead("amount")</code> з наступного. У першого рядка групи попереднього немає, там <code>NULL</code>.</p>
<figure data-visual="lag"></figure>
<p>Звичайні підсумки теж працюють над вікном. Якщо у вікні є <code>orderBy</code>, <code>F.sum("amount").over(w)</code> дає <strong>наростаючу</strong> суму: від початку групи до поточного рядка. Якщо <code>orderBy</code> немає, в кожному рядку стоїть сума всієї групи: так рахують частку рядка в групі.</p>
<p>Найчастіший прийом у Fabric: лишити найсвіжіший запис на кожен номер. Нумерують рядки від найновішого і беруть перший:</p>
<p><code>w = Window.partitionBy("order_id").orderBy(F.desc("updated"))</code><br><code>df.withColumn("n", F.row_number().over(w)).filter(F.col("n") == 1).drop("n")</code></p>`,
      visuals: {
        rank: {
          kind: 'frames',
          paint: 'shop',
          setup: 'from pyspark.sql import functions as F\nfrom pyspark.sql.window import Window\ndf = spark.createDataFrame([("A", "tea", 30), ("A", "milk", 55), ("B", "tea", 80), ("B", "milk", 20), ("A", "jam", 55)], ["shop", "item", "sold"])\nw = Window.partitionBy("shop").orderBy(F.desc("sold"))\none = Window.partitionBy("shop").orderBy(F.desc("sold"), "item")',
          from: ['df'],
          ops: [
            { code: 'df.withColumn("n", F.row_number().over(one)).orderBy("shop", "n")', fresh: ['n'] },
            { code: 'df.withColumn("place", F.rank().over(w)).orderBy("shop", "place", "item")', fresh: ['place'] },
            { code: 'df.withColumn("place", F.dense_rank().over(w)).orderBy("shop", "place", "item")', fresh: ['place'] },
          ],
        },
        lag: {
          kind: 'frames',
          paint: 'shop',
          setup: 'from pyspark.sql import functions as F\nfrom pyspark.sql.window import Window\ndf = spark.createDataFrame([("A", 1, 30), ("A", 2, 45), ("A", 3, 40), ("B", 1, 80), ("B", 2, 95)], ["shop", "month", "sold"])\nw = Window.partitionBy("shop").orderBy("month")\nwhole = Window.partitionBy("shop")',
          from: ['df'],
          ops: [
            { code: 'df.withColumn("before", F.lag("sold").over(w)).orderBy("shop", "month")', fresh: ['before'] },
            { code: 'df.withColumn("running", F.sum("sold").over(w)).orderBy("shop", "month")', fresh: ['running'] },
            { code: 'df.withColumn("all", F.sum("sold").over(whole)).orderBy("shop", "month")', fresh: ['all'] },
          ],
        },
      },
      examples: [
        {
          code: `from pyspark.sql import functions as F
from pyspark.sql.window import Window

rows = [
    ("Kyiv", "tea", 300), ("Kyiv", "coffee", 520), ("Kyiv", "cocoa", 90),
    ("Lviv", "tea", 210), ("Lviv", "coffee", 480),
]
df = spark.createDataFrame(rows, ["city", "product", "amount"])

w = Window.partitionBy("city").orderBy(F.desc("amount"))
ranked = df.withColumn("place", F.row_number().over(w))
ranked.filter(F.col("place") <= 2).orderBy("city", "place").show()`,
          output: `+----+-------+------+-----+
|city|product|amount|place|
+----+-------+------+-----+
|Kyiv| coffee|   520|    1|
|Kyiv|    tea|   300|    2|
|Lviv| coffee|   480|    1|
|Lviv|    tea|   210|    2|
+----+-------+------+-----+`,
        },
        {
          code: `from pyspark.sql import functions as F
from pyspark.sql.window import Window

rows = [("2025-01", 400), ("2025-02", 460), ("2025-03", 414)]
df = spark.createDataFrame(rows, ["month", "amount"])

w = Window.partitionBy(F.lit(1)).orderBy("month")
(
    df.withColumn("before", F.lag("amount").over(w))
    .withColumn("growth", F.round((F.col("amount") / F.col("before") - 1) * 100, 1))
    .withColumn("total", F.sum("amount").over(w))
    .orderBy("month")
    .show()
)`,
          output: `+-------+------+------+------+-----+
|  month|amount|before|growth|total|
+-------+------+------+------+-----+
|2025-01|   400|  NULL|  NULL|  400|
|2025-02|   460|   400|  15.0|  860|
|2025-03|   414|   460| -10.0| 1274|
+-------+------+------+------+-----+`,
        },
        {
          code: `from pyspark.sql import functions as F
from pyspark.sql.window import Window

rows = [
    (1, "new", "2025-03-01"), (1, "paid", "2025-03-02"), (2, "new", "2025-03-02"),
    (1, "sent", "2025-03-05"), (2, "canceled", "2025-03-03"),
]
df = spark.createDataFrame(rows, ["order_id", "status", "updated"])

w = Window.partitionBy("order_id").orderBy(F.desc("updated"))
last = df.withColumn("n", F.row_number().over(w)).filter(F.col("n") == 1).drop("n")
last.orderBy("order_id").show()`,
          output: `+--------+--------+----------+
|order_id|  status|   updated|
+--------+--------+----------+
|       1|    sent|2025-03-05|
|       2|canceled|2025-03-03|
+--------+--------+----------+`,
        },
      ],
      exercises: [
        {
          task: 'Дай кожному працівникові місце у своєму відділі за продажами: колонка <code>place</code>, найбільші продажі мають місце 1. Порядок: відділ, місце.',
          starter: `from pyspark.sql import functions as F
from pyspark.sql.window import Window
rows = [("north", "Olena", 540), ("north", "Taras", 610), ("south", "Iryna", 380), ("south", "Maks", 720), ("north", "Yulia", 300)]
df = spark.createDataFrame(rows, ["team", "name", "sales"])
# твій код
`,
          solution: `from pyspark.sql import functions as F
from pyspark.sql.window import Window
rows = [("north", "Olena", 540), ("north", "Taras", 610), ("south", "Iryna", 380), ("south", "Maks", 720), ("north", "Yulia", 300)]
df = spark.createDataFrame(rows, ["team", "name", "sales"])
w = Window.partitionBy("team").orderBy(F.desc("sales"))
df.withColumn("place", F.row_number().over(w)).orderBy("team", "place").show()`,
          expected: `+-----+-----+-----+-----+
| team| name|sales|place|
+-----+-----+-----+-----+
|north|Taras|  610|    1|
|north|Olena|  540|    2|
|north|Yulia|  300|    3|
|south| Maks|  720|    1|
|south|Iryna|  380|    2|
+-----+-----+-----+-----+`,
          hint: 'Вікно: partitionBy("team"), orderBy(F.desc("sales")). Функція: F.row_number().over(w).',
        },
        {
          task: 'Порахуй наростаючу виручку за днями окремо для кожного магазину: колонка <code>running</code>. Порядок: магазин, день.',
          starter: `from pyspark.sql import functions as F
from pyspark.sql.window import Window
rows = [("A", 1, 100), ("B", 1, 70), ("A", 2, 130), ("B", 2, 90), ("A", 3, 80)]
df = spark.createDataFrame(rows, ["shop", "day", "amount"])
# твій код
`,
          solution: `from pyspark.sql import functions as F
from pyspark.sql.window import Window
rows = [("A", 1, 100), ("B", 1, 70), ("A", 2, 130), ("B", 2, 90), ("A", 3, 80)]
df = spark.createDataFrame(rows, ["shop", "day", "amount"])
w = Window.partitionBy("shop").orderBy("day")
df.withColumn("running", F.sum("amount").over(w)).orderBy("shop", "day").show()`,
          expected: `+----+---+------+-------+
|shop|day|amount|running|
+----+---+------+-------+
|   A|  1|   100|    100|
|   A|  2|   130|    230|
|   A|  3|    80|    310|
|   B|  1|    70|     70|
|   B|  2|    90|    160|
+----+---+------+-------+`,
          hint: 'F.sum(...).over(w), де у вікна є і partitionBy, і orderBy.',
        },
        {
          task: 'На скільки змінився залишок проти попереднього дня? Додай <code>change</code> для кожного товару (у першого дня <code>NULL</code>). Порядок: товар, день.',
          starter: `from pyspark.sql import functions as F
from pyspark.sql.window import Window
rows = [("milk", 1, 50), ("milk", 2, 38), ("milk", 3, 60), ("tea", 1, 20), ("tea", 2, 17)]
df = spark.createDataFrame(rows, ["product", "day", "stock"])
# твій код
`,
          solution: `from pyspark.sql import functions as F
from pyspark.sql.window import Window
rows = [("milk", 1, 50), ("milk", 2, 38), ("milk", 3, 60), ("tea", 1, 20), ("tea", 2, 17)]
df = spark.createDataFrame(rows, ["product", "day", "stock"])
w = Window.partitionBy("product").orderBy("day")
df.withColumn("change", F.col("stock") - F.lag("stock").over(w)).orderBy("product", "day").show()`,
          expected: `+-------+---+-----+------+
|product|day|stock|change|
+-------+---+-----+------+
|   milk|  1|   50|  NULL|
|   milk|  2|   38|   -12|
|   milk|  3|   60|    22|
|    tea|  1|   20|  NULL|
|    tea|  2|   17|    -3|
+-------+---+-----+------+`,
          hint: 'Від поточного залишку відніми F.lag("stock").over(w).',
        },
        {
          task: 'Клієнт міг змінити адресу. Лиши для кожного <code>client</code> лише найсвіжіший запис: колонки <code>client</code>, <code>city</code>, <code>updated</code>, порядок за <code>client</code>.',
          starter: `from pyspark.sql import functions as F
from pyspark.sql.window import Window
rows = [
    ("C1", "Kyiv", "2024-11-02"), ("C2", "Lviv", "2025-01-15"), ("C1", "Dnipro", "2025-02-20"),
    ("C3", "Odesa", "2024-06-30"), ("C2", "Lutsk", "2024-12-01"),
]
df = spark.createDataFrame(rows, ["client", "city", "updated"])
# твій код
`,
          solution: `from pyspark.sql import functions as F
from pyspark.sql.window import Window
rows = [
    ("C1", "Kyiv", "2024-11-02"), ("C2", "Lviv", "2025-01-15"), ("C1", "Dnipro", "2025-02-20"),
    ("C3", "Odesa", "2024-06-30"), ("C2", "Lutsk", "2024-12-01"),
]
df = spark.createDataFrame(rows, ["client", "city", "updated"])
w = Window.partitionBy("client").orderBy(F.desc("updated"))
df.withColumn("n", F.row_number().over(w)).filter(F.col("n") == 1).drop("n").orderBy("client").show()`,
          expected: `+------+------+----------+
|client|  city|   updated|
+------+------+----------+
|    C1|Dnipro|2025-02-20|
|    C2|  Lviv|2025-01-15|
|    C3| Odesa|2024-06-30|
+------+------+----------+`,
          hint: 'Пронумеруй записи клієнта від найновішого, лиши номер 1, допоміжну колонку прибери.',
        },
        {
          task: 'Яку частку продажів свого міста дає кожен магазин? Колонка <code>share</code> у відсотках, 1 знак. Порядок: місто, частка за спаданням.',
          starter: `from pyspark.sql import functions as F
from pyspark.sql.window import Window
rows = [("Kyiv", "Center", 600), ("Kyiv", "Station", 200), ("Lviv", "Market", 150), ("Lviv", "Park", 350), ("Kyiv", "River", 200)]
df = spark.createDataFrame(rows, ["city", "shop", "amount"])
# твій код
`,
          solution: `from pyspark.sql import functions as F
from pyspark.sql.window import Window
rows = [("Kyiv", "Center", 600), ("Kyiv", "Station", 200), ("Lviv", "Market", 150), ("Lviv", "Park", 350), ("Kyiv", "River", 200)]
df = spark.createDataFrame(rows, ["city", "shop", "amount"])
w = Window.partitionBy("city")
(
    df.withColumn("share", F.round(F.col("amount") / F.sum("amount").over(w) * 100, 1))
    .orderBy("city", F.desc("share"), "shop")
    .show()
)`,
          expected: `+----+-------+------+-----+
|city|   shop|amount|share|
+----+-------+------+-----+
|Kyiv| Center|   600| 60.0|
|Kyiv|  River|   200| 20.0|
|Kyiv|Station|   200| 20.0|
|Lviv|   Park|   350| 70.0|
|Lviv| Market|   150| 30.0|
+----+-------+------+-----+`,
          hint: 'Вікно без orderBy дає суму всього міста в кожному рядку. Діли amount на неї.',
        },
      ],
    },
    {
      id: 'l10-9',
      title: 'Spark SQL',
      what: `Ті самі таблиці можна питати мовою SQL. Рушій один, результат той самий: обирай, чим зручніше написати конкретний крок.`,
      where: `готовий запит зі сховища, який треба перенести в ноутбук, звіт, який читатиме колега без Python, комірка <code>%%sql</code> у Fabric.`,
      theory: `<p>SQL бачить лише таблиці з іменем. Таблиці зі змінної ім'я дає <code>df.createOrReplaceTempView("sales")</code>. Такий вигляд живе, доки працює ноутбук, і нічого не копіює: це лише назва.</p>
<p>Запит виконує <code>spark.sql("SELECT ...")</code>, результат це звичайна таблиця Spark: до неї можна дописати <code>.filter(...)</code> чи <code>.show()</code>. Довгий запит беруть у потрійні лапки.</p>
<figure data-visual="query"></figure>
<p>Частини запиту йдуть завжди в одному порядку:</p>
<ul>
<li><code>SELECT</code> які колонки й підсумки, нову назву дає <code>AS</code>;</li>
<li><code>FROM</code> з якої таблиці, <code>JOIN ... ON</code> що приєднати;</li>
<li><code>WHERE</code> умова на рядки;</li>
<li><code>GROUP BY</code> за чим групувати;</li>
<li><code>HAVING</code> умова на підсумок групи;</li>
<li><code>ORDER BY</code> порядок, <code>DESC</code> за спаданням; <code>LIMIT</code> скільки рядків.</li>
</ul>
<figure data-visual="same"></figure>
<p>Умови: дорівнює це один знак <code>=</code>, текст в одинарних лапках: <code>city = 'Kyiv'</code>. Діапазон <code>BETWEEN 10 AND 20</code>, перелік <code>IN ('Kyiv', 'Lviv')</code>, порожнє <code>IS NULL</code>. Умовне значення: <code>CASE WHEN amount > 100 THEN 'big' ELSE 'small' END</code>.</p>
<p>Значення зі змінної Python підставляють параметром: <code>spark.sql("SELECT * FROM sales WHERE city = :city", args={"city": name})</code>. Склеювати текст запиту через f-рядок небезпечно: лапка в назві зламає запит, а чужий текст може стати його частиною.</p>
<p>Коли достатньо одного виразу SQL, його ставлять просто в ланцюжок: <code>df.filter("amount > 100")</code>, <code>df.selectExpr("city", "amount * 2 AS double")</code>.</p>`,
      visuals: {
        query: {
          kind: 'frames',
          paint: 'shop',
          setup: 'sales = spark.createDataFrame([("A", 30), ("B", 80), ("A", 45), ("B", 5)], ["shop", "amount"])\nsales.createOrReplaceTempView("sales")',
          from: ['sales'],
          ops: [
            'spark.sql("SELECT shop, amount FROM sales WHERE amount > 20")',
            'spark.sql("SELECT shop, SUM(amount) AS total FROM sales GROUP BY shop ORDER BY total DESC")',
          ],
        },
        same: {
          kind: 'table',
          title: 'Та сама дія двома способами',
          code: 'spark.createDataFrame([("select(\\"city\\")", "SELECT city"), ("filter(умова)", "WHERE умова"), ("groupBy(\\"city\\")", "GROUP BY city"), ("filter після agg", "HAVING умова"), ("orderBy(\\"n\\")", "ORDER BY n"), ("limit(5)", "LIMIT 5")], ["PySpark", "SQL"])',
        },
      },
      examples: [
        {
          code: `rows = [("Kyiv", "tea", 300), ("Lviv", "tea", 120), ("Kyiv", "coffee", 450), ("Lviv", "coffee", 90), ("Odesa", "tea", 60)]
df = spark.createDataFrame(rows, ["city", "product", "amount"])
df.createOrReplaceTempView("sales")

spark.sql("""
    SELECT city, SUM(amount) AS total, COUNT(*) AS orders
    FROM sales
    WHERE amount >= 90
    GROUP BY city
    HAVING SUM(amount) > 200
    ORDER BY total DESC
""").show()`,
          output: `+----+-----+------+
|city|total|orders|
+----+-----+------+
|Kyiv|  750|     2|
|Lviv|  210|     2|
+----+-----+------+`,
        },
        {
          code: `orders = spark.createDataFrame([(1, "C1", 300), (2, "C2", 150), (3, "C9", 80)], ["order_id", "client_id", "amount"])
clients = spark.createDataFrame([("C1", "Olena"), ("C2", "Taras")], ["client_id", "name"])
orders.createOrReplaceTempView("orders")
clients.createOrReplaceTempView("clients")

spark.sql("""
    SELECT o.order_id, c.name, o.amount,
           CASE WHEN o.amount >= 200 THEN 'big' ELSE 'small' END AS size
    FROM orders AS o
    LEFT JOIN clients AS c ON o.client_id = c.client_id
    ORDER BY o.order_id
""").show()`,
          output: `+--------+-----+------+-----+
|order_id| name|amount| size|
+--------+-----+------+-----+
|       1|Olena|   300|  big|
|       2|Taras|   150|small|
|       3| NULL|    80|small|
+--------+-----+------+-----+`,
        },
        {
          code: `rows = [("Kyiv", 300), ("Lviv", 120), ("Odesa", 60)]
df = spark.createDataFrame(rows, ["city", "amount"])
df.createOrReplaceTempView("sales")

name = "Lviv"
spark.sql("SELECT * FROM sales WHERE city = :city", args={"city": name}).show()
df.filter("amount > 100").selectExpr("city", "amount * 2 AS plan").show()`,
          output: `+----+------+
|city|amount|
+----+------+
|Lviv|   120|
+----+------+

+----+----+
|city|plan|
+----+----+
|Kyiv| 600|
|Lviv| 240|
+----+----+`,
        },
      ],
      exercises: [
        {
          task: 'Дай таблиці <code>df</code> ім\'я <code>trips</code> і вибери запитом SQL поїздки, довші за 10 км: колонки <code>driver</code> і <code>km</code>, від найдовшої.',
          starter: `rows = [("Taras", 12), ("Olena", 7), ("Maks", 31), ("Iryna", 18)]
df = spark.createDataFrame(rows, ["driver", "km"])
# твій код
`,
          solution: `rows = [("Taras", 12), ("Olena", 7), ("Maks", 31), ("Iryna", 18)]
df = spark.createDataFrame(rows, ["driver", "km"])
df.createOrReplaceTempView("trips")
spark.sql("SELECT driver, km FROM trips WHERE km > 10 ORDER BY km DESC").show()`,
          expected: `+------+---+
|driver| km|
+------+---+
|  Maks| 31|
| Iryna| 18|
| Taras| 12|
+------+---+`,
          hint: 'createOrReplaceTempView("trips"), тоді spark.sql з WHERE і ORDER BY ... DESC.',
        },
        {
          task: 'Запитом SQL порахуй для кожної категорії середню ціну, округлену до 1 знака (<code>avg_price</code>), і кількість товарів (<code>items</code>). Порядок: за категорією.',
          starter: `rows = [("toys", 250.0), ("books", 180.0), ("toys", 420.0), ("books", 95.0), ("food", 60.0), ("books", 130.0)]
df = spark.createDataFrame(rows, ["category", "price"])
df.createOrReplaceTempView("goods")
# твій код
`,
          solution: `rows = [("toys", 250.0), ("books", 180.0), ("toys", 420.0), ("books", 95.0), ("food", 60.0), ("books", 130.0)]
df = spark.createDataFrame(rows, ["category", "price"])
df.createOrReplaceTempView("goods")
spark.sql("""
    SELECT category, ROUND(AVG(price), 1) AS avg_price, COUNT(*) AS items
    FROM goods
    GROUP BY category
    ORDER BY category
""").show()`,
          expected: `+--------+---------+-----+
|category|avg_price|items|
+--------+---------+-----+
|   books|    135.0|    3|
|    food|     60.0|    1|
|    toys|    335.0|    2|
+--------+---------+-----+`,
          hint: 'ROUND(AVG(price), 1) AS avg_price, COUNT(*) AS items, GROUP BY category.',
        },
        {
          task: 'Цей ланцюжок перепиши одним запитом SQL. Вивід має лишитися таким самим.',
          starter: `from pyspark.sql import functions as F
rows = [("site", 450), ("app", 700), ("shop", 320), ("site", 610), ("app", 90), ("shop", 40)]
df = spark.createDataFrame(rows, ["channel", "amount"])
df.createOrReplaceTempView("sales")

# df.groupBy("channel").agg(F.sum("amount").alias("total")).filter(F.col("total") > 500).orderBy(F.desc("total")).show()
# твій запит
`,
          solution: `from pyspark.sql import functions as F
rows = [("site", 450), ("app", 700), ("shop", 320), ("site", 610), ("app", 90), ("shop", 40)]
df = spark.createDataFrame(rows, ["channel", "amount"])
df.createOrReplaceTempView("sales")

spark.sql("""
    SELECT channel, SUM(amount) AS total
    FROM sales
    GROUP BY channel
    HAVING SUM(amount) > 500
    ORDER BY total DESC
""").show()`,
          expected: `+-------+-----+
|channel|total|
+-------+-----+
|   site| 1060|
|    app|  790|
+-------+-----+`,
          hint: 'Фільтр після agg у SQL називається HAVING.',
        },
        {
          task: 'Знайди запитом рахунки без дати оплати й познач їх: колонка <code>note</code> зі значенням <code>"overdue"</code>, якщо <code>days</code> понад 30, інакше <code>"waiting"</code>. Порядок: за <code>invoice</code>.',
          starter: `rows = [(1, "2025-02-01", 12), (2, None, 45), (3, None, 8), (4, "2025-03-10", 31), (5, None, 31)]
df = spark.createDataFrame(rows, ["invoice", "paid_on", "days"])
df.createOrReplaceTempView("invoices")
# твій код
`,
          solution: `rows = [(1, "2025-02-01", 12), (2, None, 45), (3, None, 8), (4, "2025-03-10", 31), (5, None, 31)]
df = spark.createDataFrame(rows, ["invoice", "paid_on", "days"])
df.createOrReplaceTempView("invoices")
spark.sql("""
    SELECT invoice, days, CASE WHEN days > 30 THEN 'overdue' ELSE 'waiting' END AS note
    FROM invoices
    WHERE paid_on IS NULL
    ORDER BY invoice
""").show()`,
          expected: `+-------+----+-------+
|invoice|days|   note|
+-------+----+-------+
|      2|  45|overdue|
|      3|   8|waiting|
|      5|  31|overdue|
+-------+----+-------+`,
          hint: 'WHERE paid_on IS NULL, а значення note дає CASE WHEN ... THEN ... ELSE ... END.',
        },
        {
          task: 'Функція <code>report</code> склеює запит із тексту й падає на назві з апострофом. Перепиши її з параметром <code>:name</code>.',
          starter: `rows = [("Kam'ianets", 210), ("Lviv", 480), ("Kam'ianets", 90)]
df = spark.createDataFrame(rows, ["city", "amount"])
df.createOrReplaceTempView("sales")

def report(name):
    return spark.sql(f"SELECT SUM(amount) AS total FROM sales WHERE city = '{name}'")

report("Kam'ianets").show()
`,
          solution: `rows = [("Kam'ianets", 210), ("Lviv", 480), ("Kam'ianets", 90)]
df = spark.createDataFrame(rows, ["city", "amount"])
df.createOrReplaceTempView("sales")

def report(name):
    return spark.sql("SELECT SUM(amount) AS total FROM sales WHERE city = :name", args={"name": name})

report("Kam'ianets").show()`,
          expected: `+-----+
|total|
+-----+
|  300|
+-----+`,
          hint: 'У запиті :name без лапок, а значення передай через args={"name": name}.',
        },
      ],
    },
    {
      id: 'l10-10',
      title: 'Ноутбук і Lakehouse у Fabric',
      what: `Lakehouse це сховище у Fabric із двома полицями: <strong>Files</strong> для файлів, як їх прислали, і <strong>Tables</strong> для готових таблиць, які бачить Power BI. Ноутбук перекладає дані з першої на другу.`,
      where: `щоночі облікова система кладе файл із чеками, ноутбук за розкладом чистить його й дописує в таблицю, вранці звіт Power BI уже свіжий.`,
      theory: `<p>Читання файлу: <code>spark.read.csv("Files/sales.csv", header=True, inferSchema=True)</code>. <code>header=True</code> бере назви з першого рядка, <code>inferSchema=True</code> вгадує типи. Без нього всі колонки будуть текстом. Тут, як у справжньому Lakehouse, у теці <code>Files</code> вже лежать два файли: <code>sales.csv</code> (замовлення) і <code>stock.csv</code> (склад).</p>
<p>Для постійного завантаження типи краще задати самому, щоб один дивний рядок не змінив усю колонку: <code>schema="order_id INT, city STRING, amount DOUBLE"</code> замість <code>inferSchema</code>.</p>
<p>Запис у таблицю Lakehouse: <code>df.write.mode("overwrite").saveAsTable("sales")</code>. У Fabric вона зберігається у форматі <strong>Delta</strong>: файли плюс журнал змін, завдяки якому можна побачити, якою таблиця була до останньої зміни: <code>SELECT * FROM sales VERSION AS OF 0</code>. Читають її <code>spark.read.table("sales")</code> або запитом SQL.</p>
<figure data-visual="save"></figure>
<p>Режим каже, що робити, коли таблиця вже є:</p>
<ul>
<li><code>"overwrite"</code> замінити всю: повне завантаження;</li>
<li><code>"append"</code> дописати нові рядки: щоденне завантаження;</li>
<li>без режиму буде помилка, щоб нічого не стерти випадково.</li>
</ul>
<p>Небезпека <code>append</code>: запустив двічі, і день записано двічі. Тому перед записом відкидають те, що в таблиці вже є: <code>new.join(old, on="order_id", how="left_anti")</code>.</p>
<p>Замовлення може прийти вдруге з новим статусом. Тоді потрібно «онови, якщо є, додай, якщо немає»: це команда SQL <code>MERGE INTO</code>. <code>USING</code> каже, звідки брати зміни, <code>ON</code> за чим впізнати той самий рядок, <code>WHEN MATCHED</code> що робити зі знайденим, <code>WHEN NOT MATCHED</code> з новим. Зірочка означає «всі колонки».</p>
<figure data-visual="merge"></figure>
<p>Дані зазвичай проходять три шари. <strong>Bronze</strong>: як прийшло. <strong>Silver</strong>: типи виправлено, повтори прибрано. <strong>Gold</strong>: підсумки для звіту. Зламалось щось у silver: перерахував із bronze, не чекаючи нового файлу.</p>
<figure data-visual="layers"></figure>
<p>Ще три речі з ноутбука. <code>display(df)</code> у Fabric показує таблицю з фільтрами й графіком, тут звичайною таблицею. Комірка, що починається з <code>%%sql</code>, цілком пишеться на SQL. А до невеликих файлів, приблизно до гігабайта, Microsoft радить звичайний Python-ноутбук без Spark: він стартує швидше й коштує менше.</p>`,
      visuals: {
        save: {
          kind: 'parts',
          setup: 'df = spark.createDataFrame([("Kyiv", 120)], ["city", "amount"])',
          code: 'df.write.mode("overwrite").saveAsTable("sales")',
          parts: [
            ['df', 'що записати'],
            ['write', 'перехід до запису'],
            ['mode("overwrite")', 'таблиця вже є: замінити її'],
            ['saveAsTable("sales")', 'назва таблиці в Lakehouse'],
          ],
        },
        merge: {
          kind: 'frames',
          setup: 'stock = spark.createDataFrame([("lamp", 5), ("desk", 2)], ["item", "left"])\nstock.write.mode("overwrite").saveAsTable("stock")\nupdates = spark.createDataFrame([("desk", 9), ("sofa", 1)], ["item", "left"])\nupdates.createOrReplaceTempView("updates")',
          from: ['stock', 'updates'],
          ops: [
            {
              code: 'spark.sql("MERGE INTO stock AS t USING updates AS s ON t.item = s.item WHEN MATCHED THEN UPDATE SET * WHEN NOT MATCHED THEN INSERT *")',
              show: 'spark.read.table("stock").orderBy("item")',
            },
          ],
        },
        layers: {
          kind: 'frames',
          paint: 'city',
          setup: 'from pyspark.sql import functions as F\nbronze = spark.createDataFrame([("1", " kyiv", "300"), ("2", "LVIV", "120"), ("2", "LVIV", "120"), ("3", "Kyiv ", "80")], ["id", "city", "amount"])\nsilver = bronze.dropDuplicates(["id"]).withColumn("city", F.initcap(F.trim("city"))).withColumn("amount", F.col("amount").cast("int")).orderBy("id")\ngold = silver.groupBy("city").agg(F.sum("amount").alias("total")).orderBy("city")',
          from: ['bronze'],
          ops: ['silver', 'gold'],
        },
      },
      examples: [
        {
          code: `df = spark.read.csv("Files/sales.csv", header=True, inferSchema=True)
df.printSchema()
df.write.mode("overwrite").saveAsTable("sales")
spark.sql("SELECT city, SUM(amount) AS total FROM sales GROUP BY city ORDER BY city").show()`,
          output: `root
 |-- order_id: integer (nullable = true)
 |-- city: string (nullable = true)
 |-- amount: double (nullable = true)

+----+-----+
|city|total|
+----+-----+
|Kyiv|380.5|
|Lviv|120.0|
+----+-----+`,
        },
        {
          code: `monday = spark.createDataFrame([(1, 300), (2, 120)], ["order_id", "amount"])
monday.write.mode("overwrite").saveAsTable("sales")

# у вівторок прийшло нове замовлення і знову друге
tuesday = spark.createDataFrame([(2, 120), (3, 80)], ["order_id", "amount"])
new = tuesday.join(spark.read.table("sales"), on="order_id", how="left_anti")
new.write.mode("append").saveAsTable("sales")

spark.read.table("sales").orderBy("order_id").show()`,
          output: `+--------+------+
|order_id|amount|
+--------+------+
|       1|   300|
|       2|   120|
|       3|    80|
+--------+------+`,
        },
        {
          code: `old = spark.createDataFrame([(1, "new"), (2, "paid")], ["order_id", "status"])
old.write.mode("overwrite").saveAsTable("orders")

updates = spark.createDataFrame([(1, "sent"), (3, "new")], ["order_id", "status"])
updates.createOrReplaceTempView("updates")

spark.sql("""
    MERGE INTO orders AS t
    USING updates AS s
    ON t.order_id = s.order_id
    WHEN MATCHED THEN UPDATE SET *
    WHEN NOT MATCHED THEN INSERT *
""")
spark.read.table("orders").orderBy("order_id").show()`,
          output: `+--------+------+
|order_id|status|
+--------+------+
|       1|  sent|
|       2|  paid|
|       3|   new|
+--------+------+`,
        },
      ],
      exercises: [
        {
          task: 'Прочитай файл складу <code>Files/stock.csv</code> так, щоб назви взялися з першого рядка, а типи визначились самі. Виведи схему.',
          starter: `# твій код
`,
          solution: `df = spark.read.csv("Files/stock.csv", header=True, inferSchema=True)
df.printSchema()`,
          expected: `root
 |-- sku: string (nullable = true)
 |-- qty: integer (nullable = true)
 |-- price: double (nullable = true)`,
          hint: 'Два параметри: header=True і inferSchema=True.',
        },
        {
          task: 'Збережи підсумок по містах у таблицю <code>city_totals</code> (колонки <code>city</code>, <code>total</code>), замінивши стару. Потім прочитай таблицю назад і покажи за містом.',
          starter: `from pyspark.sql import functions as F
rows = [("Kyiv", 300), ("Lviv", 120), ("Kyiv", 80), ("Odesa", 60)]
df = spark.createDataFrame(rows, ["city", "amount"])
# твій код
`,
          solution: `from pyspark.sql import functions as F
rows = [("Kyiv", 300), ("Lviv", 120), ("Kyiv", 80), ("Odesa", 60)]
df = spark.createDataFrame(rows, ["city", "amount"])
totals = df.groupBy("city").agg(F.sum("amount").alias("total"))
totals.write.mode("overwrite").saveAsTable("city_totals")
spark.read.table("city_totals").orderBy("city").show()`,
          expected: `+-----+-----+
| city|total|
+-----+-----+
| Kyiv|  380|
| Lviv|  120|
|Odesa|   60|
+-----+-----+`,
          check: `expect(spark.catalog.tableExists("city_totals"), "Таблиці city_totals ще немає: потрібен saveAsTable")`,
          hint: 'write.mode("overwrite").saveAsTable(назва), тоді spark.read.table(назва).',
        },
        {
          task: 'Допиши рядки <code>today</code> до таблиці <code>visits</code>, не стираючи старих, і виведи, скільки рядків у ній стало.',
          starter: `old = spark.createDataFrame([("Mon", 340), ("Tue", 415)], ["day", "visits"])
old.write.mode("overwrite").saveAsTable("visits")
today = spark.createDataFrame([("Wed", 388)], ["day", "visits"])
# твій код
`,
          solution: `old = spark.createDataFrame([("Mon", 340), ("Tue", 415)], ["day", "visits"])
old.write.mode("overwrite").saveAsTable("visits")
today = spark.createDataFrame([("Wed", 388)], ["day", "visits"])
today.write.mode("append").saveAsTable("visits")
print(spark.read.table("visits").count())`,
          expected: `3`,
          hint: 'Режим, що дописує: "append".',
        },
        {
          task: 'Зроби завантаження безпечним для повторного запуску: з <code>batch</code> допиши в таблицю <code>orders</code> лише ті замовлення, яких там ще немає. Покажи таблицю за <code>order_id</code>.',
          starter: `first = spark.createDataFrame([(1, 500), (2, 250), (3, 90)], ["order_id", "amount"])
first.write.mode("overwrite").saveAsTable("orders")
batch = spark.createDataFrame([(3, 90), (4, 610), (2, 250), (5, 45)], ["order_id", "amount"])
# твій код
`,
          solution: `first = spark.createDataFrame([(1, 500), (2, 250), (3, 90)], ["order_id", "amount"])
first.write.mode("overwrite").saveAsTable("orders")
batch = spark.createDataFrame([(3, 90), (4, 610), (2, 250), (5, 45)], ["order_id", "amount"])
new = batch.join(spark.read.table("orders"), on="order_id", how="left_anti")
new.write.mode("append").saveAsTable("orders")
spark.read.table("orders").orderBy("order_id").show()`,
          expected: `+--------+------+
|order_id|amount|
+--------+------+
|       1|   500|
|       2|   250|
|       3|    90|
|       4|   610|
|       5|    45|
+--------+------+`,
          hint: 'left_anti join з наявною таблицею лишає тільки нове, далі append.',
        },
        {
          task: 'Пройди шлях від bronze до gold. З <code>bronze</code> зроби <code>silver</code>: без повторів <code>id</code>, місто у вигляді <code>Kyiv</code>, <code>amount</code> цілим числом. Збережи <code>silver</code> як таблицю <code>silver_sales</code>, а в <code>gold_sales</code> збережи суму по містах (<code>total</code>). Покажи <code>gold_sales</code>, порядок за містом.',
          starter: `from pyspark.sql import functions as F
rows = [("7", "odesa ", "210"), ("8", "Kyiv", "95"), ("7", "odesa ", "210"), ("9", " KYIV", "300"), ("10", "Odesa", "40")]
bronze = spark.createDataFrame(rows, ["id", "city", "amount"])
# твій код
`,
          solution: `from pyspark.sql import functions as F
rows = [("7", "odesa ", "210"), ("8", "Kyiv", "95"), ("7", "odesa ", "210"), ("9", " KYIV", "300"), ("10", "Odesa", "40")]
bronze = spark.createDataFrame(rows, ["id", "city", "amount"])
silver = (
    bronze.dropDuplicates(["id"])
    .withColumn("city", F.initcap(F.trim("city")))
    .withColumn("amount", F.col("amount").cast("int"))
)
silver.write.mode("overwrite").saveAsTable("silver_sales")
gold = spark.read.table("silver_sales").groupBy("city").agg(F.sum("amount").alias("total"))
gold.write.mode("overwrite").saveAsTable("gold_sales")
spark.read.table("gold_sales").orderBy("city").show()`,
          expected: `+-----+-----+
| city|total|
+-----+-----+
| Kyiv|  395|
|Odesa|  250|
+-----+-----+`,
          check: `silver = need("silver")
expect(silver.count() == 4, "У silver має бути по одному рядку на id")
expect(dict(silver.dtypes).get("amount") in ("int", "bigint"), "amount у silver має бути цілим числом")
expect(spark.catalog.tableExists("silver_sales"), "Збережи silver як таблицю silver_sales")`,
          hint: 'Три кроки: чистка, запис silver, групування і запис gold. Кожен запис через saveAsTable.',
        },
        {
          task: 'Постачальник надіслав нові ціни: частина товарів уже є в таблиці <code>prices</code>, частина нова. Онови таблицю одним <code>MERGE INTO</code> з подання <code>updates</code> за колонкою <code>sku</code> і покажи її за <code>sku</code>.',
          starter: `prices = spark.createDataFrame([("A1", 340), ("A2", 95), ("A3", 1200)], ["sku", "price"])
prices.write.mode("overwrite").saveAsTable("prices")
updates = spark.createDataFrame([("A2", 110), ("A4", 60)], ["sku", "price"])
updates.createOrReplaceTempView("updates")
# твій код
`,
          solution: `prices = spark.createDataFrame([("A1", 340), ("A2", 95), ("A3", 1200)], ["sku", "price"])
prices.write.mode("overwrite").saveAsTable("prices")
updates = spark.createDataFrame([("A2", 110), ("A4", 60)], ["sku", "price"])
updates.createOrReplaceTempView("updates")
spark.sql("""
    MERGE INTO prices AS t
    USING updates AS s
    ON t.sku = s.sku
    WHEN MATCHED THEN UPDATE SET *
    WHEN NOT MATCHED THEN INSERT *
""")
spark.read.table("prices").orderBy("sku").show()`,
          expected: `+---+-----+
|sku|price|
+---+-----+
| A1|  340|
| A2|  110|
| A3| 1200|
| A4|   60|
+---+-----+`,
          hint: 'Порядок частин: MERGE INTO, USING, ON, WHEN MATCHED THEN UPDATE SET *, WHEN NOT MATCHED THEN INSERT *.',
        },
      ],
    },
  ],
};
