// Пісочниця: вільний код без перевірки, зберігається між сесіями.
import { h } from '../dom.js';
import { createEditor } from '../editor.js';
import { createSteps } from '../steps.js';
import { renderResult, renderPending, renderInfra } from '../result.js';
import { icon } from '../icons.js';
import { button, pageHead } from '../parts.js';
import { describeAttempt, sandboxContext } from '../../core/assistant.js';

export const SANDBOX_ID = 'sandbox';

const PROMPTS = ['Поясни цей код', 'Поясни помилку', 'Як написати коротше?'];

export const SANDBOX_DEFAULT = `import pandas as pd

sales = pd.DataFrame({
    "місто": ["Київ", "Львів", "Одеса", "Дніпро"],
    "виручка": [182_400, 96_300, 121_750, 88_900],
})

print(sales.sort_values("виручка", ascending=False))
print("Разом:", sales["виручка"].sum())
`;

// { code, from }: код, з якого почали (за ним своя розмова з асистентом, правки її не міняють),
// і приклад уроку, звідки прийшли: { href, number, title } або null.
let opened = null;

export function putInSandbox(store, code, from) {
  opened = { code, from };
  store.setCode(SANDBOX_ID, code);
}

export function sandboxView(ctx) {
  const { store, runner } = ctx;
  const saved = store.getCode(SANDBOX_ID);
  if (!opened || saved === undefined) opened = { code: saved ?? SANDBOX_DEFAULT, from: opened?.from ?? null };
  const { from } = opened;
  const host = h('div', { class: 'editor-host' });
  const result = h('div', { class: 'result', 'aria-live': 'polite' });
  const runBtn = button('play', 'Запустити', 'primary', { title: 'Запустити (Ctrl+Enter)', 'aria-keyshortcuts': 'Control+Enter' });
  const resetBtn = button('reset', 'Початковий код', 'ghost');

  const editor = createEditor(host, {
    doc: saved ?? SANDBOX_DEFAULT,
    label: 'Пісочниця: редактор коду',
    onChange: (code) => {
      steps.close();
      if (code === SANDBOX_DEFAULT) store.clearCode(SANDBOX_ID);
      else store.setCode(SANDBOX_ID, code);
    },
    onRun: run,
    onCheck: run,
  });

  const steps = createSteps({ runner, code: () => editor.getValue(), mark: (lines) => editor.markStep(lines) });

  let last = null;
  const placeNow = () => ({ id: `${SANDBOX_ID}\n${opened.code}`, title: 'Про код у пісочниці', state: () => describeAttempt({ code: editor.getValue(), last }), prompts: PROMPTS, toCode: () => editor.reveal() });
  let place = placeNow();
  const askBtn = ctx.assistant && button('chat', 'Запитати', 'ghost ask-btn', { title: 'Запитати асистента' });

  let busy = false;
  async function run() {
    if (busy) return;
    busy = true;
    runBtn.disabled = true;
    editor.markError(null);
    const status = runner.status.state;
    renderPending(result, status === 'ready' || status === 'running' ? 'Виконую' : 'Завантажую Python, перший запуск довший');
    const code = editor.getValue();
    const outcome = await runner.run({ code, prelude: [], check: null });
    busy = false;
    runBtn.disabled = false;
    if (outcome.infraError) {
      renderInfra(result, outcome.infraError);
      return;
    }
    last = { code, result: outcome.result, verdict: null };
    if (outcome.result.errorLine) editor.markError(outcome.result.errorLine);
    renderResult(result, { result: outcome.result });
  }

  runBtn.addEventListener('click', run);
  askBtn?.addEventListener('click', () => ctx.assistant.ask(place));
  resetBtn.addEventListener('click', async () => {
    if (editor.getValue() !== SANDBOX_DEFAULT && !(await ctx.confirm('Повернути початковий код пісочниці? Поточний код буде замінено.', 'Повернути'))) return;
    editor.setValue(SANDBOX_DEFAULT);
    store.clearCode(SANDBOX_ID);
    result.replaceChildren();
    last = null;
    opened = { code: SANDBOX_DEFAULT, from };
    place = placeNow();
    ctx.assistant?.refresh();
  });

  const el = h(
    'article',
    { class: 'page sandbox' },
    h(
      'section',
      { class: 'card exercise' },
      h('div', { class: 'editor-shell tall' }, host),
      h('div', { class: 'actions' }, runBtn, steps.btn, h('span', { class: 'actions-spacer' }), askBtn, resetBtn),
      steps.box,
      result,
    ),
  );

  const back = from && h('a', { class: 'btn small', href: from.href, title: `Назад до уроку ${from.number} ${from.title}` }, icon('left'), h('span', {}, `Урок ${from.number}`));

  runner.prefetch(editor.getValue());
  return {
    el,
    head: pageHead({ title: 'Пісочниця', extra: [back] }),
    title: 'Пісочниця',
    assistant: { context: sandboxContext, places: () => [place] },
    destroy: () => editor.view.destroy(),
  };
}
