// Картка вправи або кроку: умова, редактор, дії, підказка, розв'язок, результат.
import { h } from './dom.js';
import { icon } from './icons.js';
import { createEditor, highlightedBlock, markLines } from './editor.js';
import { renderResult, renderPending, renderInfra } from './result.js';
import { createSteps } from './steps.js';
import { describeAttempt } from '../core/assistant.js';
import { judge } from '../core/evaluate.js';

/** Готові питання асистенту, поки розмова порожня. */
const PROMPTS = ['З чого почати?', 'Що не так у моєму коді?', 'Поясни помилку', 'Дай ще одну підказку'];

/**
 * ctx: { store, runner }
 * opts: {
 *   id: ідентифікатор для прогресу і збереженого коду,
 *   item: вправа чи крок ({ task, starter, solution, expected, check, hint }),
 *   badge: підпис картки («Вправа 2», «Крок 3 з 5»),
 *   title: необов'язкова назва (для кроків),
 *   payload: (code) => корисне навантаження для запуску,
 *   about: { title, text }: місце для асистента, «Про вправу 2» і умова,
 *   onPassed: () => void (після зарахування),
 * }
 */
export function createExercise(ctx, { id, item, badge, title = null, payload, about, onPassed }) {
  const { store, runner } = ctx;
  const done = () => store.isDone(id);
  const blocks = payload('').prelude;
  const prelude = blocks.join('\n');
  let last = null;

  const state = h('span', { class: 'card-state' });
  const syncState = () => {
    state.replaceChildren(...(done() ? [icon('check'), 'Зараховано'] : []));
    card.classList.toggle('is-done', done());
  };

  const host = h('div', { class: 'editor-host' });
  const result = h('div', { class: 'result', 'aria-live': 'polite' });

  const runBtn = h('button', { class: 'btn', type: 'button', title: 'Запустити (Ctrl+Enter)', 'aria-keyshortcuts': 'Control+Enter' }, icon('play'), h('span', {}, 'Запустити'));
  const checkBtn = h('button', { class: 'btn primary', type: 'button', title: 'Перевірити (Ctrl+Shift+Enter)', 'aria-keyshortcuts': 'Control+Shift+Enter' }, icon('check'), h('span', {}, 'Перевірити'));
  const hintBtn = item.hint ? h('button', { class: 'btn ghost', type: 'button', 'aria-expanded': 'false' }, icon('bulb'), h('span', {}, 'Підказка')) : null;
  const solBtn = h('button', { class: 'btn ghost', type: 'button', 'aria-expanded': 'false' }, icon('eye'), h('span', {}, 'Розв\'язок'));
  const resetBtn = h('button', { class: 'btn ghost icon-only', type: 'button', title: 'Повернути початковий код', 'aria-label': 'Повернути початковий код' }, icon('reset'));

  // Підказка: звичайний текст (може містити «<» у порівняннях), тому не HTML.
  const hintBox = item.hint ? h('div', { class: 'reveal hint', hidden: true }, icon('bulb'), h('div', { class: 'hint-text' }, item.hint)) : null;
  const insertBtn = h('button', { class: 'btn ghost small', type: 'button' }, icon('copy'), h('span', {}, 'Вставити в редактор'));
  const solCode = highlightedBlock(item.solution, { prelude });
  const solSteps = createSteps({ runner, code: () => item.solution, prelude: blocks, mark: (lines) => markLines(solCode, lines), cls: 'ghost small' });
  const solBox = h(
    'div',
    { class: 'reveal solution', hidden: true },
    h('div', { class: 'reveal-head' }, h('span', { class: 'out-label' }, 'Еталонний розв\'язок'), h('span', { class: 'card-spacer' }), solSteps.btn, insertBtn),
    solCode,
    solSteps.box,
  );
  const steps = createSteps({ runner, code: () => editor.getValue(), prelude: blocks, mark: (lines) => editor.markStep(lines) });

  const askBtn = ctx.assistant && h('button', { class: 'btn ghost ask-btn', type: 'button', title: 'Запитати асистента' }, icon('chat'), h('span', {}, 'Запитати'));

  const card = h(
    'section',
    { class: 'card exercise', id },
    h('header', { class: 'card-head' }, h('span', { class: 'badge' }, badge), title ? h('h3', { class: 'card-title' }, title) : null, h('span', { class: 'card-spacer' }), state),
    h('div', { class: 'prose task-text', html: item.task }),
    h('div', { class: 'editor-shell' }, host),
    h('div', { class: 'actions' }, runBtn, checkBtn, steps.btn, h('span', { class: 'actions-spacer' }), askBtn, hintBtn, solBtn, resetBtn),
    steps.box,
    hintBox,
    solBox,
    result,
  );
  const place = { id, title: about.title, el: card, about: about.text, state: () => describeAttempt({ code: editor.getValue(), last }), prompts: PROMPTS, toCode: () => editor.reveal() };

  const editor = createEditor(host, {
    doc: store.getCode(id) ?? item.starter,
    starter: item.starter,
    prelude,
    label: `${badge}: редактор коду`,
    onChange: (code) => {
      steps.close();
      if (code === item.starter) store.clearCode(id);
      else store.setCode(id, code);
    },
    onRun: () => execute('run'),
    onCheck: () => execute('check'),
  });

  let busy = false;
  async function execute(mode) {
    if (busy) return;
    busy = true;
    card.classList.add('is-busy');
    runBtn.disabled = checkBtn.disabled = true;
    editor.markError(null);
    const status = runner.status.state;
    renderPending(result, status === 'ready' || status === 'running' ? 'Виконую' : 'Завантажую Python, перший запуск довший');

    const code = editor.getValue();
    const base = payload(code);
    const outcome = await runner.run(mode === 'check' ? base : { ...base, check: null });

    busy = false;
    card.classList.remove('is-busy');
    runBtn.disabled = checkBtn.disabled = false;

    if (outcome.infraError) {
      renderInfra(result, outcome.infraError);
      return;
    }
    const res = outcome.result;
    last = { code, result: res, verdict: null };
    if (res.errorLine) editor.markError(res.errorLine);
    if (mode === 'check') {
      const verdict = judge(item, res);
      last.verdict = verdict;
      renderResult(result, { result: res, verdict });
      if (verdict.passed) {
        const first = !done();
        store.markDone(id);
        syncState();
        onPassed?.(first);
      } else if (!solBox.hidden) {
        toggle(solBtn, solBox);
      }
    } else {
      renderResult(result, { result: res });
    }
  }

  const toggle = (btn, box) => {
    const open = box.hidden;
    box.hidden = !open;
    btn.setAttribute('aria-expanded', String(open));
    btn.classList.toggle('is-on', open);
  };

  runBtn.addEventListener('click', () => execute('run'));
  checkBtn.addEventListener('click', () => execute('check'));
  askBtn?.addEventListener('click', () => ctx.assistant.ask(place));
  hintBtn?.addEventListener('click', () => toggle(hintBtn, hintBox));
  solBtn.addEventListener('click', () => toggle(solBtn, solBox));
  insertBtn.addEventListener('click', () => {
    editor.setValue(item.solution);
    editor.focus();
  });
  resetBtn.addEventListener('click', () => {
    editor.setValue(item.starter);
    store.clearCode(id);
    result.replaceChildren();
    last = null;
    editor.focus();
  });

  syncState();
  return {
    el: card,
    editor,
    place,
    destroy: () => editor.view.destroy(),
  };
}
