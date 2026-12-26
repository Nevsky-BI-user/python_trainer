// Підказка аргументів: яку функцію викликають, що вона робить і який аргумент зараз пишуть.
// Відкривається після «(» і «,», закривається через Esc або за дужками виклику; Ctrl+Shift+Space
// відкриває її знову. На імені функції її показує вказівник, і в готовому коді теж.
// Імен і коду не дописує: набирати треба самому.
import { StateEffect, StateField } from '@codemirror/state';
import { EditorView, ViewPlugin, hoverTooltip, keymap, showTooltip, tooltips } from '@codemirror/view';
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

/** full: усі пояснені аргументи списком (для вказівника), інакше лише поточний. */
function signatureEl(variant, { keyword = null, full = false } = {}) {
  const { parts, summary, notes } = describeSignature(variant, keyword);
  const current = parts.find((p) => p.active);
  const currentNote = current && notes.find(([name]) => name === current.name);
  return h(
    'div',
    { class: 'sig-item' },
    h(
      'div',
      { class: 'sig-line' },
      variant.label ? h('span', { class: 'sig-label' }, variant.label) : null,
      h('span', { class: 'sig-name' }, variant.name),
      '(',
      parts.map((p, i) => [i ? ', ' : null, h('span', { class: `sig-param${p.active ? ' is-active' : ''}` }, p.text)]),
      ')',
    ),
    currentNote
      ? h('div', { class: 'sig-note' }, h('span', { class: 'sig-arg' }, currentNote[0]), currentNote[1])
      : summary
        ? h('div', { class: 'sig-note' }, summary)
        : null,
    full && notes.length ? h('dl', { class: 'sig-args' }, notes.map(([name, text]) => [h('dt', {}, name), h('dd', {}, text)])) : null,
  );
}

const signatureBox = (found, options) =>
  h(
    'div',
    { class: 'sig', role: 'tooltip' },
    found.variants.map((v) => signatureEl(v, { keyword: found.keyword, ...options })),
  );

/* ---------- Редактор ---------- */

const setOpen = StateEffect.define();

export function signatureHelp(prelude = '') {
  const signatures = lazySignatures(prelude);

  const tooltipAt = (state) => {
    const text = state.doc.toString();
    const found = signatures()?.at(text, pythonLanguage.parser.parse(text), state.selection.main.head);
    return found ? { pos: found.from, above: true, create: () => ({ dom: signatureBox(found) }) } : null;
  };

  // { open: чи просили підказку, tooltip }: open лишається true, поки таблиця ще вантажиться.
  const field = StateField.define({
    create: () => ({ open: false, tooltip: null }),
    update(value, tr) {
      const asked = tr.effects.findLast((e) => e.is(setOpen))?.value;
      if (asked === undefined && !tr.docChanged && !tr.selection) return value;
      const head = tr.newSelection.main.head;
      const typed = tr.isUserEvent('input.type') && /[(,]/.test(tr.newDoc.sliceString(head - 1, head));
      if (!(asked ?? (typed || value.open))) return value.open ? { open: false, tooltip: null } : value;
      const tooltip = tr.newSelection.main.empty ? tooltipAt(tr.state) : null;
      return { open: tooltip !== null || !table, tooltip };
    },
    provide: (f) => showTooltip.from(f, (value) => value.tooltip),
  });

  const loader = ViewPlugin.define((view) => {
    let alive = true;
    loadTable().then(() => {
      if (alive && view.state.field(field).open) view.dispatch({ effects: setOpen.of(true) });
    });
    return {
      destroy() {
        alive = false;
      },
    };
  });

  return [
    field,
    // Рамка редактора обрізає вміст, тому підказка живе в body.
    typeof document === 'undefined' ? [] : tooltips({ parent: document.body }),
    loader,
    EditorView.focusChangeEffect.of((_state, focusing) => (focusing ? null : setOpen.of(false))),
    keymap.of([
      {
        key: 'Escape',
        run(view) {
          if (!view.state.field(field).tooltip) return false;
          view.dispatch({ effects: setOpen.of(false) });
          return true;
        },
      },
      { key: 'Ctrl-Shift-Space', run: (view) => (view.dispatch({ effects: setOpen.of(true) }), true) },
    ]),
    hoverTooltip(
      (view, pos, side) => {
        if (view.state.field(field).tooltip) return null;
        const text = view.state.doc.toString();
        const found = signatures()?.hover(text, pythonLanguage.parser.parse(text), pos, side);
        return found ? { pos: found.from, end: found.to, above: true, create: () => ({ dom: signatureBox(found, { full: true }) }) } : null;
      },
      { hoverTime: HOVER_MS },
    ),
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
      showPopup(span, signatureBox(found, { full: true }));
    }, HOVER_MS);
  });
  pre.addEventListener('pointerleave', leave);
  pre.addEventListener('pointerdown', leave);
}

if (typeof window !== 'undefined') {
  window.addEventListener('scroll', hidePopup, { passive: true, capture: true });
  window.addEventListener('hashchange', hidePopup);
}
