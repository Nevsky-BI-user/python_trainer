// Сторінка уроку: теорія, приклади з живим запуском, вправи.
import { h } from '../dom.js';
import { highlightedBlock, markLines } from '../editor.js';
import { createAssistant } from '../assistant.js';
import { createExercise } from '../exercise.js';
import { createSteps } from '../steps.js';
import { mountVisuals } from '../visuals.js';
import { renderResult, renderPending, renderInfra } from '../result.js';
import { button, pageHead, pager, progressChip } from '../parts.js';
import { lessonHref } from '../router.js';
import { exercisePayload } from '../../core/evaluate.js';
import { exerciseId } from '../../core/catalog.js';
import { exerciseContext, lessonContext } from '../../core/assistant.js';

const PROMPTS = ['Поясни простішими словами', 'Покажи ще приклад', 'Де це стане в пригоді?'];

export function lessonView(ctx, route) {
  const { catalog, store, runner } = ctx;
  const entry = catalog.lessonById.get(route.id);
  if (!entry) return null;
  const { lesson, module, number, moduleNumber } = entry;
  const index = catalog.lessons.indexOf(entry);
  const { prev, next } = catalog.neighbours(catalog.lessons, index);
  const toLink = (e) => (e ? { href: lessonHref(e.lesson.id), number: e.number, title: e.lesson.title } : null);

  const chip = progressChip();
  const syncChip = () => {
    const c = catalog.count(entry.itemIds, store.isDone);
    chip.update(c.done, c.total);
  };

  const examples = lesson.examples.map((example) => exampleCard(ctx, example));
  const exercises = lesson.exercises.map((item, i) =>
    createExercise(ctx, {
      id: exerciseId(lesson, i),
      item,
      badge: `Вправа ${i + 1}`,
      payload: (code) => exercisePayload(item, code),
      context: () => exerciseContext(entry, i),
      onPassed: (first) => {
        if (first && entry.itemIds.every(store.isDone)) ctx.toast(`Урок ${number} пройдено`);
      },
    }),
  );

  const assistant = createAssistant({ id: lesson.id, context: () => lessonContext(entry), prompts: PROMPTS });

  const theory = h('section', { class: 'prose theory', html: lesson.theory });
  mountVisuals(theory, lesson);

  const el = h(
    'article',
    { class: 'page lesson' },
    pageHead({
      crumbs: [['Огляд', '#/'], [`Модуль ${moduleNumber} · ${module.title}`, null]],
      number,
      title: lesson.title,
      meta: entry.itemIds.length ? [chip.el] : [],
    }),
    theory,
    assistant.btn && h('div', { class: 'theory-ask' }, assistant.btn, assistant.box),
    examples.length ? h('h2', { class: 'section-title' }, 'Приклади') : null,
    examples.map((e) => e.el),
    exercises.length ? h('h2', { class: 'section-title' }, 'Вправи') : null,
    exercises.map((e) => e.el),
    pager(toLink(prev), toLink(next), { prevLabel: 'Попередній урок', nextLabel: 'Наступний урок', label: 'Сусідні уроки' }),
  );

  syncChip();
  const unsubscribe = store.subscribe(syncChip);
  runner.prefetch([...lesson.examples.map((e) => e.code), ...lesson.exercises.map((e) => e.solution)].join('\n'));

  return {
    el,
    title: `${number} ${lesson.title}`,
    update: (r) => r.name === 'lesson' && r.id === lesson.id,
    anchorId: (r) => (r.anchor ? `${lesson.id}/${r.anchor}` : null),
    destroy() {
      unsubscribe();
      assistant.destroy();
      examples.forEach((e) => e.destroy());
      exercises.forEach((e) => e.destroy());
    },
  };
}

function exampleCard(ctx, example) {
  const body = h('div', { class: 'example-body' }, example.output ? h('pre', { class: 'out' }, example.output) : null);
  const runBtn = button('play', 'Запустити', 'small ghost');
  const sandboxBtn = button('terminal', 'У пісочницю', 'small ghost');
  const code = highlightedBlock(example.code);
  const steps = createSteps({ runner: ctx.runner, code: () => example.code, mark: (lines) => markLines(code, lines), cls: 'small ghost' });
  const el = h(
    'div',
    { class: 'example' },
    h('div', { class: 'example-code' }, code),
    h(
      'div',
      { class: 'example-out' },
      h('div', { class: 'example-bar' }, h('span', { class: 'out-label' }, 'Вивід'), h('span', { class: 'card-spacer' }), runBtn, steps.btn, sandboxBtn),
      body,
      steps.box,
    ),
  );

  let running = false;
  async function run() {
    if (running) return;
    running = true;
    runBtn.disabled = true;
    renderPending(body, 'Виконую');
    const outcome = await ctx.runner.run({ code: example.code, prelude: [], check: null });
    running = false;
    runBtn.disabled = false;
    if (outcome.infraError) renderInfra(body, outcome.infraError);
    else renderResult(body, { result: outcome.result, plain: true });
  }

  runBtn.addEventListener('click', run);
  sandboxBtn.addEventListener('click', () => ctx.openInSandbox(example.code));

  // Приклади з графіками будуються, коли доходять до екрана: картинок у контенті немає.
  let observer = null;
  if (example.images && 'IntersectionObserver' in window) {
    observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          observer.disconnect();
          observer = null;
          run();
        }
      },
      { rootMargin: '200px 0px' },
    );
    observer.observe(el);
  }

  return { el, destroy: () => observer?.disconnect() };
}
