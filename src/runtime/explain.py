"""Покроковий розбір коду: чому дорівнює кожен шматок виразу і що лежить у змінних.

Код учня переписується на рівні синтаксичного дерева: перед кожним рядком стоїть
позначка кроку, а навколо виразів обгортка, що запам'ятовує значення. Сам код при
цьому робить те саме. Значення перетворюються на «картинки»: невеликі словники, які
застосунок малює клітинками, парами чи таблицею (src/ui/values.js).

Той самий файл рахує дані для малюнків у теорії (scripts/lib/visuals.py).
"""

import ast
import contextlib
import io
import json
import sys
import types
import warnings

import trainer_harness as harness

MAX_STEPS = 200
MAX_ITEMS = 14
MAX_PAIRS = 8
MAX_ROWS = 8
MAX_COLS = 8
MAX_VARS = 12
MAX_CELL = 24
MAX_TEXT = 80


# ---- картинки значень ----

def _width(text):
    """Довжина так, як її рахує JavaScript: символ поза основною площиною займає два місця."""
    return len(text) + sum(ch > "\uffff" for ch in text)


def _cut(text, limit):
    return text if len(text) <= limit else text[: limit - 1] + "…"


def _plain(value):
    """Скаляр NumPy як звичайне значення Python."""
    if type(value).__module__ == "numpy" and hasattr(value, "item") and getattr(value, "ndim", 1) == 0:
        return value.item()
    return value


def _number(value, limit=None):
    text = repr(value)
    if limit and isinstance(value, float) and "." in text and "e" not in text:
        whole, frac = text.split(".")
        if len(frac) > limit:
            return f"{whole}.{frac[:limit]}…"
    return text


def _missing(value):
    if value is None:
        return False
    try:
        return bool(value != value)
    except Exception:  # noqa: BLE001 - масиви й дивні об'єкти не пропуски
        return type(value).__name__ == "NAType"


def cell(value):
    """Клітинка: [вид, текст]. Види: s рядок, n число, t/f логічне, x пропуск, o решта."""
    value = _plain(value)
    if value is True:
        return ["t", "True"]
    if value is False:
        return ["f", "False"]
    if value is None:
        return ["o", "None"]
    if isinstance(value, str):
        return ["s", _cut(value, MAX_CELL)]
    if type(value).__name__ in ("NaTType", "NAType"):
        return ["x", "NaT" if type(value).__name__ == "NaTType" else "NA"]
    if isinstance(value, (int, float)):
        return ["x", "NaN"] if _missing(value) else ["n", _number(value, 4)]
    if type(value).__name__ in ("Timestamp", "datetime", "datetime64"):
        text = str(value)
        return ["o", text[:-9] if text.endswith(" 00:00:00") else text]
    if type(value).__name__ in ("Period", "Interval", "Timedelta", "date"):
        return ["o", str(value)]
    return ["o", _cut(_clean_repr(value), MAX_CELL)]


def _clean_repr(value):
    try:
        text = repr(value)
    except Exception:  # noqa: BLE001
        return type(value).__name__
    return type(value).__name__ if " at 0x" in text or "\n" in text else text


def _label(value):
    return " · ".join(cell(v)[1] for v in value) if isinstance(value, tuple) else cell(value)[1]


def _table(kind, cols, index, rows, shape, names=None):
    pic = {"t": kind, "cols": cols, "index": index, "rows": rows, "shape": shape}
    if names:
        pic["names"] = names
    return pic


def _frame(df):
    part = df.iloc[:MAX_ROWS, :MAX_COLS]
    rows = [[cell(part.iat[i, j]) for j in range(part.shape[1])] for i in range(part.shape[0])]
    names = " · ".join(str(n) for n in df.index.names if n is not None)
    return _table("DataFrame", [_label(c) for c in part.columns], [_label(i) for i in part.index], rows, list(df.shape), names)


def _series(s):
    part = s.iloc[:MAX_ROWS]
    names = " · ".join(str(n) for n in s.index.names if n is not None)
    name = "" if s.name is None else _label(s.name)
    return _table("Series", [name], [_label(i) for i in part.index], [[cell(v)] for v in part], [len(s)], names)


def _spark_cell(value):
    """Порожнє й логічне так, як їх друкує show(): NULL, true, false."""
    kind, text = cell(value)
    return ["x", "NULL"] if value is None else [kind, text.lower() if isinstance(value, bool) else text]


def _spark(kind, value):
    """Таблиця Spark: рядки без номерів, бо індексу в ній немає."""
    if kind == "DataFrame":
        rows = value.collect()
        part = [[_spark_cell(v) for v in tuple(row)[:MAX_COLS]] for row in rows[:MAX_ROWS]]
        return _table(kind, value.columns[:MAX_COLS], None, part, [len(rows), len(value.columns)])
    if kind == "Row" and hasattr(value, "__fields__"):
        return {"t": kind, "pairs": [[["o", name], cell(v)] for name, v in list(zip(value.__fields__, value))[:MAX_PAIRS]], "n": len(value), "groups": True}
    if kind == "GroupedData":
        rows = value.count().collect()
        return {"t": kind, "pairs": [[["o", _label(tuple(row)[:-1])], cell(row[-1])] for row in rows[:MAX_PAIRS]], "n": len(rows), "groups": True}
    return {"t": kind, "c": ["o", _cut(_clean_repr(value), MAX_TEXT)]}


def _seq(kind, values, total):
    return {"t": kind, "items": [cell(v) for v in values], "n": total}


def picture(value):
    """Опис значення для малювання. Ітератори не чіпаються, щоб не з'їсти їхні елементи."""
    kind = type(value).__name__
    module = type(value).__module__.split(".")[0]
    plain = _plain(value)
    if plain is None or isinstance(plain, (bool, int, float, complex)):
        return {"t": kind, "c": ["x", "NaN"] if _missing(plain) else [cell(plain)[0], _number(plain)]}
    if isinstance(plain, str):
        return {"t": "str", "c": ["s", _cut(plain, MAX_TEXT)], "n": len(plain)}
    if module == "pyspark":
        return _spark(kind, value)
    if isinstance(value, (list, tuple)):
        if value and len(value) <= MAX_ROWS and all(hasattr(v, "__fields__") for v in value) and len(value[0]) <= MAX_COLS:
            return _table(kind, list(value[0].__fields__), [str(i) for i in range(len(value))], [[cell(v) for v in row] for row in value], [len(value), len(value[0])])
        if value and len(value) <= MAX_ROWS and all(isinstance(v, dict) for v in value):
            cols = list(dict.fromkeys(k for v in value for k in v))
            if len(cols) <= MAX_COLS and any(len(v) > 1 for v in value):
                rows = [[cell(v[c]) if c in v else ["o", ""] for c in cols] for v in value]
                return _table(kind, [str(c) for c in cols], [str(i) for i in range(len(value))], rows, [len(value), len(cols)])
        if value and len(value) <= MAX_ROWS and all(isinstance(v, list) and len(v) == len(value[0]) for v in value) and 0 < len(value[0]) <= MAX_COLS:
            return _table(kind, [str(i) for i in range(len(value[0]))], [str(i) for i in range(len(value))], [[cell(v) for v in row] for row in value], [len(value), len(value[0])])
        return _seq(kind, value[:MAX_ITEMS], len(value))
    if isinstance(value, (set, frozenset)):
        items = sorted(value, key=lambda v: (str(type(v)), v) if isinstance(v, (int, float, str)) else (str(type(v)), repr(v)))
        return _seq(kind, items[:MAX_ITEMS], len(value))
    if isinstance(value, dict):
        inner = list(value.values())
        if inner and len(value) <= MAX_ROWS and all(isinstance(v, dict) and v for v in inner):
            cols = list(dict.fromkeys(k for v in inner for k in v))
            if len(cols) <= MAX_COLS:
                rows = [[cell(v[c]) if c in v else ["o", ""] for c in cols] for v in inner]
                return _table(kind, [_label(c) for c in cols], [_label(k) for k in value], rows, [len(value), len(cols)])
        pairs = [[cell(k), cell(v)] for k, v in list(value.items())[:MAX_PAIRS]]
        return {"t": kind, "pairs": pairs, "n": len(value)}
    if isinstance(value, range) or kind in ("dict_keys", "dict_values", "dict_items"):
        return _seq(kind, [v for _, v in zip(range(MAX_ITEMS), value)], len(value))
    if module == "numpy" and kind == "ndarray":
        if value.ndim == 1:
            return _seq(kind, list(value[:MAX_ITEMS]), len(value))
        if value.ndim == 2:
            part = value[:MAX_ROWS, :MAX_COLS]
            return _table(kind, [str(i) for i in range(part.shape[1])], [str(i) for i in range(part.shape[0])], [[cell(v) for v in row] for row in part], list(value.shape))
        return {"t": kind, "c": ["o", f"форма {value.shape}"]}
    if module == "pandas":
        if kind == "DataFrame":
            return _frame(value)
        if kind == "Series":
            return _series(value)
        if hasattr(value, "ngroups") and hasattr(value, "size") and "GroupBy" in kind:
            sizes = value.size()
            if type(sizes).__name__ == "Series":
                return {"t": kind, "pairs": [[["o", _label(k)], ["n", str(int(n))]] for k, n in list(sizes.items())[:MAX_PAIRS]], "n": len(sizes), "groups": True}
        if hasattr(value, "tolist") and hasattr(value, "nlevels"):
            return _seq(kind, list(value[:MAX_ITEMS]), len(value))
    if isinstance(value, (types.FunctionType, types.BuiltinFunctionType, type)):
        return {"t": "function" if not isinstance(value, type) else "type", "c": ["o", getattr(value, "__name__", kind)]}
    return {"t": kind, "c": cell(value) if module in ("pandas", "datetime") else ["o", _cut(_clean_repr(value), MAX_TEXT)]}


def picked(base, key):
    """Номери елементів, які дістає base[key], у тому порядку, в якому їх бере Python."""
    if isinstance(base, (str, list, tuple, range)) and isinstance(key, (int, slice)) and not isinstance(key, bool):
        got = range(len(base))[key]
        return list(got) if isinstance(key, slice) else [got]
    if type(base).__module__ == "numpy" and getattr(base, "ndim", 0) in (1, 2):
        numpy = sys.modules["numpy"]
        return numpy.ravel(numpy.arange(base.size).reshape(base.shape)[key]).tolist()
    if isinstance(base, dict):
        keys = list(base)
        return [keys.index(key)] if key in base else []
    return None


# ---- запис кроків ----

SILENT = (ast.Import, ast.ImportFrom, ast.FunctionDef, ast.AsyncFunctionDef, ast.ClassDef, ast.Pass, ast.Global, ast.Nonlocal)


class Recorder:
    def __init__(self, out):
        self.out = out
        self.steps = []
        self.pics = []
        self.known = {}
        self.nodes = []
        self.names = set()
        self.bases = {}
        self.comps = {}
        self.lazy = []
        self.lines = {}
        self.current = None
        self.seen_out = 0
        self.full = False

    # картинки складаються в один перелік: однакові значення не повторюються
    def pic(self, value):
        try:
            data = picture(value)
        except Exception:  # noqa: BLE001 - дивний об'єкт не має ламати розбір
            data = {"t": type(value).__name__, "c": ["o", type(value).__name__]}
        key = json.dumps(data, ensure_ascii=False)
        if key not in self.known:
            self.known[key] = len(self.pics)
            self.pics.append(data)
        return self.known[key]

    def variables(self, frame):
        found = []
        for name, value in list(frame.f_locals.items()):
            if name not in self.names or name.startswith("__") or isinstance(value, (types.ModuleType, types.FunctionType, types.BuiltinFunctionType, type)):
                continue
            found.append([name, self.pic(value)])
        return found[-MAX_VARS:]

    def _open(self, frame, lines, again=False):
        if len(self.steps) >= MAX_STEPS:
            self.full = True
            return
        depth, outer = 0, frame.f_back
        while outer is not None:
            depth += outer.f_code.co_filename == harness.USER_FILE
            outer = outer.f_back
        step = {"l": lines, "r": [], "v": self.variables(frame), "o": _width(self.out.getvalue())}
        if depth:
            step["d"] = depth
        if frame.f_code.co_name != "<module>":
            step["f"] = frame.f_code.co_name
        if again:
            step["again"] = True
        self.steps.append(step)
        self.current = frame
        self.lines[id(frame)] = (len(self.steps) - 1, lines, frame)  # кадр живий, тож id не повториться

    def _close(self, frame):
        """Змінні після рядка відомі лише перед наступним рядком тієї самої функції."""
        last = self.lines.get(id(frame))
        if last:
            step = self.steps[last[0]]
            step["v"] = self.variables(frame)

    def step(self, first=None, last=None):
        if self.full:
            return None
        frame = sys._getframe(1)
        self._close(frame)
        if first is not None:
            self._open(frame, [first, last])
        return None

    def turn(self, first, last):
        """Черговий оберт циклу for: перший доповнює крок із заголовком циклу."""
        if self.full:
            return
        frame = sys._getframe(1)
        index, lines, _ = self.lines.get(id(frame), (None, None, None))
        if index is not None and lines == [first, last] and "i" not in self.steps[index] and index == len(self.steps) - 1:
            self._close(frame)
            self.steps[index]["i"] = 1
            return
        self._open(frame, [first, last])
        if self.full:
            return
        step = self.steps[-1]
        before = next((s for s in reversed(self.steps[:-1]) if s["l"] == step["l"] and s.get("d") == step.get("d") and "again" not in s), {})
        step["i"] = before.get("i", 0) + 1

    def _add(self, frame, rec):
        if self.full:
            return
        if self.current is not frame:
            known = self.lines.get(id(frame))
            if known is None:
                return
            self._open(frame, known[1], again=True)
            if self.full:
                return
        self.steps[-1]["r"].append(rec)

    def _printed(self):
        text = self.out.getvalue()
        fresh, self.seen_out = text[self.seen_out:], len(text)
        if self.steps:
            self.steps[-1]["o"] = _width(text)
        return fresh

    def _flush(self, frame):
        for node in self.lazy:
            rows = self.comps.pop(node, None)
            if rows and rows["cols"]:
                self._add(frame, {"n": node, "rows": self._rows(rows)})
        self.lazy = []

    def value(self, node, value):
        if self.full:
            return value
        frame = sys._getframe(1)
        self._flush(frame)
        rec = {"n": node}
        fresh = self._printed()
        base = self.bases.pop(node, None)
        if value is None:
            if fresh:
                rec["out"] = harness._clip(fresh)[0][:400]
            elif base is not None and isinstance(base[0], (list, dict, set)):
                rec["self"] = self.pic(base[0])
            else:
                rec["v"] = self.pic(value)
        elif isinstance(value, (types.ModuleType, types.FunctionType, types.BuiltinFunctionType, types.MethodType, type)):
            return value
        else:
            rec["v"] = self.pic(value)
        self._add(frame, rec)
        return value

    def name(self, node, value):
        """Проста змінна всередині виразу: значення підставляється в його текст."""
        if not self.full:
            plain = _plain(value)
            if plain is None or isinstance(plain, (bool, int, float)) or (isinstance(plain, str) and len(plain) <= MAX_CELL):
                self._add(sys._getframe(1), {"n": node, "name": True, "v": self.pic(value)})
        return value

    def base(self, node, value):
        self.bases[node] = [value]
        return value

    def sub(self, node, base, key):
        result = base[key]
        if self.full:
            return result
        frame = sys._getframe(1)
        self._flush(frame)
        rec = {"n": node, "v": self.pic(result)}
        try:
            pick = picked(base, key)
        except Exception:  # noqa: BLE001
            pick = None
        if pick is not None and len(base) <= MAX_ITEMS and getattr(base, "ndim", 1) == 1:
            rec["base"] = self.pic(base)
            rec["pick"] = pick
        self._add(frame, rec)
        return result

    # вирази виду [x * 2 for x in nums if x > 0]: стовпчик на кожен елемент
    def items(self, node, iterable, lazy):
        self.comps[node] = {"cols": [], "labels": self.nodes[node]["parts"]}
        if lazy:
            self.lazy.append(node)
        return self._feed(node, iterable)

    def _feed(self, node, iterable):
        for item in iterable:
            comp = self.comps.get(node)
            if comp is not None and len(comp["cols"]) < MAX_ITEMS:
                comp["cols"].append({"x": cell(item)})
            elif comp is not None:
                comp["cut"] = True
            yield item

    def part(self, node, key, value):
        comp = self.comps.get(node)
        if comp and comp["cols"] and not comp.get("cut"):
            comp["cols"][-1][key] = cell(bool(value)) if key.startswith("if") else cell(value)
        return value

    def _rows(self, comp):
        return [[label, [col.get(key) for col in comp["cols"]]] for key, label in comp["labels"]]

    def comp(self, node, value):
        rows = self.comps.pop(node, None)
        if not self.full:
            frame = sys._getframe(1)
            rec = {"n": node, "v": self.pic(value)}
            if rows and rows["cols"]:
                rec["rows"] = self._rows(rows)
            self._add(frame, rec)
        return value


class Rewriter(ast.NodeTransformer):
    """Обгортає вирази і ставить позначки кроків. Зміст коду не міняється."""

    WRAP = (ast.BinOp, ast.BoolOp, ast.Compare, ast.IfExp, ast.JoinedStr)

    def __init__(self, rec, source):
        self.rec = rec
        self.lines = source.splitlines()
        self.source = source
        self.starts = [0]
        for line in self.lines:
            self.starts.append(self.starts[-1] + _width(line) + 1)

    def offset(self, line, col):
        text = self.lines[line - 1] if line <= len(self.lines) else ""
        return self.starts[line - 1] + _width(text.encode()[:col].decode(errors="ignore"))

    def text(self, node):
        return ast.get_source_segment(self.source, node) or ""

    def node(self, node, **extra):
        self.rec.nodes.append({
            "from": self.offset(node.lineno, node.col_offset),
            "to": self.offset(node.end_lineno, node.end_col_offset),
            "k": type(node).__name__,
            **extra,
        })
        return len(self.rec.nodes) - 1

    def hook(self, method, *args, at):
        call = ast.Call(ast.Attribute(ast.Name("__steps__", ast.Load()), method, ast.Load()), [a if isinstance(a, ast.AST) else ast.Constant(a) for a in args], [])
        return ast.fix_missing_locations(ast.copy_location(call, at))

    # ---- рядки ----

    def body(self, stmts, tail=False):
        done = []
        for stmt in stmts:
            silent = isinstance(stmt, SILENT) or (isinstance(stmt, ast.Expr) and isinstance(stmt.value, ast.Constant))
            if not silent and not isinstance(stmt, ast.While):
                done.append(ast.copy_location(ast.Expr(self.hook("step", *self.head(stmt), at=stmt)), stmt))
            done.append(self.visit(stmt))
        if tail and done:
            done.append(ast.copy_location(ast.Expr(self.hook("step", at=stmts[-1])), stmts[-1]))
        return done

    def head(self, stmt):
        """Рядки, які світяться на кроці: у складеної інструкції лише заголовок."""
        last = stmt.end_lineno
        if isinstance(stmt, (ast.For, ast.AsyncFor)):
            last = stmt.iter.end_lineno
        elif isinstance(stmt, (ast.If, ast.While)):
            last = stmt.test.end_lineno
        elif isinstance(stmt, (ast.With, ast.AsyncWith, ast.Try, ast.Match)):
            last = stmt.lineno
        return stmt.lineno, last

    def visit_Module(self, node):
        node.body = self.body(node.body, tail=True)
        return node

    def visit_FunctionDef(self, node):
        doc = node.body[:1] if ast.get_docstring(node, clean=False) is not None else []
        rest = node.body[len(doc):]
        node.body = doc + (self.body(rest, tail=True) if rest else [])
        return node

    visit_AsyncFunctionDef = visit_FunctionDef

    def visit_ClassDef(self, node):
        node.body = [self.visit(s) if isinstance(s, ast.FunctionDef) else s for s in node.body]
        return node

    def visit_If(self, node):
        node.test = self.visit(node.test)
        node.body = self.body(node.body)
        node.orelse = self.body(node.orelse)
        return node

    def visit_For(self, node):
        first, last = self.head(node)
        node.iter = self.visit(node.iter)
        turn = ast.copy_location(ast.Expr(self.hook("turn", first, last, at=node)), node)
        node.body = [turn, *self.body(node.body, tail=True)]
        node.orelse = self.body(node.orelse)
        return node

    def visit_While(self, node):
        step = self.hook("step", *self.head(node), at=node.test)
        node.test = ast.copy_location(ast.BoolOp(ast.Or(), [step, self.visit(node.test)]), node.test)
        node.body = self.body(node.body, tail=True)
        node.orelse = self.body(node.orelse)
        return node

    def visit_With(self, node):
        node.body = self.body(node.body)
        return node

    def visit_Try(self, node):
        node.body = self.body(node.body)
        for handler in node.handlers:
            handler.body = self.body(handler.body)
        node.orelse = self.body(node.orelse)
        node.finalbody = self.body(node.finalbody)
        return node

    def visit_Match(self, node):
        node.subject = self.visit(node.subject)
        for case in node.cases:
            case.body = self.body(case.body)
        return node

    def visit_Assign(self, node):
        node.value = self.visit(node.value)
        return node

    visit_AugAssign = visit_Assign

    def visit_AnnAssign(self, node):
        if node.value is not None:
            node.value = self.visit(node.value)
        return node

    def visit_Delete(self, node):
        return node

    # ---- вирази ----

    def visit_Name(self, node):
        if not isinstance(node.ctx, ast.Load):
            return node
        self.rec.names.add(node.id)
        return self.hook("name", self.node(node), node, at=node)

    def visit_Lambda(self, node):
        return node

    def visit_NamedExpr(self, node):
        node.value = self.visit(node.value)
        return node

    def visit_JoinedStr(self, node):
        number = self.node(node)
        for part in node.values:
            if isinstance(part, ast.FormattedValue) and not isinstance(part.value, ast.Name):
                part.value = self.visit(part.value)
        return self.hook("value", number, node, at=node)

    def visit_UnaryOp(self, node):
        if isinstance(node.operand, ast.Constant):
            return node
        number = self.node(node)
        node.operand = self.visit(node.operand)
        return self.hook("value", number, node, at=node)

    def generic_visit(self, node):
        if isinstance(node, self.WRAP):
            number = self.node(node)
            super().generic_visit(node)
            return self.hook("value", number, node, at=node)
        return super().generic_visit(node)

    def visit_Attribute(self, node):
        if not isinstance(node.ctx, ast.Load):
            return node
        number = self.node(node)
        node.value = self.visit(node.value)
        return self.hook("value", number, node, at=node)

    def visit_Call(self, node):
        func = node.func
        name = func.attr if isinstance(func, ast.Attribute) else func.id if isinstance(func, ast.Name) else ""
        number = self.node(node, fn=name, at=self.offset(func.end_lineno, func.end_col_offset) - len(name))
        if isinstance(func, ast.Attribute):
            func.value = self.hook("base", number, self.visit(func.value), at=func.value)
        elif not isinstance(func, ast.Name):
            node.func = self.visit(func)
        node.args = [self.visit(a) for a in node.args]
        for keyword in node.keywords:
            keyword.value = self.visit(keyword.value)
        return self.hook("value", number, node, at=node)

    def visit_Starred(self, node):
        node.value = self.visit(node.value)
        return node

    def key(self, node):
        """Зріз поза дужками пишеться як slice(...)."""
        if isinstance(node, ast.Slice):
            ends = [self.visit(e) if e is not None else ast.Constant(None) for e in (node.lower, node.upper, node.step)]
            return ast.fix_missing_locations(ast.copy_location(ast.Call(ast.Attribute(ast.Name("__steps__", ast.Load()), "slice", ast.Load()), ends, []), node))
        if isinstance(node, ast.Tuple):
            node.elts = [self.key(e) for e in node.elts]
            return node
        return self.visit(node)

    def visit_Subscript(self, node):
        if not isinstance(node.ctx, ast.Load):
            return node
        number = self.node(node)
        return self.hook("sub", number, self.visit(node.value), self.key(node.slice), at=node)

    def comprehension(self, node):
        first = node.generators[0]
        lazy = isinstance(node, ast.GeneratorExp)
        labels = [("x", self.text(first.target))]
        labels += [(f"if{i}", self.text(cond)) for i, cond in enumerate(first.ifs)]
        if isinstance(node, ast.DictComp):
            labels += [("k", self.text(node.key)), ("e", self.text(node.value))]
        elif self.text(node.elt) != labels[0][1]:
            labels.append(("e", self.text(node.elt)))
        number = self.node(node, parts=labels)
        source = self.visit(first.iter)
        if len(node.generators) == 1:
            first.iter = self.hook("items", number, source, lazy, at=first.iter)
            first.ifs = [self.hook("part", number, f"if{i}", cond, at=cond) for i, cond in enumerate(first.ifs)]
            if isinstance(node, ast.DictComp):
                node.key = self.hook("part", number, "k", node.key, at=node.key)
                node.value = self.hook("part", number, "e", node.value, at=node.value)
            else:
                node.elt = self.hook("part", number, "e", node.elt, at=node.elt)
        else:
            first.iter = source
        return node if lazy else self.hook("comp", number, node, at=node)

    visit_ListComp = visit_SetComp = visit_DictComp = visit_GeneratorExp = comprehension


Recorder.slice = staticmethod(slice)


def explain(payload):
    """Виконує код і повертає кроки. Преамбула виконується мовчки, як у звичайному запуску."""
    code = payload.get("code", "")
    prelude = payload.get("prelude") or []
    harness._preload([code, *prelude])
    ns = harness._namespace([code, *prelude])
    answer = {"steps": [], "pics": [], "nodes": [], "out": "", "error": None, "errorLine": None, "cut": False, "images": []}
    harness._close_figures()

    failure = None
    out = io.StringIO()
    rec = Recorder(out)
    with warnings.catch_warnings(), contextlib.redirect_stdout(io.StringIO()), contextlib.redirect_stderr(io.StringIO()):
        harness._configure_libraries()
        for index, block in enumerate(prelude):
            exec(compile(block, f"<підготовка {index + 1}>", "exec"), ns)
        harness._close_figures()
        harness._register_source(harness.USER_FILE, code)
        try:
            tree = ast.parse(code, harness.USER_FILE)
            rec.names = {n.id for n in ast.walk(tree) if isinstance(n, ast.Name)} | {a.arg for a in ast.walk(tree) if isinstance(a, ast.arg)}
            tree = ast.fix_missing_locations(Rewriter(rec, code).visit(tree))
            ns["__steps__"] = rec
            with contextlib.redirect_stdout(out):
                exec(compile(tree, harness.USER_FILE, "exec"), ns)
        except BaseException as exc:  # noqa: BLE001 - помилку показує останній крок
            failure = exc
        try:
            answer["images"] = harness._grab_images()
        except Exception:  # noqa: BLE001
            pass

    if failure is not None:
        answer["error"] = harness._format_error(failure, harness.USER_FILE).strip().splitlines()[-1]
        frames = [f for f in harness.traceback.extract_tb(failure.__traceback__) if f.filename == harness.USER_FILE]
        answer["errorLine"] = getattr(failure, "lineno", None) if isinstance(failure, SyntaxError) else frames[-1].lineno if frames else None
    answer.update(steps=rec.steps, pics=rec.pics, nodes=[{k: v for k, v in n.items() if k != "parts"} for n in rec.nodes], out=harness._clip(out.getvalue())[0], cut=rec.full)
    return answer
