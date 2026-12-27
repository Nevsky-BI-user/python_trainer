// Перелік функцій уроку чи задачі: панель праворуч (кнопка в шапці, Ctrl+K). Клік по функції вписує
// в редактор лише її ім'я, дужки й аргументи пише учень. Самі рядки рахує scripts/lib/functions.mjs.
import { EditorView } from '@codemirror/view';
import { insertion } from '../core/insertion.js';
import { fill, h, seenPart } from './dom.js';
import { icon } from './icons.js';
import { button } from './parts.js';
import { lessonHref } from './router.js';
import { createSidePanel, onShortcut } from './side-panel.js';

const TITLE = { lesson: ['Функції уроку', 'Нове в уроці'], task: ['Функції задачі', 'Нове в задачі'] };

let lists = null;
const load = async () => (lists ??= (await import('virtual:functions')).default);

/** btn: кнопка в шапці, panel: порожній <aside>, main: сторінка. Повертає { show(page), close() }. */
export function createFunctions({ btn, panel, main, catalog, toast, onOpen }) {
  let page = null; // { id, kind: 'lesson' | 'task' }
  let painted = null;
  let touched = null; // редактор, у якому писали останнім
  const used = new WeakSet();

  const title = h('h2', { class: 'panel-title' });
  const closeBtn = button('close', null, 'ghost icon-only', { title: 'Закрити (Esc)', 'aria-label': 'Закрити перелік функцій' });
  const list = h('div', { class: 'fn-list panel-scroll' });
  panel.append(h('header', { class: 'panel-head' }, title, closeBtn), list);
  btn.append(icon('func'), h('span', {}, 'Функції'));

  /* ---------- Рядки ---------- */

  function row({ code, name, about, example, home }) {
    const text = [h('code', { class: 'fn-name' }, code), ' ', about, example ? h('code', { class: 'fn-example' }, example) : null];
    const { number, lesson } = catalog.lessonById.get(home) ?? {};
    return h(
      'li',
      {},
      name ? h('button', { class: 'fn-row', type: 'button', title: `Вписати ${code} у код`, onclick: () => insert(code) }, text) : h('div', { class: 'fn-row' }, text),
      home === page.id ? null : h('a', { class: 'fn-home', href: lessonHref(home), title: `Урок ${number} ${lesson.title}`, onclick: () => side.covers() && side.close() }, number),
    );
  }

  const group = (name, rows) => (rows.length ? [h('h3', { class: 'fn-group' }, name), h('ul', { class: 'fn-rows' }, rows.map(row))] : null);

  async function paint() {
    const { id, kind } = page;
    if (painted === id) return;
    const [heading, freshTitle] = TITLE[kind];
    title.textContent = heading;
    const { fresh, known } = (await load())[id];
    if (page?.id !== id) return;
    fill(list, group(freshTitle, fresh), group('Вже знайомі', known));
    list.scrollTop = 0;
    painted = id;
  }

  /* ---------- Вставка ---------- */

  /** Редактор, у якому щойно писали, поки його видно; інакше той, що видно найбільше і ближче до середини. */
  function target() {
    if (touched?.isConnected && seenPart(touched) >= 0.5) return EditorView.findFromDOM(touched);
    const fromMiddle = (el) => {
      const { top, bottom } = el.getBoundingClientRect();
      return Math.abs(top + bottom - window.innerHeight);
    };
    const [el] = [...main.querySelectorAll('.cm-editor')].filter((e) => seenPart(e) > 0).sort((a, b) => seenPart(b) - seenPart(a) || fromMiddle(a) - fromMiddle(b));
    return el ? EditorView.findFromDOM(el) : null;
  }

  function insert(code) {
    if (side.covers()) side.close();
    const view = target();
    if (!view) {
      toast('Спершу клацни в редакторі, куди вписати', 'err');
      return;
    }
    // У редакторі ще не писали: курсор стоїть на початку коду, а писати учень буде в кінці.
    const { from, to } = used.has(view.dom) ? view.state.selection.main : { from: view.state.doc.length, to: view.state.doc.length };
    const { cut, text } = insertion(code, view.state.sliceDoc(view.state.doc.lineAt(from).from, from));
    view.dispatch({
      changes: { from: from - cut, to, insert: text },
      selection: { anchor: from - cut + text.length },
      scrollIntoView: true,
      userEvent: 'input.complete',
    });
    view.focus();
  }

  main.addEventListener('focusin', (e) => {
    const editor = e.target.closest('.cm-editor');
    if (!editor) return;
    touched = editor;
    used.add(editor);
  });

  /* ---------- Відкрити, закрити ---------- */

  const side = createSidePanel({ btn, panel, main, onOpen });

  async function open() {
    side.open();
    closeBtn.focus({ preventScroll: true });
    try {
      await paint();
    } catch {
      side.close();
      toast('Перелік не завантажився. Онови сторінку', 'err');
      return;
    }
    if (panel.contains(document.activeElement)) list.querySelector('button')?.focus({ preventScroll: true });
  }

  btn.addEventListener('click', () => (panel.hidden ? open() : side.close()));
  closeBtn.addEventListener('click', side.close);
  list.addEventListener('keydown', (e) => {
    const step = { ArrowDown: 1, ArrowUp: -1 }[e.key];
    const rows = [...list.querySelectorAll('button')];
    const at = rows.indexOf(e.target);
    if (!step || at < 0) return;
    e.preventDefault();
    rows[at + step]?.focus();
  });
  onShortcut('KeyK', () => {
    if (!page) return;
    if (panel.contains(document.activeElement)) side.close();
    else open();
  });

  return {
    /** Сторінка змінилась: page має { id, kind } або null, якщо переліку в неї немає. */
    show(next) {
      page = next;
      btn.hidden = !next;
      if (!next) side.close();
      else if (!panel.hidden) paint();
    },
    close: side.close,
  };
}
