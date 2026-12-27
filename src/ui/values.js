// Малює значення Python з описів explain.py: число, рядок, клітинки списку, пари словника, таблиця.
import { h } from './dom.js';
import { cellText } from '../core/steps.js';

const SVG = 'http://www.w3.org/2000/svg';
const svg = (tag, attrs, ...children) => {
  const el = document.createElementNS(SVG, tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
  el.append(...children);
  return el;
};

/** Рядок у лапках, пробіли по краях і подвійні видно крапками. */
function textNodes(text) {
  return text.split(/(^ +| +$| {2,}|\u00a0)/).map((part) => (/^[ \u00a0]+$/.test(part) ? [...part].map((ch) => h('span', { class: ch === ' ' ? 'sp' : 'sp nb' }, ch)) : part));
}

function cellNodes([kind, text], quoted = true) {
  if (kind !== 's') return text;
  return quoted ? ['"', textNodes(text.replace(/\n/g, '\\n').replace(/\t/g, '\\t')), '"'] : textNodes(text);
}

const cell = (c, cls = '', quoted = true) => h('span', { class: `cell k-${c ? c[0] : 'none'}${cls ? ` ${cls}` : ''}` }, c ? cellNodes(c, quoted) : null);

/** Одне значення без рамок: число, рядок, True, None. */
export const scalarView = (c) => h('span', { class: `val k-${c[0]}` }, cellNodes(c));

const more = (pic, shown) => (pic.n > shown ? h('span', { class: 'val-more' }, `ще ${pic.n - shown}`) : null);

/** Рядок тексту як клітинки по символу. */
const itemsOf = (pic) => pic.items ?? [...pic.c[1]].map((ch) => ['s', ch]);

/**
 * Клітинки з номерами згори й знизу; pick: номери, які взято, у порядку взяття.
 * Крок не 1: дуги показують, куди Python стрибає далі.
 */
export function pickView(pic, pick = []) {
  const items = itemsOf(pic);
  const n = items.length;
  const isText = pic.t === 'str';
  const at = (i, row, el) => {
    el.style.gridArea = `${row} / ${i + 1}`;
    return el;
  };
  const step = pick.length > 1 ? pick[1] - pick[0] : 1;
  const even = pick.every((p, i) => !i || p - pick[i - 1] === step);
  const kids = [];
  items.forEach((c, i) => {
    const on = pick.includes(i) ? ' is-on' : '';
    kids.push(at(i, 1, h('span', { class: `idx${on}` }, String(i))));
    kids.push(at(i, 2, cell(c, on.trim(), !isText)));
    kids.push(at(i, 3, h('span', { class: `idx neg${on}` }, String(i - n))));
  });
  if (pick.length > 1 && even && step !== 1) {
    const arcs = svg('svg', { class: 'hops', viewBox: `0 0 ${n} 10`, preserveAspectRatio: 'none', 'aria-hidden': 'true' });
    pick.slice(1).forEach((to, i) => {
      const a = pick[i] + 0.5;
      const b = to + 0.5;
      arcs.append(svg('path', { d: `M${a} 1 Q${(a + b) / 2} 16 ${b} 1` }));
    });
    arcs.style.gridArea = '4 / 1 / 5 / -1';
    kids.push(arcs);
    pick.forEach((p, i) => kids.push(at(p, 4, h('span', { class: i ? 'hop-end' : 'hop-start', 'aria-hidden': 'true' }))));
  }
  return h('div', { class: 'picks-box' }, h('div', { class: 'cells picks', style: `--n:${n}` }, kids));
}

/** Словник: ключ над значенням; pick: номер ключа, який узято. */
function pairsView(pic, pick = []) {
  return h(
    'div',
    { class: 'pairs' },
    pic.pairs.map(([k, v], i) => h('span', { class: `pair${pick.includes(i) ? ' is-on' : ''}` }, h('span', { class: `pair-key k-${k[0]}` }, cellNodes(k, !pic.groups)), cell(v))),
    more(pic, pic.pairs.length),
    pic.n === 0 ? h('span', { class: 'val k-o' }, pic.groups ? 'груп немає' : '{ }') : null,
  );
}

/**
 * Таблиця. paint: колір рядка (0..5 або null), keep: чи лишається рядок, fresh: нові колонки,
 * pick: номери клітинок, mask: логічна колонка поруч з рядками. index null: рядки без номерів (Spark).
 */
export function tableView(pic, { paint = null, keep = null, fresh = [], pick = null, mask = null } = {}) {
  const plain = pic.t === 'ndarray' || pic.t === 'list';
  const width = pic.cols.length;
  // Назва колонки стоїть над числами так само, як самі числа.
  const numeric = pic.cols.map((_, j) => pic.rows.some((r) => r[j][0] === 'n') && pic.rows.every((r) => ['n', 'x'].includes(r[j][0])));
  const head = pic.t === 'Series' && !pic.cols[0] && !pic.names ? null : h('tr', {}, pic.index && h('th', { class: 'vt-corner' }, pic.names ?? ''), pic.cols.map((c, j) => h('th', { class: [numeric[j] ? 'num' : '', fresh.includes(c) ? 'is-fresh' : ''].join(' ').trim() || null }, c)), mask ? h('th', { class: 'vt-mask' }) : null);
  const rows = pic.rows.map((row, i) => {
    const cls = [paint?.[i] != null ? `paint p${paint[i] % 6}` : '', keep && !keep[i] ? 'is-off' : ''].join(' ').trim();
    return h(
      'tr',
      { class: cls || null },
      pic.index && h('th', {}, pic.index[i]),
      row.map((c, j) => h('td', { class: [`k-${c[0]}`, numeric[j] ? 'num' : '', pick?.includes(i * width + j) ? 'is-on' : '', fresh.includes(pic.cols[j]) ? 'is-fresh' : ''].join(' ').trim() }, cellNodes(c, false))),
      mask ? h('td', { class: `vt-mask k-${mask[i][0]}` }, mask[i][1]) : null,
    );
  });
  const [total, cols = 1] = pic.shape;
  const hidden = [total > pic.rows.length ? `рядків ${total}` : null, cols > width ? `колонок ${cols}` : null].filter(Boolean);
  return h('div', { class: 'vt-box' }, h('table', { class: `vt${plain ? ' vt-plain' : ''}` }, head && h('thead', {}, head), h('tbody', {}, rows)), hidden.length ? h('div', { class: 'val-more' }, `усього ${hidden.join(', ')}`) : null);
}

/** Рядки однакової довжини один під одним: стовпчик показує шлях одного елемента. quoted: false, якщо в клітинках символи одного тексту. */
export function rowsView(rows, quoted = true) {
  const n = Math.max(...rows.map(([, cells]) => cells.length));
  const el = h(
    'div',
    { class: 'rows', style: `--n:${n}` },
    rows.map(([label, cells]) => [h('code', { class: 'rows-label' }, label), Array.from({ length: n }, (_, i) => cell(cells[i] ?? null, '', quoted))]),
  );
  let width = 0;
  new ResizeObserver(() => {
    if (el.clientWidth === width) return;
    width = el.clientWidth;
    el.classList.remove('is-stacked');
    el.classList.toggle('is-stacked', el.scrollWidth > el.clientWidth);
  }).observe(el);
  return el;
}

/** Будь-яке значення; pick підсвічує взяті елементи. */
export function valueView(pic, { pick = null } = {}) {
  if (pic.rows) return tableView(pic, { pick });
  if (pic.pairs) return pairsView(pic, pick ?? []);
  if (pick) return pickView(pic, pick);
  if (pic.items) {
    if (!pic.n) return h('span', { class: 'val k-o' }, { list: '[ ]', tuple: '( )', set: 'set()' }[pic.t] ?? 'порожньо');
    const unordered = ['set', 'frozenset'].includes(pic.t);
    return h(
      'div',
      { class: 'cells' },
      pic.items.map((c, i) => h('span', { class: 'slot' }, unordered ? null : h('span', { class: 'idx' }, String(i)), cell(c))),
      more(pic, pic.items.length),
    );
  }
  return scalarView(pic.c);
}

/** Значення одним текстом, для підписів. */
export const valueText = (pic) => (pic.c ? cellText(pic.c) : pic.t);
