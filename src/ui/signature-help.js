// Підказка аргументів: яку функцію викликають, що вона робить і який аргумент зараз пишуть.
// У редакторі це один сталий рядок унизу: код не закриває і кнопок не зсуває. Показує виклик, у
// дужках якого стоїть курсор, або функцію під вказівником. У готовому коді (приклади, розв'язки)
// підказка спливає над функцією, на яку навели.
// Імен і коду не дописує: набирати треба самому.
import { EditorView, ViewPlugin } from '@codemirror/view';
import { pythonLanguage } from '@codemirror/lang-python';
import { h } from './dom.js';
import { createSignatures, paramName } from '../signatures/infer.js';
import { noteFor, paramNote } from '../signatures/notes.js';

const LONG = 6; // довшу сигнатуру показуємо скорочено
const HOVER_MS = 250;

/* ---------- Таблиця сигнатур: окремий файл, вантажиться з першим редактором ---------- */

let table = null;
let loading = null;

function loadTable() {
  loading ??= import('../signatures/table.json').then(
    (m) => {
      table = m.default;
    },
    () => {
      loading = null; // без мережі підказок немає, наступний редактор спробує ще раз
    },
  );
  return loading;
}

/** Сигнатури з урахуванням prelude; null, поки таблиця не завантажилась. */
function lazySignatures(prelude) {
  let ready = null;
  return () => (ready ??= table && createSignatures(table, prelude));
}

/** Для розбору по кроках: що робить функція, ім'я якої стоїть у коді на цьому місці. */
export async function callNotes(code, prelude = '') {
  await loadTable();
  const signatures = lazySignatures(prelude)();
  const tree = pythonLanguage.parser.parse(code);
  return (at) => {
    const found = signatures?.hover(code, tree, at)?.variants[0];
    return found ? noteFor(found.label, found.name).summary : null;
  };
}

/* ---------- Вигляд ---------- */

/**
 * Що показати з сигнатури: { parts: [{ text, name, active }], summary, notes: [[ім'я, пояснення]] }.
 * Довга сигнатура скорочується до перших двох аргументів, пояснених і того, що зараз пишуть.
 */
export function describeSignature({ label, name, params, active }, keyword = null) {
  const note = noteFor(label, name);
  const explained = Object.keys(note.params);
  const all = params.map((text, i) => ({ text, name: paramName(text), active: i === active })).filter((p) => p.text !== '*');

  // Аргументи, що сховані за **kwargs, але потрібні: color, label, title.
  const rest = all.findIndex((p) => p.text.startsWith('**'));
  if (rest >= 0) {
    const own = new Set(all.map((p) => p.name));
    const extra = explained.filter((key) => !own.has(key)).map((key) => ({ text: `${key}=…`, name: key, active: key === keyword }));
    if (extra.some((p) => p.active)) all[rest].active = false;
    all.splice(rest, 0, ...extra);
  }

  const keep = (p, i) => i < 2 || p.active || explained.includes(p.name);
  const parts = all.length > LONG ? all.filter(keep) : all;
  if (parts.length < all.length) parts.push({ text: '…', name: '', active: false });

  return {
    parts,
    summary: note.summary,
    notes: parts.map((p) => [p.name, p.name && paramNote(note, p.name)]).filter(([, text]) => text),
  };
}

/** Функція під вказівником у готовому коді: що робить і всі пояснені аргументи. */
function signatureEl(variant) {
  const { parts, summary, notes } = describeSignature(variant);
  return h(
    'div',
    { class: 'sig-item' },
    h(
      'div',
      { class: 'sig-line' },
      variant.label ? h('span', { class: 'sig-label' }, variant.label) : null,
      h('span', { class: 'sig-name' }, variant.name),
      '(',
      parts.map((p, i) => [i ? ', ' : null, h('span', { class: 'sig-param' }, p.text)]),
      ')',
    ),
    summary ? h('div', { class: 'sig-note' }, summary) : null,
    notes.length ? h('dl', { class: 'sig-args' }, notes.map(([name, text]) => [h('dt', {}, name), h('dd', {}, text)])) : null,
  );
}

const signatureBox = (found) => h('div', { class: 'sig', role: 'tooltip' }, found.variants.map(signatureEl));

/* ---------- Редактор: рядок підказки внизу ---------- */

/**
 * Сигнатура і пояснення в один рядок. Не вміщається: другорядні аргументи з кінця стають «…»,
 * поточний аргумент і пояснення лишаються.
 */
function fillDock(dock, variant, keyword) {
  const { parts, summary, notes } = describeSignature(variant, keyword);
  const current = parts.find((p) => p.active);
  const note = (current && notes.find(([name]) => name === current.name)?.[1]) ?? summary;
  const shown = parts.map((p) => ({ ...p, skipped: p.text === '…' }));

  const draw = (label = variant.label) => {
    const visible = shown.filter((p, i) => !(p.skipped && shown[i - 1]?.skipped));
    dock.replaceChildren(
      h(
        'span',
        { class: 'sig-line' },
        label ? h('span', { class: 'sig-label' }, label) : null,
        h('span', { class: 'sig-name' }, variant.name),
        '(',
        visible.map((p, i) => [i ? ', ' : null, h('span', { class: `sig-param${p.active ? ' is-active' : ''}` }, p.skipped ? '…' : p.text)]),
        ')',
      ),
      ...(note ? [h('span', { class: 'sig-note' }, note)] : []),
    );
  };

  draw();
  const tight = () => dock.firstChild.scrollWidth > dock.firstChild.clientWidth;
  for (let i = shown.length - 1; i >= 0 && tight(); i -= 1) {
    if (shown[i].active || shown[i].skipped) continue;
    shown[i].skipped = true;
    draw();
  }
  if (tight()) draw('');
}

export function signatureHelp(prelude = '') {
  const signatures = lazySignatures(prelude);
  const parse = (view) => {
    const text = view.state.doc.toString();
    return [text, pythonLanguage.parser.parse(text)];
  };

  return [
    ViewPlugin.fromClass(
      class {
        constructor(view) {
          this.view = view;
          this.pointed = null; // функція під вказівником, поки курсор не в дужках виклику
          this.shown = '';
          this.dock = h('div', { class: 'sig-dock', hidden: true });
          view.dom.append(this.dock);
          loadTable().then(() => this.view && this.sync());
        }

        update(u) {
          if (u.docChanged) this.pointed = null;
          if (u.docChanged || u.selectionSet || u.focusChanged || u.geometryChanged) this.sync(u.geometryChanged);
        }

        sync(resized = false) {
          const { state, hasFocus } = this.view;
          const range = state.selection.main;
          const found = (hasFocus && range.empty && signatures()?.at(...parse(this.view), range.head)) || this.pointed;
          const variant = found?.variants.find((v) => v.params[v.active]) ?? found?.variants[0];
          const key = variant ? JSON.stringify([variant, found.keyword]) : '';
          if (key === this.shown && !resized) return;
          this.shown = key;
          this.dock.hidden = !variant;
          if (variant) fillDock(this.dock, variant, found.keyword);
        }

        point(event) {
          clearTimeout(this.timer);
          this.timer = setTimeout(
            () => {
              if (!this.view) return;
              const pos = event ? this.view.posAtCoords({ x: event.clientX, y: event.clientY }) : null;
              this.pointed = pos === null ? null : (signatures()?.hover(...parse(this.view), pos) ?? null);
              this.sync();
            },
            event ? HOVER_MS : 0,
          );
        }

        destroy() {
          clearTimeout(this.timer);
          this.view = null;
          this.dock.remove();
        }
      },
      {
        eventHandlers: {
          mousemove(event) {
            this.point(event);
          },
          mouseleave() {
            this.point(null);
          },
        },
      },
    ),
    // Рядок підказки лежить на нижньому полі редактора: курсор під нього не заходить.
    EditorView.scrollMargins.of((view) => ({ bottom: view.dom.querySelector('.sig-dock')?.offsetHeight || 0 })),
  ];
}

/* ---------- Готовий код: приклади, розв'язки, дані задачі ---------- */

let popup = null;

function hidePopup() {
  popup?.remove();
  popup = null;
}

function showPopup(anchor, box) {
  hidePopup();
  popup = box;
  popup.classList.add('sig-popup');
  document.body.append(popup);
  const a = anchor.getBoundingClientRect();
  const p = popup.getBoundingClientRect();
  const above = a.top - p.height - 4;
  popup.style.left = `${Math.max(8, Math.min(a.left, document.documentElement.clientWidth - p.width - 8))}px`;
  popup.style.top = `${above >= 8 ? above : a.bottom + 4}px`;
}

/** Підказка на іменах функцій у підсвіченому блоці; кожен span знає своє місце в коді (data-at). */
export function blockSignatures(pre, { code, tree, prelude }) {
  const signatures = lazySignatures(prelude);
  let timer = 0;
  const leave = () => {
    clearTimeout(timer);
    hidePopup();
  };
  pre.addEventListener('pointerover', (e) => {
    leave();
    const span = e.target.closest('[data-at]');
    if (!span || e.pointerType === 'touch') return;
    loadTable();
    timer = setTimeout(() => {
      const found = signatures()?.hover(code, tree, Number(span.dataset.at));
      if (!found || !span.isConnected) return;
      span.classList.add('has-sig');
      showPopup(span, signatureBox(found));
    }, HOVER_MS);
  });
  pre.addEventListener('pointerleave', leave);
  pre.addEventListener('pointerdown', leave);
}

if (typeof window !== 'undefined') {
  window.addEventListener('scroll', hidePopup, { passive: true, capture: true });
  window.addEventListener('hashchange', hidePopup);
}
