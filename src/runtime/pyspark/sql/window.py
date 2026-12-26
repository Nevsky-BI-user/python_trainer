"""Вікно: які сусідні рядки бачить функція, коли рахує значення для одного рядка."""

from .column import to_col


def _flat(cols):
    return [to_col(c)._e for c in (cols[0] if len(cols) == 1 and isinstance(cols[0], (list, tuple)) else cols)]


class WindowSpec:
    def __init__(self, parts=(), order=(), frame=None):
        self._parts, self._order, self._frame = tuple(parts), tuple(order), frame

    def partitionBy(self, *cols):
        return WindowSpec(_flat(cols), self._order, self._frame)

    def orderBy(self, *cols):
        order = [to_col(c) for c in (cols[0] if len(cols) == 1 and isinstance(cols[0], (list, tuple)) else cols)]
        return WindowSpec(self._parts, [(c if c._e.op == "sort" else c.asc())._e for c in order], self._frame)

    def rowsBetween(self, start, end):
        return WindowSpec(self._parts, self._order, ("ROWS", start, end))

    def rangeBetween(self, start, end):
        return WindowSpec(self._parts, self._order, ("RANGE", start, end))


class Window:
    """Початок опису вікна: Window.partitionBy("city").orderBy("day")."""

    unboundedPreceding = -(1 << 63)
    unboundedFollowing = (1 << 63) - 1
    currentRow = 0

    @staticmethod
    def partitionBy(*cols):
        return WindowSpec().partitionBy(*cols)

    @staticmethod
    def orderBy(*cols):
        return WindowSpec().orderBy(*cols)

    @staticmethod
    def rowsBetween(start, end):
        return WindowSpec().rowsBetween(start, end)

    @staticmethod
    def rangeBetween(start, end):
        return WindowSpec().rangeBetween(start, end)
