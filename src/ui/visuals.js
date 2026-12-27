// Малюнки в теорії. Опис лежить в уроці (lesson.visuals), усі значення пораховані Python
// заздалегідь (npm run visuals), тут лише вигляд. Види й поля: CONTENT.md.
import { h, fill } from './dom.js';
import { highlightedBlock, markLines } from './editor.js';
import { stepsView } from './steps.js';
import { pickView, rowsView, tableView, valueView } from './values.js';
import { sliceIndices, splitParts } from '../core/steps.js';
import data from '../visuals/data.json';

const images = import.meta.glob('../visuals/plots/*.png', { eager: true, query: '?url', import: 'default' });

const code = (text, cls = '') => h('code', { class: `v-code${cls ? ` ${cls}` : ''}` }, text);
const arrow = () => h('span', { class: 'v-arrow', 'aria-hidden': 'true' });

/** Вкладки з виразами. Усі види лежать в одній клітинці сітки, тож висота не стрибає. */
function tabs(items, onPick) {
  const views = items.map((item) => h('div', { class: 'v-view' }, item.view));
  if (items.length === 1) return [code(items[0].label), views[0]];
  const btns = items.map((item, i) => h('button', { class: 'v-tab', type: 'button', role: 'tab', onclick: () => pick(i) }, item.label));
  function pick(i) {
    btns.forEach((b, k) => b.setAttribute('aria-selected', String(k === i)));
    views.forEach((v, k) => v.classList.toggle('is-shown', k === i));
    onPick?.(i);
  }
  pick(0);
  return [h('div', { class: 'v-tabs', role: 'tablist' }, btns), h('div', { class: 'v-stack' }, views)];
}

const typed = (pic) => h('span', { class: 'v-typed' }, valueView(pic), h('span', { class: 'steps-type' }, pic.t));

const result = (label, pic) => h('div', { class: 'v-result' }, code(label), h('span', { class: 'v-eq', 'aria-hidden': 'true' }, '='), valueView(pic));

/* ---------- Види ---------- */

/** Код, розкладений на частини: кожна зі своїм кольором і поясненням. */
function parts(spec, d) {
  let n = 0;
  return [
    h(
      'pre',
      { class: 'v-parts' },
      splitParts(spec.code, spec.parts.map(([text]) => text)).map((piece) => (piece.part === null ? piece.text : h('span', { class: `v-part p${piece.part % 6}` }, piece.text))),
    ),
    h('dl', { class: 'v-legend' }, spec.parts.map(([text, note]) => [h('dt', {}, h('span', { class: `v-part p${n++ % 6}` }, text)), h('dd', {}, note)])),
    d.v ? h('div', { class: 'v-result' }, h('span', { class: 'v-eq', 'aria-hidden': 'true' }, '='), valueView(d.v)) : null,
  ];
}

function cells(spec, d) {
  const view = (item) => [d.base.rows || d.base.pairs ? valueView(d.base, { pick: item.pick }) : pickView(d.base, item.pick), result(item.code, item.v)];
  if (!spec.slice) return tabs(d.show.map((item) => ({ label: item.code, view: view(item) })));

  // Зріз можна міняти самому: числа в полях, порожнє поле означає запасне значення.
  const items = d.base.items ?? [...d.base.c[1]].map((ch) => ['s', ch]);
  const box = h('div', { class: 'v-view is-shown' });
  const inputs = ['звідки', 'доки', 'крок'].map((label) => h('input', { class: 'v-num', type: 'number', step: 1, 'aria-label': label, oninput: () => draw(null) }));
  const read = () => inputs.map((i) => (i.value.trim() === '' || !Number.isInteger(i.valueAsNumber) ? null : i.valueAsNumber));
  const btns = d.show.map((item) => {
    const ends = item.code.slice(spec.base.length + 1, -1).split(':');
    const set = () => {
      inputs.forEach((input, i) => {
        input.value = ends[i] ?? '';
      });
      draw(item.code);
    };
    return h('button', { class: 'v-tab', type: 'button', onclick: set }, item.code);
  });
  function draw(preset) {
    const [start, stop, step] = read();
    const pick = sliceIndices(items.length, start, stop, step);
    const text = `${spec.base}[${start ?? ''}:${stop ?? ''}${step === null ? '' : `:${step}`}]`;
    btns.forEach((b, i) => b.setAttribute('aria-pressed', String(d.show[i].code === (preset ?? text))));
    if (!pick) {
      fill(box, pickView(d.base, []), h('div', { class: 'v-result' }, code(text), h('span', { class: 'v-error' }, 'крок не може бути 0')));
      return;
    }
    const got = pick.map((i) => items[i]);
    fill(box, pickView(d.base, pick), result(preset ?? text, d.base.items ? { t: d.base.t, items: got, n: got.length } : { t: 'str', c: ['s', got.map(([, ch]) => ch).join('')] }));
  }
  btns[0].click();
  return [h('div', { class: 'v-tabs' }, btns), h('div', { class: 'v-slice' }, code(`${spec.base}[`), inputs[0], code(':'), inputs[1], code(':'), inputs[2], code(']')), box];
}

const flow = (spec, d) => h('div', { class: spec.stack ? 'v-flow is-stack' : 'v-flow' }, d.rows.map((row) => [typed(row.from), h('span', { class: 'v-step' }, code(row.code), arrow()), typed(row.v)]));

const chain = (spec, d) =>
  h(
    'div',
    { class: 'v-chain' },
    d.values.map((v, i) => [i ? h('span', { class: 'v-step down' }, arrow(), code(spec.steps[i - 1])) : spec.label ? code(spec.label) : null, valueView(v)]),
  );

function branch(spec, d) {
  return tabs(
    d.values.map((run, i) => {
      const pre = highlightedBlock(spec.code);
      pre.querySelectorAll('.line').forEach((row, k) => {
        const line = k + 1;
        const test = run.tests[line];
        const header = /^\s*else\b/.test(row.textContent);
        row.classList.add(run.ran.includes(line) || (header && run.ran.includes(line + 1)) ? 'is-run' : 'is-skip');
        if (test !== undefined) row.insertBefore(h('span', { class: `v-test k-${test ? 't' : 'f'}` }, test ? 'True' : 'False'), row.lastChild);
      });
      return { label: `${spec.name} = ${spec.values[i]}`, view: [pre, Object.entries(run.vars).map(([name, pic]) => result(name, pic)), run.out ? h('pre', { class: 'out steps-print' }, run.out.trimEnd()) : null] };
    }),
  );
}

function trace(spec, d) {
  const pre = highlightedBlock(spec.code);
  return h('div', { class: 'v-trace' }, pre, stepsView({ answer: d, code: spec.code, mark: (lines) => markLines(pre, lines) }));
}

const rows = (spec, d) => [rowsView(d.rows, !spec.chars), d.then.length ? h('div', { class: 'v-then' }, d.then.map((t) => result(t.code, t.v))) : null];

const table = (spec, d) => [spec.title ? code(spec.title) : null, valueView(d.v)];

function frames(spec, d) {
  const named = (item) => h('div', { class: 'v-frame' }, code(item.code), item.v.rows ? tableView(item.v, { paint: item.paint }) : valueView(item.v));
  return tabs(
    d.ops.map((op) => ({
      label: op.code,
      view: h(
        'div',
        { class: 'v-frames' },
        d.from.map((item, i) => (i || !(op.keep || op.mask) ? named(item) : h('div', { class: 'v-frame' }, code(item.code), tableView(item.v, { paint: item.paint, keep: op.keep, mask: op.mask })))),
        arrow(),
        h('div', { class: 'v-frame' }, h('code', { class: 'v-code v-gap', 'aria-hidden': 'true' }, '\u00a0'), op.v.rows ? tableView(op.v, { paint: op.paint, fresh: op.fresh }) : valueView(op.v)),
      ),
    })),
  );
}

/** Підсумки двовимірного масиву: по стовпцях унизу, по рядках праворуч. */
function axis(spec, d) {
  const label = (text) => h('code', { class: 'v-code' }, text.slice(0, text.indexOf('(') + 1), h('wbr', {}), text.slice(text.indexOf('(') + 1));
  const num = (c, cls) => h('td', { class: `num k-${c[0]} ${cls}` }, c[1]);
  return h(
    'div',
    { class: 'vt-box' },
    h(
      'table',
      { class: 'vt v-axis' },
      h('thead', {}, h('tr', {}, h('th', {}, code(spec.base)), d.base.cols.map((c) => h('th', { class: 'num' }, c)), h('th', { class: 'v-across num' }, label(spec.across)))),
      h(
        'tbody',
        {},
        d.base.rows.map((row, i) => h('tr', {}, h('th', {}, d.base.index[i]), row.map((c) => num(c, '')), num(d.across[i], 'v-across'))),
        h('tr', {}, h('th', { class: 'v-down' }, label(spec.down)), d.down.map((c) => num(c, 'v-down')), h('td', { class: 'v-none' })),
      ),
    ),
  );
}

const SVG = 'http://www.w3.org/2000/svg';
const REGIONS = [
  'M160 32A72 72 0 1 0 160 148A72 72 0 0 1 160 32Z',
  'M160 32A72 72 0 0 1 160 148A72 72 0 0 1 160 32Z',
  'M160 32A72 72 0 0 1 160 148A72 72 0 1 0 160 32Z',
];

/** Дві множини колами: зафарбовано те, що потрапило в результат. */
function venn(spec, d) {
  const el = (tag, attrs, text = '') => {
    const node = document.createElementNS(SVG, tag);
    for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
    node.textContent = text;
    return node;
  };
  const draw = (on) => {
    const svg = el('svg', { class: 'v-venn', viewBox: '40 0 240 172', 'aria-hidden': 'true' });
    REGIONS.forEach((path, i) => svg.append(el('path', { d: path, class: on[i] ? 'is-on' : '' })));
    [84, 160, 236].forEach((x, i) => d.regions[i].forEach((c, k) => svg.append(el('text', { x, y: 95 + (k - (d.regions[i].length - 1) / 2) * 18 }, c[1]))));
    svg.append(el('text', { x: 117, y: 12, class: 'v-name' }, spec.a), el('text', { x: 203, y: 12, class: 'v-name' }, spec.b));
    return svg;
  };
  return tabs(d.show.map((item) => ({ label: item.code, view: h('div', { class: 'v-sets' }, draw(item.on), valueView(item.v)) })));
}

/** Ділення з остачею: повні групи і те, що лишилось. */
function groups(spec, d) {
  const dots = (n) => Array.from({ length: n }, () => h('i', {}));
  return h(
    'div',
    { class: 'v-groups' },
    h('div', {}, h('div', { class: 'v-group-row' }, Array.from({ length: d.full }, () => h('span', { class: 'v-dots p0' }, dots(spec.size)))), result(`${spec.total} // ${spec.size}`, { t: 'int', c: ['n', String(d.full)] })),
    h('div', {}, h('div', { class: 'v-group-row' }, h('span', { class: 'v-dots p1' }, dots(d.rest))), result(`${spec.total} % ${spec.size}`, { t: 'int', c: ['n', String(d.rest)] })),
  );
}

function plot(spec, d, id, key) {
  const [width, height] = d.size;
  return h(
    'div',
    { class: 'v-plot' },
    d.table ? h('div', { class: 'v-frame v-wide' }, code(spec.table), tableView(d.table)) : null,
    h(
      'div',
      { class: 'v-image', style: `max-width:${width}px` },
      h('img', { src: images[`../visuals/plots/${id}-${key}.png`], width, height, alt: spec.marks.map(([, name, note]) => `${name}: ${note}`).join('; '), loading: 'lazy' }),
      d.marks.map(([x, y], i) => h('span', { class: 'v-mark', style: `left:${x}%;top:${y}%`, 'aria-hidden': 'true' }, String(i + 1))),
    ),
    h('ol', { class: 'v-marks' }, spec.marks.map(([, name, note]) => h('li', {}, h('span', {}, code(name), h('span', {}, note))))),
    h('div', { class: 'v-source' }, highlightedBlock(spec.code)),
  );
}

const KINDS = { parts, cells, flow, chain, branch, trace, rows, table, frames, axis, venn, groups, plot };

/** Заповнює позначки <figure data-visual="..."> у тексті теорії. */
export function mountVisuals(root, lesson) {
  for (const figure of root.querySelectorAll('figure[data-visual]')) {
    const key = figure.dataset.visual;
    const spec = lesson.visuals[key];
    figure.className = `visual visual-${spec.kind}`;
    fill(figure, KINDS[spec.kind](spec, data[lesson.id][key], lesson.id, key));
  }
}
