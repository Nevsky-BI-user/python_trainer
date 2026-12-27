export default {
  id: 'm6',
  title: 'pandas',
  lessons: [
    {
      id: 'l6-1',
      title: 'Series та DataFrame',
      intro: 'Pandas це таблиці в Python, як Excel, тільки кожну дію записано в коді. Завтра прийде новий файл із замовленнями, запустиш той самий код і отримаєш готовий звіт.',
      theory: `<p>Підключають pandas так: <code>import pandas as pd</code>.</p>
<ul>
<li><strong>Series</strong>: одна колонка. <code>pd.Series([10, 20], index=["a", "b"])</code>: числа 10 і 20 з підписами a і b. Число беруть за підписом: <code>s["a"]</code>. Усі підписи разом: <code>s.index</code>, самі числа без підписів: <code>s.values</code></li>
<li><strong>DataFrame</strong>: ціла таблиця. <code>pd.DataFrame({"city": ["Львів", "Одеса"], "sales": [10, 20]})</code>: ключі словника стають назвами колонок</li>
</ul>
<figure data-visual="frame"></figure>
<p>Найчастіше таблицю читають із файлу: <code>df = pd.read_csv("orders.csv")</code>. CSV це простий текст: у першому рядку назви колонок, далі дані через кому. Якщо між ними не кома, а щось інше, про це кажуть: <code>sep=";"</code>. У деяких задачах файлу немає, а його текст записано просто в коді. Тоді пишуть <code>pd.read_csv(io.StringIO(text))</code>: <code>io.StringIO</code> видає текст за файл.</p>
<p>Що подивитись насамперед:</p>
<ul>
<li><code>df.head(3)</code> і <code>df.tail(3)</code>: три перші й три останні рядки. Без числа покаже п'ять</li>
<li><code>df.info()</code>: які є колонки, якого вони типу і скільки в кожній заповнено</li>
<li><code>df.describe()</code>: середнє, найменше, найбільше та інші підсумки для колонок із числами</li>
<li><code>df.shape</code>: скільки рядків і колонок, <code>df.columns</code>: назви колонок, <code>df.dtypes</code>: їхні типи. Ці три пишуть без дужок</li>
<li><code>len(df)</code>: скільки рядків</li>
</ul>
<p>Колонку беруть за назвою, <code>df["sales"]</code>, і одразу рахують: <code>.sum()</code>, <code>.mean()</code>, <code>.max()</code>, <code>.min()</code>. Нову колонку додають так: ліворуч її назва, праворуч що рахувати. <code>df["tax"] = df["sales"] * 0.2</code> порахує податок у кожному рядку.</p>
<figure data-visual="columns"></figure>`,
      visuals: {
        frame: { kind: 'parts', setup: 'import pandas as pd', code: 'pd.DataFrame({"city": ["Львів", "Одеса"], "sales": [10, 20]})', parts: [['"city"', 'назва колонки'], ['["Львів", "Одеса"]', 'значення цієї колонки згори вниз'], ['"sales"', 'назва наступної колонки'], ['[10, 20]', 'її значення, стільки ж']], result: true },
        columns: {
          kind: 'frames',
          setup: 'import pandas as pd\ndf = pd.DataFrame({"city": ["Львів", "Одеса", "Київ"], "sales": [100, 250, 400]})',
          from: ['df'],
          ops: ['df.head(2)', 'df["sales"]', 'df["sales"].sum()', { code: 'df["tax"] = df["sales"] * 0.2', show: 'df', fresh: ['tax'] }],
        },
      },
      examples: [
        {
          code: `import pandas as pd

s = pd.Series([10, 20, 30, 40], index=["a", "b", "c", "d"])
print(s)
print("sum:", s.sum())
print("a value:", s["a"])`,
          output: `a    10
b    20
c    30
d    40
dtype: int64
sum: 100
a value: 10`,
        },
        {
          code: `import pandas as pd

df = pd.DataFrame({
    "name": ["Ivan", "Olena", "Petro", "Anna"],
    "city": ["Kyiv", "Lviv", "Odesa", "Lviv"],
    "salary": [50000, 65000, 48000, 72000]
})
print(df)
print()
print("Shape:", df.shape)
print("Columns:", list(df.columns))`,
          output: `    name   city  salary
0   Ivan   Kyiv   50000
1  Olena   Lviv   65000
2  Petro  Odesa   48000
3   Anna   Lviv   72000

Shape: (4, 3)
Columns: ['name', 'city', 'salary']`,
        },
        {
          code: `import pandas as pd

df = pd.DataFrame({
    "product": ["A", "B", "C"],
    "price": [100, 200, 300]
})

df["tax"] = df["price"] * 0.2
df["total"] = df["price"] + df["tax"]
print(df)`,
          output: `  product  price   tax  total
0       A    100  20.0  120.0
1       B    200  40.0  240.0
2       C    300  60.0  360.0`,
        },
        {
          code: `import io
import pandas as pd

text = """city;sales
Львів;120
Одеса;95"""
df = pd.read_csv(io.StringIO(text), sep=";")
print(df)
print(df["sales"].sum())`,
          output: `    city  sales
0  Львів    120
1  Одеса     95
215`,
        },
      ],
      exercises: [
        {
          task: 'Створи Series з <code>[5, 10, 15, 20]</code> та індексом <code>["q1","q2","q3","q4"]</code>. Виведи суму.',
          starter: `import pandas as pd
# твій код
`,
          expected: '50',
          solution: `import pandas as pd
s = pd.Series([5,10,15,20], index=["q1","q2","q3","q4"])
print(s.sum())`,
        },
        {
          task: 'Створи DataFrame з двома колонками: <code>name=["A","B","C"]</code>, <code>score=[80, 90, 75]</code>. Виведи середнє значення колонки score.',
          starter: `import pandas as pd
# твій код
`,
          expected: '81.66666666666667',
          solution: `import pandas as pd
df = pd.DataFrame({"name":["A","B","C"], "score":[80,90,75]})
print(df["score"].mean())`,
        },
        {
          task: 'Дано DataFrame нижче. Виведи кількість рядків.',
          starter: `import pandas as pd
df = pd.DataFrame({"a": [1,2,3,4,5], "b": [10,20,30,40,50]})
# твій код
`,
          expected: '5',
          solution: `import pandas as pd
df = pd.DataFrame({"a": [1,2,3,4,5], "b": [10,20,30,40,50]})
print(len(df))`,
        },
        {
          task: 'Додай у DataFrame <code>df</code> нову колонку "c" = a + b. Виведи df.',
          starter: `import pandas as pd
df = pd.DataFrame({"a": [1,2,3], "b": [10,20,30]})
# твій код
`,
          expected: `   a   b   c
0  1  10  11
1  2  20  22
2  3  30  33`,
          solution: `import pandas as pd
df = pd.DataFrame({"a": [1,2,3], "b": [10,20,30]})
df["c"] = df["a"] + df["b"]
print(df)`,
        },
        {
          task: 'З df виведи список назв колонок як Python list.',
          starter: `import pandas as pd
df = pd.DataFrame({"product": [1], "price": [100], "qty": [5]})
# твій код
`,
          expected: `['product', 'price', 'qty']`,
          solution: `import pandas as pd
df = pd.DataFrame({"product": [1], "price": [100], "qty": [5]})
print(list(df.columns))`,
        },
        {
          task: 'Виведи максимальне значення колонки "salary" у df нижче.',
          starter: `import pandas as pd
df = pd.DataFrame({"name":["A","B","C","D"], "salary":[50000, 80000, 65000, 72000]})
# твій код
`,
          expected: '80000',
          solution: `import pandas as pd
df = pd.DataFrame({"name":["A","B","C","D"], "salary":[50000, 80000, 65000, 72000]})
print(df["salary"].max())`,
        },
        {
          task: 'Прочитай <code>text</code> у таблицю <code>df</code> (роздільник кома) і виведи середню ціну.',
          starter: `import io
import pandas as pd
text = """name,price
кава,45
чай,30
сік,60"""
# твій код
`,
          expected: `45.0`,
          solution: `import io
import pandas as pd
text = """name,price
кава,45
чай,30
сік,60"""
df = pd.read_csv(io.StringIO(text))
print(df["price"].mean())`,
        },
      ],
    },
    {
      id: 'l6-2',
      title: 'Pandas: фільтрація і вибірка',
      intro: 'Фільтр лишає в таблиці тільки потрібні рядки. Наприклад, лише неоплачені рахунки або лише клієнтів зі Львова. Працює так само, як фільтр в Excel, але умову пишеш словами коду.',
      theory: `<p>Одну колонку беруть так: <code>df["city"]</code>. Кілька колонок так: <code>df[["city", "salary"]]</code>, у подвійних дужках, бо всередині список назв.</p>
<figure data-visual="columns"></figure>
<p><strong>Фільтр</strong>: <code>df["salary"] &gt; 100</code> відповідає <code>True</code> або <code>False</code> для кожного рядка. Поклади цю умову в дужки, <code>df[df["salary"] &gt; 100]</code>, і лишаться рядки з <code>True</code>.</p>
<p>Дві умови з'єднують знаками: <code>&amp;</code> і, <code>|</code> або, <code>~</code> не. Кожну беруть у свої дужки: <code>df[(df["a"] &gt; 10) &amp; (df["b"] &lt; 20)]</code>. Слова <code>and</code> та <code>or</code> тут дадуть помилку.</p>
<figure data-visual="filter"></figure>
<p>Готові умови, які часто потрібні:</p>
<ul>
<li><code>df["city"].isin(["Львів", "Київ"])</code>: місто є у списку</li>
<li><code>df["price"].between(100, 200)</code>: ціна від 100 до 200, обидва числа підходять</li>
<li><code>df["name"].str.contains("Apple")</code>: у назві є це слово</li>
<li><code>df["name"].str.startswith("A")</code>: назва починається з цієї літери</li>
<li><code>df["price"].isna()</code>: ціни немає, клітинка порожня</li>
</ul>
<figure data-visual="checks"></figure>
<p>Рядок можна взяти і за місцем: <code>df.iloc[0]</code> перший, <code>df.iloc[-1]</code> останній. Рахують від нуля, як у списку. А <code>loc</code> бере за підписом рядка: <code>df.loc["Львів"]</code>. Після коми можна назвати колонку: <code>df.loc["Львів", "чай"]</code> дасть одне число. Замість підпису годиться й умова: <code>df.loc[df["чай"] &gt; 70, "кава"]</code>. Дужки після <code>loc</code> та <code>iloc</code> квадратні.</p>
<figure data-visual="places"></figure>
<p>Команди для тексту ти вже знаєш. Щоб застосувати їх до всієї колонки, перед ними пишуть <code>.str</code>: <code>.str.lower()</code>, <code>.str.strip()</code>, <code>.str.replace(...)</code>.</p>
<p>Якщо з відібраними рядками працюватимеш далі, зроби копію: <code>kyiv = df[df["city"] == "Київ"].copy()</code>. Тоді зміни в <code>kyiv</code> не зачеплять <code>df</code>. Перейменувати колонку: <code>df.rename(columns={"salary": "pay"})</code>.</p>`,
      visuals: {
        columns: { kind: 'frames', setup: 'import pandas as pd\ndf = pd.DataFrame({"name": ["Олена", "Петро", "Ірина"], "city": ["Київ", "Львів", "Київ"], "salary": [120, 90, 150]})', from: ['df'], ops: ['df["city"]', 'df[["city", "salary"]]'] },
        filter: {
          kind: 'frames',
          setup: 'import pandas as pd\ndf = pd.DataFrame({"name": ["Олена", "Петро", "Ірина", "Тарас"], "city": ["Київ", "Львів", "Київ", "Одеса"], "salary": [120, 90, 80, 150]})',
          from: ['df'],
          ops: [{ mask: 'df["salary"] > 100' }, { mask: '(df["salary"] > 100) & (df["city"] == "Київ")' }, { mask: '(df["salary"] > 100) | (df["city"] == "Київ")' }, { mask: '~(df["city"] == "Київ")' }],
        },
        checks: {
          kind: 'frames',
          setup: 'import pandas as pd\ndf = pd.DataFrame({"name": ["Apple TV", "Чохол Apple", "Кабель", "Навушники"], "price": [200, 100, 45, None]})',
          from: ['df'],
          ops: [{ mask: 'df["name"].isin(["Кабель", "Навушники"])' }, { mask: 'df["price"].between(100, 200)' }, { mask: 'df["name"].str.contains("Apple")' }, { mask: 'df["name"].str.startswith("Apple")' }, { mask: 'df["price"].isna()' }],
        },
        places: {
          kind: 'frames',
          setup: 'import pandas as pd\ndf = pd.DataFrame({"кава": [120, 90, 150], "чай": [80, 60, 75]}, index=["Київ", "Львів", "Одеса"])',
          from: ['df'],
          ops: ['df.iloc[0]', 'df.loc["Львів"]', 'df.loc["Львів", "чай"]', 'df.loc[df["чай"] > 70, "кава"]'],
        },
      },
      examples: [
        {
          code: `import pandas as pd

df = pd.DataFrame({
    "name": ["Ivan", "Olena", "Petro", "Anna", "Maria"],
    "city": ["Kyiv", "Lviv", "Odesa", "Lviv", "Kyiv"],
    "salary": [50000, 65000, 48000, 72000, 58000]
})

high = df[df["salary"] > 55000]
print(high)`,
          output: `    name  city  salary
1  Olena  Lviv   65000
3   Anna  Lviv   72000
4  Maria  Kyiv   58000`,
        },
        {
          code: `import pandas as pd

df = pd.DataFrame({
    "name": ["Ivan", "Olena", "Petro", "Anna"],
    "city": ["Kyiv", "Lviv", "Odesa", "Lviv"],
    "salary": [50000, 65000, 48000, 72000]
})

result = df[(df["city"] == "Lviv") & (df["salary"] > 60000)]
print(result)`,
          output: `    name  city  salary
1  Olena  Lviv   65000
3   Anna  Lviv   72000`,
        },
        {
          code: `import pandas as pd

df = pd.DataFrame({
    "product": ["Apple iPhone", "Samsung TV", "Apple Watch", "Sony Headphones"],
    "price": [40000, 25000, 15000, 8000]
})

apple_products = df[df["product"].str.contains("Apple")]
print(apple_products)`,
          output: `        product  price
0  Apple iPhone  40000
2   Apple Watch  15000`,
        },
      ],
      exercises: [
        {
          task: 'Виведи рядки, де salary > 50000.',
          starter: `import pandas as pd
df = pd.DataFrame({"name":["A","B","C","D"], "salary":[45000, 60000, 50000, 72000]})
# твій код
`,
          expected: `  name  salary
1    B   60000
3    D   72000`,
          solution: `import pandas as pd
df = pd.DataFrame({"name":["A","B","C","D"], "salary":[45000, 60000, 50000, 72000]})
print(df[df["salary"] > 50000])`,
        },
        {
          task: 'З df виведи тільки колонки "name" і "salary" як новий DataFrame.',
          starter: `import pandas as pd
df = pd.DataFrame({"name":["A","B"], "city":["X","Y"], "salary":[100, 200]})
# твій код
`,
          expected: `  name  salary
0    A     100
1    B     200`,
          solution: `import pandas as pd
df = pd.DataFrame({"name":["A","B"], "city":["X","Y"], "salary":[100, 200]})
print(df[["name", "salary"]])`,
        },
        {
          task: 'Виведи рядки, де city у списку ["Kyiv","Lviv"].',
          starter: `import pandas as pd
df = pd.DataFrame({"name":["A","B","C","D"], "city":["Kyiv","Odesa","Lviv","Dnipro"]})
# твій код
`,
          expected: `  name  city
0    A  Kyiv
2    C  Lviv`,
          solution: `import pandas as pd
df = pd.DataFrame({"name":["A","B","C","D"], "city":["Kyiv","Odesa","Lviv","Dnipro"]})
print(df[df["city"].isin(["Kyiv","Lviv"])])`,
        },
        {
          task: 'Виведи рядки, де price між 100 і 300 включно.',
          starter: `import pandas as pd
df = pd.DataFrame({"product":["A","B","C","D","E"], "price":[50, 150, 250, 350, 200]})
# твій код
`,
          expected: `  product  price
1       B    150
2       C    250
4       E    200`,
          solution: `import pandas as pd
df = pd.DataFrame({"product":["A","B","C","D","E"], "price":[50, 150, 250, 350, 200]})
print(df[df["price"].between(100, 300)])`,
        },
        {
          task: 'Виведи рядки, де name починається з літери "A". (Підказка: <code>.str.startswith("A")</code>)',
          starter: `import pandas as pd
df = pd.DataFrame({"name":["Anna","Boris","Alex","Maria","Andriy"]})
# твій код
`,
          expected: `     name
0    Anna
2    Alex
4  Andriy`,
          solution: `import pandas as pd
df = pd.DataFrame({"name":["Anna","Boris","Alex","Maria","Andriy"]})
print(df[df["name"].str.startswith("A")])`,
        },
        {
          task: 'Скільки рядків мають salary >= 50000? Виведи число.',
          starter: `import pandas as pd
df = pd.DataFrame({"name":["A","B","C","D","E"], "salary":[45000, 60000, 50000, 72000, 40000]})
# твій код
`,
          expected: '3',
          solution: `import pandas as pd
df = pd.DataFrame({"name":["A","B","C","D","E"], "salary":[45000, 60000, 50000, 72000, 40000]})
print(len(df[df["salary"] >= 50000]))`,
        },
        {
          task: 'У таблиці виручка по днях, день за днем. Виведи виручку останнього дня: візьми колонку <code>revenue</code>, а з неї останнє число за місцем.',
          starter: `import pandas as pd
df = pd.DataFrame({"day": ["пн", "вт", "ср", "чт"], "revenue": [4200, 3900, 5100, 4700]})
# твій код
`,
          expected: '4700',
          solution: `import pandas as pd
df = pd.DataFrame({"day": ["пн", "вт", "ср", "чт"], "revenue": [4200, 3900, 5100, 4700]})
print(df["revenue"].iloc[-1])`,
          hint: 'Колонку беруть за назвою, а останнє число через iloc з номером -1.',
        },
        {
          task: 'Підписи рядків тут назви міст. Виведи залишок кави (<code>coffee</code>) у Львові одним записом через <code>loc</code>.',
          starter: `import pandas as pd
stock = pd.DataFrame({"coffee": [35, 12, 48], "tea": [20, 31, 9]}, index=["Київ", "Львів", "Одеса"])
# твій код
`,
          expected: '12',
          solution: `import pandas as pd
stock = pd.DataFrame({"coffee": [35, 12, 48], "tea": [20, 31, 9]}, index=["Київ", "Львів", "Одеса"])
print(stock.loc["Львів", "coffee"])`,
          hint: 'У квадратних дужках після loc спершу підпис рядка, після коми назва колонки.',
        },
      ],
    },
    {
      id: 'l6-3',
      title: 'GroupBy та агрегації',
      intro: 'Групування відповідає на питання зі словами «по кожному»: скільки продав кожен магазин, який середній чек у кожному місті. Рядки розкладаються на купки, і для кожної рахується свій підсумок.',
      theory: `<p><code>df.groupby("city")</code> складає в одну купку рядки з однаковим містом. Далі кажуть, яку колонку рахувати і як: <code>df.groupby("city")["salary"].mean()</code> дає середню зарплату в кожному місті.</p>
<p>Що можна порахувати в кожній купці (такі підсумки ще називають агрегаціями):</p>
<ul>
<li><code>.sum()</code>: сума, <code>.mean()</code>: середнє, <code>.min()</code> і <code>.max()</code>: найменше і найбільше</li>
<li><code>.count()</code>: скільки заповнених клітинок, порожні не рахує</li>
<li><code>.size()</code>: скільки всього рядків, разом із порожніми. Колонку вибирати не треба: <code>df.groupby("city").size()</code></li>
<li><code>.std()</code>: стандартне відхилення, наскільки числа далекі від середнього</li>
<li><code>.agg(["sum", "mean", "count"])</code>: кілька підсумків одразу, кожен в окремій колонці</li>
</ul>
<figure data-visual="groups"></figure>
<p>Можна ділити одразу за двома ознаками, тоді їх пишуть списком: <code>df.groupby(["year", "region"])["sales"].sum()</code>. Вийде окреме число на кожну пару «рік і регіон».</p>
<figure data-visual="twokeys"></figure>`,
      visuals: {
        groups: {
          kind: 'frames',
          paint: 'city',
          setup: 'import pandas as pd\ndf = pd.DataFrame({"city": ["Київ", "Львів", "Київ", "Одеса", "Львів"], "salary": [100, 80, 140, 90, 60]})',
          from: ['df'],
          ops: ['df.groupby("city")["salary"].sum()', 'df.groupby("city")["salary"].mean()', 'df.groupby("city").size()', 'df.groupby("city")["salary"].agg(["min", "max", "count"])'],
        },
        twokeys: {
          kind: 'frames',
          paint: ['year', 'region'],
          setup: 'import pandas as pd\ndf = pd.DataFrame({"year": [2023, 2023, 2024, 2024, 2024], "region": ["Захід", "Схід", "Захід", "Схід", "Захід"], "sales": [10, 20, 30, 40, 50]})',
          from: ['df'],
          ops: ['df.groupby(["year", "region"])["sales"].sum()'],
        },
      },
      examples: [
        {
          code: `import pandas as pd

df = pd.DataFrame({
    "city": ["Kyiv","Lviv","Kyiv","Odesa","Lviv","Kyiv"],
    "salary": [50000, 65000, 70000, 48000, 72000, 58000]
})

print(df.groupby("city")["salary"].mean())`,
          output: `city
Kyiv     59333.333333
Lviv     68500.000000
Odesa    48000.000000
Name: salary, dtype: float64`,
        },
        {
          code: `import pandas as pd

df = pd.DataFrame({
    "product": ["A","B","A","B","A","C"],
    "region": ["N","N","S","S","N","S"],
    "sales": [100, 200, 150, 250, 120, 80]
})

result = df.groupby("product")["sales"].agg(["sum","mean","count"])
print(result)`,
          output: `         sum        mean  count
product                        
A        370  123.333333      3
B        450  225.000000      2
C         80   80.000000      1`,
        },
        {
          code: `import pandas as pd

df = pd.DataFrame({
    "year": [2024,2024,2025,2025,2026,2026],
    "region": ["N","S","N","S","N","S"],
    "sales": [100, 150, 120, 180, 140, 200]
})

result = df.groupby(["year","region"])["sales"].sum()
print(result)`,
          output: `year  region
2024  N         100
      S         150
2025  N         120
      S         180
2026  N         140
      S         200
Name: sales, dtype: int64`,
        },
      ],
      exercises: [
        {
          task: 'Згрупуй df за "category" і виведи суму "amount" по кожній.',
          starter: `import pandas as pd
df = pd.DataFrame({"category":["A","B","A","B","A"], "amount":[10, 20, 15, 25, 30]})
# твій код
`,
          expected: `category
A    55
B    45
Name: amount, dtype: int64`,
          solution: `import pandas as pd
df = pd.DataFrame({"category":["A","B","A","B","A"], "amount":[10, 20, 15, 25, 30]})
print(df.groupby("category")["amount"].sum())`,
        },
        {
          task: 'Знайди середнє "salary" по "dept".',
          starter: `import pandas as pd
df = pd.DataFrame({"dept":["IT","HR","IT","HR","IT"], "salary":[80000, 50000, 90000, 55000, 85000]})
# твій код
`,
          expected: `dept
HR    52500.0
IT    85000.0
Name: salary, dtype: float64`,
          solution: `import pandas as pd
df = pd.DataFrame({"dept":["IT","HR","IT","HR","IT"], "salary":[80000, 50000, 90000, 55000, 85000]})
print(df.groupby("dept")["salary"].mean())`,
        },
        {
          task: 'Підрахуй кількість рядків у кожній "category" (через groupby + size).',
          starter: `import pandas as pd
df = pd.DataFrame({"category":["A","B","A","B","C","A","B","C"]})
# твій код
`,
          expected: `category
A    3
B    3
C    2
dtype: int64`,
          solution: `import pandas as pd
df = pd.DataFrame({"category":["A","B","A","B","C","A","B","C"]})
print(df.groupby("category").size())`,
        },
        {
          task: 'Знайди максимальну "sales" по кожному "region".',
          starter: `import pandas as pd
df = pd.DataFrame({"region":["N","S","N","S","N"], "sales":[100, 200, 150, 250, 120]})
# твій код
`,
          expected: `region
N    150
S    250
Name: sales, dtype: int64`,
          solution: `import pandas as pd
df = pd.DataFrame({"region":["N","S","N","S","N"], "sales":[100, 200, 150, 250, 120]})
print(df.groupby("region")["sales"].max())`,
        },
        {
          task: 'Згрупуй df за "type" і знайди ОДНОЧАСНО суму і середнє "value".',
          starter: `import pandas as pd
df = pd.DataFrame({"type":["X","Y","X","Y","X"], "value":[10, 20, 30, 40, 50]})
# твій код
`,
          expected: `      sum  mean
type           
X      90  30.0
Y      60  30.0`,
          solution: `import pandas as pd
df = pd.DataFrame({"type":["X","Y","X","Y","X"], "value":[10, 20, 30, 40, 50]})
print(df.groupby("type")["value"].agg(["sum","mean"]))`,
        },
      ],
    },
    {
      id: 'l6-4',
      title: 'Сортування, merge, очищення',
      intro: `Потрібні дані рідко лежать в одній таблиці. Замовлення в одному файлі, імена клієнтів в іншому. Тут навчишся з'єднувати таблиці за спільною колонкою (в Excel це VLOOKUP), сортувати, прибирати порожнє і повтори.`,
      theory: `<p><strong>Сортування</strong>: <code>df.sort_values("salary")</code> від меншого до більшого, <code>df.sort_values("salary", ascending=False)</code> від більшого до меншого. Спершу за однією колонкою, потім за іншою: <code>df.sort_values(["a", "b"], ascending=[True, False])</code>.</p>
<figure data-visual="sort"></figure>
<p><strong>З'єднати дві таблиці</strong>: <code>pd.merge(df1, df2, on="id")</code> ставить поруч рядки з однаковим <code>id</code>. Буває, що пари немає: клієнт є, а замовлень у нього нема. Що робити з такими рядками, каже <code>how</code>:</p>
<ul>
<li><code>how="inner"</code>: викинути їх, лишити тільки пари. Так буде, якщо <code>how</code> не писати</li>
<li><code>how="left"</code>: лишити всі рядки першої таблиці, <code>how="right"</code>: усі рядки другої</li>
<li><code>how="outer"</code>: лишити все з обох. Де пари нема, клітинка порожня</li>
</ul>
<figure data-visual="merge"></figure>
<p><strong>Поставити одну під одною</strong>: якщо колонки однакові, наприклад продажі за січень і за лютий, пишуть <code>pd.concat([jan, feb], ignore_index=True)</code>. З <code>ignore_index=True</code> рядки нумеруються заново.</p>
<figure data-visual="concat"></figure>
<p><strong>Порожні клітинки</strong> (<code>NaN</code>, у коді <code>np.nan</code>): <code>.isna()</code> показує, де вони, <code>.dropna()</code> викидає рядки з ними, <code>.fillna(0)</code> ставить туди нуль чи інше значення.</p>
<figure data-visual="gaps"></figure>
<p><strong>Повтори</strong>: <code>.unique()</code> показує різні значення по одному разу, <code>.nunique()</code> каже, скільки їх, <code>df.drop_duplicates()</code> прибирає однакові рядки.</p>
<p>Кожна з цих команд дає нову таблицю, а стара не міняється. Тому результат записують назад: <code>df = df.dropna()</code>.</p>`,
      visuals: {
        sort: {
          kind: 'frames',
          paint: 'index',
          setup: 'import pandas as pd\ndf = pd.DataFrame({"name": ["Олена", "Петро", "Ірина", "Тарас"], "salary": [120, 90, 150, 100]})',
          from: ['df'],
          ops: ['df.sort_values("salary")', 'df.sort_values("salary", ascending=False)'],
        },
        merge: {
          kind: 'frames',
          paint: 'id',
          setup: 'import pandas as pd\ndf1 = pd.DataFrame({"id": [1, 2, 3], "name": ["Олена", "Петро", "Ірина"]})\ndf2 = pd.DataFrame({"id": [2, 3, 4], "city": ["Львів", "Київ", "Одеса"]})',
          from: ['df1', 'df2'],
          ops: ['pd.merge(df1, df2, on="id")', 'pd.merge(df1, df2, on="id", how="left")', 'pd.merge(df1, df2, on="id", how="right")', 'pd.merge(df1, df2, on="id", how="outer")'],
        },
        concat: {
          kind: 'frames',
          setup: 'import pandas as pd\njan = pd.DataFrame({"city": ["Київ", "Львів"], "amount": [100, 80]})\nfeb = pd.DataFrame({"city": ["Київ", "Львів"], "amount": [120, 90]})',
          from: ['jan', 'feb'],
          ops: ['pd.concat([jan, feb], ignore_index=True)', 'pd.concat([jan, feb])'],
        },
        gaps: {
          kind: 'rows',
          setup: 'import numpy as np\nimport pandas as pd\ns = pd.Series([10, np.nan, 30, np.nan, 50])',
          rows: [['s', 's'], ['s.isna()', 's.isna()'], ['s.dropna()', '[GAP if v != v else v for v in s]'], ['s.fillna(0)', 's.fillna(0)']],
        },
      },
      examples: [
        {
          code: `import pandas as pd

df = pd.DataFrame({
    "name": ["Ivan","Olena","Petro","Anna"],
    "salary": [50000, 65000, 48000, 72000]
})

print(df.sort_values("salary", ascending=False))`,
          output: `    name  salary
3   Anna   72000
1  Olena   65000
0   Ivan   50000
2  Petro   48000`,
        },
        {
          code: `import pandas as pd

employees = pd.DataFrame({
    "id": [1, 2, 3, 4],
    "name": ["Ivan","Olena","Petro","Anna"],
    "dept_id": [10, 20, 10, 30]
})
depts = pd.DataFrame({
    "dept_id": [10, 20, 30],
    "dept_name": ["IT", "HR", "Sales"]
})

result = pd.merge(employees, depts, on="dept_id")
print(result)`,
          output: `   id   name  dept_id dept_name
0   1   Ivan       10        IT
1   2  Olena       20        HR
2   3  Petro       10        IT
3   4   Anna       30     Sales`,
        },
        {
          code: `import pandas as pd
import numpy as np

df = pd.DataFrame({
    "name": ["A","B","C","D"],
    "price": [100, np.nan, 200, np.nan],
    "qty": [10, 5, np.nan, 8]
})

print(df.fillna(0))`,
          output: `  name  price   qty
0    A  100.0  10.0
1    B    0.0   5.0
2    C  200.0   0.0
3    D    0.0   8.0`,
        },
      ],
      exercises: [
        {
          task: 'Відсортуй df за "price" за спаданням.',
          starter: `import pandas as pd
df = pd.DataFrame({"product":["A","B","C","D"], "price":[120, 80, 250, 150]})
# твій код
`,
          expected: `  product  price
2       C    250
3       D    150
0       A    120
1       B     80`,
          solution: `import pandas as pd
df = pd.DataFrame({"product":["A","B","C","D"], "price":[120, 80, 250, 150]})
print(df.sort_values("price", ascending=False))`,
        },
        {
          task: `Об'єднай df1 і df2 за колонкою "id".`,
          starter: `import pandas as pd
df1 = pd.DataFrame({"id":[1,2,3], "name":["A","B","C"]})
df2 = pd.DataFrame({"id":[1,2,3], "score":[90, 85, 78]})
# твій код
`,
          expected: `   id name  score
0   1    A     90
1   2    B     85
2   3    C     78`,
          solution: `import pandas as pd
df1 = pd.DataFrame({"id":[1,2,3], "name":["A","B","C"]})
df2 = pd.DataFrame({"id":[1,2,3], "score":[90, 85, 78]})
print(pd.merge(df1, df2, on="id"))`,
        },
        {
          task: 'У df заповни всі NaN нулями і виведи DataFrame.',
          starter: `import pandas as pd
import numpy as np
df = pd.DataFrame({"a":[1, np.nan, 3], "b":[np.nan, 5, 6]})
# твій код
`,
          expected: `     a    b
0  1.0  0.0
1  0.0  5.0
2  3.0  6.0`,
          solution: `import pandas as pd
import numpy as np
df = pd.DataFrame({"a":[1, np.nan, 3], "b":[np.nan, 5, 6]})
print(df.fillna(0))`,
        },
        {
          task: 'Знайди кількість унікальних значень у колонці "city".',
          starter: `import pandas as pd
df = pd.DataFrame({"city":["Kyiv","Lviv","Kyiv","Odesa","Lviv","Kyiv"]})
# твій код
`,
          expected: '3',
          solution: `import pandas as pd
df = pd.DataFrame({"city":["Kyiv","Lviv","Kyiv","Odesa","Lviv","Kyiv"]})
print(df["city"].nunique())`,
        },
        {
          task: 'Видали дублікати з df за колонкою "email" (залишити перший).',
          starter: `import pandas as pd
df = pd.DataFrame({"email":["a@x","b@x","a@x","c@x"], "n":[1,2,3,4]})
# твій код
`,
          expected: `  email  n
0   a@x  1
1   b@x  2
3   c@x  4`,
          solution: `import pandas as pd
df = pd.DataFrame({"email":["a@x","b@x","a@x","c@x"], "n":[1,2,3,4]})
print(df.drop_duplicates("email"))`,
        },
        {
          task: 'Знайди суму без NaN у колонці "value".',
          starter: `import pandas as pd
import numpy as np
df = pd.DataFrame({"value":[10, np.nan, 20, 30, np.nan, 5]})
# твій код
`,
          expected: '65.0',
          solution: `import pandas as pd
import numpy as np
df = pd.DataFrame({"value":[10, np.nan, 20, 30, np.nan, 5]})
print(df["value"].sum())`,
        },
      ],
    },
  ],
};
