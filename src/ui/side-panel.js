// Стовпчик праворуч від тексту: асистент і перелік функцій стоять на одному місці, відкритий один.
let current = null; // відкрита панель: { btn, panel, onLeave }
let returnTo = null; // де був фокус до неї

/** Поруч із панеллю текст вужчий і перетікає: рядок, який читали, лишається на місці. */
function keepReading(main, change) {
  const { left, width } = main.getBoundingClientRect();
  const from = document.querySelector('.topbar').getBoundingClientRect().bottom + 8;
  let block = null;
  for (let y = from; !block && window.scrollY > 0 && y < window.innerHeight; y += 16) {
    block = document.elementFromPoint(left + width / 2, y)?.closest('.theory > *, .card > *, .page > *');
  }
  const before = block?.getBoundingClientRect().top;
  change();
  if (block) window.scrollBy(0, block.getBoundingClientRect().top - before);
}

/**
 * btn: кнопка в шапці, panel: <aside class="panel">, main: сторінка. onOpen: панель щойно з'явилась,
 * onLeave: зараз зникне. Повертає { open, close, covers }; фокус у відкритій панелі ставить вона сама.
 */
export function createSidePanel({ btn, panel, main, onOpen, onLeave }) {
  const me = { btn, panel, onLeave };

  function put(next) {
    const last = current;
    last?.onLeave?.();
    keepReading(main, () => {
      current = next;
      for (const side of [last, next]) {
        if (!side) continue;
        side.panel.hidden = side !== next;
        side.btn.setAttribute('aria-expanded', String(side === next));
        side.btn.classList.toggle('is-on', side === next);
      }
      document.documentElement.classList.toggle('panel-open', next !== null);
    });
  }

  function close() {
    if (current !== me) return;
    const back = panel.contains(document.activeElement) || document.activeElement === btn;
    put(null);
    if (back) (returnTo?.isConnected && returnTo !== document.body ? returnTo : btn).focus({ preventScroll: true });
  }

  panel.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !e.isComposing) close();
  });

  return {
    open() {
      if (!current?.panel.contains(document.activeElement)) returnTo = document.activeElement;
      if (current === me) return;
      put(me);
      onOpen();
    },
    close,
    /** Панель лягла поверх сторінки, а не поруч із нею. */
    covers: () => getComputedStyle(panel).position === 'fixed',
  };
}

/** Ctrl і клавіша раніше за редактор. code, а не key: розкладка може бути українська. */
export function onShortcut(code, run) {
  document.addEventListener(
    'keydown',
    (e) => {
      if (e.code !== code || !(e.ctrlKey || e.metaKey) || e.shiftKey || e.altKey || document.querySelector('dialog[open]')) return;
      e.preventDefault();
      e.stopPropagation();
      run();
    },
    true,
  );
}
