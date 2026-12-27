export default {
  id: 'm4',
  title: 'Функції',
  lessons: [
    {
      id: 'l4-1',
      title: 'Створення функцій',
      intro: 'Функція це рецепт з іменем. Один раз описуєш, як рахувати знижку, а далі лише називаєш рецепт і даєш йому ціну. Змінилось правило: правиш одне місце, і всюди рахується по-новому.',
      theory: `<p>Починають зі слова <code>def</code>, далі ім'я і в дужках те, що функція отримує. Слово <code>return</code> каже, що повернути, тобто віддати назад: <code>def double(x): return x * 2</code>. Немає <code>return</code>: функція віддає <code>None</code>, тобто нічого.</p>
<figure data-visual="parts"></figure>
<p>Одразу під <code>def</code> можна написати пояснення для людини в потрійних лапках. Його називають docstring.</p>
<figure data-visual="call"></figure>
<p>Дати функції дані можна по-різному:</p>
<ul>
<li>За порядком: <code>discount_price(1000, 0.25)</code></li>
<li>За іменем: <code>discount_price(1000, discount=0.5)</code></li>
<li>Із запасним значенням: у <code>def f(x, y=10):</code> можна не писати <code>y</code>, тоді він дорівнює 10</li>
<li><code>*nums</code>: приймає скільки завгодно значень і складає їх у кортеж. <code>f(1, 2, 3)</code> всередині дає <code>nums = (1, 2, 3)</code></li>
<li><code>**fields</code>: приймає значення з іменами і складає їх у словник. <code>f(name="Іван")</code> всередині дає <code>fields = {"name": "Іван"}</code></li>
</ul>
<figure data-visual="args"></figure>
<p>Функція може віддати одразу кілька значень, через кому. Їх так само одразу кладуть у кілька змінних: <code>lo, hi = min_max(nums)</code>.</p>`,
      visuals: {
        parts: { kind: 'parts', setup: 'def double(x):\n    return x * 2', code: 'def double(x):\n    return x * 2', parts: [['def', 'створює функцію'], ['double', 'ім\'я, за яким її викликають'], ['x', 'аргумент: значення дають під час виклику'], ['return', 'віддає результат туди, звідки викликали'], ['x * 2', 'що саме віддати']] },
        call: { kind: 'trace', code: `def double(x):
    return x * 2

a = double(4)
b = double(a)` },
        args: {
  kind: 'table',
  setup: `import pandas as pd
def f(price, discount=0.1, *nums, **fields):
    return {"price": price, "discount": discount, "*nums": nums, "**fields": fields}`,
  code: 'pd.DataFrame([f(1000), f(1000, 0.25), f(1000, discount=0.5), f(1000, 0.25, 7, 8), f(1000, city="Львів")], index=["f(1000)", "f(1000, 0.25)", "f(1000, discount=0.5)", "f(1000, 0.25, 7, 8)", \'f(1000, city="Львів")\'])',
  title: 'def f(price, discount=0.1, *nums, **fields):',
},
      },
      examples: [
        {
          code: `def avg(numbers):
    """Повертає середнє арифметичне."""
    return sum(numbers) / len(numbers)

print(avg([10, 20, 30]))
print(avg([5, 15, 25, 35, 45]))`,
          output: `20.0
25.0`,
        },
        {
          code: `def discount_price(price, discount=0.1):
    return price * (1 - discount)

print(discount_price(1000))
print(discount_price(1000, 0.25))
print(discount_price(1000, discount=0.5))`,
          output: `900.0
750.0
500.0`,
        },
        {
          code: `def stats(nums):
    return min(nums), max(nums), sum(nums) / len(nums)

lo, hi, mean = stats([3, 7, 2, 9, 4])
print(f"min={lo}, max={hi}, avg={mean}")`,
          output: 'min=2, max=9, avg=5.0',
        },
        {
          code: `def sum_all(*nums):
    return sum(nums)

print(sum_all(1, 2, 3))
print(sum_all(10, 20, 30, 40, 50))

def build_user(**fields):
    return fields

print(build_user(name="Іван", age=30, city="Київ"))`,
          output: `6
150
{'name': 'Іван', 'age': 30, 'city': 'Київ'}`,
        },
      ],
      exercises: [
        {
          task: 'Напиши функцію <code>square(x)</code>, що повертає квадрат числа. Виклич з 7.',
          starter: `def square(x):
    pass
print(square(7))
`,
          expected: '49',
          solution: `def square(x):
    return x * x
print(square(7))`,
        },
        {
          task: 'Функція <code>greet(name)</code> повертає рядок "Привіт, {name}!". Виклич з "Іван".',
          starter: `def greet(name):
    pass
print(greet("Іван"))
`,
          expected: 'Привіт, Іван!',
          solution: `def greet(name):
    return f"Привіт, {name}!"

print(greet("Іван"))`,
        },
        {
          task: 'Функція <code>is_even(n)</code> повертає True/False. Виклич з 10.',
          starter: `def is_even(n):
    pass
print(is_even(10))
`,
          expected: 'True',
          solution: `def is_even(n):
    return n % 2 == 0

print(is_even(10))`,
        },
        {
          task: 'Функція <code>vat(price, rate=0.2)</code> повертає ціну з ПДВ (price + price*rate). Виклич з price=100.',
          starter: `def vat(price, rate=0.2):
    pass
print(vat(100))
`,
          expected: '120.0',
          solution: `def vat(price, rate=0.2):
    return price * (1 + rate)

print(vat(100))`,
        },
        {
          task: 'Функція <code>fizzbuzz(n)</code>: повертає "Fizz" якщо n%3==0, "Buzz" якщо n%5==0, "FizzBuzz" якщо обидва, інакше str(n). Виклич з 15.',
          starter: `def fizzbuzz(n):
    pass
print(fizzbuzz(15))
`,
          expected: 'FizzBuzz',
          solution: `def fizzbuzz(n):
    if n % 15 == 0:
        return "FizzBuzz"
    if n % 3 == 0:
        return "Fizz"
    if n % 5 == 0:
        return "Buzz"
    return str(n)

print(fizzbuzz(15))`,
        },
        {
          task: 'Функція <code>safe_div(a, b)</code> повертає a/b, але якщо b == 0 повертає <code>None</code>. Виклич з safe_div(10, 2) і safe_div(10, 0), кожен результат з нового рядка.',
          starter: `def safe_div(a, b):
    pass

print(safe_div(10, 2))
print(safe_div(10, 0))
`,
          expected: `5.0
None`,
          solution: `def safe_div(a, b):
    return None if b == 0 else a / b

print(safe_div(10, 2))
print(safe_div(10, 0))`,
        },
        {
          task: 'Функція <code>average(*nums)</code> приймає скільки завгодно чисел і повертає середнє. Виклич з average(2, 4, 6, 8).',
          starter: `def average(*nums):
    pass
print(average(2, 4, 6, 8))
`,
          expected: '5.0',
          solution: `def average(*nums):
    return sum(nums) / len(nums)

print(average(2, 4, 6, 8))`,
        },
      ],
    },
    {
      id: 'l4-2',
      title: 'Lambda, map, filter',
      intro: 'Lambda це маленька функція на один раз, без імені. Вона потрібна, коли іншій функції треба пояснити правило. Наприклад, ті самі товари сортують то за ціною, то за рейтингом: міняється лише це правило.',
      theory: `<p>Запис: <code>lambda x: x * 2</code>. Ліворуч від двокрапки те, що функція отримує, праворуч те, що віддає. Слово <code>return</code> не пишуть.</p>
<figure data-visual="parts"></figure>
<p>Кому дають таке правило:</p>
<ul>
<li><code>map(функція, список)</code>: робить те саме з кожним елементом. <code>list(map(len, ["ab", "c"]))</code> дає <code>[2, 1]</code></li>
<li><code>filter(функція, список)</code>: лишає елементи, для яких відповідь <code>True</code>. <code>list(filter(lambda x: x &gt; 1, [1, 2, 3]))</code> дає <code>[2, 3]</code></li>
<li><code>sorted(список, key=функція)</code>: сортує за тим, що дає правило. <code>sorted(["ccc", "a", "bb"], key=len)</code> дає <code>["a", "bb", "ccc"]</code>, від найкоротшого слова</li>
<li><code>min(список, key=функція)</code> і <code>max(список, key=функція)</code>: елемент, у якого правило дає найменше чи найбільше. <code>max(["a", "bbb", "cc"], key=len)</code> дає <code>"bbb"</code>. Для словника <code>max(prices, key=prices.get)</code> дає ключ з найбільшим значенням</li>
</ul>
<p>Якщо потрібна функція вже є, дають її ім'я без дужок: <code>key=len</code>. З <code>key=str.lower</code> великі й малі літери при сортуванні вважаються однаковими.</p>
<figure data-visual="apply"></figure>
<p><code>map</code> і <code>filter</code> рахують елементи по одному, лише коли їх просять. Щоб отримати все одразу, їх загортають у <code>list(...)</code>.</p>
<p>Список словників сортують за полем: <code>key=lambda e: e["salary"]</code>. Список кортежів за другим елементом: <code>key=lambda x: x[1]</code>. Якщо правил два, їх беруть у дужки: <code>key=lambda x: (-x[1], x[0])</code>. Спершу порівнюються числа, і мінус ставить більші вперед. Якщо числа однакові, вирішує назва.</p>
<figure data-visual="key"></figure>`,
      visuals: {
        parts: { kind: 'parts', code: 'lambda x: x * 2', parts: [['lambda', 'функція без імені'], ['x', 'аргумент'], ['x * 2', 'результат, return не пишуть']] },
        apply: {
          kind: 'rows',
          setup: 'nums = [4, 7, 10, 3]',
          rows: [['nums', 'nums'], ['map(lambda x: x * 2, nums)', 'list(map(lambda x: x * 2, nums))'], ['lambda x: x > 5', '[x > 5 for x in nums]'], ['filter(lambda x: x > 5, nums)', '[x if x > 5 else GAP for x in nums]']],
        },
        key: { kind: 'frames', setup: 'staff = [{"name": "Олена", "salary": 42000}, {"name": "Петро", "salary": 38000}, {"name": "Ірина", "salary": 55000}]', from: ['staff'], ops: ['sorted(staff, key=lambda e: e["salary"])', 'max(staff, key=lambda e: e["salary"])'] },
      },
      examples: [
        {
          code: `square = lambda x: x ** 2
print(square(5))

nums = [1, 2, 3, 4, 5]
result = list(map(lambda x: x * 10, nums))
print(result)`,
          output: `25
[10, 20, 30, 40, 50]`,
        },
        {
          code: `nums = [1, 2, 3, 4, 5, 6, 7, 8]
evens = list(filter(lambda x: x % 2 == 0, nums))
print(evens)

words = ["apple", "ai", "data", "ml", "analytics"]
long_words = list(filter(lambda w: len(w) > 3, words))
print(long_words)`,
          output: `[2, 4, 6, 8]
['apple', 'data', 'analytics']`,
        },
        {
          code: `employees = [
    {"name": "Ivan", "salary": 50000},
    {"name": "Olena", "salary": 75000},
    {"name": "Petro", "salary": 60000}
]
by_salary = sorted(employees, key=lambda e: e["salary"], reverse=True)
for e in by_salary:
    print(e["name"], e["salary"])`,
          output: `Olena 75000
Petro 60000
Ivan 50000`,
        },
        {
          code: `data = [("apple", 3), ("banana", 1), ("cherry", 2)]
print(sorted(data, key=lambda x: x[1]))

words = ["data", "ai", "analytics", "ml"]
print(sorted(words, key=len))

fruits = ["banana", "Apple", "cherry"]
print(sorted(fruits))
print(sorted(fruits, key=str.lower))`,
          output: `[('banana', 1), ('cherry', 2), ('apple', 3)]
['ai', 'ml', 'data', 'analytics']
['Apple', 'banana', 'cherry']
['Apple', 'banana', 'cherry']`,
        },
      ],
      exercises: [
        {
          task: 'Створи lambda <code>cube</code>, що повертає куб числа. Виклич з 4.',
          starter: `cube = lambda 
print(cube(4))
`,
          expected: '64',
          solution: `cube = lambda x: x ** 3
print(cube(4))`,
        },
        {
          task: 'Використай map+lambda, щоб подвоїти кожне число у <code>[1, 2, 3, 4]</code>. Виведи як list.',
          starter: `nums = [1, 2, 3, 4]
# твій код
`,
          expected: '[2, 4, 6, 8]',
          solution: `nums = [1, 2, 3, 4]
print(list(map(lambda x: x*2, nums)))`,
        },
        {
          task: 'Використай filter+lambda, щоб залишити з <code>[5, 12, 8, 23, 1, 17]</code> числа >= 10.',
          starter: `nums = [5, 12, 8, 23, 1, 17]
# твій код
`,
          expected: '[12, 23, 17]',
          solution: `nums = [5, 12, 8, 23, 1, 17]
print(list(filter(lambda x: x >= 10, nums)))`,
        },
        {
          task: 'Відсортуй список рядків <code>["banana", "fig", "apple", "kiwi"]</code> за довжиною.',
          starter: `words = ["banana", "fig", "apple", "kiwi"]
# твій код
`,
          expected: `['fig', 'kiwi', 'apple', 'banana']`,
          solution: `words = ["banana", "fig", "apple", "kiwi"]
print(sorted(words, key=len))`,
        },
        {
          task: 'Відсортуй <code>[("a", 30), ("b", 10), ("c", 20)]</code> за другим елементом за спаданням.',
          starter: `pairs = [("a", 30), ("b", 10), ("c", 20)]
# твій код
`,
          expected: `[('a', 30), ('c', 20), ('b', 10)]`,
          solution: `pairs = [("a", 30), ("b", 10), ("c", 20)]
print(sorted(pairs, key=lambda x: x[1], reverse=True))`,
        },
        {
          task: 'Список словників: <code>[{"n":"A","v":5},{"n":"B","v":12},{"n":"C","v":3}]</code>. Знайди елемент з мінімальним "v" і виведи його "n".',
          starter: `data = [{"n":"A","v":5},{"n":"B","v":12},{"n":"C","v":3}]
# твій код
`,
          expected: 'C',
          solution: `data = [{"n":"A","v":5},{"n":"B","v":12},{"n":"C","v":3}]
print(min(data, key=lambda x: x["v"])["n"])`,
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
      id: 'l4-3',
      title: 'Помилки: try і except',
      intro: 'Помилка зупиняє програму на тому рядку, де сталася. Але часом це не привід усе кидати: у файлі тисяча рядків, і лише три з них зіпсовані. <code>try</code> і <code>except</code> кажуть програмі, що робити, коли не вийшло, і вона йде далі.',
      theory: `<p>Під <code>try:</code> пишуть те, що може не вийти. Під <code>except</code> з назвою помилки пишуть запасний план. Усе вийшло: запасний план не потрібен, Python його пропускає. Сталася помилка: Python кидає решту рядків під <code>try</code> і переходить до запасного плану.</p>
<figure data-visual="fail"></figure>
<p>Назва помилки стоїть в останньому рядку повідомлення. Найчастіші:</p>
<ul>
<li><code>ValueError</code>: значення не годиться, <code>int("три")</code></li>
<li><code>KeyError</code>: у словнику немає такого ключа</li>
<li><code>IndexError</code>: у списку немає такого номера</li>
<li><code>TypeError</code>: такі типи не можна поєднати, <code>"5" + 1</code></li>
<li><code>ZeroDivisionError</code>: ділення на нуль</li>
</ul>
<p>У циклі <code>try</code> пишуть усередині. Тоді зіпсований рядок пропускається, а решта рахується далі.</p>
<figure data-visual="loop"></figure>
<p>Щоб прочитати, що саме сталося, помилці дають ім'я: <code>except ValueError as exc:</code>. Тоді <code>str(exc)</code> це її текст.</p>
<p>Функція може й сама сказати «так не можна»: <code>raise ValueError("ціна має бути більше 0")</code>. Вона зупиниться з цією помилкою, а що робити далі, вирішить той, хто її викликав.</p>
<p>Назву помилки пиши завжди. Порожній <code>except:</code> ховає все підряд, і власну одруківку в коді ти теж не побачиш.</p>`,
      visuals: {
        fail: { kind: 'trace', code: `raw = "три"
try:
    qty = int(raw)
    print("це число")
except ValueError:
    qty = 0` },
        loop: {
          kind: 'rows',
          setup: `raw = ["12", "сім", "30", "-"]
good, bad = [], []
for r in raw:
    try:
        good.append(int(r))
        bad.append(GAP)
    except ValueError:
        good.append(GAP)
        bad.append(r)`,
          rows: [['raw', 'raw'], ['try: int(r)', 'good'], ['except ValueError', 'bad']],
        },
      },
      examples: [
        {
          code: `raw = "три"
try:
    qty = int(raw)
except ValueError:
    qty = 0
print(qty)`,
          output: `0`,
        },
        {
          code: `# Добрі рядки окремо, зіпсовані окремо
rows = ["120", "80", "сто", "45"]
good = []
bad = []
for r in rows:
    try:
        good.append(int(r))
    except ValueError:
        bad.append(r)
print("сума:", sum(good))
print("перевірити:", bad)`,
          output: `сума: 245
перевірити: ['сто']`,
        },
        {
          code: `# Функція піднімає помилку, а той, хто викликав, вирішує, що робити
def set_price(price):
    if price <= 0:
        raise ValueError("ціна має бути більше 0")
    return price

for p in [45, -3]:
    try:
        print(set_price(p))
    except ValueError as exc:
        print("не прийнято:", str(exc))`,
          output: `45
не прийнято: ціна має бути більше 0`,
        },
      ],
      exercises: [
        {
          task: 'Дано <code>raw = "12,5"</code>. Спробуй перетворити на <code>float</code> і вивести число. Якщо не вдалося, виведи <code>не число</code>.',
          starter: `raw = "12,5"
# твій код
`,
          expected: `не число`,
          solution: `raw = "12,5"
try:
    print(float(raw))
except ValueError:
    print("не число")`,
        },
        {
          task: 'Дано <code>values = ["10", "x", "25", "", "40"]</code>. Порахуй суму тих, що є цілими числами, решту пропусти. Виведи суму.',
          starter: `values = ["10", "x", "25", "", "40"]
total = 0
# твій код
`,
          expected: `75`,
          solution: `values = ["10", "x", "25", "", "40"]
total = 0
for v in values:
    try:
        total += int(v)
    except ValueError:
        continue
print(total)`,
        },
        {
          task: 'Напиши функцію <code>average(total, count)</code>: повертає <code>total / count</code>, а якщо <code>count</code> дорівнює нулю, повертає <code>None</code>. Скористайся <code>try</code>. Виведи <code>average(90, 4)</code> і <code>average(90, 0)</code>.',
          starter: `def average(total, count):
    return total / count

print(average(90, 4))
`,
          expected: `22.5
None`,
          solution: `def average(total, count):
    try:
        return total / count
    except ZeroDivisionError:
        return None

print(average(90, 4))
print(average(90, 0))`,
        },
        {
          task: 'Дано прайс <code>prices = {"кава": 45, "чай": 30}</code> і замовлення <code>order = ["кава", "сік", "чай"]</code>. Для кожного виведи ціну, а якщо товару в прайсі немає, виведи <code>сік: немає в прайсі</code>. Лови <code>KeyError</code>.',
          starter: `prices = {"кава": 45, "чай": 30}
order = ["кава", "сік", "чай"]
# твій код
`,
          expected: `45
сік: немає в прайсі
30`,
          solution: `prices = {"кава": 45, "чай": 30}
order = ["кава", "сік", "чай"]
for name in order:
    try:
        print(prices[name])
    except KeyError:
        print(f"{name}: немає в прайсі")`,
        },
        {
          task: 'Напиши функцію <code>check_age(age)</code>: якщо вік менший за 0, вона піднімає <code>ValueError</code> з текстом <code>вік не може бути від\'ємним</code>, інакше повертає вік. Виклич її з <code>-5</code> у <code>try</code> і виведи текст помилки.',
          starter: `def check_age(age):
    return age

print(check_age(-5))
`,
          expected: `вік не може бути від'ємним`,
          solution: `def check_age(age):
    if age < 0:
        raise ValueError("вік не може бути від'ємним")
    return age

try:
    print(check_age(-5))
except ValueError as exc:
    print(str(exc))`,
        },
      ],
    },
    {
      id: 'l4-4',
      title: 'Дати і готові лічильники',
      intro: 'Разом з Python ти отримуєш набори готових інструментів, їх треба лише підключити. Візьмемо два. <code>datetime</code> рахує з датами: скільки днів до дедлайну, який це день тижня. <code>collections</code> рахує, чого скільки, і розкладає по групах.',
      theory: `<p>Інструмент підключають на початку коду: <code>from datetime import datetime</code> означає «з набору <code>datetime</code> візьми <code>datetime</code>».</p>
<p><strong>Дата з тексту</strong>. Для програми <code>"05.03.2026"</code> це просто текст. Датою його робить <code>datetime.strptime(текст, шаблон)</code>, а шаблон каже, що де стоїть: <code>%d</code> день, <code>%m</code> місяць, <code>%Y</code> рік, <code>%H</code> години, <code>%M</code> хвилини. Текст не схожий на шаблон або такого дня немає: буде <code>ValueError</code>.</p>
<figure data-visual="parse"></figure>
<p>Що вміє дата <code>d</code>:</p>
<ul>
<li><code>d.year</code>, <code>d.month</code>, <code>d.day</code>, <code>d.hour</code>, <code>d.minute</code>: її частини, <code>d.date()</code>: сама дата без часу</li>
<li><code>d.weekday()</code>: номер дня тижня, 0 понеділок, 6 неділя</li>
<li><code>d.strftime("%d.%m.%Y")</code>: робить з дати текст, шаблон той самий</li>
<li><code>d2 - d1</code>: скільки минуло між датами. <code>(d2 - d1).days</code> у днях, <code>(d2 - d1).total_seconds() / 60</code> у хвилинах</li>
<li><code>d + timedelta(days=7)</code>: дата через тиждень, <code>timedelta</code> підключають з того самого набору</li>
</ul>
<figure data-visual="dates"></figure>
<p><strong>Counter</strong> рахує, чого скільки, однією командою: <code>Counter(words)</code>. Вийде словник: слово і скільки разів воно трапилось. Якщо слова немає, він дає 0, а не помилку. <code>.most_common(2)</code> дає дві найчастіші пари.</p>
<figure data-visual="counter"></figure>
<p><strong>defaultdict</strong> це словник, який сам заводить новий ключ. <code>defaultdict(float)</code> починає з 0.0, <code>defaultdict(int)</code> з 0, <code>defaultdict(list)</code> з порожнього списку. Тому перевіряти, чи є ключ, не треба, одразу пишуть <code>totals[city] += amount</code> чи <code>groups[city].append(name)</code>.</p>`,
      visuals: {
        parse: { kind: 'parts', setup: 'from datetime import datetime', code: 'datetime.strptime("28.06.2026", "%d.%m.%Y")', parts: [['"28.06.2026"', 'текст з датою'], ['%d', 'спершу день'], ['.', 'крапка, як у тексті'], ['%m', 'місяць'], ['%Y', 'рік з чотирьох цифр']], result: true },
        dates: { kind: 'flow', stack: true, setup: 'from datetime import datetime, timedelta\nd = datetime(2026, 6, 28)', rows: [['d', 'd.weekday()'], ['d', 'd.strftime("%Y-%m")'], ['d', '(d - datetime(2026, 6, 1)).days'], ['d', 'd + timedelta(days=7)']] },
        counter: { kind: 'flow', stack: true, setup: 'from collections import Counter\nwords = ["так", "ні", "так", "так"]', rows: [['words', 'Counter(words)'], ['Counter(words)', 'Counter(words).most_common(1)']] },
      },
      examples: [
        {
          code: `from datetime import datetime

start = datetime.strptime("01.03.2026", "%d.%m.%Y")
end = datetime.strptime("15.04.2026", "%d.%m.%Y")
print((end - start).days, "днів")
print(end.strftime("%Y-%m-%d"), "день тижня:", end.weekday())`,
          output: `45 днів
2026-04-15 день тижня: 2`,
        },
        {
          code: `from collections import Counter

complaints = ["доставка", "ціна", "доставка", "брак", "доставка", "брак"]
counts = Counter(complaints)
print(counts["доставка"], counts["колір"])
print(counts.most_common(2))`,
          output: `3 0
[('доставка', 3), ('брак', 2)]`,
        },
        {
          code: `from collections import defaultdict

orders = [("Київ", 120), ("Львів", 80), ("Київ", 50)]
totals = defaultdict(int)
by_city = defaultdict(list)
for city, amount in orders:
    totals[city] += amount
    by_city[city].append(amount)
print(dict(totals))
print(dict(by_city))`,
          output: `{'Київ': 170, 'Львів': 80}
{'Київ': [120, 50], 'Львів': [80]}`,
        },
      ],
      exercises: [
        {
          task: 'Скільки днів від <code>01.09.2026</code> до <code>25.12.2026</code>? Виведи число.',
          starter: `from datetime import datetime
# твій код
`,
          expected: `115`,
          solution: `from datetime import datetime
start = datetime.strptime("01.09.2026", "%d.%m.%Y")
end = datetime.strptime("25.12.2026", "%d.%m.%Y")
print((end - start).days)`,
        },
        {
          task: 'Зміна починається о <code>09:00</code>, працівник прийшов о <code>09:17</code>. Виведи запізнення у хвилинах цілим числом.',
          starter: `from datetime import datetime
plan = "09:00"
fact = "09:17"
# твій код
`,
          expected: `17`,
          solution: `from datetime import datetime
plan = "09:00"
fact = "09:17"
late = datetime.strptime(fact, "%H:%M") - datetime.strptime(plan, "%H:%M")
print(int(late.total_seconds() / 60))`,
        },
        {
          task: 'Дату <code>2026-06-28</code> перепиши у вигляді <code>28.06.2026</code>.',
          starter: `from datetime import datetime
raw = "2026-06-28"
# твій код
`,
          expected: `28.06.2026`,
          solution: `from datetime import datetime
raw = "2026-06-28"
print(datetime.strptime(raw, "%Y-%m-%d").strftime("%d.%m.%Y"))`,
        },
        {
          task: 'Дано міста замовлень <code>cities = ["Київ", "Львів", "Київ", "Одеса", "Київ", "Львів"]</code>. Через <code>Counter</code> виведи дві найчастіші пари.',
          starter: `from collections import Counter
cities = ["Київ", "Львів", "Київ", "Одеса", "Київ", "Львів"]
# твій код
`,
          expected: `[('Київ', 3), ('Львів', 2)]`,
          solution: `from collections import Counter
cities = ["Київ", "Львів", "Київ", "Одеса", "Київ", "Львів"]
print(Counter(cities).most_common(2))`,
        },
        {
          task: 'Дано <code>staff = [("ІТ", "Олена"), ("Склад", "Петро"), ("ІТ", "Ірина")]</code>. Збери через <code>defaultdict(list)</code> імена за відділами і виведи звичайним словником.',
          starter: `from collections import defaultdict
staff = [("ІТ", "Олена"), ("Склад", "Петро"), ("ІТ", "Ірина")]
# твій код
`,
          expected: `{'ІТ': ['Олена', 'Ірина'], 'Склад': ['Петро']}`,
          solution: `from collections import defaultdict
staff = [("ІТ", "Олена"), ("Склад", "Петро"), ("ІТ", "Ірина")]
teams = defaultdict(list)
for dept, name in staff:
    teams[dept].append(name)
print(dict(teams))`,
        },
      ],
    },
  ],
};
