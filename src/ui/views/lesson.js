// Сторінка уроку: теорія, приклади з живим запуском, вправи.
import { h, seenPart } from '../dom.js';
import { icon } from '../icons.js';
import { highlightedBlock, markLines } from '../editor.js';
import { createExercise } from '../exercise.js';
import { createSteps } from '../steps.js';
import { mountVisuals } from '../visuals.js';
import { renderResult, renderPending, renderInfra } from '../result.js';
import { button, exerciseStrip, pageHead, pager, practiceCards } from '../parts.js';
import { lessonHref, taskHref } from '../router.js';
import { exercisePayload } from '../../core/evaluate.js';
import { exerciseId, theoryHtml } from '../../core/catalog.js';
import { describeScreen, exerciseAbout, lessonContext } from '../../core/assistant.js';

const PROMPTS = ['Поясни простішими словами', 'Покажи ще приклад', 'Де це стане в пригоді?'];

export function lessonView(ctx, route) {
  const { catalog, store, runner } = ctx;
  const entry = catalog.lessonById.get(route.id);
  if (!entry) return null;
  const { lesson, number } = entry;
  const index = catalog.lessons.indexOf(entry);
  const { prev, next } = catalog.neighbours(catalog.lessons, index);
  const toLink = (e) => (e ? { href: lessonHref(e.lesson.id), number: e.number, title: e.lesson.title } : null);

  const labels = { prevLabel: 'Попередній урок', nextLabel: 'Наступний урок' };
  const strip = exerciseStrip(entry.itemIds.map((id, i) => ({ id, href: lessonHref(lesson.id, `e${i + 1}`) })), lessonHref(lesson.id));
  const unlocked = catalog.tasksAfter(entry);
  const practice = practiceCards(unlocked, taskHref);
  const syncProgress = () => {
    strip.update(store.isDone);
    practice.update(store.isDone);
  };
  const head = pageHead({ number, title: lesson.title, prev: toLink(prev), next: toLink(next), ...labels, extra: entry.itemIds.length ? [strip.el] : [] });

  const examples = lesson.examples.map((example, i) =>
    exampleCard(ctx, example, { id: `${lesson.id}/x${i + 1}`, from: { href: lessonHref(lesson.id, `x${i + 1}`), number, title: lesson.title } }),
  );
  const exercises = lesson.exercises.map((item, i) =>
    createExercise(ctx, {
      id: exerciseId(lesson, i),
      item,
      badge: `Вправа ${i + 1}`,
      payload: (code) => exercisePayload(item, code),
      about: { title: `Про вправу ${i + 1}`, text: exerciseAbout(entry, i) },
      onPassed: (first) => {
        if (first && entry.itemIds.every(store.isDone)) ctx.toast(unlocked.length ? `Урок ${number} пройдено, далі практикум` : `Урок ${number} пройдено`);
      },
    }),
  );

  const theory = h('section', { class: 'prose theory', html: theoryHtml(lesson) });
  mountVisuals(theory, lesson);
  const reading = {
    id: lesson.id,
    title: 'Про теорію',
    state: () => describeScreen([...theory.children, ...examples.map((e) => e.el)].filter((el) => seenPart(el) > 0).map((el) => el.innerText.trim())),
    prompts: PROMPTS,
  };

  const el = h(
    'article',
    { class: 'page lesson' },
    theory,
    examples.length ? h('h2', { class: 'section-title' }, 'Приклади') : null,
    examples.map((e) => e.el),
    exercises.length ? h('h2', { class: 'section-title' }, 'Вправи') : null,
    exercises.map((e) => e.el),
    unlocked.length ? h('h2', { class: 'section-title' }, icon('stairs'), h('span', {}, 'Далі практикум: задачі з життя')) : null,
    unlocked.length ? practice.el : null,
    pager(toLink(prev), toLink(next), { ...labels, label: 'Сусідні уроки' }),
  );

  syncProgress();
  const unsubscribe = store.subscribe(syncProgress);
  runner.prefetch([...lesson.examples.map((e) => e.code), ...lesson.exercises.map((e) => e.solution)].join('\n'));

  return {
    el,
    head,
    title: `${number} ${lesson.title}`,
    update: (r) => r.name === 'lesson' && r.id === lesson.id,
    assistant: { context: () => lessonContext(entry), places: () => [reading, ...exercises.map((e) => e.place)] },
    functions: { id: lesson.id, kind: 'lesson' },
    anchorId: (r) => (r.anchor ? `${lesson.id}/${r.anchor}` : null),
    destroy() {
      unsubscribe();
      examples.forEach((e) => e.destroy());
      exercises.forEach((e) => e.destroy());
    },
  };
}

function exampleCard(ctx, example, { id, from }) {
  const body = h('div', { class: 'example-body' }, example.output ? h('pre', { class: 'out' }, example.output) : null);
  const runBtn = button('play', 'Запустити', 'small ghost');
  const sandboxBtn = button('terminal', 'У пісочницю', 'small ghost');
  const code = highlightedBlock(example.code);
  const steps = createSteps({ runner: ctx.runner, code: () => example.code, mark: (lines) => markLines(code, lines), cls: 'small ghost' });
  const el = h(
    'div',
    { class: 'example', id },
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
  sandboxBtn.addEventListener('click', () => ctx.openInSandbox(example.code, from));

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
