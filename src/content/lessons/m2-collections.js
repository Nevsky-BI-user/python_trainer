export default {
  id: 'm2',
  title: 'Колекції',
  lessons: [
    {
      id: 'l2-1',
      title: 'Списки (lists)',
      what: `Список тримає багато значень під одним іменем і пам'ятає їхній порядок. Його можна доповнювати, скорочувати й сортувати.`,
      where: `товари в кошику, повідомлення в чаті, черга замовлень на кухні, температура за кожну годину. Усе, що надходить одне за одним і може рости.`,
      theory: `<p>Список пишуть у квадратних дужках: <code>[120, 350, 80]</code>. Елементи беруть за номером з нуля, зрізи такі самі, як у рядків: <code>nums[1:4]</code>, <code>nums[-2:]</code> (останні два), <code>nums[::2]</code> (кожен другий).</p>
<figure data-visual="slices"></figure>
<p>Методи, що змінюють сам список:</p>
<ul>
<li><code>.append(x)</code>: додає x у кінець</li>
<li><code>.insert(i, x)</code>: вставляє x на місце з номером i, решта зсувається</li>
<li><code>.extend([...])</code>: додає в кінець усі елементи іншого списку</li>
<li><code>.remove(x)</code>: видаляє перше входження значення x</li>
<li><code>.pop()</code>: видаляє останній елемент і повертає його, <code>.pop(i)</code> робить це з елементом номер i</li>
<li><code>.sort()</code> і <code>.reverse()</code>: сортує і перевертає список на місці</li>
</ul>
<figure data-visual="methods"></figure>
<p>Функції, що список не змінюють:</p>
<ul>
<li><code>len(список)</code>: кількість елементів, <code>sum(список)</code>: сума, <code>min(список)</code> і <code>max(список)</code>: найменше і найбільше</li>
<li><code>sorted(список)</code>: повертає новий відсортований список. <code>sorted([3, 1, 2])</code> дає <code>[1, 2, 3]</code></li>
<li><code>sorted(список, reverse=True)</code>: за спаданням. <code>sorted([3, 1, 2], reverse=True)</code> дає <code>[3, 2, 1]</code></li>
</ul>
<figure data-visual="sorted"></figure>
<p>Чи є елемент у списку, перевіряє <code>in</code>: <code>"sql" in ["sql", "dax"]</code> дає <code>True</code>. Елемент за номером видаляє і оператор <code>del nums[0]</code>.</p>
<p>Рядок ділять на список, а список склеюють у рядок:</p>
<ul>
<li><code>рядок.split(роздільник)</code>: ріже рядок там, де стоїть роздільник, сам роздільник зникає</li>
<li><code>роздільник.join(список)</code>: з'єднує елементи і ставить між ними роздільник</li>
<li><code>текст.splitlines()</code>: ріже текст на кілька рядків у список, по елементу на рядок. Такий текст пишуть у потрійних лапках <code>"""</code></li>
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
      what: `Словник зберігає пари «ключ: значення» і дістає значення за ключем, а не за номером. Так само в телефоні шукають номер за іменем.`,
      where: `прайс «товар: ціна», профіль користувача, налаштування програми. У схожому вигляді (формат JSON) сайти й застосунки передають одне одному погоду, курс валют чи статус посилки.`,
      theory: `<p>Пари пишуть у фігурних дужках: <code>{"name": "Іван", "age": 30}</code>. Ліворуч від двокрапки ключ, праворуч значення. Значення дістають за ключем: <code>user["name"]</code>.</p>
<figure data-visual="keys"></figure>
<p>Через ключ словник і змінюють:</p>
<ul>
<li><code>prices["кава"] = 50</code>: ключ уже є, тому значення замінюється</li>
<li><code>prices["сік"] = 25</code>: такого ключа не було, тому з'являється нова пара</li>
<li><code>.update({...})</code>: додає чи замінює кілька пар одразу</li>
<li><code>.pop(ключ)</code>: видаляє пару і повертає її значення</li>
</ul>
<figure data-visual="change"></figure>
<p>Що є в словнику:</p>
<ul>
<li><code>"кава" in prices</code>: чи є такий ключ, <code>True</code> або <code>False</code></li>
<li><code>.keys()</code> і <code>.values()</code>: усі ключі та всі значення. <code>sum({"a": 1, "b": 2}.values())</code> дає <code>3</code></li>
<li><code>len(prices)</code>: скільки пар</li>
</ul>
<p><strong>Якщо ключа немає</strong>, <code>prices["какао"]</code> зупинить програму з помилкою <code>KeyError</code>. Метод <code>.get(ключ, запасне)</code> не падає: знайшов ключ, дає його значення, не знайшов, дає запасне. <code>{"a": 1}.get("b", 0)</code> дає <code>0</code>.</p>
<p><strong>Лічильник</strong>. Хтось проголосував «ні», і до голосів «ні» треба додати один. Якщо це перший такий голос, ключа ще немає, тому рахуємо від запасного нуля: <code>votes["ні"] = votes.get("ні", 0) + 1</code>. Спершу виконується те, що праворуч від <code>=</code>: скільки було, плюс один. Потім результат записується під ключем.</p>
<figure data-visual="count"></figure>
<p>У словнику може лежати інший словник, тоді ключі пишуть один за одним: <code>employees["E002"]["name"]</code>.</p>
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
      what: `Дві колекції для особливих випадків: кортеж для значень, які завжди ходять разом, і множина для набору без повторів.`,
      where: `кортеж це координати на карті, колір пікселя, розмір коробки. Множина каже, скільки різних людей було на сайті, хто купував і минулого місяця, і цього, чи є картка в чорному списку.`,
      theory: `<p><strong>Кортеж (tuple)</strong> схожий на список, але змінити його не можна: <code>(10, 20)</code>. Елементи беруть за номером: <code>point[0]</code>. Часто кортеж одразу розкладають на окремі змінні, це розпакування: <code>x, y = point</code>.</p>
<figure data-visual="unpack"></figure>
<p><strong>Множина (set)</strong> зберігає лише унікальні значення і не має порядку: <code>{1, 2, 3}</code>. Її роблять зі списку, щоб прибрати повтори: <code>set([1, 2, 2])</code> дає <code>{1, 2}</code>. Перевірка <code>x in множина</code> швидка навіть на мільйоні елементів.</p>
<p>Операції над множинами:</p>
<ul>
<li><code>|</code>: усе, що є хоч в одній. <code>{1, 2} | {2, 3}</code> дає <code>{1, 2, 3}</code></li>
<li><code>&amp;</code>: спільне. <code>{1, 2} &amp; {2, 3}</code> дає <code>{2}</code></li>
<li><code>-</code>: є в першій, немає в другій. <code>{1, 2} - {2, 3}</code> дає <code>{1}</code></li>
<li><code>^</code>: є лише в одній із двох. <code>{1, 2} ^ {2, 3}</code> дає <code>{1, 3}</code></li>
</ul>
<figure data-visual="venn"></figure>
<p>Функція <code>list(x)</code> робить список із множини, словника чи кортежу. <code>sorted(множина)</code> повертає відсортований список.</p>
<p><strong>Прибрати повтори і зберегти порядок</strong>: <code>list(dict.fromkeys(emails))</code>. <code>dict.fromkeys(список)</code> створює словник, де ключами стають елементи списку: ключі не повторюються і лишаються в порядку першої появи.</p>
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
