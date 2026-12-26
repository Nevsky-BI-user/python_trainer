export default {
  id: 'm2',
  title: 'Колекції',
  lessons: [
    {
      id: 'l2-1',
      title: 'Списки (lists)',
      intro: `Список тримає багато значень під одним іменем: товари в кошику, повідомлення в чаті, температуру за кожну годину. Він пам'ятає порядок, і в нього легко щось додати чи прибрати.`,
      theory: `<p>Список пишуть у квадратних дужках через кому: <code>[120, 350, 80]</code>. Кожне значення в ньому це елемент. Номери й зрізи працюють так само, як у тексту: <code>nums[0]</code> перший елемент, <code>nums[1:4]</code> елементи з номерами 1, 2, 3, <code>nums[-2:]</code> останні два, <code>nums[::2]</code> кожен другий.</p>
<figure data-visual="slices"></figure>
<p>Ці команди змінюють сам список:</p>
<ul>
<li><code>.append(x)</code>: додає x у кінець</li>
<li><code>.insert(i, x)</code>: вставляє x на місце з номером i, решта зсувається</li>
<li><code>.extend([...])</code>: додає в кінець усе з іншого списку</li>
<li><code>.remove(x)</code>: прибирає перше таке значення, однакові далі лишаються</li>
<li><code>.pop()</code>: забирає останній елемент і віддає його тобі, <code>.pop(i)</code> забирає елемент з номером i</li>
<li><code>.sort()</code> ставить від меншого до більшого, <code>.reverse()</code> перевертає задом наперед</li>
</ul>
<figure data-visual="methods"></figure>
<p>Ці функції лише дивляться на список і не змінюють його:</p>
<ul>
<li><code>len(список)</code>: кількість елементів, <code>sum(список)</code>: сума, <code>min(список)</code> і <code>max(список)</code>: найменше і найбільше</li>
<li><code>sorted(список)</code>: дає новий список від меншого до більшого, старий лишається як був. <code>sorted([3, 1, 2])</code> дає <code>[1, 2, 3]</code></li>
<li><code>sorted(список, reverse=True)</code>: те саме, але від більшого до меншого. <code>sorted([3, 1, 2], reverse=True)</code> дає <code>[3, 2, 1]</code></li>
</ul>
<figure data-visual="sorted"></figure>
<p>Чи є щось у списку, питають словом <code>in</code>: <code>"sql" in ["sql", "dax"]</code> дає <code>True</code>. Прибрати елемент за номером можна ще й так: <code>del nums[0]</code>.</p>
<p>Текст можна порізати на список, а список склеїти в текст:</p>
<ul>
<li><code>рядок.split(роздільник)</code>: ріже рядок там, де стоїть роздільник, сам роздільник зникає</li>
<li><code>роздільник.join(список)</code>: склеює все зі списку в один рядок і ставить між елементами роздільник</li>
<li><code>текст.splitlines()</code>: ріже текст на рядки, кожен стає окремим елементом. Текст на кілька рядків пишуть у потрійних лапках <code>"""</code></li>
</ul>
<figure data-visual="split"></figure>`,
      visuals: {
        slices: { kind: 'cells', slice: true, setup: 'nums = [120, 350, 80, 410, 95]', base: 'nums', show: ['nums[1:4]', 'nums[-2:]', 'nums[::2]', 'nums[::-1]'] },
        methods: { kind: 'trace', code: `items = ["чай", "кава"]
items.append("сік")
items.insert(1, "вода")
last = items.pop()
items.reverse()` },
        sorted: { kind: 'trace', code: `nums = [3, 1, 2]
up = sorted(nums)
down = sorted(nums, reverse=True)
nums.sort()` },
        split: { kind: 'flow', stack: true, rows: [['"чай;сік;вода"', '"чай;сік;вода".split(";")'], ['["чай", "сік"]', '" + ".join(["чай", "сік"])']] },
      },
      examples: [
        {
          code: `sales = [120, 350, 80, 410, 290]
print(sum(sales))
print(max(sales))
print(min(sales))
print(round(sum(sales) / len(sales), 1))`,
          output: `1250
410
80
250.0`,
        },
        {
          code: `cities = ["Київ", "Львів"]
cities.append("Одеса")
cities.insert(1, "Харків")
print(cities)

cities.remove("Львів")
print(cities)

last = cities.pop()
print("Видалили:", last)
print(cities)`,
          output: `['Київ', 'Харків', 'Львів', 'Одеса']
['Київ', 'Харків', 'Одеса']
Видалили: Одеса
['Київ', 'Харків']`,
        },
        {
          code: `# Сортування
nums = [5, 2, 8, 1, 9, 3]
print(sorted(nums))
print(sorted(nums, reverse=True))`,
          output: `[1, 2, 3, 5, 8, 9]
[9, 8, 5, 3, 2, 1]`,
        },
        {
          code: `# Зрізи + копіювання
nums = [10, 20, 30, 40, 50, 60]
print(nums[1:4])
print(nums[:3])
print(nums[-2:])
print(nums[::2])`,
          output: `[20, 30, 40]
[10, 20, 30]
[50, 60]
[10, 30, 50]`,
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
      ],
      exercises: [
        {
          task: 'Створи список з чисел 1, 2, 3, 4, 5 і виведи їх суму.',
          starter: `nums = 
# твій код
`,
          expected: '15',
          solution: `nums = [1,2,3,4,5]
print(sum(nums))`,
        },
        {
          task: 'Дано <code>sales = [120, 350, 80, 410, 290]</code>. Знайди середнє арифметичне (округли до 1 знака).',
          starter: `sales = [120, 350, 80, 410, 290]
# твій код
`,
          expected: '250.0',
          solution: `sales = [120, 350, 80, 410, 290]
print(round(sum(sales)/len(sales), 1))`,
        },
        {
          task: 'У список <code>["сік", "хліб"]</code> додай "молоко" в кінець і "вода" на початок. Виведи список.',
          starter: `items = ["сік", "хліб"]
# твій код
`,
          expected: `['вода', 'сік', 'хліб', 'молоко']`,
          solution: `items = ["сік", "хліб"]
items.append("молоко")
items.insert(0, "вода")
print(items)`,
        },
        {
          task: 'Відсортуй список <code>[3.5, 1.2, 4.8, 2.1]</code> за спаданням.',
          starter: `arr = [3.5, 1.2, 4.8, 2.1]
# твій код
`,
          expected: '[4.8, 3.5, 2.1, 1.2]',
          solution: `arr = [3.5, 1.2, 4.8, 2.1]
print(sorted(arr, reverse=True))`,
        },
        {
          task: 'Виведи останні 3 елементи списку <code>[10, 20, 30, 40, 50, 60, 70]</code>.',
          starter: `lst = [10, 20, 30, 40, 50, 60, 70]
# твій код
`,
          expected: '[50, 60, 70]',
          solution: `lst = [10, 20, 30, 40, 50, 60, 70]
print(lst[-3:])`,
        },
        {
          task: 'Дано список <code>scores = [85, 92, 78, 91, 64]</code>. Виведи різницю між максимальним і мінімальним значеннями.',
          starter: `scores = [85, 92, 78, 91, 64]
# твій код
`,
          expected: '28',
          solution: `scores = [85, 92, 78, 91, 64]
print(max(scores) - min(scores))`,
        },
        {
          task: 'Видали з <code>[1, 2, 3, 4, 5]</code> елемент 3 і виведи список.',
          starter: `lst = [1, 2, 3, 4, 5]
# твій код
`,
          expected: '[1, 2, 4, 5]',
          solution: `lst = [1, 2, 3, 4, 5]
lst.remove(3)
print(lst)`,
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
          task: 'Перевір, чи слово "python" є у списку <code>["sql", "python", "dax"]</code>.',
          starter: `tools = ["sql", "python", "dax"]
# твій код
`,
          expected: 'True',
          solution: `tools = ["sql", "python", "dax"]
print("python" in tools)`,
        },
        {
          task: 'У <code>text</code> три замовлення, кожне з нового рядка. Зроби з тексту список <code>orders</code> і виведи його, а потім кількість замовлень.',
          starter: `text = """кава
чай
сік"""
# твій код
`,
          expected: `['кава', 'чай', 'сік']
3`,
          solution: `text = """кава
чай
сік"""
orders = text.splitlines()
print(orders)
print(len(orders))`,
        },
      ],
    },
    {
      id: 'l2-2',
      title: 'Словники (dicts)',
      intro: 'Словник працює як контакти в телефоні: шукаєш не за номером рядка, а за іменем. Кожен запис це пара: ключ, за яким шукають, і значення, яке знаходять. Так зручно тримати прайс: назва товару і його ціна.',
      theory: `<p>Словник пишуть у фігурних дужках: <code>{"name": "Іван", "age": 30}</code>. Ліворуч від двокрапки ключ, праворуч значення. Щоб дістати значення, називають ключ: <code>user["name"]</code>.</p>
<figure data-visual="keys"></figure>
<p>Змінюють словник теж через ключ:</p>
<ul>
<li><code>prices["кава"] = 50</code>: такий ключ уже є, тому ціна стає новою</li>
<li><code>prices["сік"] = 25</code>: такого ключа не було, тому додається нова пара</li>
<li><code>.update({...})</code>: додає чи міняє кілька пар одразу</li>
<li><code>.pop(ключ)</code>: прибирає пару і віддає її значення</li>
</ul>
<figure data-visual="change"></figure>
<p>Що є в словнику:</p>
<ul>
<li><code>"кава" in prices</code>: чи є такий ключ, <code>True</code> або <code>False</code></li>
<li><code>.keys()</code> і <code>.values()</code>: усі ключі та всі значення. <code>sum({"a": 1, "b": 2}.values())</code> дає <code>3</code></li>
<li><code>len(prices)</code>: скільки пар</li>
</ul>
<p><strong>Якщо ключа немає</strong>, <code>prices["какао"]</code> зупинить програму з помилкою <code>KeyError</code>. Щоб цього не сталося, питають через <code>.get(ключ, запасне)</code>. Є такий ключ: отримаєш його значення. Немає: отримаєш запасне. <code>{"a": 1}.get("b", 0)</code> дає <code>0</code>.</p>
<p><strong>Лічильник</strong>. Хтось проголосував «ні», і до голосів «ні» треба додати один. Якщо це перший такий голос, ключа ще немає, тому починаємо з нуля: <code>votes["ні"] = votes.get("ні", 0) + 1</code>. Спершу рахується те, що праворуч від <code>=</code>: скільки було, плюс один. Потім це число записується під ключем.</p>
<figure data-visual="count"></figure>
<p>Значенням може бути ще один словник. Тоді ключі пишуть один за одним, спершу хто, потім що: <code>employees["E002"]["name"]</code>.</p>
<figure data-visual="nested"></figure>`,
      visuals: {
        keys: { kind: 'cells', setup: 'user = {"name": "Іван", "age": 30, "city": "Львів"}', base: 'user', show: ['user["name"]', 'user["age"]', 'user["city"]'] },
        change: { kind: 'trace', code: `prices = {"кава": 45, "чай": 30}
prices["кава"] = 50
prices["сік"] = 25
old = prices.pop("чай")` },
        count: { kind: 'trace', code: `votes = {"так": 2}
votes["так"] = votes.get("так", 0) + 1
votes["ні"] = votes.get("ні", 0) + 1` },
        nested: { kind: 'chain', setup: 'employees = {"E001": {"name": "Олена", "salary": 42000}, "E002": {"name": "Петро", "salary": 38000}}', start: 'employees', steps: ['["E002"]', '["name"]'], label: 'employees' },
      },
      examples: [
        {
          code: `user = {"name": "Олена", "age": 28, "city": "Львів"}
print(user["name"])
print(user.get("email", "не вказано"))

user["email"] = "olena@mail.com"
user["age"] = 29
print(user)`,
          output: `Олена
не вказано
{'name': 'Олена', 'age': 29, 'city': 'Львів', 'email': 'olena@mail.com'}`,
        },
        {
          code: `prices = {"кава": 45, "чай": 30, "сік": 25}
prices["сік"] = 28
prices.update({"какао": 55})
old = prices.pop("чай")
print("Прибрали чай за", old)
print(prices)

print("чай" in prices)
print("Сума:", sum(prices.values()))`,
          output: `Прибрали чай за 30
{'кава': 45, 'сік': 28, 'какао': 55}
False
Сума: 128`,
        },
        {
          code: `# Лічильник: скільки разів купили товар
sold = {"кава": 7}
sold["кава"] = sold.get("кава", 0) + 1
sold["чай"] = sold.get("чай", 0) + 1
print(sold)`,
          output: `{'кава': 8, 'чай': 1}`,
        },
        {
          code: `# Вкладені словники
employees = {
    "E001": {"name": "Іван", "salary": 50000},
    "E002": {"name": "Олена", "salary": 65000}
}
print(employees["E002"]["name"])
print(employees["E001"]["salary"])`,
          output: `Олена
50000`,
        },
      ],
      exercises: [
        {
          task: 'Створи словник <code>person</code> з ключами "name" = "Ivan" і "age" = 30. Виведи його.',
          starter: `# твій код
`,
          expected: `{'name': 'Ivan', 'age': 30}`,
          solution: `person = {"name": "Ivan", "age": 30}
print(person)`,
        },
        {
          task: 'Дано <code>d = {"a": 1, "b": 2, "c": 3}</code>. Виведи суму всіх значень.',
          starter: `d = {"a": 1, "b": 2, "c": 3}
# твій код
`,
          expected: '6',
          solution: `d = {"a": 1, "b": 2, "c": 3}
print(sum(d.values()))`,
        },
        {
          task: 'У словник <code>{"hello": "Привіт"}</code> додай пару "bye" → "Бувай" і виведи словник.',
          starter: `d = {"hello": "Привіт"}
# твій код
`,
          expected: `{'hello': 'Привіт', 'bye': 'Бувай'}`,
          solution: `d = {"hello": "Привіт"}
d["bye"] = "Бувай"
print(d)`,
        },
        {
          task: 'Безпечно отримай значення для ключа "phone" зі словника <code>{"name": "Олег"}</code>. Якщо ключа немає, поверни "н/д".',
          starter: `d = {"name": "Олег"}
# твій код
`,
          expected: 'н/д',
          solution: `d = {"name": "Олег"}
print(d.get("phone", "н/д"))`,
        },
        {
          task: 'На складі <code>stock = {"хліб": 12, "молоко": 8}</code>. Продали 3 хлібини: зменш залишок хліба і виведи словник.',
          starter: `stock = {"хліб": 12, "молоко": 8}
# твій код
`,
          expected: `{'хліб': 9, 'молоко': 8}`,
          solution: `stock = {"хліб": 12, "молоко": 8}
stock["хліб"] = stock["хліб"] - 3
print(stock)`,
        },
        {
          task: 'Дано <code>visits = {"Київ": 3, "Львів": 1}</code> і <code>city = "Одеса"</code>. Додай місту з <code>city</code> один візит так, щоб код не падав, коли такого міста у словнику ще немає. Виведи словник.',
          starter: `visits = {"Київ": 3, "Львів": 1}
city = "Одеса"
# твій код
`,
          expected: `{'Київ': 3, 'Львів': 1, 'Одеса': 1}`,
          solution: `visits = {"Київ": 3, "Львів": 1}
city = "Одеса"
visits[city] = visits.get(city, 0) + 1
print(visits)`,
          hint: 'Візьми через .get, скільки візитів уже є, із запасним нулем, додай один і запиши під тим самим ключем.',
        },
      ],
    },
    {
      id: 'l2-3',
      title: 'Кортежі та множини',
      intro: 'Тут дві колекції для особливих випадків. Кортеж тримає значення, які завжди ходять разом, як широта й довгота точки на карті. Множина не тримає повторів: поклади в неї всіх відвідувачів за день, і побачиш, скільки було різних людей.',
      theory: `<p><strong>Кортеж (tuple)</strong> це список, який не можна змінити. Пишуть його в круглих дужках: <code>(10, 20)</code>. Елементи беруть за номером: <code>point[0]</code>. Часто його одразу розкладають по змінних: <code>x, y = point</code>, перше значення йде в x, друге в y. Це називають розпакуванням.</p>
<figure data-visual="unpack"></figure>
<p><strong>Множина (set)</strong> не тримає однакових значень і не пам'ятає порядку: <code>{1, 2, 3}</code>. Зроби її зі списку, і повтори зникнуть: <code>set([1, 2, 2])</code> дає <code>{1, 2}</code>. На питання <code>x in множина</code> Python відповідає миттєво, навіть якщо в ній мільйон значень.</p>
<p>Дві множини можна порівняти:</p>
<ul>
<li><code>|</code>: усе разом. <code>{1, 2} | {2, 3}</code> дає <code>{1, 2, 3}</code></li>
<li><code>&amp;</code>: те, що є в обох. <code>{1, 2} &amp; {2, 3}</code> дає <code>{2}</code></li>
<li><code>-</code>: те, що є в першій, а в другій немає. <code>{1, 2} - {2, 3}</code> дає <code>{1}</code></li>
<li><code>^</code>: те, що є тільки в одній із двох. <code>{1, 2} ^ {2, 3}</code> дає <code>{1, 3}</code></li>
</ul>
<figure data-visual="venn"></figure>
<p><code>list(x)</code> робить список із множини, словника чи кортежу. <code>sorted(множина)</code> дає список від меншого до більшого.</p>
<p><strong>Прибрати повтори, але лишити порядок</strong>: <code>list(dict.fromkeys(emails))</code>. Тут кожен елемент списку стає ключем словника. Двох однакових ключів не буває, тому повтори зникають, а порядок лишається той самий.</p>
<figure data-visual="unique"></figure>`,
      visuals: {
        unpack: { kind: 'trace', code: `point = (10, 20)
x, y = point` },
        venn: { kind: 'venn', setup: 'a = {"Київ", "Львів", "Одеса"}\nb = {"Львів", "Одеса", "Суми"}', a: 'a', b: 'b', show: ['a | b', 'a & b', 'a - b', 'a ^ b'] },
        unique: { kind: 'chain', setup: 'emails = ["ira@x.ua", "oleh@x.ua", "ira@x.ua"]', start: 'emails', steps: ['dict.fromkeys(…)', 'list(…)'], label: 'emails' },
      },
      examples: [
        {
          code: `# Кортеж: беремо за номером і розпаковуємо
point = (10, 20)
print(point[0])
x, y = point
print(x, y)

# Список кортежів: одна пара на кожне замовлення
orders = [("кава", 45), ("чай", 30)]
name, price = orders[0]
print(name, price)`,
          output: `10
10 20
кава 45`,
        },
        {
          code: `nums = [1, 2, 2, 3, 3, 3, 4]
unique = set(nums)
print(unique)
print(len(unique))

allowed = {"admin", "editor", "viewer"}
print("admin" in allowed)`,
          output: `{1, 2, 3, 4}
4
True`,
        },
        {
          code: `a = {1, 2, 3, 4, 5}
b = {4, 5, 6, 7, 8}
print(a | b)
print(a & b)
print(a - b)
print(a ^ b)`,
          output: `{1, 2, 3, 4, 5, 6, 7, 8}
{4, 5}
{1, 2, 3}
{1, 2, 3, 6, 7, 8}`,
        },
        {
          code: `# Дедуплікація + збереження порядку
emails = ["a@x.com", "b@x.com", "a@x.com", "c@x.com", "b@x.com"]
unique = list(dict.fromkeys(emails))
print(unique)`,
          output: `['a@x.com', 'b@x.com', 'c@x.com']`,
        },
      ],
      exercises: [
        {
          task: 'Створи tuple з трьох чисел: 10, 20, 30. Розпакуй в три змінні a, b, c і виведи їх суму.',
          starter: `# твій код
`,
          expected: '60',
          solution: `a, b, c = (10, 20, 30)
print(a + b + c)`,
        },
        {
          task: 'Прибери дублікати зі списку <code>[1, 2, 2, 3, 3, 3, 4, 4]</code>. Виведи відсортований список.',
          starter: `lst = [1, 2, 2, 3, 3, 3, 4, 4]
# твій код
`,
          expected: '[1, 2, 3, 4]',
          solution: `lst = [1, 2, 2, 3, 3, 3, 4, 4]
print(sorted(set(lst)))`,
        },
        {
          task: 'Знайди спільні елементи двох списків: <code>[1,2,3,4]</code> та <code>[3,4,5,6]</code>. Виведи відсортований список.',
          starter: `a = [1, 2, 3, 4]
b = [3, 4, 5, 6]
# твій код
`,
          expected: '[3, 4]',
          solution: `a = [1, 2, 3, 4]
b = [3, 4, 5, 6]
print(sorted(set(a) & set(b)))`,
        },
        {
          task: 'Знайди елементи, які є тільки в першому списку <code>[10, 20, 30, 40]</code>, але не в другому <code>[30, 40, 50]</code>.',
          starter: `a = [10, 20, 30, 40]
b = [30, 40, 50]
# твій код
`,
          expected: '[10, 20]',
          solution: `a = [10, 20, 30, 40]
b = [30, 40, 50]
print(sorted(set(a) - set(b)))`,
        },
        {
          task: 'Перевір, чи є елемент "Київ" у tuple <code>("Львів", "Київ", "Одеса")</code>.',
          starter: `t = ("Львів", "Київ", "Одеса")
# твій код
`,
          expected: 'True',
          solution: `t = ("Львів", "Київ", "Одеса")
print("Київ" in t)`,
        },
        {
          task: 'Скільки унікальних символів у рядку <code>"data analytics"</code> (включаючи пробіл)?',
          starter: `s = "data analytics"
# твій код
`,
          expected: '10',
          solution: `s = "data analytics"
print(len(set(s)))`,
        },
      ],
    },
  ],
};
