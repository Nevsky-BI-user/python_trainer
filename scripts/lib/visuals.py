"""Дані для малюнків у теорії: кожне число, рядок таблиці й підпис рахує Python.

Опис малюнка лежить в уроці (lesson.visuals), результат у src/visuals/data.json.
Види й поля описано в CONTENT.md.
"""

import ast
import base64
import contextlib
import io
import json
import warnings

import trainer_explain as explain
import trainer_harness as harness

GAP = ...  # порожня клітинка в rows: елемент відсіяно


def _run(code, ns):
    with contextlib.redirect_stdout(io.StringIO()):
        exec(compile(code, "<малюнок>", "exec"), ns)


def _value(code, ns):
    return eval(compile(code.strip(), "<малюнок>", "eval"), ns)


def _shown(code, ns):
    return {"code": code, "v": explain.picture(_value(code, ns))}


def _pick(code, ns):
    """Номери елементів, які бере вираз виду x[...]."""
    node = ast.parse(code, mode="eval").body
    catcher = type("Key", (), {"__getitem__": lambda self, key: key})()
    key = ast.Expression(ast.Subscript(ast.Name("__key__", ast.Load()), node.slice, ast.Load()))
    key = eval(compile(ast.fix_missing_locations(ast.copy_location(key, node)), "<малюнок>", "eval"), {**ns, "__key__": catcher})
    return explain.picked(_value(ast.unparse(node.value), ns), key)


def parts(spec, ns):
    return {"v": explain.picture(_value(spec["code"], ns))} if spec.get("result") else {}


def cells(spec, ns):
    return {
        "base": explain.picture(_value(spec["base"], ns)),
        "show": [{**_shown(code, ns), "pick": _pick(code, ns)} for code in spec["show"]],
    }


def flow(spec, ns):
    return {"rows": [{"from": explain.picture(_value(start, ns)), **_shown(code, ns)} for start, code in spec["rows"]]}


def chain(spec, ns):
    ns["__value__"] = _value(spec["start"], ns)
    done = [explain.picture(ns["__value__"])]
    for step in spec["steps"]:
        ns["__value__"] = _value(step.replace("…", "__value__") if "…" in step else f"__value__{step}", ns)
        done.append(explain.picture(ns["__value__"]))
    return {"values": done}


def branch(spec, ns):
    done = []
    for value in spec["values"]:
        answer = explain.explain({"code": f"{spec['name']} = {value}\n{spec['code']}"})
        tests, ran = {}, []
        for step in answer["steps"][1:]:
            line = step["l"][0] - 1
            ran.append(line)
            kind = answer["pics"][step["r"][-1]["v"]]["c"][0] if step["r"] and "v" in step["r"][-1] else ""
            if spec["code"].splitlines()[line - 1].lstrip().startswith(("if ", "elif ")):
                tests[str(line)] = kind == "t"
        shown = {name: answer["pics"][i] for name, i in answer["steps"][-1]["v"] if name != spec["name"]}
        done.append({"ran": ran, "tests": tests, "vars": shown, "out": answer["out"]})
    return {"values": done}


def trace(spec, ns):
    answer = explain.explain({"code": spec["code"]})
    assert not answer["error"] and not answer["cut"], answer["error"] or "забагато кроків"
    return answer


def rows(spec, ns):
    return {
        "rows": [[label, [None if v is GAP else explain.cell(v) for v in _value(code, ns)]] for label, code in spec["rows"]],
        "then": [_shown(code, ns) for code in spec.get("then", [])],
    }


def is_spark(value):
    return type(value).__module__.startswith("pyspark")


def table(spec, ns):
    return {"v": explain.picture(_value(spec["code"], ns))}


def frames(spec, ns):
    known = {}

    def paint(value, by):
        """Колір рядка за ключем: той самий ключ має той самий колір у кожній таблиці."""
        names = by if isinstance(by, list) else [by]
        if is_spark(value) and hasattr(value, "columns") and by is not None and all(n in value.columns for n in names):
            keys = [row[0] if len(names) == 1 else tuple(row) for row in value.select(*names).collect()]
            return [None if k is None else known.setdefault(str(k), len(known)) for k in keys][: explain.MAX_ROWS]
        if by is None or is_spark(value) or not hasattr(value, "index") or isinstance(value, (list, tuple)):
            return None
        if by == "index":
            keys = list(value.index)
        elif hasattr(value, "columns") and all(n in value.columns for n in names):
            keys = list(value[by].itertuples(index=False, name=None)) if isinstance(by, list) else list(value[by])
        elif all(n in value.index.names for n in names):
            keys = list(value.index)
        else:
            return None
        return [None if k != k else known.setdefault(str(k), len(known)) for k in keys][: explain.MAX_ROWS]

    by = spec.get("paint")
    first = [(code, _value(code, ns)) for code in spec["from"]]
    data = {"from": [{"code": c, "v": explain.picture(v), "paint": paint(v, by)} for c, v in first], "ops": []}
    base = first[0][1]
    for op in spec["ops"]:
        op = {"code": op} if isinstance(op, str) else op
        scope = dict(ns)
        for name in list(scope):
            if type(scope[name]).__name__ in ("DataFrame", "Series") and not is_spark(scope[name]):
                scope[name] = scope[name].copy()
        done = {}
        if "mask" in op:
            mask = _value(op["mask"], scope)
            if is_spark(mask):  # колонка Spark це вираз: значення з'являються лише в таблиці
                value = base.filter(mask)
                done["mask"] = [row[0] for row in explain.picture(base.select(mask))["rows"]]
            else:
                value = base[mask]
                done["mask"] = [explain.cell(bool(v)) for v in mask]
            done["keep"] = [kind == "t" for kind, _ in done["mask"]]
        elif "show" in op:
            _run(op["code"], scope)
            value = _value(op["show"], scope)
        else:
            value = _value(op["code"], scope)
        if "keep" in op:
            done["keep"] = [i in set(value.index) for i in base.index]
        done.update(code=op.get("code") or op["mask"], v=explain.picture(value), paint=paint(value, by))
        if "paint" in op:
            scope["result"] = value
            done["paint"] = [known.setdefault(str(k), len(known)) for k in _value(op["paint"], scope)]
        if "fresh" in op:
            done["fresh"] = op["fresh"]
        data["ops"].append(done)
    return data


def axis(spec, ns):
    m = _value(spec["base"], ns)
    return {
        "base": explain.picture(m),
        "down": [explain.cell(v) for v in _value(spec["down"], ns)],
        "across": [explain.cell(v) for v in _value(spec["across"], ns)],
    }


def venn(spec, ns):
    a, b = _value(spec["a"], ns), _value(spec["b"], ns)
    regions = [sorted(a - b), sorted(a & b), sorted(b - a)]
    show = []
    for code in spec["show"]:
        got = _value(code, ns)
        show.append({**_shown(code, ns), "on": [bool(r) and set(r) <= got for r in regions]})
    return {"regions": [[explain.cell(v) for v in r] for r in regions], "show": show}


def groups(spec, ns):
    total, size = spec["total"], spec["size"]
    return {"full": total // size, "rest": total % size}


def _beside(target, fig, renderer, gap=13):
    """Місце для номера поруч із підписом, щоб не закривати літер."""
    box = target.get_window_extent(renderer)
    middle = (box.y0 + box.y1) / 2
    if box.height > 2 * box.width:
        return (box.x0 + box.x1) / 2, box.y1 + gap
    if type(target).__name__ == "Legend":
        area = target.axes.get_window_extent(renderer)
        return (box.x1 + gap if box.x0 - area.x0 < area.x1 - box.x1 else box.x0 - gap), middle
    return box.x0 - gap, middle


def plot(spec, ns):
    import matplotlib.pyplot as plt

    harness._configure_libraries()
    harness._close_figures()
    _run(spec["code"], ns)
    fig = plt.gcf()
    fig.set_size_inches(*spec.get("size", (6.4, 3.6)))
    fig.tight_layout()
    fig.canvas.draw()
    renderer = fig.canvas.get_renderer()
    width, height = fig.canvas.get_width_height()
    ns.update(ax=fig.axes[0], axes=fig.axes, fig=fig, plt=plt)
    marks = []
    for where, *_ in spec["marks"]:
        target = _value(where, ns)
        if isinstance(target, tuple):
            x, y = (target[2] if len(target) > 2 else fig.axes[0]).transData.transform(target[:2])
        else:
            x, y = _beside(target, fig, renderer)
        marks.append([round(100 * x / width, 1), round(100 - 100 * y / height, 1)])
    image = io.BytesIO()
    fig.savefig(image, format="png", dpi=fig.dpi * 2)
    harness._close_figures()
    data = {"size": [width, height], "marks": marks, "image": base64.b64encode(image.getvalue()).decode()}
    if "table" in spec:
        data["table"] = explain.picture(_value(spec["table"], ns))
    return data


KINDS = {f.__name__: f for f in (parts, cells, flow, chain, branch, trace, rows, table, frames, axis, venn, groups, plot)}


def visual_json(text):
    spec = json.loads(text)
    ns = {**harness._namespace([text]), "GAP": GAP}
    with warnings.catch_warnings():
        warnings.simplefilter("ignore")
        harness._configure_libraries()
        if spec.get("setup"):
            _run(spec["setup"], ns)
        return json.dumps(KINDS[spec["kind"]](spec, ns), ensure_ascii=False)
