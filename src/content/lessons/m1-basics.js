export default {
  id: 'm1',
  title: 'Основи',
  lessons: [
    {
      id: 'l1-1',
      title: 'Змінні та типи даних',
      intro: 'Змінна це коробка з підписом. Кладеш у неї ціну, підписуєш <code>price</code>, і далі в коді пишеш <code>price</code> замість числа. Змінилась ціна: правиш її в одному місці, і весь розрахунок оновлюється.',
      theory: `<p>Щоб покласти значення у змінну, пишуть знак <code>=</code>: ліворуч ім'я, праворуч значення. Наприклад, <code>price = 19.99</code>. Значення бувають різних типів, і Python сам бачить, який перед ним:</p>
<ul>
<li><code>int</code>: ціле число, <code>42</code></li>
<li><code>float</code>: дробове число, <code>19.99</code></li>
<li><code>str</code>: рядок, текст у лапках, <code>"Іван"</code></li>
<li><code>bool</code>: «так» або «ні», пишеться <code>True</code> або <code>False</code></li>
<li><code>None</code>: порожньо, значення немає</li>
</ul>
<figure data-visual="vars"></figure>
<p>Функція це готова команда. Пишеш її ім'я, а в дужках аргументи: те, з чим їй працювати. Якщо їх кілька, між ними кома:</p>
<ul>
<li><code>print(a, b)</code>: показує значення на екрані, між ними ставить пробіл</li>
<li><code>type(x)</code>: каже, якого типу значення</li>
<li><code>int(x)</code>: робить ціле число, дробову частину відкидає. <code>int("42")</code> дає <code>42</code>, <code>int(3.99)</code> дає <code>3</code></li>
<li><code>float(x)</code>: робить дробове число. <code>float("3.14")</code> дає <code>3.14</code></li>
<li><code>str(x)</code>: робить рядок. <code>str(42)</code> дає <code>"42"</code></li>
<li><code>bool(x)</code>: для нуля, порожнього рядка і <code>None</code> дає <code>False</code>, для всього іншого <code>True</code></li>
</ul>
<figure data-visual="convert"></figure>
<p><strong>f-рядок</strong> вставляє змінні просто в текст. Перед лапками ставлять літеру <code>f</code>, а змінну пишуть у фігурних дужках: <code>f"{name}: {sales} грн"</code>. Після двокрапки пишуть формат, тобто як показати число: <code>f"{3.14159:.2f}"</code> дає <code>"3.14"</code>, два знаки після крапки. Інші формати чекають в уроці <a href="#/lesson/l1-format">«Форматування тексту»</a>.</p>
<figure data-visual="fstring"></figure>
<p>Дві змінні можна заповнити одним рядком: <code>x, y = 1, 2</code>. А так значення міняють місцями: <code>a, b = b, a</code>.</p>
<p>Ім'я змінної складають з латинських літер, цифр і підкреслень, і починається воно не з цифри. Слова розділяють підкресленням: <code>unit_price</code>. Усе, що стоїть після <code>#</code>, Python не читає: це коментар, нотатка для людини.</p>`,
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
          task: 'Перевір, що повертає <code>bool()</code> для пустого рядка, нуля, числа 0.0 та <code>None</code>. Виведи усі чотири значення через пробіл.',
          starter: `# твій код
`,
          expected: 'False False False False',
          solution: 'print(bool(""), bool(0), bool(0.0), bool(None))',
        },
      ],
    },
    {
      id: 'l1-2',
      title: 'Рядки (strings)',
      intro: `Рядок це будь-який текст у програмі: ім'я, адреса, номер замовлення. Люди пишуть неохайно, із зайвими пробілами, то великими літерами, то малими. Тут навчишся діставати потрібний шматок тексту, прибирати зайве і міняти одне на інше.`,
      theory: `<p>Текст беруть у лапки, одинарні чи подвійні. Кожен символ має номер, і лічба йде з нуля: <code>s[0]</code> перший символ, <code>s[1]</code> другий, <code>s[-1]</code> останній. Скільки символів усього, каже <code>len(s)</code>.</p>
<figure data-visual="index"></figure>
<p><strong>Зріз</strong> вирізає шматок тексту. У дужках пишуть, звідки почати і де зупинитись: <code>s[звідки:доки]</code>. Двокрапка лише відділяє одне число від іншого. Символ з номером «доки» вже не береться. Третє число це крок, <code>s[звідки:доки:крок]</code>: крок 2 бере кожен другий символ. Число можна не писати: без першого зріз іде від початку, без другого до кінця.</p>
<figure data-visual="slice"></figure>
<ul>
<li><code>"Python"[1:4]</code> дає <code>"yth"</code>: символи з номерами 1, 2, 3</li>
<li><code>"Python"[:2]</code> дає <code>"Py"</code>: перші два</li>
<li><code>"Python"[2:]</code> дає <code>"thon"</code>: від символу з номером 2 до кінця</li>
<li><code>"Python"[1:5:2]</code> дає <code>"yh"</code>: з номерів 1, 2, 3, 4 кожен другий</li>
<li><code>"Python"[::-1]</code> дає <code>"nohtyP"</code>: меж немає, тож береться весь рядок, а крок -1 означає «йди з кінця»</li>
</ul>
<figure data-visual="slices"></figure>
<p><strong>Метод</strong> це команда, яку дають самому тексту: пишеш рядок, крапку і назву команди. Старий текст при цьому не міняється, ти отримуєш новий. Щоб не загубити його, збережи у змінну:</p>
<ul>
<li><code>.strip()</code>: прибирає пробіли на початку і в кінці. <code>"  Київ ".strip()</code> дає <code>"Київ"</code></li>
<li><code>.lower()</code> і <code>.upper()</code>: робить усі літери малими або великими. <code>"SQL".lower()</code> дає <code>"sql"</code></li>
<li><code>.replace(що, на_що)</code>: міняє один шматок на інший скрізь, де він є. <code>"1-2-3".replace("-", ".")</code> дає <code>"1.2.3"</code></li>
<li><code>.startswith(текст)</code> і <code>.endswith(текст)</code>: чи починається рядок із цього тексту і чи ним закінчується. <code>"звіт.csv".endswith(".csv")</code> дає <code>True</code></li>
<li><code>.find(текст)</code>: на якому місці стоїть цей текст, а якщо його немає, то -1. <code>"банан".find("н")</code> дає <code>2</code></li>
<li><code>.count(текст)</code>: скільки разів текст трапляється. <code>"банан".count("а")</code> дає <code>2</code></li>
</ul>
<p>Команди можна писати одну за одною, вони спрацюють зліва направо: <code>"  SQL ".strip().lower()</code> дає <code>"sql"</code>. Чи є в рядку потрібний шматок, питають словом <code>in</code>: <code>"ана" in "банан"</code> дає <code>True</code>.</p>
<figure data-visual="chain"></figure>`,
      visuals: {
        index: { kind: 'cells', setup: 's = "Python"', base: 's', show: ['s[0]', 's[2]', 's[-1]', 's[-2]'] },
        slice: { kind: 'parts', setup: 's = "Python"', code: 's[1:5:2]', parts: [['1', 'звідки: перший символ, який беруть'], [':', 'розділяє числа'], ['5', 'доки: на цьому номері зупиняються, сам символ не беруть'], [':', 'розділяє числа'], ['2', 'крок: беруть кожен другий']], result: true },
        slices: { kind: 'cells', slice: true, setup: 's = "Python"', base: 's', show: ['s[1:4]', 's[:2]', 's[2:]', 's[1:5:2]', 's[::-1]'] },
        chain: { kind: 'chain', start: '"  Звіт_2024.CSV "', steps: ['.strip()', '.lower()', '.replace("_", " ")', '.replace(".csv", "")'] },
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
          task: 'Дано <code>email = "  John.Doe@Mail.com  "</code>. Прибери пробіли по краях і зроби всі літери малими.',
          starter: `email = "  John.Doe@Mail.com  "
# твій код
`,
          expected: 'john.doe@mail.com',
          solution: `email = "  John.Doe@Mail.com  "
print(email.strip().lower())`,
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
      id: 'l1-format',
      title: 'Форматування тексту',
      intro: 'Число 1234567.5 важко прочитати з першого погляду, а 1,234,567.50 легко. Тут навчишся склеювати текст із шматків, показувати числа з комами й копійками і ставити їх рівним стовпчиком, як у чеку з магазину.',
      theory: `<p><strong>Склеїти текст</strong>. Плюс з'єднує шматки в один рядок: <code>"Київ" + ", " + "Львів"</code> дає <code>"Київ, Львів"</code>. Пробіл сам не з'явиться, його пишуть у лапках. Текст із числом плюс не склеїть, буде помилка. Спершу зроби з числа текст: <code>"Кількість: " + str(5)</code>.</p>
<p>Зірочка повторює: <code>"-" * 10</code> дає <code>"----------"</code>, готова лінія під заголовком. Знак <code>\\n</code> у лапках починає новий рядок: <code>print("раз\\nдва")</code> покаже два слова одне під одним.</p>
<p><strong>Показати число гарно</strong>. Склеювати плюсом довго, тому частіше беруть f-рядок: <code>f"Кількість: {n}"</code>. Після назви змінної можна поставити двокрапку і дописати <strong>формат</strong>, тобто як показати число:</p>
<ul>
<li><code>.2f</code>: два знаки після крапки. <code>f"{7.5:.2f}"</code> дає <code>"7.50"</code>. Цифра каже, скільки знаків лишити: <code>.1f</code> один, <code>.0f</code> жодного. Зайве Python округлює</li>
<li><code>,</code>: кома між тисячами. <code>f"{12500:,}"</code> дає <code>"12,500"</code></li>
<li><code>,.2f</code>: і кома, і два знаки. <code>f"{12500:,.2f}"</code> дає <code>"12,500.00"</code></li>
<li><code>+</code>: знак видно завжди, навіть плюс. <code>f"{7:+}"</code> дає <code>"+7"</code></li>
<li><code>.1%</code>: частка у відсотках. Python сам множить на 100 і дописує знак. <code>f"{0.256:.1%}"</code> дає <code>"25.6%"</code></li>
</ul>
<figure data-visual="formats"></figure>
<p>Формат міняє лише вигляд на екрані. У змінній лишається те саме число, з ним і рахуй далі.</p>
<p>В Україні тисячі частіше розділяють пробілом. Постав кому, а потім заміни її: <code>f"{12500:,}".replace(",", " ")</code> дає <code>"12 500"</code>.</p>
<p><strong>Рівний стовпчик</strong>. Слова й числа різної довжини, тому кожному відводять однакове місце. Це місце називають полем, а скільки в ньому символів, шириною:</p>
<ul>
<li><code>{name:&lt;8}</code>: поле на 8 символів, текст стоїть ліворуч</li>
<li><code>{price:&gt;8}</code>: поле на 8 символів, число стоїть праворуч</li>
</ul>
<p>Вільне місце Python заповнить пробілами. На малюнку пробіли це крапки, а клітинок у кожному полі рівно 8:</p>
<figure data-visual="width"></figure>
<p>Ширину можна поєднати з комою і знаками після крапки. Порядок завжди один: бік, ширина, кома, знаки.</p>
<figure data-visual="parts"></figure>
<p>Замість змінної у фігурні дужки можна вписати й сам текст, тоді його беруть в одинарні лапки: <code>f"{'Разом':&lt;8}"</code>.</p>
<p><strong>З тексту знову число</strong>. З <code>"12 500,75 грн"</code> не порахуєш: для Python це текст. Прибери зайве, заміни кому на крапку, і <code>float</code> зробить із нього число:</p>
<figure data-visual="clean"></figure>`,
      visuals: {
        formats: {
          kind: 'flow',
          setup: 'x = 1234567.891\nshare = 0.256',
          rows: [['x', 'f"{x:.2f}"'], ['x', 'f"{x:.0f}"'], ['x', 'f"{x:,.2f}"'], ['x', 'f"{x:+,.0f}"'], ['share', 'f"{share:.1%}"']],
        },
        width: {
          kind: 'rows',
          chars: true,
          setup: 'name, price, total = "чай", 30, 12500',
          rows: [['{name:<8}', 'f"{name:<8}"'], ['{price:>8}', 'f"{price:>8}"'], ['{total:>8,}', 'f"{total:>8,}"']],
        },
        parts: {
          kind: 'parts',
          setup: 'total = 12500.75',
          code: 'f"{total:>12,.2f}"',
          parts: [['total', 'що показати'], [':', 'далі йде формат'], ['>', 'поставити праворуч'], ['12', 'ширина поля'], [',', 'кома між тисячами'], ['.2f', 'два знаки після крапки']],
          result: true,
        },
        clean: { kind: 'chain', start: '"12 500,75 грн"', steps: ['.replace(" грн", "")', '.replace(" ", "")', '.replace(",", ".")', 'float(…)'] },
      },
      examples: [
        {
          code: `# Склеювання плюсом і f-рядком
city = "Львів"
n = 5
print("Місто: " + city)
print("Магазинів: " + str(n))
print(f"{city}, магазинів: {n}")

# Лінія і новий рядок
print("-" * 20)
print("раз\\nдва")`,
          output: `Місто: Львів
Магазинів: 5
Львів, магазинів: 5
--------------------
раз
два`,
        },
        {
          code: `# Одне число, різний вигляд
total = 1234567.891
print(f"{total:.1f}")
print(f"{total:.0f}")
print(f"{total:,.2f}")
print(f"{total:,.0f}".replace(",", " "))

# Саме число не змінилось
print(total)

# Знак і відсоток
before = 8000
now = 9000
print(f"Зміна: {now - before:+} грн, це {now / before - 1:+.1%}")`,
          output: `1234567.9
1234568
1,234,567.89
1 234 568
1234567.891
Зміна: +1000 грн, це +12.5%`,
        },
        {
          code: `# Чек: назва ліворуч, ціна праворуч
item1, price1 = "кава", 45
item2, price2 = "тістечко", 1120.5
print(f"{item1:<10}{price1:>10,.2f}")
print(f"{item2:<10}{price2:>10,.2f}")
print("-" * 20)
print(f"{'Разом':<10}{price1 + price2:>10,.2f}")`,
          output: `кава           45.00
тістечко    1,120.50
--------------------
Разом       1,165.50`,
        },
        {
          code: `# Ціна з сайту це текст, а треба число
text = "12 500,75 грн"
clean = text.replace(" грн", "").replace(" ", "").replace(",", ".")
print(clean)
print(float(clean) * 2)`,
          output: `12500.75
25001.5`,
        },
      ],
      exercises: [
        {
          task: 'Дано <code>first = "Олена"</code> і <code>last = "Коваль"</code>. Склей їх плюсом через пробіл і виведи <code>Олена Коваль</code>.',
          starter: `first = "Олена"
last = "Коваль"
# твій код
`,
          expected: `Олена Коваль`,
          hint: 'Пробіл теж шматок тексту: він стоїть у лапках між двома плюсами.',
          solution: `first = "Олена"
last = "Коваль"
print(first + " " + last)`,
        },
        {
          task: 'Дано <code>views = 1250300</code>. Виведи число з комою між тисячами: <code>1,250,300</code>.',
          starter: `views = 1250300
# твій код
`,
          expected: `1,250,300`,
          hint: 'f-рядок, у фігурних дужках назва змінної, двокрапка і формат. Формат тут один знак: кома.',
          solution: `views = 1250300
print(f"{views:,}")`,
        },
        {
          task: 'Дано <code>total = 48250.5</code>. Виведи <code>До сплати: 48,250.50 грн</code>.',
          starter: `total = 48250.5
# твій код
`,
          expected: `До сплати: 48,250.50 грн`,
          hint: 'Потрібні і кома між тисячами, і два знаки після крапки. Кома йде першою.',
          solution: `total = 48250.5
print(f"До сплати: {total:,.2f} грн")`,
        },
        {
          task: 'Дано <code>share = 0.1834</code>. Виведи цю частку у відсотках з одним знаком після крапки: <code>18.3%</code>.',
          starter: `share = 0.1834
# твій код
`,
          expected: `18.3%`,
          hint: 'Множити на 100 не треба: формат зі знаком % зробить це сам.',
          solution: `share = 0.1834
print(f"{share:.1%}")`,
        },
        {
          task: 'Дано <code>km = 384400</code>. Виведи число з пробілом між тисячами: <code>384 400 км</code>.',
          starter: `km = 384400
# твій код
`,
          expected: `384 400 км`,
          hint: 'Спершу покажи число з комою, потім заміни кому на пробіл методом replace.',
          solution: `km = 384400
print(f"{km:,}".replace(",", " ") + " км")`,
        },
        {
          task: 'Дано два міста і суми продажів. Виведи два рівні рядки: місто ліворуч у полі шириною 8, сума праворуч у полі шириною 10 з комою між тисячами.',
          starter: `city1, sum1 = "Київ", 128400
city2, sum2 = "Полтава", 9650
# твій код
`,
          expected: `Київ       128,400
Полтава      9,650`,
          hint: 'Два поля стоять одне за одним в одному f-рядку. Для суми після двокрапки пишуть бік, ширину і кому, без пробілів між ними.',
          solution: `city1, sum1 = "Київ", 128400
city2, sum2 = "Полтава", 9650
print(f"{city1:<8}{sum1:>10,}")
print(f"{city2:<8}{sum2:>10,}")`,
        },
        {
          task: 'Дано ціну текстом: <code>price = "1 299,50 грн"</code>. Зроби з неї число, відніми знижку 300 і виведи результат.',
          starter: `price = "1 299,50 грн"
# твій код
`,
          expected: `999.5`,
          hint: 'Прибери « грн» і пробіл, заміни кому на крапку, а вже потім float.',
          solution: `price = "1 299,50 грн"
number = float(price.replace(" грн", "").replace(" ", "").replace(",", "."))
print(number - 300)`,
        },
      ],
    },
    {
      id: 'l1-3',
      title: 'Числа та оператори',
      intro: 'Python рахує як калькулятор, але формула лишається записаною. Завтра підставиш нову ціну і одразу матимеш новий чек зі знижкою та ПДВ.',
      theory: `<p>Додавання, віднімання, множення і ділення пишуть так: <code>+</code> <code>-</code> <code>*</code> <code>/</code>. Є ще три дії:</p>
<ul>
<li><code>**</code>: степінь. <code>2 ** 3</code> дає <code>8</code></li>
<li><code>//</code>: ділить і відкидає залишок. <code>17 // 5</code> дає <code>3</code>, бо п'ятірка вміщується тричі</li>
<li><code>%</code>: лишає тільки залишок. <code>17 % 5</code> дає <code>2</code>. Так перевіряють, чи число парне: воно ділиться на 2 без залишку, <code>n % 2 == 0</code></li>
</ul>
<figure data-visual="divmod"></figure>
<p>Готові функції для чисел:</p>
<ul>
<li><code>abs(x)</code>: число без мінуса (модуль). <code>abs(-7)</code> дає <code>7</code></li>
<li><code>round(x, n)</code>: округлює до n знаків після крапки. <code>round(2.718, 1)</code> дає <code>2.7</code>. Якщо n з мінусом, округлює до десятків, сотень, тисяч: <code>round(1234, -2)</code> дає <code>1200</code></li>
<li><code>min(...)</code> і <code>max(...)</code>: найменше і найбільше. <code>max(3, 9, 4)</code> дає <code>9</code></li>
<li><code>pow(x, y)</code>: те саме, що <code>x ** y</code></li>
</ul>
<p>Корінь, логарифм і число π лежать окремо, у наборі <code>math</code>. Спершу його підключають рядком <code>import math</code>, потім пишуть <code>math</code>, крапку і назву:</p>
<ul>
<li><code>math.sqrt(x)</code>: квадратний корінь. <code>math.sqrt(81)</code> дає <code>9.0</code></li>
<li><code>math.floor(x)</code> і <code>math.ceil(x)</code>: округлюють униз і вгору. <code>math.floor(2.9)</code> дає <code>2</code>, <code>math.ceil(2.1)</code> дає <code>3</code></li>
<li><code>math.log(x, основа)</code>: логарифм, тобто в який степінь піднести основу, щоб вийшло x. <code>math.log(8, 2)</code> дає <code>3.0</code></li>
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
      intro: 'Програма вміє ставити питання, на яке є лише дві відповіді: так (<code>True</code>) або ні (<code>False</code>). Чи вистачає грошей на картці? Чи кошик дорожчий за 1000 грн? З таких відповідей і складаються її рішення.',
      theory: `<p>Порівнюють так: <code>==</code> дорівнює, <code>!=</code> не дорівнює, <code>&lt;</code> менше, <code>&gt;</code> більше, <code>&lt;=</code> менше або дорівнює, <code>&gt;=</code> більше або дорівнює. Не переплутай: один знак <code>=</code> кладе значення у змінну, а два <code>==</code> питають, чи однакові. Чи лежить число між двома іншими, питають одним записом: <code>60 &lt;= score &lt;= 80</code>.</p>
<figure data-visual="between"></figure>
<p>Кілька питань з'єднують словами:</p>
<ul>
<li><code>and</code>: <code>True</code>, коли правдиві обидві умови</li>
<li><code>or</code>: <code>True</code>, коли правдива хоча б одна</li>
<li><code>not</code>: перевертає відповідь, <code>True</code> стає <code>False</code> і навпаки. Порожній рядок теж рахується як «ні», тому <code>not ""</code> дає <code>True</code></li>
</ul>
<figure data-visual="truth"></figure>
<p><code>in</code> питає, чи є шматок у тексті, а <code>not in</code>, чи його там немає: <code>"@" not in "ira.gmail.com"</code> дає <code>True</code>.</p>
<p><strong>Вибір в один рядок</strong> (тернарний оператор) читається як звичайне речення: «візьми це, якщо умова правдива, інакше візьми те». Запис: <code>значення1 if умова else значення2</code>. <code>"парне" if 4 % 2 == 0 else "непарне"</code> дає <code>"парне"</code>. Якщо варіантів три, після <code>else</code> пишуть ще один такий самий вибір.</p>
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
        ternary: { kind: 'parts', setup: 'n = 7', code: '"парне" if n % 2 == 0 else "непарне"', parts: [['"парне"', 'результат, якщо умова правдива'], ['n % 2 == 0', 'умова'], ['"непарне"', 'результат, якщо ні']], result: true },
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

filename = "report_2026.xlsx"
print("2025" in filename)`,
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
          task: 'Дано <code>x = 0</code>. Скористайся вибором в один рядок, щоб вивести "позитивне", "негативне" або "нуль".',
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
