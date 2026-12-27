export default {
  id: 'm3',
  title: 'Керування потоком',
  lessons: [
    {
      id: 'l3-1',
      title: 'Умовні оператори',
      intro: 'Умова дає програмі вибір. Наприклад: якщо замовлення дорожче за 1000 грн, дай знижку, інакше рахуй повну ціну.',
      theory: `<p><code>if</code> означає «якщо»: рядки під ним спрацюють, коли умова правдива. <code>elif</code> означає «інакше, якщо» і ставить наступне питання. <code>else</code> означає «в усіх інших випадках». Python іде зверху вниз і зупиняється на першій правдивій умові, решту не дивиться. Тому «від 1000 грн» перевіряють раніше, ніж «від 500 грн»: інакше замовлення на 1200 грн отримає меншу знижку.</p>
<p>Після умови ставлять двокрапку, а рядки під нею зсувають праворуч на 4 пробіли. За цим відступом Python бачить, що належить до <code>if</code>. Усередині одного <code>if</code> можна написати інший.</p>
<figure data-visual="branch"></figure>
<p>Кілька умов з'єднують словами <code>and</code>, <code>or</code>, <code>not</code>: <code>if x &gt; 0 and y &gt; 0:</code>. Якщо треба лише вибрати одне з двох значень, досить одного рядка: <code>value = a if умова else b</code>.</p>
<p>Чи в тексті самі лише цифри, питають так: <code>рядок.isdigit()</code>. <code>"2026".isdigit()</code> дає <code>True</code>, а <code>"20 26".isdigit()</code> дає <code>False</code>, бо там пробіл.</p>`,
      visuals: {
        branch: { kind: 'branch', name: 'total', values: ['1200', '700', '300'], code: `if total >= 1000:
    discount = 0.1
elif total >= 500:
    discount = 0.05
else:
    discount = 0` },
      },
      examples: [
        {
          code: `score = 78
if score >= 90:
    grade = "A"
elif score >= 75:
    grade = "B"
elif score >= 60:
    grade = "C"
else:
    grade = "F"
print(grade)`,
          output: 'B',
        },
        {
          code: `# Класифікація транзакцій
amount = 12500
currency = "UAH"

if currency == "UAH":
    if amount >= 10000:
        category = "VIP"
    elif amount >= 1000:
        category = "Standard"
    else:
        category = "Small"
else:
    category = "Foreign"
print(category)`,
          output: 'VIP',
        },
        {
          code: `email = "user@company.com"

if not email:
    print("ERROR: empty")
elif "@" not in email:
    print("ERROR: no @")
elif not email.endswith(".com"):
    print("ERROR: not .com")
else:
    print("OK")`,
          output: 'OK',
        },
      ],
      exercises: [
        {
          task: 'Дано <code>n = 7</code>. Виведи "парне" або "непарне".',
          starter: `n = 7
# твій код
`,
          expected: 'непарне',
          solution: `n = 7
print("парне" if n % 2 == 0 else "непарне")`,
        },
        {
          task: 'Дано <code>temp = 22</code>. Виведи "холодно" (<10), "тепло" (10-25), "спекотно" (>25).',
          starter: `temp = 22
# твій код
`,
          expected: 'тепло',
          solution: `temp = 22
if temp < 10:
    print("холодно")
elif temp <= 25:
    print("тепло")
else:
    print("спекотно")`,
        },
        {
          task: 'Дано <code>age = 17</code>. Виведи "так" якщо вік від 18 до 65 включно, інакше "ні".',
          starter: `age = 17
# твій код
`,
          expected: 'ні',
          solution: `age = 17
print("так" if 18 <= age <= 65 else "ні")`,
        },
        {
          task: 'Знижка: якщо сума замовлення ≥ 5000, знижка 10%, якщо ≥ 1000, знижка 5%, інакше 0%. Дано <code>amount = 2500</code>. Виведи фінальну суму як ціле.',
          starter: `amount = 2500
# твій код
`,
          expected: '2375',
          solution: `amount = 2500
if amount >= 5000:
    d = 0.1
elif amount >= 1000:
    d = 0.05
else:
    d = 0
print(int(amount * (1 - d)))`,
        },
        {
          task: 'Перевір, чи рік <code>year = 2024</code> високосний. Виведи True/False. Правило: ділиться на 4, АЛЕ якщо ділиться на 100, то має ділитись на 400.',
          starter: `year = 2024
# твій код
`,
          expected: 'True',
          solution: `year = 2024
print((year % 4 == 0 and year % 100 != 0) or year % 400 == 0)`,
        },
        {
          task: 'Дано <code>password = "12345678"</code>. Виведи "сильний", якщо довжина ≥ 8 і пароль складається не з самих цифр, інакше "слабкий".',
          starter: `password = "12345678"
# твій код
`,
          expected: `слабкий`,
          solution: `password = "12345678"
if len(password) >= 8 and not password.isdigit():
    print("сильний")
else:
    print("слабкий")`,
        },
      ],
    },
    {
      id: 'l3-2',
      title: 'Цикли for',
      intro: 'Цикл робить ту саму дію з кожним елементом по черзі. Треба надіслати лист сотні клієнтів: пишеш дію один раз, а програма повторює її сто разів.',
      theory: `<p><code>for x in список:</code> читається «для кожного x зі списку». Змінна <code>x</code> по черзі стає кожним елементом, і щоразу виконуються рядки з відступом. Замість списку може бути кортеж або текст, тоді x це один символ.</p>
<figure data-visual="loop"></figure>
<p>Що ще можна поставити після <code>in</code>:</p>
<ul>
<li><code>range(stop)</code>: числа від 0 до stop, сам stop не входить. <code>list(range(4))</code> дає <code>[0, 1, 2, 3]</code></li>
<li><code>range(start, stop, step)</code>: від start з кроком step. <code>list(range(0, 10, 3))</code> дає <code>[0, 3, 6, 9]</code></li>
<li><code>enumerate(список, start=1)</code>: дає елемент разом з номером. Без <code>start</code> лічба йде з нуля: <code>list(enumerate(["a", "b"]))</code> дає <code>[(0, "a"), (1, "b")]</code></li>
<li><code>zip(a, b)</code>: бере по одному з двох списків і складає в пари. Закінчився коротший список, закінчився і цикл. <code>list(zip([1, 2], ["x", "y"]))</code> дає <code>[(1, "x"), (2, "y")]</code></li>
</ul>
<p>Номер і елемент одразу кладуть у дві змінні: <code>for i, name in enumerate(names):</code>.</p>
<figure data-visual="sources"></figure>
<p>Зупинити цикл раніше: <code>break</code>. Пропустити цей елемент і взяти наступний: <code>continue</code>.</p>
<figure data-visual="control"></figure>
<p>Щоб порахувати суму, перед циклом кладуть нуль, <code>total = 0</code>, а в циклі додають по одному числу: <code>total += n</code>. Це коротко від <code>total = total + n</code>. Новий список збирають так само: спершу порожній <code>result = []</code>, у циклі <code>result.append(x)</code>.</p>
<figure data-visual="total"></figure>
<p><code>print</code> щоразу починає новий рядок. Щоб числа йшли поруч, кажуть, чим закінчувати: <code>print(i, end=" ")</code> ставить пробіл. <code>print()</code> без нічого просто переходить на новий рядок.</p>`,
      visuals: {
        loop: { kind: 'trace', code: `for city in ["Київ", "Львів", "Одеса"]:
    print(city)` },
        sources: {
          kind: 'rows',
          setup: 'names = ["Оля", "Іван", "Марта"]\nages = [30, 25]',
          rows: [['range(3)', 'list(range(3))'], ['range(0, 10, 4)', 'list(range(0, 10, 4))'], ['names', 'names'], ['ages', 'ages'], ['enumerate(names, start=1)', 'list(enumerate(names, start=1))'], ['zip(names, ages)', 'list(zip(names, ages))']],
        },
        control: { kind: 'trace', code: `for n in [3, -1, 5, 0, 8]:
    if n < 0:
        continue
    if n == 0:
        break
    print(n)` },
        total: { kind: 'trace', code: `total = 0
for n in [120, 80, 50]:
    total += n` },
      },
      examples: [
        {
          code: `# range
for i in range(5):
    print(i, end=" ")
print()
for i in range(2, 8):
    print(i, end=" ")
print()
for i in range(0, 20, 5):
    print(i, end=" ")`,
          output: `0 1 2 3 4 
2 3 4 5 6 7 
0 5 10 15 `,
        },
        {
          code: `fruits = ["apple", "banana", "cherry"]
for i, name in enumerate(fruits, start=1):
    print(f"{i}. {name}")`,
          output: `1. apple
2. banana
3. cherry`,
        },
        {
          code: `names = ["Іван", "Олена", "Петро"]
ages = [30, 25, 40]
for n, a in zip(names, ages):
    print(f"{n} - {a}")`,
          output: `Іван - 30
Олена - 25
Петро - 40`,
        },
        {
          code: `total = 0
for n in [5, 12, -3, 8, 0, 20, -1]:
    if n < 0:
        continue
    if total > 30:
        break
    total += n
print(total)`,
          output: '45',
        },
      ],
      exercises: [
        {
          task: 'Виведи суму чисел від 1 до 100 (включно).',
          starter: `# твій код
`,
          expected: '5050',
          solution: 'print(sum(range(1, 101)))',
        },
        {
          task: 'Виведи всі парні числа від 0 до 20 (включно) через пробіл в одному рядку.',
          starter: `# твій код
`,
          expected: '0 2 4 6 8 10 12 14 16 18 20 ',
          solution: `for i in range(0, 21, 2):
    print(i, end=" ")`,
        },
        {
          task: 'Список <code>prices = [120, 250, 80, 400]</code>. Виведи кожну ціну у форматі: <code>Товар 1: 120</code> (з нумерацією від 1).',
          starter: `prices = [120, 250, 80, 400]
# твій код
`,
          expected: `Товар 1: 120
Товар 2: 250
Товар 3: 80
Товар 4: 400`,
          solution: `prices = [120, 250, 80, 400]
for i, p in enumerate(prices, 1):
    print(f"Товар {i}: {p}")`,
        },
        {
          task: 'Маємо два списки: <code>products = ["хліб", "сік"]</code> і <code>qty = [3, 2]</code>. Виведи фрази: <code>хліб x 3</code> і <code>сік x 2</code>.',
          starter: `products = ["хліб", "сік"]
qty = [3, 2]
# твій код
`,
          expected: `хліб x 3
сік x 2`,
          solution: `products = ["хліб", "сік"]
qty = [3, 2]
for p, q in zip(products, qty):
    print(f"{p} x {q}")`,
        },
        {
          task: 'Підрахуй кількість голосних (a, e, i, o, u) у рядку <code>"data analytics"</code>.',
          starter: `s = "data analytics"
# твій код
`,
          expected: '5',
          solution: `s = "data analytics"
count = 0
for ch in s:
    if ch in "aeiou":
        count += 1
print(count)`,
        },
        {
          task: 'З <code>[10, -5, 8, -2, 15, -7, 3]</code> виведи список тільки додатних чисел.',
          starter: `nums = [10, -5, 8, -2, 15, -7, 3]
# твій код
`,
          expected: '[10, 8, 15, 3]',
          solution: `nums = [10, -5, 8, -2, 15, -7, 3]
positives = []
for n in nums:
    if n > 0:
        positives.append(n)
print(positives)`,
        },
        {
          task: 'Знайди перше число у списку <code>[3, 7, 12, 18, 24, 35]</code>, що більше за 15, і виведи його (використай break).',
          starter: `nums = [3, 7, 12, 18, 24, 35]
# твій код
`,
          expected: '18',
          solution: `nums = [3, 7, 12, 18, 24, 35]
for n in nums:
    if n > 15:
        print(n)
        break`,
        },
      ],
    },
    {
      id: 'l3-dict',
      title: 'Словник у циклі',
      intro: 'Цикл може пройти словник пара за парою: назва товару і ціна, місто і кількість замовлень. Так словник друкують, вибирають із нього потрібне і рахують, чого скільки.',
      theory: `<p><code>.items()</code> віддає пари «ключ і значення» одну за одною. Кожну пару одразу кладуть у дві змінні: <code>for name, price in prices.items():</code>. Без <code>.items()</code> цикл <code>for name in prices:</code> бере самі ключі.</p>
<figure data-visual="loop"></figure>
<p><strong>Порахувати, чого скільки</strong>. Уяви підрахунок бюлетенів на папері: береш бюлетень, шукаєш на аркуші таку відповідь і ставиш біля неї риску. Якщо такої відповіді ще немає, дописуєш її. У коді стос бюлетенів це список <code>words</code>, бюлетень у руці це <code>w</code>, аркуш з рисками це словник <code>counts</code>.</p>
<p>Перед циклом аркуш чистий: <code>counts = {}</code>. У циклі <code>for w in words:</code> один рядок: <code>counts[w] = counts.get(w, 0) + 1</code>. Скільки рисок уже є (для нового слова 0), плюс одна, і записати назад.</p>
<figure data-visual="tally"></figure>
<p>Так само рахують гроші по містах чи категоріях. Замість одиниці додають суму: <code>totals[city] = totals.get(city, 0) + amount</code>.</p>
<p><strong>Рівні колонки на екрані</strong>. Словник зручно друкувати таблицею. Формати ті самі, що в уроці <a href="#/lesson/l1-format">«Форматування тексту»</a>: <code>{name:&lt;8}</code> ставить назву ліворуч у полі на 8 символів, <code>{price:&gt;9,}</code> ставить число праворуч у полі на 9 і додає кому між тисячами.</p>
<figure data-visual="columns"></figure>`,
      visuals: {
        loop: { kind: 'trace', code: `prices = {"кава": 45, "чай": 30}
for name, price in prices.items():
    print(name, price)` },
        tally: {
          kind: 'rows',
          setup: `words = ["так", "ні", "так", "так"]
counts = {}
before, after = [], []
for w in words:
    before.append(counts.get(w, 0))
    counts[w] = counts.get(w, 0) + 1
    after.append(counts[w])`,
          rows: [['w', 'words'], ['counts.get(w, 0)', 'before'], ['counts[w]', 'after']],
          then: ['counts'],
        },
        columns: { kind: 'parts', setup: 'name, price = "диван", 18500', code: 'f"{name:<8}{price:>9,}"', parts: [['name', 'що показати'], ['<', 'поставити ліворуч'], ['8', 'ширина поля'], ['price', 'що показати'], ['>', 'поставити праворуч'], ['9', 'ширина поля'], [',', 'кома між тисячами']], result: true },
      },
      examples: [
        {
          code: `prices = {"кава": 45, "чай": 30, "сік": 25}
for key, value in prices.items():
    print(f"{key}: {value} грн")

print("Сума:", sum(prices.values()))`,
          output: `кава: 45 грн
чай: 30 грн
сік: 25 грн
Сума: 100`,
        },
        {
          code: `# Підрахунок частоти
words = ["sql", "python", "sql", "dax", "python", "sql"]
counts = {}
for w in words:
    counts[w] = counts.get(w, 0) + 1
print(counts)`,
          output: `{'sql': 3, 'python': 2, 'dax': 1}`,
        },
        {
          code: `# Сума за кожним містом
sales = [("Київ", 120), ("Львів", 80), ("Київ", 50)]
totals = {}
for city, amount in sales:
    totals[city] = totals.get(city, 0) + amount
print(totals)`,
          output: `{'Київ': 170, 'Львів': 80}`,
        },
        {
          code: `# Рівні колонки: назва ліворуч, число праворуч
prices = {"кава": 45, "чай": 30, "тістечко": 120}
for name, price in prices.items():
    print(f"{name:<10}{price:>6}")

print(f"{1234567.5:,.2f}")`,
          output: `кава          45
чай           30
тістечко     120
1,234,567.50`,
        },
      ],
      exercises: [
        {
          task: 'Дано <code>prices = {"хліб": 32, "сир": 180}</code>. Виведи кожен товар з нового рядка у форматі <code>хліб: 32 грн</code>.',
          starter: `prices = {"хліб": 32, "сир": 180}
# твій код
`,
          expected: `хліб: 32 грн
сир: 180 грн`,
          solution: `prices = {"хліб": 32, "сир": 180}
for name, price in prices.items():
    print(f"{name}: {price} грн")`,
        },
        {
          task: 'Дано список <code>["a", "b", "a", "c", "b", "a"]</code>. Підрахуй, скільки разів кожна літера зустрічається. Виведи словник.',
          starter: `letters = ["a", "b", "a", "c", "b", "a"]
# твій код
`,
          expected: `{'a': 3, 'b': 2, 'c': 1}`,
          solution: `letters = ["a", "b", "a", "c", "b", "a"]
counts = {}
for ch in letters:
    counts[ch] = counts.get(ch, 0) + 1
print(counts)`,
        },
        {
          task: 'Дано залишки <code>stock = {"ручка": 12, "зошит": 0, "олівець": 5, "лінійка": 0}</code>. Виведи список товарів, які закінчились.',
          starter: `stock = {"ручка": 12, "зошит": 0, "олівець": 5, "лінійка": 0}
# твій код
`,
          expected: `['зошит', 'лінійка']`,
          solution: `stock = {"ручка": 12, "зошит": 0, "олівець": 5, "лінійка": 0}
empty = []
for name, qty in stock.items():
    if qty == 0:
        empty.append(name)
print(empty)`,
        },
        {
          task: 'Дано витрати <code>spent = [("їжа", 300), ("таксі", 120), ("їжа", 150), ("кіно", 200), ("таксі", 80)]</code>. Порахуй суму за кожною категорією і виведи словник.',
          starter: `spent = [("їжа", 300), ("таксі", 120), ("їжа", 150), ("кіно", 200), ("таксі", 80)]
# твій код
`,
          expected: `{'їжа': 450, 'таксі': 200, 'кіно': 200}`,
          solution: `spent = [("їжа", 300), ("таксі", 120), ("їжа", 150), ("кіно", 200), ("таксі", 80)]
totals = {}
for category, amount in spent:
    totals[category] = totals.get(category, 0) + amount
print(totals)`,
        },
        {
          task: 'Дано зарплати <code>pay = {"Олена": 42000, "Петро": 38500, "Ірина": 105000}</code>. Виведи таблицю: ім\'я ліворуч у полі шириною 8, сума праворуч у полі шириною 10 з комою між тисячами, наприклад <code>42,000</code>.',
          hint: 'Два поля стоять одне за одним в одному f-рядку. Для суми після двокрапки пишуть бік, ширину і кому, без пробілів між ними.',
          starter: `pay = {"Олена": 42000, "Петро": 38500, "Ірина": 105000}
# твій код
`,
          expected: `Олена       42,000
Петро       38,500
Ірина      105,000`,
          solution: `pay = {"Олена": 42000, "Петро": 38500, "Ірина": 105000}
for name, amount in pay.items():
    print(f"{name:<8}{amount:>10,}")`,
        },
      ],
    },
    {
      id: 'l3-3',
      title: 'Comprehensions',
      intro: 'Часто цикл просто бере список, щось робить з кожним елементом і складає новий список. Для цього є короткий запис в один рядок, його називають list comprehension. Так одним рядком переводять усі ціни в іншу валюту.',
      theory: `<p>Запис: <code>[що зробити з x for x in список]</code>. <code>[x * 2 for x in [1, 2, 3]]</code> дає <code>[2, 4, 6]</code>: для кожного x зі списку порахуй x * 2 і поклади в новий список. Довший варіант того самого: порожній список, цикл <code>for</code> і <code>append</code>.</p>
<figure data-visual="parts"></figure>
<ul>
<li>Лише потрібні: <code>[x for x in nums if x &gt; 0]</code> бере тільки числа, більші за нуль</li>
<li>Одне з двох: <code>["+" if x &gt; 0 else "-" for x in nums]</code> замінює кожне число на плюс або мінус. Тут <code>if ... else</code> стоїть перед <code>for</code></li>
<li>Словник: <code>{k: v * 2 for k, v in d.items()}</code>. Поміняти ключі й значення місцями: <code>{v: k for k, v in d.items()}</code></li>
<li>Множина: <code>{len(w) for w in words}</code></li>
<li>Таблиця, тобто список у списку: <code>[[i * j for j in range(3)] for i in range(2)]</code>. Для кожного i внутрішній список збирається заново, виходить 2 рядки по 3 числа</li>
</ul>
<figure data-visual="filter"></figure>
<p>Кожен елемент можна й почистити: <code>[n.strip() for n in names]</code>. Для імен зручний <code>.title()</code>, він починає кожне слово з великої літери: <code>"анна коваль".title()</code> дає <code>"Анна Коваль"</code>.</p>
<p><strong>Хоч один чи всі</strong>:</p>
<ul>
<li><code>any(...)</code>: <code>True</code>, якщо є хоч одне <code>True</code>. <code>any([False, True])</code> дає <code>True</code></li>
<li><code>all(...)</code>: <code>True</code>, якщо там самі <code>True</code>. <code>all([False, True])</code> дає <code>False</code></li>
</ul>
<p>У дужках пишуть той самий короткий запис, лише без квадратних дужок. Чи є в тексті хоч одна цифра: <code>any(ch.isdigit() for ch in text)</code>.</p>
<figure data-visual="digits"></figure>`,
      visuals: {
        parts: { kind: 'parts', setup: 'nums = [1, 2, 3]', code: '[x * 2 for x in nums]', parts: [['x * 2', 'що покласти в новий список'], ['x', 'ім\'я для чергового елемента'], ['nums', 'звідки брати елементи']], result: true },
        filter: {
          kind: 'rows',
          setup: 'nums = [4, -2, 7, -5, 1]',
          rows: [['x', 'nums'], ['x > 0', '[x > 0 for x in nums]'], ['x * 2', '[x * 2 if x > 0 else GAP for x in nums]']],
          then: ['[x * 2 for x in nums if x > 0]'],
        },
        digits: {
          kind: 'rows',
          setup: 'text = "Код7"',
          rows: [['ch', 'list(text)'], ['ch.isdigit()', '[ch.isdigit() for ch in text]']],
          then: ['any(ch.isdigit() for ch in text)', 'all(ch.isdigit() for ch in text)'],
        },
      },
      examples: [
        {
          code: `squares = [x ** 2 for x in range(1, 6)]
print(squares)

evens = [x for x in range(20) if x % 2 == 0]
print(evens)`,
          output: `[1, 4, 9, 16, 25]
[0, 2, 4, 6, 8, 10, 12, 14, 16, 18]`,
        },
        {
          code: `names = ["  Ivan  ", "OLENA", "petro"]
clean = [n.strip().title() for n in names]
print(clean)

words = ["data", "analytics", "is", "fun"]
lengths = [len(w) for w in words]
print(lengths)`,
          output: `['Ivan', 'Olena', 'Petro']
[4, 9, 2, 3]`,
        },
        {
          code: `prices = {"кава": 45, "чай": 30, "сік": 25}
with_tax = {k: round(v * 1.2, 2) for k, v in prices.items()}
print(with_tax)

inv = {v: k for k, v in prices.items()}
print(inv)`,
          output: `{'кава': 54.0, 'чай': 36.0, 'сік': 30.0}
{45: 'кава', 30: 'чай', 25: 'сік'}`,
        },
        {
          code: `nums = [-5, 3, -1, 8, -2, 10]
result = ["+" if n > 0 else "-" for n in nums]
print(result)

matrix = [[i*j for j in range(1, 4)] for i in range(1, 4)]
for row in matrix:
    print(row)`,
          output: `['-', '+', '-', '+', '-', '+']
[1, 2, 3]
[2, 4, 6]
[3, 6, 9]`,
        },
      ],
      exercises: [
        {
          task: 'Створи список квадратів чисел від 1 до 10.',
          starter: `# твій код
`,
          expected: '[1, 4, 9, 16, 25, 36, 49, 64, 81, 100]',
          solution: 'print([x**2 for x in range(1, 11)])',
        },
        {
          task: 'Зі списку <code>[12, 7, 23, 4, 18, 9, 35]</code> отримай тільки ті, що більше 10.',
          starter: `nums = [12, 7, 23, 4, 18, 9, 35]
# твій код
`,
          expected: '[12, 23, 18, 35]',
          solution: `nums = [12, 7, 23, 4, 18, 9, 35]
print([n for n in nums if n > 10])`,
        },
        {
          task: 'З <code>["apple", "BANANA", "Cherry"]</code> отримай список, де всі літери малі.',
          starter: `fruits = ["apple", "BANANA", "Cherry"]
# твій код
`,
          expected: `['apple', 'banana', 'cherry']`,
          solution: `fruits = ["apple", "BANANA", "Cherry"]
print([f.lower() for f in fruits])`,
        },
        {
          task: 'Зі словника <code>{"a": 5, "b": 12, "c": 8, "d": 20}</code> залиш тільки пари, де значення > 10.',
          starter: `d = {"a": 5, "b": 12, "c": 8, "d": 20}
# твій код
`,
          expected: `{'b': 12, 'd': 20}`,
          solution: `d = {"a": 5, "b": 12, "c": 8, "d": 20}
print({k: v for k, v in d.items() if v > 10})`,
        },
        {
          task: 'Зі списку чисел <code>[5, -3, 8, -1, 0, 7, -4]</code> створи список їх абсолютних значень.',
          starter: `nums = [5, -3, 8, -1, 0, 7, -4]
# твій код
`,
          expected: '[5, 3, 8, 1, 0, 7, 4]',
          solution: `nums = [5, -3, 8, -1, 0, 7, -4]
print([abs(n) for n in nums])`,
        },
        {
          task: 'Створи словник, де ключами є числа від 1 до 5, а значеннями їхні куби.',
          starter: `# твій код
`,
          expected: '{1: 1, 2: 8, 3: 27, 4: 64, 5: 125}',
          solution: 'print({x: x**3 for x in range(1, 6)})',
        },
        {
          task: 'З двох списків <code>keys = ["a","b","c"]</code> і <code>vals = [10, 20, 30]</code> зроби словник.',
          starter: `keys = ["a", "b", "c"]
vals = [10, 20, 30]
# твій код
`,
          expected: `{'a': 10, 'b': 20, 'c': 30}`,
          solution: `keys = ["a", "b", "c"]
vals = [10, 20, 30]
print({k: v for k, v in zip(keys, vals)})`,
        },
        {
          task: 'Дано <code>password = "abc123"</code>. Виведи "сильний" якщо довжина ≥ 8 і є хоча б одна цифра, інакше "слабкий".',
          starter: `password = "abc123"
# твій код
`,
          expected: 'слабкий',
          solution: `password = "abc123"
has_digit = any(ch.isdigit() for ch in password)
print("сильний" if len(password) >= 8 and has_digit else "слабкий")`,
        },
      ],
    },
  ],
};
