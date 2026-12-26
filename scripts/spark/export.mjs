// Увесь код уроків і практикуму, що вживає Spark, у stdout: { "l10-1/x1": код }.
// x приклад, e еталон вправи, s заготовка, «p6-1/2» крок задачі разом з усім, що виконано перед ним.
import { loadContent } from '../lib/load-content.mjs';
import { usesSpark } from '../../src/runtime/spark.js';

const { modules, levels } = await loadContent();
const out = {};
const add = (id, code) => {
  if (usesSpark(code)) out[id] = code;
};
for (const lesson of modules.flatMap((m) => m.lessons)) {
  lesson.examples.forEach((e, i) => add(`${lesson.id}/x${i + 1}`, e.code));
  lesson.exercises.forEach((e, i) => {
    add(`${lesson.id}/e${i + 1}`, e.solution);
    add(`${lesson.id}/s${i + 1}`, e.starter);
  });
}
for (const task of levels.flatMap((l) => l.tasks)) {
  let before = task.setup ?? '';
  task.steps.forEach((step, i) => {
    before += `\n${step.solution}`;
    add(`${task.id}/${i + 1}`, before);
  });
}
process.stdout.write(JSON.stringify(out));
