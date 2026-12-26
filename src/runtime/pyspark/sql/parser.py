"""Розбір Spark SQL. Спершу текст читається цілком, далі з нього будуються ті самі DataFrame.

Кожна частина запиту стає функцією від місця, де шукати таблиці: ctx(назва, версія) -> DataFrame.
"""

import re

from ..errors import AnalysisException, ParseException, unresolved_column, unsupported
from . import functions as F
from .catalog import RANKED, RULES, TOTALS
from .column import Column, bare, lit
from .expr import FAR, ONE, Node, pretty, to_day, to_time
from .types import DecimalType, parse_type

TOKEN = re.compile(
    r"(?P<skip>\s+|--[^\n]*|/\*.*?\*/)|(?P<text>'(?:[^'\\]|\\.|'')*'|\"(?:[^\"\\]|\\.|\"\")*\")|(?P<quoted>`[^`]+`)"
    r"|(?P<number>\d+\.\d*(?:[eE][+-]?\d+)?|\.\d+(?:[eE][+-]?\d+)?|\d+[eE][+-]?\d+|\d+L\b|\d+(?!\w))|(?P<word>\w+)|(?P<sign><=>|<>|!=|<=|>=|==|\|\||::|=>|.)",
    re.S,
)
STOP = set("from where group having order limit union intersect except minus on using join inner left right full cross semi anti natural when then else end and or not as "
           "offset set values lateral window tablesample pivot unpivot".split())
MORE = {  # аргументи, які Spark дописує сам: SELECT round(x) підписано round(x, 0)
    "round": (0,), "bround": (0,), "split": (None, -1), "regexp_replace": (None, None, 1), "locate": (None, 1), "lag": (1, None), "lead": (1, None),
    "percentile_approx": (None, 10000), "approx_percentile": (None, 10000), "months_between": (None, True), "sort_array": (True,), "regexp_extract": (None, 1),
}

LOUD = {n: n.upper() for n in ("power", "sqrt", "exp", "log", "log10", "ceil", "floor", "signum")}  # ці назви Spark підписує великими


class Parser:
    def __init__(self, text, params=None):
        self.text, self.tokens, self.i, self.params = text, [], 0, params or {}
        for m in TOKEN.finditer(text):
            if m.lastgroup != "skip":
                self.tokens.append((m.lastgroup, m[0], m.start()))
        self.tokens.append(("end", "", len(text)))

    # ---- кроки по тексту ----

    @property
    def word(self):
        kind, text, _ = self.tokens[self.i]
        return text.lower() if kind in ("word", "sign") else None

    def ahead(self, k=1):
        kind, text, _ = self.tokens[min(self.i + k, len(self.tokens) - 1)]
        return text.lower() if kind in ("word", "sign") else None

    def fail(self, at=None, note=None):
        kind, text, pos = self.tokens[self.i if at is None else at]
        what = "end of input" if kind == "end" else f"'{text}'"
        raise self.problem(note or f"[PARSE_SYNTAX_ERROR] Syntax error at or near {what}. SQLSTATE: 42601", pos)

    def problem(self, note, pos):
        line = self.text.count("\n", 0, pos) + 1
        col = pos - (self.text.rfind("\n", 0, pos) + 1)
        rows = self.text.split("\n")
        rows.insert(line, "-" * col + "^^^")
        return ParseException(f"\n{note} (line {line}, pos {col})\n\n== SQL ==\n" + "\n".join(rows) + "\n")

    def take(self, *words):
        """Забирає наступні слова, якщо вони саме такі."""
        if all(self.ahead(k) == w for k, w in enumerate(words)):
            self.i += len(words)
            return True
        return False

    def need(self, *words):
        for w in words:
            if not self.take(w):
                self.fail()

    def one_of(self, *words):
        for w in words:
            if self.take(w):
                return w
        return None

    def name(self):
        kind, text, pos = self.tokens[self.i]
        if kind == "quoted":
            self.i += 1
            return text[1:-1]
        if kind != "word":
            self.fail()
        if not text.isascii():
            raise self.problem(
                f"[INVALID_IDENTIFIER] The unquoted identifier {text} is invalid and must be back quoted as: `{text}`.\n"
                "Unquoted identifiers can only contain ASCII letters ('a' - 'z', 'A' - 'Z'), digits ('0' - '9'), and underbar ('_').\n"
                "Unquoted identifiers must also not start with a digit.\nDifferent data sources and meta stores may impose additional restrictions on valid identifiers. SQLSTATE: 42602", pos)
        self.i += 1
        return text

    def path(self):
        parts = [self.name()]
        while self.take("."):
            parts.append(self.name())
        return ".".join(parts)

    def listed(self, one):
        out = [one()]
        while self.take(","):
            out.append(one())
        return out

    def finish(self):
        self.take(";")
        kind, text, _ = self.tokens[self.i]
        if kind != "end":
            self.fail(note=f"[PARSE_SYNTAX_ERROR] Syntax error at or near '{text}': extra input '{text}'. SQLSTATE: 42601")

    # ---- вирази ----

    def expression(self):
        left = self.conjunction()
        while self.take("or"):
            left = left | self.conjunction()
        return left

    def conjunction(self):
        left = self.negation()
        while self.take("and"):
            left = left & self.negation()
        return left

    def negation(self):
        return ~self.negation() if self.take("not") or self.take("!") else self.comparison()

    def comparison(self):
        left = self.sum()
        while True:
            sign = self.one_of("=", "==", "<=>", "<>", "!=", "<=", ">=", "<", ">")
            if sign:
                right = self.sum()
                left = ~(left == right) if sign in ("<>", "!=") else left._infix(right, "=" if sign == "==" else sign)
                continue
            if self.take("is"):
                no = self.take("not")
                if self.take("null"):
                    left = left.isNotNull() if no else left.isNull()
                elif self.word in ("true", "false"):
                    left = left.eqNullSafe(self.one_of("true", "false") == "true")
                    left = ~left if no else left
                else:
                    self.need("distinct", "from")
                    left = left.eqNullSafe(self.sum())
                    left = left if no else ~left
                continue
            no = self.word == "not" and self.ahead() in ("in", "between", "like", "ilike", "rlike", "regexp")
            self.i += no
            if self.take("in"):
                self.need("(")
                if self.word in ("select", "with"):
                    left = Column(Node("insub", (left._e,), self.query()))
                else:
                    left = left.isin(self.listed(self.expression))
                self.need(")")
            elif self.take("between"):
                low = self.sum()
                self.need("and")
                left = Column(Node("fn", (left._e, low._e, self.sum()._e), "between"))
            elif word := self.one_of("like", "ilike", "rlike", "regexp"):
                right = self.sum()
                left = left.like(right) if word == "like" else left.ilike(right) if word == "ilike" else left.rlike(right)
            elif no:
                self.fail()
            else:
                return left
            left = ~left if no else left

    def sum(self):
        left = self.product()
        while sign := self.one_of("+", "-", "||"):
            right = self.product()
            left = F.concat(left, right) if sign == "||" else left._infix(right, sign)
        return left

    def product(self):
        left = self.unary()
        while sign := self.one_of("*", "/", "%", "div"):
            left = left._infix(self.unary(), sign)
        return left

    def unary(self):
        if self.take("-"):
            if self.tokens[self.i][0] == "number":
                value = self.number()
                return lit(-value._e.info[0])
            return Column(Node("fn", (self.unary()._e,), "minus"))
        return Column(Node("fn", (self.unary()._e,), "plus")) if self.take("+") else self.suffix(self.primary())

    def suffix(self, value):
        while True:
            if self.take("["):
                value = value.getItem(self.expression())
                self.need("]")
            elif self.take("::"):
                value = value.cast(self.type())
            elif self.word == "." and value._e.op != "star":
                self.i += 1
                value = value.getField(self.name())
            else:
                return value

    def number(self):
        import decimal

        text = self.tokens[self.i][1]
        self.i += 1
        if "e" in text.lower():
            return lit(float(text))
        if "." in text:
            d = decimal.Decimal(text)
            return Column(Node("lit", (), (d, DecimalType(max(len(d.as_tuple().digits), -d.as_tuple().exponent), -d.as_tuple().exponent))))
        return lit(int(text.rstrip("L")))

    def string(self):
        text = self.tokens[self.i][1]
        self.i += 1
        quote = text[0]
        return re.sub(r"\\(.)", lambda m: {"n": "\n", "t": "\t", "r": "\r", "%": "\\%", "_": "\\_"}.get(m[1], m[1]), text[1:-1].replace(quote * 2, quote), flags=re.S)

    def type(self):
        start = self.tokens[self.i][2]
        at = self.i
        self.name()
        for opened, closed in (("<", ">"), ("(", ")")):
            if self.word == opened:
                depth = 0
                while True:
                    depth += (self.word == opened) - (self.word == closed)
                    self.i += 1
                    if depth == 0:
                        break
                    if self.tokens[self.i][0] == "end":
                        self.fail()
        text = self.text[start:self.tokens[self.i][2]].strip()
        kind = parse_type(text)
        if kind is None:
            self.fail(at, f'[UNSUPPORTED_DATATYPE] Unsupported data type "{text.upper()}". SQLSTATE: 0A000')
        return kind

    def primary(self):
        kind, text, _ = self.tokens[self.i]
        if kind == "number":
            return self.number()
        if kind == "text":
            value = self.string()
            while self.tokens[self.i][0] == "text":
                value += self.string()
            return lit(value)
        if kind == "quoted":
            return self.column()
        if self.take("("):
            if self.word in ("select", "with"):
                value = Column(Node("sub", (), self.query()))
            else:
                value = self.expression()
                if self.word == ",":
                    value = F.struct(value, *[self.expression() for _ in iter(lambda: self.take(","), False)])
            self.need(")")
            return value
        if self.take("*"):
            return Column(Node("star", (), None))
        if text in (":", "?"):
            return self.param()
        if kind != "word" or text.lower() in STOP - {"left", "right", "values", "window", "set", "offset"} and self.ahead() != "(":
            self.fail()
        word = text.lower()
        if word in ("true", "false", "null"):
            self.i += 1
            return lit({"true": True, "false": False}.get(word))
        if self.take("case"):
            return self.case()
        if word in ("date", "timestamp") and self.tokens[self.i + 1][0] == "text":
            self.i += 1
            text = self.string()
            value = (to_day if word == "date" else to_time)(text)
            if value is None:
                self.fail(self.i - 1, f'[INVALID_TYPED_LITERAL] The value of the typed literal "{word.upper()}" is invalid: \'{text}\'. SQLSTATE: 42604')
            return lit(value)
        if word == "interval" and self.ahead() != "(":
            raise unsupported("INTERVAL у SQL")
        if word in ("current_date", "current_timestamp") and self.ahead() != "(":
            self.i += 1
            return getattr(F, word)()
        if self.ahead() == "(":
            return self.function()
        return self.column()

    def param(self):
        """Значення з args: :name зі словника або ? зі списку, по черзі."""
        pos, named = self.tokens[self.i][2], self.take(":")
        if not named:
            self.i += 1
        key = self.name() if named else sum(1 for kind, text, at in self.tokens if text == "?" and at < pos)
        known = self.params if isinstance(self.params, dict) else dict(enumerate(self.params))
        if key not in known:
            raise AnalysisException(
                f"[UNBOUND_SQL_PARAMETER] Found the unbound parameter: {key if named else f'_{pos}'}. Please, fix `args` and provide a mapping of the parameter to either a SQL literal "
                "or collection constructor functions such as `map()`, `array()`, `struct()`. SQLSTATE: 42P02")
        return known[key] if isinstance(known[key], Column) else lit(known[key])

    def column(self):
        parts = [self.name()]
        while self.word == ".":
            self.i += 1
            if self.take("*"):
                return Column(Node("star", (), ".".join(parts)))
            parts.append(self.name())
        return Column(Node("col", (), tuple(parts)))

    def case(self):
        subject = None if self.word == "when" else self.expression()
        out = None
        while self.take("when"):
            test = self.expression()
            self.need("then")
            value = self.expression()
            test = test if subject is None else subject == test
            out = F.when(test, value) if out is None else out.when(test, value)
        if out is None:
            self.fail()
        if self.take("else"):
            out = out.otherwise(self.expression())
        self.need("end")
        return out

    def function(self):
        at, name = self.i, self.name().lower()
        self.need("(")
        if name in ("cast", "try_cast"):
            value = self.expression()
            self.need("as")
            value = value.cast(self.type())
            self.need(")")
            return value
        if name == "exists" and self.word in ("select", "with"):
            value = Column(Node("exists", (), self.query()))
            self.need(")")
            return value
        if name == "extract":
            part = self.name()
            self.need("from")
            value = self.expression()
            self.need(")")
            out = self.called(at, part.lower(), [value], False)
            return Column(out._e, f"extract({part} FROM {pretty(value._e)})")
        distinct = self.take("distinct")
        args = [] if self.word == ")" else self.listed(self.expression)
        self.need(")")
        value = self.called(at, name, args, distinct)
        if self.word == "filter" and self.ahead() == "(":
            raise unsupported("FILTER (WHERE ...) у SQL")
        if self.one_of("ignore", "respect"):
            skip = self.ahead(-1) == "ignore"
            self.need("nulls")
            value = Column(value._e._replace(info=(*value._e.info[:2], skip))) if value._e.op == "agg" else value
        return self.over(value) if self.take("over") else value

    def called(self, at, name, args, distinct):
        for k, more in enumerate(MORE.get(name, ()), 1):
            if len(args) == k and (more is not None or name in ("lag", "lead")):
                args.append(lit(more))
        nodes = tuple(a._e for a in args)
        if name == "count" and nodes and nodes[0].op == "star" and not distinct:
            nodes = (ONE,)
        if name in TOTALS:
            return Column(Node("agg", nodes, (name, distinct, False)))
        if name in RANKED:
            return Column(Node("rank", nodes, name))
        if name in ("explode", "explode_outer"):
            return Column(Node("gen", nodes, name), "col")
        if name in ("struct", "named_struct", "array", "map", "monotonically_increasing_id"):
            return (F.create_map if name == "map" else getattr(F, name))(*args)
        if name in self.udfs:
            return self.udfs[name](*args)
        if name in RULES or name == "try_divide":
            return Column(Node("fn", nodes, "ln" if name == "log" and len(nodes) == 1 else LOUD.get(name, name) if len(nodes) == (2 if name == "log" else 1) or name == "power" else name))
        if _known(name):
            raise unsupported(f"{name}() у SQL")
        pos = self.tokens[at][2]
        line = self.text.count("\n", 0, pos) + 1
        raise AnalysisException(
            f"[UNRESOLVED_ROUTINE] Cannot resolve routine `{name}` on search path [`system`.`builtin`, `system`.`session`, `spark_catalog`.`default`]. "
            f"SQLSTATE: 42883; line {line} pos {pos - (self.text.rfind(chr(10), 0, pos) + 1)}"
        )

    udfs = {}

    def over(self, value):
        if self.word != "(":
            raise unsupported("WINDOW ... AS у SQL")
        self.need("(")
        parts, order, frame = [], [], None
        if self.take("partition", "by") or self.take("distribute", "by"):
            parts = self.listed(self.expression)
        if self.take("order", "by") or self.take("sort", "by"):
            order = self.listed(self.sorting)
        if kind := self.one_of("rows", "range"):
            if self.take("between"):
                low = self.edge()
                self.need("and")
                frame = (kind.upper(), low, self.edge())
            else:
                frame = (kind.upper(), self.edge(), 0)
        self.need(")")
        return Column(Node("win", (value._e, *(p._e for p in parts), *(o._e for o in order)), (len(parts), frame)))

    def edge(self):
        if self.take("current", "row"):
            return 0
        if self.take("unbounded"):
            return -FAR if self.one_of("preceding", "following") == "preceding" else FAR
        size = self.number()._e.info[0]
        side = self.one_of("preceding", "following")
        if not side:
            self.fail()
        return -size if side == "preceding" else size

    def sorting(self):
        value = Column(Node("col", (), ("ALL",))) if self.take("all") else self.expression()
        desc = self.one_of("asc", "desc") == "desc"
        first = not desc
        if self.take("nulls"):
            first = self.one_of("first", "last") == "first"
        return value._ordered(desc, first)

    def titled(self):
        """Вираз із назвою: amount * 2 AS total."""
        value = self.expression()
        kind = self.tokens[self.i][0]
        if self.take("as") or kind == "quoted" or kind == "word" and self.word not in STOP:
            return value.alias(self.name())
        return value

    # ---- запит ----

    def query(self):
        """WITH ... SELECT ... UNION ... ORDER BY ... LIMIT -> функція від ctx."""
        named = []
        if self.take("with"):
            def one():
                name = self.name()
                self.take("as")
                self.need("(")
                q = self.query()
                self.need(")")
                return name, q

            named = self.listed(one)
        body = self.combined()
        order = self.listed(self.sorting) if self.take("order", "by") or self.take("sort", "by") else []
        limit = None if not self.take("limit") or self.take("all") else (self.param() if self.word in (":", "?") else self.number())._e.info[0]
        offset = self.number()._e.info[0] if self.take("offset") else 0

        def plan(ctx):
            for name, q in named:
                ctx = ctx.having(name, q(ctx))
            df = body(ctx, order)
            df = df.offset(offset) if offset else df
            return df if limit is None else df.limit(limit)

        return plan

    def combined(self):
        left = self.crossed()
        while sign := self.one_of("union", "except", "minus"):
            every = self.take("all")
            self.take("distinct")
            left = _pair("except" if sign == "minus" else sign, every, left, self.crossed())
        return left

    def crossed(self):
        left = self.simple()
        while self.take("intersect"):
            every = self.take("all")
            self.take("distinct")
            left = _pair("intersect", every, left, self.simple())
        return left

    def simple(self):
        if self.take("("):
            inner = self.query()
            self.need(")")
            return lambda ctx, order: _sorted(inner(ctx), order)
        if self.word == "values":
            rows = self.values()
            return lambda ctx, order: _sorted(rows(ctx), order)
        if self.take("from"):
            source = self.source()
            if self.take("select"):
                return self.select(source)
            return self.tail([Column(Node("star", (), None))], False, source)
        self.need("select")
        return self.select()

    def values(self):
        self.need("values")

        def row():
            if self.take("("):
                cells = self.listed(self.expression)
                self.need(")")
                return cells
            return [self.expression()]

        rows = self.listed(row)

        def plan(ctx):
            df = None
            for cells in rows:
                one = ctx.session._single().select(*[c.alias(f"col{i}") for i, c in enumerate(cells, 1)])
                df = one if df is None else df.union(one)
            return df

        return plan

    def select(self, source=None):
        distinct = self.take("distinct")
        self.take("all")
        items = [self.titled()]
        while self.take(","):
            if self.word == "from" and self.ahead(2) in (None, "where", "group", "order", "limit", "") and self.tokens[self.i + 1][0] in ("word", "quoted"):
                pos = self.tokens[self.i][2]
                line = self.text.count("\n", 0, pos) + 1
                raise AnalysisException(
                    f"[TRAILING_COMMA_IN_SELECT] Trailing comma detected in SELECT clause. Remove the trailing comma before the FROM clause. SQLSTATE: 42601; "
                    f"line {line} pos {pos - (self.text.rfind(chr(10), 0, pos) + 1)};"
                )
            items.append(self.titled())
        if source is None and self.take("from"):
            source = self.source()
        return self.tail(items, distinct, source)

    def tail(self, items, distinct, source):
        where = self.expression() if self.take("where") else None
        keys, having, every = None, None, False
        if self.take("group", "by"):
            every = self.take("all")
            if self.word in ("rollup", "cube", "grouping"):
                raise unsupported(f"GROUP BY {self.word.upper()} у SQL")
            keys = [] if every else self.listed(self.expression)
        if self.take("having"):
            having = self.expression()

        def plan(ctx, order):
            df = ctx.session._single() if source is None else source(ctx)
            if where is not None:
                df = df.filter(_bound(where, ctx))
            return _select(df, [_bound(c, ctx) for c in items], distinct, None if keys is None else [_bound(k, ctx) for k in keys], every, None if having is None else _bound(having, ctx), [_bound(o, ctx) for o in order])

        return plan

    # ---- таблиці ----

    def source(self):
        left = self.table()
        while True:
            if self.take(","):
                left = _joined(left, self.table(), "cross", None, None)
                continue
            if self.word == "natural":
                raise unsupported("NATURAL JOIN у SQL")
            if self.word == "lateral":
                raise unsupported("LATERAL VIEW у SQL")
            start = self.i
            how = self.one_of("inner", "cross", "left", "right", "full", "semi", "anti")
            if how in ("left", "right", "full"):
                how = self.one_of("semi", "anti") or how
                self.take("outer")
            if not self.take("join"):
                self.i = start
                return left
            right = self.table()
            on = names = None
            if self.take("on"):
                on = self.expression()
            elif self.take("using"):
                self.need("(")
                names = self.listed(self.name)
                self.need(")")
            left = _joined(left, right, how or "inner", on, names)

    def table(self):
        if self.take("("):
            q = self.query() if self.word in ("select", "with", "values", "from", "(") else self.source()
            self.need(")")
            return self.nicknamed(q, None)
        if self.word == "values":
            return self.nicknamed(self.values(), None)
        name = self.path()
        if self.word == "(":
            raise unsupported(f"Таблична функція {name}() у SQL")
        version = None
        if self.take("version", "as", "of") or self.take("timestamp", "as", "of") and self.fail():
            version = self.number()._e.info[0]
        return self.nicknamed(lambda ctx: ctx(name, version), name)

    def nicknamed(self, plan, name):
        kind = self.tokens[self.i][0]
        # Останнє слово запиту Spark вважає назвою, навіть коли це WHERE без умови.
        last = self.word in ("where", "having", "limit") and self.tokens[self.i + 1][0] == "end" or self.word in ("group", "order") and self.ahead() != "by"
        if self.take("as") or kind == "quoted" or kind == "word" and (self.word not in STOP or last):
            nick = self.name()
            names = None
            if self.take("("):
                names = self.listed(self.name)
                self.need(")")
            return lambda ctx: (plan(ctx).toDF(*names) if names else plan(ctx)).alias(nick)
        return plan

    # ---- команди ----

    def statement(self):
        if self.tokens[0][0] == "end":
            raise self.problem("[PARSE_EMPTY_STATEMENT] Syntax error, unexpected empty statement. SQLSTATE: 42617", 0)
        if self.word in ("select", "with", "from", "values", "("):
            q = self.query()
            self.finish()
            return q
        if self.take("show"):
            if not self.take("tables"):
                raise unsupported(f"SHOW {(self.word or '').upper()}")
            self.finish()
            return lambda ctx: ctx.session._list_tables()
        if self.one_of("describe", "desc"):
            if self.take("history"):
                name = self.path()
                self.finish()
                return lambda ctx: ctx.session._history(name)
            self.take("table")
            name = self.path()
            self.finish()
            return lambda ctx: ctx.session._describe(name)
        if self.take("create"):
            return self.create()
        if self.take("drop"):
            kind = self.one_of("table", "view")
            if not kind:
                raise unsupported(f"DROP {(self.word or '').upper()}")
            quiet = self.take("if", "exists")
            name = self.path()
            self.finish()
            return lambda ctx: ctx.session._drop(name, kind, quiet)
        if self.take("insert"):
            return self.insert()
        if self.take("update"):
            name = self.path()
            nick = self.name() if self.word != "set" else None
            self.need("set")
            sets = self.listed(self.assign)
            where = self.expression() if self.take("where") else None
            self.finish()
            return lambda ctx: ctx.session._update(name, nick, {k: _bound(v, ctx) for k, v in sets}, None if where is None else _bound(where, ctx))
        if self.take("delete"):
            self.need("from")
            name = self.path()
            where = self.expression() if self.take("where") else None
            self.finish()
            return lambda ctx: ctx.session._delete(name, None if where is None else _bound(where, ctx))
        if self.take("merge"):
            return self.merge()
        if self.word in ("alter", "truncate", "optimize", "vacuum", "use", "set", "cache", "refresh", "analyze", "explain", "restore", "msck"):
            raise unsupported(f"Команда {self.word.upper()}")
        return self.fail()

    def assign(self):
        target = self.path()
        self.need("=")
        return target.split(".")[-1], self.expression()

    def create(self):
        replace = self.take("or", "replace")
        self.take("global")
        if self.one_of("temp", "temporary") or self.word == "view":
            if self.ahead(-1) not in ("temp", "temporary"):
                raise unsupported("CREATE VIEW без TEMP")
            self.need("view")
            quiet, name = self.take("if", "not", "exists"), self.path()
            self.need("as")
            q = self.query()
            self.finish()
            return lambda ctx: ctx.session._make_view(name, q(ctx), replace)
        if not self.take("table"):
            raise unsupported(f"CREATE {(self.word or '').upper()}")
        quiet, name, fields = self.take("if", "not", "exists"), self.path(), []
        if self.take("("):
            def field():
                title, kind = self.name(), self.type()
                full = self.take("not", "null")
                if self.take("comment"):
                    self.string()
                return title, kind, not full

            fields = self.listed(field)
            self.need(")")
        if self.take("using"):
            self.name()
        while self.one_of("partitioned", "cluster", "location", "comment", "tblproperties"):
            raise unsupported(f"CREATE TABLE ... {self.ahead(-1).upper()}")
        q = self.query() if self.take("as") or self.word in ("select", "with") else None
        self.finish()
        if q is None and not fields:
            self.fail()
        return lambda ctx: ctx.session._create(name, fields, q and q(ctx), replace, quiet)

    def insert(self):
        over = self.one_of("into", "overwrite") == "overwrite"
        self.take("into")
        self.take("table")
        name, names = self.path(), None
        if self.word == "(" and self.ahead() not in ("select", "with"):
            self.need("(")
            names = self.listed(self.name)
            self.need(")")
        q = self.query()
        self.finish()
        return lambda ctx: ctx.session._insert(name, q(ctx), names, over)

    def merge(self):
        self.need("into")
        target = self.path()
        nick = self.name() if self.take("as") or self.word != "using" else target.split(".")[-1]
        self.need("using")
        source = self.table()
        self.need("on")
        on, steps = self.expression(), []
        while self.take("when"):
            missing = self.take("not")
            self.need("matched")
            side = "matched" if not missing else "source" if self.take("by", "source") else "target"
            if side == "target" and self.take("by"):
                self.need("target")
            test = self.expression() if self.take("and") else None
            self.need("then")
            if side == "target":
                self.need("insert")
                if self.take("*"):
                    do = ("insert", None)
                else:
                    self.need("(")
                    names = self.listed(self.path)
                    self.need(")", "values", "(")
                    cells = self.listed(self.expression)
                    self.need(")")
                    do = ("insert", {n.split(".")[-1]: c for n, c in zip(names, cells)})
            elif self.take("delete"):
                do = ("delete", None)
            else:
                self.need("update", "set")
                do = ("update", None if self.take("*") else dict(self.listed(self.assign)))
            steps.append((side, test, *do))
        if not steps:
            self.fail()
        self.finish()
        return lambda ctx: ctx.session._merge(target, nick, source(ctx), on, steps)


def _known(name):
    from ._known import FUNCTIONS

    return name in FUNCTIONS


# ---- запит -> DataFrame ----


class Tables:
    """Де запит шукає таблиці: спершу WITH, далі подання і збережені таблиці."""

    def __init__(self, session, named=None):
        self.session, self.named = session, named or {}

    def having(self, name, df):
        return Tables(self.session, {**self.named, name.lower(): df})

    def __call__(self, name, version=None):
        if name.lower() in self.named:
            return self.named[name.lower()].alias(name)
        return self.session._table(name, version)


def _bound(c, ctx):
    """Вкладені запити стають готовими таблицями."""
    def walk(n):
        if n.op in ("sub", "insub", "exists") and callable(n.info) and not hasattr(n.info, "_attrs"):
            n = n._replace(info=n.info(ctx))
        return n._replace(args=tuple(map(walk, n.args))) if n.args else n

    return Column(walk(c._e), c._as)


def _pair(sign, every, left, right):
    def plan(ctx, order):
        a, b = left(ctx, []), right(ctx, [])
        if sign == "union":
            out = a.union(b) if every else a.union(b).distinct()
        elif sign == "except":
            out = a.exceptAll(b) if every else a.subtract(b)
        else:
            out = a.intersectAll(b) if every else a.intersect(b)
        return _sorted(out, order)

    return plan


def _sorted(df, order):
    if not order:
        return df
    items = [Column(Node("attr", (), (a.id, df._uid))) for a in df._attrs]
    return df.orderBy(*[Column(_ordinal(o._e.args[0], items))._ordered(*o._e.info) for o in order])


def _ordinal(n, items):
    """ORDER BY 2: друга колонка."""
    return bare(items[n.info[0] - 1]._e) if n.op == "lit" and type(n.info[0]) is int and 0 < n.info[0] <= len(items) else n


def _joined(left, right, how, on, names):
    def plan(ctx):
        a, b = left(ctx), right(ctx)
        return a.join(b, names if names else None if on is None else _bound(on, ctx), how)

    return plan


def _select(df, items, distinct, keys, every, having, order):
    from .engine import aggregate, find, look_up, resolve, totals_in, unique

    spread = []
    for c in items:
        spread += [Column(n, name) for name, n in df._items([c])] if bare(c._e).op == "star" else [c]
    shown = [(c._out, bare(c._e)) for c in spread]
    titles = {c._out.lower(): bare(c._e) for c in spread if c._as is not None}
    own = {a.name.lower() for a in df._attrs}

    def untitle(n, first):
        """Назва з SELECT -> вираз. first: важливіша за однойменну колонку таблиці."""
        if n.op == "col" and len(n.info) == 1 and n.info[0].lower() in titles and (first or n.info[0].lower() not in own):
            return titles[n.info[0].lower()]
        return n._replace(args=tuple(untitle(a, first and n.op != "agg") for a in n.args)) if n.args else n

    if len(order) == 1 and order[0]._e.args[0] == Node("col", (), ("ALL",)):
        order = [Column(Node("sort", (bare(c._e),), order[0]._e.info)) for c in spread]
    for o in order:
        for c in find(o._e, "col", ("agg",)):
            try:
                look_up(c.info, df._attrs)
            except AnalysisException as e:
                if "UNRESOLVED" in str(e) and c.info[-1].lower() not in titles:
                    raise unresolved_column(".".join(c.info), [name for name, _ in shown]) from None
    order = [(untitle(_ordinal(o._e.args[0], spread), True), o._e.info) for o in order]
    grouped = keys is not None or having is not None or any(True for c in spread for _ in totals_in(c._e)) or any(True for n, _ in order for _ in totals_in(n))
    if not grouped:
        if distinct:
            return _sorted(df.select(*spread).distinct(), [Column(Node("sort", (Node("col", (), (next((t for t, e in shown if e == n), None),)) if any(e == n for _, e in shown) else n,), how)) for n, how in order])
        hidden = [Column(n, f"__{i}") for i, (n, _) in enumerate(order)]
        out = df.select(*spread, *hidden)
    else:
        if keys is not None:
            keys = [untitle(_ordinal(bare(k._e), spread), False) for k in keys]
        if every:
            keys = [n for _, n in shown if not any(True for _ in totals_in(n))]
        keys = unique(resolve(k, df._attrs) for k in keys or [])
        test = [("__h", untitle(bare(having._e), False))] if having is not None else []
        rows = [(name, resolve(n, df._attrs)) for name, n in [*shown, *test, *((f"__{i}", n) for i, (n, _) in enumerate(order))]]
        out = df._child(*aggregate(df._attrs, keys, rows))
        if test:
            spot = len(shown)
            out = out._child(out._attrs, lambda rows: [r for r in rows if r[spot]])
        if distinct:
            return _sorted(_cut(out, len(shown)).distinct(), [Column(Node("sort", (Node("col", (), (next((t for t, e in shown if e == n), "?"),)),), how)) for n, how in order])
    size, first = len(shown), len(out._attrs) - len(order)
    if order:
        from .engine import sort_by

        keys = [(lambda r, i=first + i: r[i], *how) for i, (_, how) in enumerate(order)]
        whole = out
        out = whole._child(whole._attrs, lambda rows: sort_by(list(rows), keys))
    return _cut(out, size) if len(out._attrs) > size else out


def _cut(df, size):
    return df._child(df._attrs[:size], lambda rows: [r[:size] for r in rows])


def parse_expression(text, udfs=None):
    p = Parser(text)
    if udfs:
        p.udfs = udfs
    value = p.titled()
    p.finish()
    if value._e.op in ("col", "star", "alias", "sort", "gen"):
        return value
    return Column(Node("sql", (value._e,), text.strip()), value._as)


def parse_statement(text, udfs=None, params=None):
    p = Parser(text, params)
    if udfs:
        p.udfs = udfs
    return p.statement()
