// Панель «По кроках»: який рядок виконується, чому дорівнює кожен шматок виразу, що у змінних.
import { h, fill } from './dom.js';
import { button } from './parts.js';
import { renderInfra, renderPending } from './result.js';
import { callNotes } from './signature-help.js';
import { pickView, rowsView, scalarView, valueView } from './values.js';
import { describeStep } from '../core/steps.js';

/**
 * Показує готову відповідь explain.py.
 * opts: { answer, code, prelude, mark: ([від, до] | null) => void }
 */
export function stepsView({ answer, code, prelude = '', mark }) {
  const total = answer.steps.length;
  const steps = answer.steps.map((_, i) => describeStep(answer, code, i));
  let index = 0;
  let tall = 0;
  let notes = null;

  const back = button('left', '', 'icon-only', { title: 'Попередній крок', 'aria-label': 'Попередній крок' });
  const next = button('right', '', 'primary icon-only', { title: 'Наступний крок', 'aria-label': 'Наступний крок' });
  const range = h('input', { class: 'steps-range', type: 'range', min: 1, max: total, value: 1, 'aria-label': 'Крок' });
  const count = h('span', { class: 'steps-count', style: `--ch:${String(total).length * 2 + 3}` });
  const body = h('div', { class: 'steps-body', 'aria-live': 'polite', style: `--name-ch:${nameWidth()}` });

  /** Ширина назв одна на всі кроки, тож значення стоять на місці. */
  function nameWidth() {
    const names = steps.flatMap((s) => s.vars.map((v) => v.name.length + v.pic.t.length + 2));
    const exprs = steps.flatMap((s) => s.values.map((v) => Math.max(24, v.code.length, (v.filled?.length ?? 0) + 2)));
    return Math.max(0, ...names, ...exprs) + 1;
  }

  function keepHeight() {
    if (body.querySelector('img')) return;
    body.style.minHeight = '';
    tall = Math.max(tall, body.offsetHeight);
    body.style.minHeight = `${tall}px`;
  }

  function valueRow(v) {
    const note = v.at !== null && notes ? notes(v.at) : null;
    let shown;
    if (v.out !== undefined) shown = h('pre', { class: 'out steps-print' }, v.out.replace(/\n$/, ''));
    else if (v.rows) shown = [rowsView(v.rows), v.pic ? valueView(v.pic) : null];
    else if (v.pick) shown = [v.base.pairs ? valueView(v.base, { pick: v.pick }) : pickView(v.base, v.pick), valueView(v.pic)];
    else shown = valueView(v.pic);
    return h(
      'div',
      { class: 'steps-value' },
      h('div', { class: 'steps-expr' }, h('code', {}, v.code), v.filled ? h('code', { class: 'steps-filled' }, v.filled) : null, note ? h('span', { class: 'steps-note' }, note) : null),
      h('div', { class: 'steps-result' }, shown),
    );
  }

  const variableRow = (v) =>
    h(
      'div',
      { class: `steps-var${v.fresh ? ' is-fresh' : ''}` },
      h('div', { class: 'steps-name' }, h('code', {}, v.name), h('span', { class: 'steps-type' }, v.pic.t)),
      h('div', { class: 'steps-result' }, v.was?.c && v.pic.c ? h('span', { class: 'steps-change' }, h('s', { class: 'steps-was' }, scalarView(v.was.c)), scalarView(v.pic.c)) : valueView(v.pic)),
    );

  function show(i) {
    index = Math.max(0, Math.min(total - 1, i));
    const step = steps[index];
    const last = index === total - 1;
    range.value = index + 1;
    count.textContent = `${index + 1} / ${total}`;
    back.disabled = index === 0;
    next.disabled = last;
    mark(step.lines);
    const where = [step.fn ? `${step.fn}()` : null, step.turn ? `оберт ${step.turn}` : null, step.call ? `виклик ${step.call}()` : null].filter(Boolean);
    fill(
      body,
      where.length ? h('div', { class: 'steps-where' }, where.map((text) => h('span', {}, text))) : null,
      step.values.length ? h('div', { class: 'steps-values' }, step.values.map(valueRow)) : null,
      step.vars.length ? h('div', { class: 'steps-block' }, h('div', { class: 'out-label' }, 'Змінні'), h('div', { class: 'steps-vars' }, step.vars.map(variableRow))) : null,
      step.out ? h('div', { class: 'steps-block' }, h('div', { class: 'out-label' }, 'Вивід раніше'), h('pre', { class: 'out' }, step.out.replace(/\n$/, ''))) : null,
      last && answer.error ? h('div', { class: 'verdict fail' }, h('span', {}, answer.error)) : null,
      last && answer.cut ? h('div', { class: 'steps-note' }, `Показано перші ${total} кроків`) : null,
      last ? answer.images.map((src) => h('img', { class: 'figure', src: `data:image/png;base64,${src}`, alt: 'Графік' })) : null,
    );
    keepHeight();
  }

  back.addEventListener('click', () => show(index - 1));
  next.addEventListener('click', () => show(index + 1));
  range.addEventListener('input', () => show(Number(range.value) - 1));

  const el = h('div', { class: 'steps' }, h('div', { class: 'steps-bar' }, back, next, range, count), body);
  show(0);
  callNotes(code, prelude).then((read) => {
    notes = read;
    show(index);
  });

  // Висота панелі лише росте: текст під нею не стрибає вгору-вниз від кроку до кроку.
  let width = 0;
  new ResizeObserver(([entry]) => {
    if (Math.abs(entry.contentRect.width - width) < 1) return;
    width = entry.contentRect.width;
    tall = 0;
    keepHeight();
  }).observe(el);
  return el;
}

/**
 * Кнопка «По кроках» і місце для панелі.
 * opts: { runner, code: () => текст, prelude: [блоки], mark, cls: вигляд кнопки }
 */
export function createSteps({ runner, code, prelude = [], mark, cls = 'ghost' }) {
  const btn = button('steps', 'По кроках', cls, { 'aria-expanded': 'false' });
  const box = h('div', { class: 'reveal steps-box', hidden: true });
  let turn = 0;

  function close() {
    turn += 1;
    if (box.hidden) return;
    box.hidden = true;
    box.replaceChildren();
    btn.setAttribute('aria-expanded', 'false');
    btn.classList.remove('is-on');
    mark(null);
  }

  async function open() {
    turn += 1;
    const mine = turn;
    box.hidden = false;
    btn.setAttribute('aria-expanded', 'true');
    btn.classList.add('is-on');
    renderPending(box, ['ready', 'running'].includes(runner.status.state) ? 'Виконую' : 'Завантажую Python, перший запуск довший');
    const text = code();
    const outcome = await runner.run({ code: text, prelude, explain: true });
    if (mine !== turn) return;
    const answer = outcome.result;
    if (outcome.infraError) renderInfra(box, outcome.infraError);
    else if (answer.steps?.length) box.replaceChildren(stepsView({ answer, code: text, prelude: prelude.join('\n'), mark }));
    else {
      renderInfra(box, answer.error ?? 'У коді ще немає рядків, що виконуються');
      if (answer.errorLine) mark([answer.errorLine, answer.errorLine]);
    }
  }

  btn.addEventListener('click', () => (box.hidden ? open() : close()));
  return { btn, box, close };
}
