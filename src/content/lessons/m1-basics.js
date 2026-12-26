export default {
  id: 'm1',
  title: 'Основи',
  lessons: [
    {
      id: 'l1-1',
      title: 'Змінні та типи даних',
      theory: `<p>Змінна це ім'я, що посилається на значення: <code>price = 19.99</code>. Тип Python визначає сам:</p>
<ul>
<li><code>int</code>: ціле число, <code>42</code></li>
<li><code>float</code>: дробове число, <code>19.99</code></li>
<li><code>str</code>: рядок, текст у лапках, <code>"Іван"</code></li>
<li><code>bool</code>: <code>True</code> або <code>False</code></li>
<li><code>None</code>: значення немає</li>
</ul>
<figure data-visual="vars"></figure>
<p>Функція викликається за іменем, аргументи пишуть у дужках через кому:</p>
<ul>
<li><code>print(a, b)</code>: виводить значення на екран, кілька значень розділяє пробілом</li>
<li><code>type(x)</code>: показує тип значення</li>
<li><code>int(x)</code>: робить ціле число, дробову частину відкидає. <code>int("42")</code> дає <code>42</code>, <code>int(3.99)</code> дає <code>3</code></li>
<li><code>float(x)</code>: робить дробове число. <code>float("3.14")</code> дає <code>3.14</code></li>
<li><code>str(x)</code>: робить рядок. <code>str(42)</code> дає <code>"42"</code></li>
<li><code>bool(x)</code>: <code>False</code> для нуля, порожнього рядка, порожнього списку і <code>None</code>, для решти <code>True</code></li>
</ul>
<figure data-visual="convert"></figure>
<p><strong>f-рядок</strong>: літера <code>f</code> перед лапками, і замість <code>{name}</code> підставляється значення змінної: <code>f"{name}: {sales} грн"</code>. Після двокрапки задають формат: <code>f"{3.14159:.2f}"</code> дає <code>"3.14"</code>, тобто два знаки після крапки.</p>
<figure data-visual="fstring"></figure>
<p>Кілька змінних можна задати одним рядком: <code>x, y = 1, 2</code>. Так само міняють значення місцями: <code>a, b = b, a</code>.</p>
<p>Імена змінних: латиниця, цифри, підкреслення, не з цифри. Прийнято писати <code>snake_case</code>. Усе після <code>#</code> у рядку Python пропускає, це коментар.</p>`,
      visuals: {
        vars: { kind: 'trace', code: `price = 19.99
qty = 3
price = 24.5
total = price * qty` },
        convert: { kind: 'flow', rows: [['"42"', 'int("42")'], ['3.99', 'int(3.99)'], ['"3.14"', 'float("3.14")'], ['42', 'str(42)'], ['""', 'bool("")'], ['"0"', 'bool("0")']] },
        fstring: {
          kind: 'parts',
          setup: 'name, sales = "Іван", 1250.5',
          code: 'f"{name}: {sales:.2f} грн"',
          parts: [['f', 'вмикає підстановку'], ['{name}', 'значення змінної name'], ['sales', 'яку змінну підставити'], [':', 'далі йде формат'], ['.2f', 'два знаки після крапки'], [' грн', 'звичайний текст']],
          result: true,
        },
      },
      examples: [
        {
          code: `# Базові типи
age = 30           # int
price = 19.99      # float
name = "Іван"      # str
active = True      # bool

print(type(age), type(price), type(name), type(active))`,
          output: `<class 'int'> <class 'float'> <class 'str'> <class 'bool'>`,
        },
        {
          code: `# Конвертація типів
x = "42"
n = int(x)
print(n + 8)

# float -> int відкидає дробову частину
print(int(3.99))

# Будь-яке непорожнє значення -> True
print(bool(""), bool("text"), bool(0), bool(1))`,
          output: `50
3
False True False True`,
        },
        {
          code: `# Кілька присвоєнь одночасно
x, y, z = 1, 2, 3
print(x + y + z)

# Обмін значеннями без temp-змінної
a, b = 10, 20
a, b = b, a
print(a, b)`,
          output: `6
20 10`,
        },
        {
          code: `# f-strings - найзручніший спосіб форматування
name = "Олена"
sales = 12500
print(f"{name} продала на суму {sales} грн")

# Округлення в f-string
pi = 3.14159265
print(f"π ≈ {pi:.2f}")`,
          output: `Олена продала на суму 12500 грн
π ≈ 3.14`,
        },
      ],
      exercises: [
        {
          task: 'Створи змінну <code>revenue</code> зі значенням <code>150000</code> і виведи її тип.',
          starter: `revenue = 
# виведи тип
`,
          expected: `<class 'int'>`,
          solution: `revenue = 150000
print(type(revenue))`,
        },
        {
          task: 'Конвертуй рядок <code>"3.14"</code> у число типу float, помнож на 2 і виведи результат.',
          starter: `x = "3.14"
# твій код
`,
          expected: '6.28',
          solution: `x = "3.14"
print(float(x) * 2)`,
        },
        {
          task: 'Створи дві змінні <code>a = 5</code> і <code>b = 7</code>. Обміняй їх значеннями і виведи через пробіл.',
          starter: `a = 5
b = 7
# обміняй і виведи
`,
          expected: '7 5',
          solution: `a = 5
b = 7
a, b = b, a
print(a, b)`,
        },
        {
          task: 'Зміннi <code>price = 1299.5</code> і <code>qty = 3</code>. Виведи фразу: <code>Сума: 3898.50 грн</code> (з двома знаками після коми).',
          starter: `price = 1299.5
qty = 3
# твій код
`,
          expected: 'Сума: 3898.50 грн',
          solution: `price = 1299.5
qty = 3
print(f"Сума: {price*qty:.2f} грн")`,
        },
        {
          task: 'Дано <code>x = "100"</code>. Конвертуй у int, додай 50 і виведи результат.',
          starter: `x = "100"
# твій код
`,
          expected: '150',
          solution: `x = "100"
print(int(x) + 50)`,
        },
        {
          task: 'Перевір, що повертає <code>bool()</code> для пустого рядка, нуля, числа 0.0 та порожнього списку <code>[]</code>. Виведи усі чотири значення через пробіл.',
          starter: `# твій код
`,
          expected: 'False False False False',
          solution: 'print(bool(""), bool(0), bool(0.0), bool([]))',
        },
      ],
    },
    {
      id: 'l1-2',
      title: 'Рядки (strings)',
      theory: `<p>Рядок це послідовність символів у лапках, одинарних або подвійних. Символи нумеруються з нуля: <code>s[0]</code> перший, <code>s[-1]</code> останній. Довжину рядка дає <code>len(s)</code>.</p>
<figure data-visual="index"></figure>
<p><strong>Зріз</strong> бере частину рядка. У дужках до трьох чисел: <code>s[звідки:доки:крок]</code>. Двокрапка лише відділяє одне число від іншого. Символ з номером «доки» не береться. Число можна пропустити, тоді діє запасне: «звідки» це початок, «доки» це кінець, крок 1.</p>
<figure data-visual="slice"></figure>
<ul>
<li><code>"Python"[1:4]</code> дає <code>"yth"</code>: символи з номерами 1, 2, 3</li>
<li><code>"Python"[:2]</code> дає <code>"Py"</code>: перші два</li>
<li><code>"Python"[2:]</code> дає <code>"thon"</code>: від другого до кінця</li>
<li><code>"Python"[1:5:2]</code> дає <code>"yh"</code>: з номерів 1, 2, 3, 4 кожен другий</li>
<li><code>"Python"[::-1]</code> дає <code>"nohtyP"</code>: обидві межі пропущено, тож береться весь рядок, а крок -1 веде з кінця до початку</li>
</ul>
<figure data-visual="slices"></figure>
<p><strong>Методи</strong> викликають через крапку після рядка. Сам рядок вони не змінюють, а повертають новий, тому результат зберігають у змінну:</p>
<ul>
<li><code>.strip()</code>: прибирає пробіли на початку і в кінці. <code>"  Київ ".strip()</code> дає <code>"Київ"</code></li>
<li><code>.lower()</code> і <code>.upper()</code>: малі та великі літери. <code>"SQL".lower()</code> дає <code>"sql"</code></li>
<li><code>.replace(що, на_що)</code>: замінює всі входження. <code>"1-2-3".replace("-", ".")</code> дає <code>"1.2.3"</code></li>
<li><code>.split(роздільник)</code>: ділить рядок на список. <code>"a;b;c".split(";")</code> дає <code>["a", "b", "c"]</code></li>
<li><code>роздільник.join(список)</code>: навпаки, склеює список у рядок. <code>"+".join(["a", "b"])</code> дає <code>"a+b"</code></li>
<li><code>.startswith(текст)</code> і <code>.endswith(текст)</code>: чи починається рядок з тексту і чи закінчується ним. <code>"звіт.csv".endswith(".csv")</code> дає <code>True</code></li>
<li><code>.find(текст)</code>: номер символу, з якого починається текст, або -1, якщо його немає. <code>"банан".find("н")</code> дає <code>2</code></li>
<li><code>.count(текст)</code>: скільки разів текст трапляється. <code>"банан".count("а")</code> дає <code>2</code></li>
</ul>
<p>Методи можна писати ланцюжком, вони виконуються зліва направо: <code>"  SQL ".strip().lower()</code> дає <code>"sql"</code>. Чи є текст у рядку, перевіряє <code>in</code>: <code>"ана" in "банан"</code> дає <code>True</code>.</p>
<figure data-visual="chain"></figure>`,
      visuals: {
        index: { kind: 'cells', setup: 's = "Python"', base: 's', show: ['s[0]', 's[2]', 's[-1]', 's[-2]'] },
        slice: { kind: 'parts', setup: 's = "Python"', code: 's[1:5:2]', parts: [['1', 'звідки: перший символ, який беруть'], [':', 'розділяє числа'], ['5', 'доки: на цьому номері зупиняються, сам символ не беруть'], [':', 'розділяє числа'], ['2', 'крок: беруть кожен другий']], result: true },
        slices: { kind: 'cells', slice: true, setup: 's = "Python"', base: 's', show: ['s[1:4]', 's[:2]', 's[2:]', 's[1:5:2]', 's[::-1]'] },
        chain: { kind: 'chain', start: '"  Звіт_2024.CSV "', steps: ['.strip()', '.lower()', '.replace("_", " ")', '.split(".")'] },
      },
      examples: [
        {
          code: `s = "Data Analyst"
print(s[0])        # перший символ
print(s[-1])       # останній
print(s[5:])       # від індексу 5 до кінця
print(s[:4])       # перші 4
print(len(s))      # довжина`,
          output: `D
t
Analyst
Data
12`,
        },
        {
          code: `email = "  Vitaliy@COMPANY.com  "
clean = email.strip().lower()
print(clean)

print(clean.endswith("@company.com"))
print(clean.replace("@company", "@firm"))`,
          output: `vitaliy@company.com
True
vitaliy@firm.com`,
        },
        {
          code: `# split + join - дуже корисно для CSV
row = "Київ;Одеса;Львів;Харків"
cities = row.split(";")
print(cities)
print(len(cities))

joined = " | ".join(cities)
print(joined)`,
          output: `['Київ', 'Одеса', 'Львів', 'Харків']
4
Київ | Одеса | Львів | Харків`,
        },
        {
          code: `# Пошук підрядка
text = "Sales report 2026 Q1"
print("2026" in text)
print(text.find("Q1"))     # індекс знайденого
print(text.find("Q3"))     # -1 якщо не знайдено
print(text.count("e"))     # кількість входжень`,
          output: `True
18
-1
2`,
        },
      ],
      exercises: [
        {
          task: 'Дано рядок <code>s = "powerbi"</code>. Виведи перший і останній символи через пробіл.',
          starter: `s = "powerbi"
# твій код
`,
          expected: 'p i',
          solution: `s = "powerbi"
print(s[0], s[-1])`,
        },
        {
          task: 'Розверни рядок <code>"analyst"</code> у зворотному порядку.',
          starter: `s = "analyst"
# твій код
`,
          expected: 'tsylana',
          solution: `s = "analyst"
print(s[::-1])`,
        },
        {
          task: 'Дано <code>email = "  John.Doe@Mail.com  "</code>. Прибери пробіли та переведи у нижній регістр.',
          starter: `email = "  John.Doe@Mail.com  "
# твій код
`,
          expected: 'john.doe@mail.com',
          solution: `email = "  John.Doe@Mail.com  "
print(email.strip().lower())`,
        },
        {
          task: 'Дано CSV-рядок <code>"apple,banana,cherry,date"</code>. Виведи кількість елементів.',
          starter: `row = "apple,banana,cherry,date"
# твій код
`,
          expected: '4',
          solution: `row = "apple,banana,cherry,date"
print(len(row.split(",")))`,
        },
        {
          task: `Список фруктів <code>fruits = ["apple", "banana", "cherry"]</code>. Об'єднай їх через " + " і виведи.`,
          starter: `fruits = ["apple", "banana", "cherry"]
# твій код
`,
          expected: 'apple + banana + cherry',
          solution: `fruits = ["apple", "banana", "cherry"]
print(" + ".join(fruits))`,
        },
        {
          task: 'У рядку <code>"Sales: 12500 UAH"</code> заміни "UAH" на "₴".',
          starter: `s = "Sales: 12500 UAH"
# твій код
`,
          expected: 'Sales: 12500 ₴',
          solution: `s = "Sales: 12500 UAH"
print(s.replace("UAH", "₴"))`,
        },
        {
          task: 'Підрахуй, скільки разів літера "a" зустрічається в рядку <code>"banana cabana"</code>.',
          starter: `s = "banana cabana"
# твій код
`,
          expected: '6',
          solution: `s = "banana cabana"
print(s.count("a"))`,
        },
      ],
    },
    {
      id: 'l1-3',
      title: 'Числа та оператори',
      theory: `<p>Арифметика: <code>+</code> <code>-</code> <code>*</code> <code>/</code>, а також:</p>
<ul>
<li><code>**</code>: степінь. <code>2 ** 3</code> дає <code>8</code></li>
<li><code>//</code>: ділення без остачі. <code>17 // 5</code> дає <code>3</code></li>
<li><code>%</code>: остача від ділення. <code>17 % 5</code> дає <code>2</code>. Парне число ділиться на 2 з остачею 0: <code>n % 2 == 0</code></li>
</ul>
<figure data-visual="divmod"></figure>
<p>Функції, що є завжди:</p>
<ul>
<li><code>abs(x)</code>: модуль числа. <code>abs(-7)</code> дає <code>7</code></li>
<li><code>round(x, n)</code>: округлює до n знаків після крапки. <code>round(2.718, 1)</code> дає <code>2.7</code>. Від'ємне n округлює до десятків, сотень, тисяч: <code>round(1234, -2)</code> дає <code>1200</code></li>
<li><code>min(...)</code> і <code>max(...)</code>: найменше і найбільше. <code>max(3, 9, 4)</code> дає <code>9</code></li>
<li><code>sum(список)</code>: сума елементів. <code>sum([1, 2, 3])</code> дає <code>6</code></li>
<li><code>pow(x, y)</code>: те саме, що <code>x ** y</code></li>
</ul>
<p>Решта математики лежить у модулі <code>math</code>. Модуль спершу підключають рядком <code>import math</code>, потім звертаються через крапку:</p>
<ul>
<li><code>math.sqrt(x)</code>: квадратний корінь. <code>math.sqrt(81)</code> дає <code>9.0</code></li>
<li><code>math.floor(x)</code> і <code>math.ceil(x)</code>: округлюють униз і вгору. <code>math.floor(2.9)</code> дає <code>2</code>, <code>math.ceil(2.1)</code> дає <code>3</code></li>
<li><code>math.log(x, основа)</code>: логарифм, тобто до якого степеня піднести основу, щоб вийшло x. <code>math.log(8, 2)</code> дає <code>3.0</code></li>
<li><code>math.pi</code>: число π</li>
</ul>
<figure data-visual="rounding"></figure>`,
      visuals: {
        divmod: { kind: 'groups', total: 17, size: 5 },
        rounding: {
          kind: 'rows',
          setup: 'import math\nxs = [2.1, 2.9, -2.1, -2.9]',
          rows: [['x', 'xs'], ['int(x)', '[int(x) for x in xs]'], ['round(x)', '[round(x) for x in xs]'], ['math.floor(x)', '[math.floor(x) for x in xs]'], ['math.ceil(x)', '[math.ceil(x) for x in xs]']],
        },
      },
      examples: [
        {
          code: `# Основна арифметика
print(10 / 3)       # звичайне ділення
print(10 // 3)      # цілочисельне
print(10 % 3)       # залишок
print(2 ** 10)      # степінь
print(abs(-15))     # модуль`,
          output: `3.3333333333333335
3
1
1024
15`,
        },
        {
          code: `# round() з другим аргументом
x = 3.14159265
print(round(x, 2))
print(round(x, 4))
print(round(1234567, -3))

# Конвертація валют
usd = 100
rate = 41.23
print(round(usd * rate, 2))`,
          output: `3.14
3.1416
1235000
4123.0`,
        },
        {
          code: `import math
print(math.sqrt(144))
print(math.floor(7.9))
print(math.ceil(7.1))
print(math.pi)
print(round(math.log(100, 10), 2))`,
          output: `12.0
7
8
3.141592653589793
2.0`,
        },
        {
          code: `# Відсоток зміни
old = 10000
new = 12500
change_pct = (new - old) / old * 100
print(f"Зростання: {change_pct:.1f}%")

# Чи парне число
n = 17
print(n % 2 == 0)`,
          output: `Зростання: 25.0%
False`,
        },
      ],
      exercises: [
        {
          task: 'Обчисли остачу від ділення 2026 на 7.',
          starter: `# твій код
`,
          expected: '3',
          solution: 'print(2026 % 7)',
        },
        {
          task: 'Обчисли 2 у степені 16.',
          starter: `# твій код
`,
          expected: '65536',
          solution: 'print(2 ** 16)',
        },
        {
          task: 'Округли число <code>123.4567</code> до 2 знаків після коми.',
          starter: `x = 123.4567
# твій код
`,
          expected: '123.46',
          solution: `x = 123.4567
print(round(x, 2))`,
        },
        {
          task: 'Площа кола радіусом 5. Виведи округлене до 2 знаків. (Використай <code>math.pi</code>)',
          starter: `import math
r = 5
# твій код
`,
          expected: '78.54',
          solution: `import math
r = 5
print(round(math.pi * r ** 2, 2))`,
        },
        {
          task: 'Виведи відсоток зміни від 8000 до 10000 з одним знаком після коми (наприклад <code>25.0%</code>).',
          starter: `old = 8000
new = 10000
# твій код
`,
          expected: '25.0%',
          solution: `old = 8000
new = 10000
print(f"{(new-old)/old*100:.1f}%")`,
        },
        {
          task: 'Скільки повних годин в 12345 секундах? (цілочисельне ділення)',
          starter: `sec = 12345
# твій код
`,
          expected: '3',
          solution: `sec = 12345
print(sec // 3600)`,
        },
      ],
    },
    {
      id: 'l1-4',
      title: 'Логічні операції',
      theory: `<p>Порівняння: <code>==</code> (дорівнює), <code>!=</code> (не дорівнює), <code>&lt;</code> <code>&gt;</code> <code>&lt;=</code> <code>&gt;=</code>. Результат завжди <code>True</code> або <code>False</code>. Порівняння можна зчепити: <code>60 &lt;= score &lt;= 80</code>.</p>
<figure data-visual="between"></figure>
<p>Умови поєднують словами:</p>
<ul>
<li><code>and</code>: <code>True</code>, коли справджуються обидві умови</li>
<li><code>or</code>: <code>True</code>, коли справджується хоча б одна</li>
<li><code>not</code>: міняє <code>True</code> на <code>False</code> і навпаки. Порожній рядок рахується як <code>False</code>, тому <code>not ""</code> дає <code>True</code></li>
</ul>
<figure data-visual="truth"></figure>
<p><code>in</code> перевіряє, чи є елемент у рядку або списку, <code>not in</code> чи його немає: <code>"sql" in ["sql", "dax"]</code> дає <code>True</code>.</p>
<p><strong>Вибір в один рядок</strong> (тернарний оператор): <code>значення1 if умова else значення2</code>. <code>"парне" if 4 % 2 == 0 else "непарне"</code> дає <code>"парне"</code>. Для трьох варіантів після <code>else</code> пишуть ще один такий вираз.</p>
<figure data-visual="ternary"></figure>`,
      visuals: {
        between: {
          kind: 'rows',
          setup: 'scores = [50, 60, 75, 80, 90]',
          rows: [['score', 'scores'], ['60 <= score', '[60 <= score for score in scores]'], ['score <= 80', '[score <= 80 for score in scores]'], ['60 <= score <= 80', '[60 <= score <= 80 for score in scores]']],
        },
        truth: {
          kind: 'rows',
          setup: 'pairs = [(True, True), (True, False), (False, True), (False, False)]',
          rows: [['a', '[a for a, b in pairs]'], ['b', '[b for a, b in pairs]'], ['a and b', '[a and b for a, b in pairs]'], ['a or b', '[a or b for a, b in pairs]'], ['not a', '[not a for a, b in pairs]']],
        },
        ternary: { kind: 'parts', setup: 'n = 7', code: '"парне" if n % 2 == 0 else "непарне"', parts: [['"парне"', 'результат, якщо умова справджується'], ['n % 2 == 0', 'умова'], ['"непарне"', 'результат, якщо ні']], result: true },
      },
      examples: [
        {
          code: `age = 25
salary = 50000
is_senior = age >= 30 and salary > 80000
print(is_senior)

# Ланцюжок порівнянь
score = 75
print(60 <= score <= 80)`,
          output: `False
True`,
        },
        {
          code: `# in / not in
name = "Iuliia"
print("ii" in name)
print("Z" not in name)

allowed = ["admin", "editor", "viewer"]
role = "guest"
print(role in allowed)`,
          output: `True
True
False`,
        },
        {
          code: `# Тернарний оператор
x = 15
status = "великий" if x > 10 else "малий"
print(status)

# Поєднання умов
income = 70000
tax = 0.18 if income > 50000 else 0.05
print(f"Ставка податку: {tax*100:.0f}%")`,
          output: `великий
Ставка податку: 18%`,
        },
      ],
      exercises: [
        {
          task: 'Перевір, чи число 42 більше за 10 і менше за 100. Виведи результат.',
          starter: `n = 42
# твій код
`,
          expected: 'True',
          solution: `n = 42
print(10 < n < 100)`,
        },
        {
          task: 'Дано <code>email = "user@gmail.com"</code>. Перевір, чи є в ньому "@" і чи закінчується на ".com".',
          starter: `email = "user@gmail.com"
# твій код
`,
          expected: 'True',
          solution: `email = "user@gmail.com"
print("@" in email and email.endswith(".com"))`,
        },
        {
          task: 'Перевір, чи слово "python" є у списку <code>["sql", "python", "dax"]</code>.',
          starter: `tools = ["sql", "python", "dax"]
# твій код
`,
          expected: 'True',
          solution: `tools = ["sql", "python", "dax"]
print("python" in tools)`,
        },
        {
          task: 'Дано <code>x = 0</code>. Скористайся тернарним оператором, щоб вивести "позитивне", "негативне" або "нуль".',
          starter: `x = 0
# твій код
`,
          expected: 'нуль',
          solution: `x = 0
print("позитивне" if x > 0 else "негативне" if x < 0 else "нуль")`,
        },
        {
          task: 'Користувач має <code>age = 22</code> і <code>has_license = True</code>. Виведи True, якщо обидві умови виконано: вік ≥ 18 і є ліцензія.',
          starter: `age = 22
has_license = True
# твій код
`,
          expected: 'True',
          solution: `age = 22
has_license = True
print(age >= 18 and has_license)`,
        },
        {
          task: 'Дано <code>password = ""</code>. Перевір, чи пароль "пустий" (через bool). Має вивести True.',
          starter: `password = ""
# твій код
`,
          expected: 'True',
          solution: `password = ""
print(not password)`,
        },
      ],
    },
  ],
};
