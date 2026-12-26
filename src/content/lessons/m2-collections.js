export default {
  id: 'm2',
  title: 'Колекції',
  lessons: [
    {
      id: 'l2-1',
      title: 'Списки (lists)',
      theory: `<p>Список зберігає значення по порядку: <code>[120, 350, 80]</code>. Елементи беруть за номером з нуля, зрізи такі самі, як у рядків: <code>nums[1:4]</code>, <code>nums[-2:]</code> (останні два), <code>nums[::2]</code> (кожен другий).</p>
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
<li><code>sorted(список, key=функція)</code>: порівнює не самі елементи, а те, що для них повертає функція. З <code>key=str.lower</code> слова сортуються без огляду на регістр</li>
</ul>
<figure data-visual="sorted"></figure>
<p>Елемент за номером видаляє і оператор <code>del nums[0]</code>.</p>`,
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
print(sorted(nums, reverse=True))

words = ["banana", "Apple", "cherry"]
print(sorted(words, key=str.lower))`,
          output: `[1, 2, 3, 5, 8, 9]
[9, 8, 5, 3, 2, 1]
['Apple', 'banana', 'cherry']`,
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
      ],
    },
    {
      id: 'l2-2',
      title: 'Словники (dicts)',
      theory: `<p>Словник зберігає пари «ключ: значення»: <code>{"name": "Іван", "age": 30}</code>. Значення беруть за ключем: <code>user["name"]</code>. Так само додають і змінюють: <code>user["age"] = 31</code>. Ключа немає, буде помилка <code>KeyError</code>.</p>
<figure data-visual="keys"></figure>
<p>Методи словника:</p>
<ul>
<li><code>.get(ключ, запасне)</code>: значення за ключем, а якщо ключа немає, то запасне. <code>{"a": 1}.get("b", 0)</code> дає <code>0</code></li>
<li><code>.keys()</code> і <code>.values()</code>: усі ключі та всі значення. <code>sum({"a": 1, "b": 2}.values())</code> дає <code>3</code></li>
<li><code>.items()</code>: усі пари (ключ, значення), зручно для циклу</li>
<li><code>.update({...})</code>: додає пари з іншого словника, однакові ключі перезаписує</li>
<li><code>.pop(ключ)</code>: видаляє пару і повертає її значення</li>
</ul>
<p><strong>Цикл по словнику</strong>: <code>for key, value in prices.items():</code> бере пари по черзі, і рядки з відступом нижче виконуються для кожної. Докладно про цикли в уроці 3.2.</p>
<p>Підрахунок частоти тримається на <code>.get</code>: <code>counts[w] = counts.get(w, 0) + 1</code> бере старий лічильник або нуль і додає одиницю.</p>
<figure data-visual="count"></figure>
<p>У словнику може лежати інший словник, тоді ключі пишуть один за одним: <code>employees["E002"]["name"]</code>.</p>
<figure data-visual="nested"></figure>`,
      visuals: {
        keys: { kind: 'cells', setup: 'user = {"name": "Іван", "age": 30, "city": "Львів"}', base: 'user', show: ['user["name"]', 'user["age"]', 'user["city"]'] },
        count: { kind: 'trace', code: `words = ["так", "ні", "так"]
counts = {}
for w in words:
    counts[w] = counts.get(w, 0) + 1` },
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
          task: 'Знайди ключ з максимальним значенням у словнику <code>{"x": 10, "y": 45, "z": 23}</code>.',
          starter: `d = {"x": 10, "y": 45, "z": 23}
# твій код
`,
          expected: 'y',
          solution: `d = {"x": 10, "y": 45, "z": 23}
print(max(d, key=d.get))`,
        },
      ],
    },
    {
      id: 'l2-3',
      title: 'Кортежі та множини',
      theory: `<p><strong>Кортеж (tuple)</strong> схожий на список, але змінити його не можна: <code>(10, 20)</code>. Його розпаковують у змінні: <code>x, y = point</code>. Функція, що повертає кілька значень через кому, теж повертає кортеж. У прикладі нижче <code>def</code> створює власну функцію, про це урок 4.1.</p>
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
          code: `# Tuple - незмінний
point = (10, 20)
x, y = point
print(x, y)

def stats(nums):
    return min(nums), max(nums), sum(nums)/len(nums)

lo, hi, avg = stats([5, 8, 12, 3, 9])
print(lo, hi, avg)`,
          output: `10 20
3 12 7.4`,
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
