// Ворота контенту: схема, заборонені символи, реальний запуск у Pyodide.
//   npm run verify                 усе
//   npm run verify -- --only p4    лише ідентифікатори, що починаються з p4
//   npm run verify -- --no-run     лише схема і текст, без Python
//   npm run verify -- --verbose    ще й справжній вивід кожного прикладу та еталону
//
// Для кожного прикладу: вивід коду == output.
// Для кожної вправи і кроку задачі: еталон проходить (вивід/перевірка), а стартовий
// код НЕ проходить (інакше перевірка порожня і зараховує будь-що).
// Розбір по кроках того самого коду дає той самий вивід і ту саму помилку.
// Малюнки теорії: дані в src/visuals/data.json == порахованим зараз.
import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { createNodeRuntime } from './lib/node-runtime.mjs';
import { loadContent } from './lib/load-content.mjs';
import { compareOutput, exercisePayload, stepPayload, judge } from '../src/core/evaluate.js';
import { validateContent } from '../src/core/schema.js';
import { sliceIndices } from '../src/core/steps.js';
import { createVisuals, DATA_FILE, IMAGE_DIR, imageName } from './lib/visuals.mjs';

const args = process.argv.slice(2);
const only = args.includes('--only') ? args[args.indexOf('--only') + 1] : null;
const noRun = args.includes('--no-run');
const verbose = args.includes('--verbose');

const { modules, levels } = await loadContent();
const problems = validateContent({ modules, levels });
const failures = [];
const stats = { examples: 0, exercises: 0, steps: 0, explained: 0, visuals: 0 };

const selected = (id) => !only || id.startsWith(only);

if (!noRun) {
  const rt = await createNodeRuntime();
  const compute = await createVisuals(rt);
  const drawn = JSON.parse(await readFile(DATA_FILE, 'utf8'));
  checkSlices(rt);

  for (const mod of modules) {
    for (const lesson of mod.lessons) {
      if (!selected(lesson.id) && !selected(mod.id)) continue;
      for (const [key, spec] of Object.entries(lesson.visuals ?? {})) {
        const id = `${lesson.id}/${key}`;
        stats.visuals += 1;
        try {
          const { data } = await compute(spec);
          if (!isDeepStrictEqual(data, drawn[lesson.id]?.[key])) failures.push({ id, what: 'малюнок застарів: npm run visuals' });
          else if (spec.kind === 'plot' && !existsSync(path.join(IMAGE_DIR, imageName(lesson.id, key)))) failures.push({ id, what: 'немає картинки графіка: npm run visuals' });
        } catch (err) {
          failures.push({ id, what: 'малюнок не рахується', actual: err.message });
        }
      }
      for (const [i, ex] of lesson.examples.entries()) {
        const id = `${lesson.id}/x${i + 1}`;
        stats.examples += 1;
        const r = await rt.run({ code: ex.code });
        await checkExplained(rt, id, { code: ex.code }, r);
        const shown = r.error ? r.stdout + r.error : r.stdout;
        const cmp = compareOutput(shown, ex.output);
        if (!cmp.equal) failures.push({ id, what: `вивід прикладу розходиться з output (рядок ${cmp.line})`, actual: shown });
        else if (r.images.length && !ex.images) failures.push({ id, what: 'приклад малює графік: додай images: true' });
        else if (verbose) report(id, shown);
      }
      for (const [i, ex] of lesson.exercises.entries()) {
        const id = `${lesson.id}/e${i + 1}`;
        stats.exercises += 1;
        await checkItem(rt, id, ex, (code) => exercisePayload(ex, code));
      }
    }
  }

  for (const level of levels) {
    for (const task of level.tasks) {
      if (!selected(task.id) && !selected(level.id)) continue;
      for (const [i, step] of task.steps.entries()) {
        const id = `${task.id}/s${i + 1}`;
        stats.steps += 1;
        await checkItem(rt, id, step, (code) => stepPayload(task, i, code));
      }
    }
  }
}

function report(id, stdout) {
  console.log(`ok ${id}`);
  const text = String(stdout ?? '').replace(/\n+$/, '');
  if (text) console.log(text.split('\n').map((l) => `        | ${l}`).join('\n'));
}

/** «По кроках» виконує той самий код: вивід і помилка мають збігатися зі звичайним запуском. */
async function checkExplained(rt, id, payload, plain) {
  const answer = await rt.run({ ...payload, explain: true });
  stats.explained += 1;
  if (!answer.steps?.length) failures.push({ id, what: 'розбір по кроках порожній', actual: answer.error });
  else if (answer.cut) return; // довгий цикл: показано лише перші кроки
  else if (answer.out !== plain.stdout) failures.push({ id, what: 'розбір по кроках дає інший вивід', actual: answer.out });
  else if (Boolean(answer.error) !== Boolean(plain.error)) failures.push({ id, what: 'розбір по кроках і запуск розходяться в помилці', actual: answer.error ?? plain.error });
}

/** Зріз у малюнках рахує JS: ті самі номери, що й у Python, для всіх меж і кроків. */
function checkSlices(rt) {
  const cases = JSON.parse(
    rt.pyodide.runPython(`
import json
ends = [None, *range(-7, 8)]
json.dumps([[n, a, b, c, list(range(n))[a:b:c]] for n in (0, 1, 5) for a in ends for b in ends for c in (None, 1, 2, 3, -1, -2, -3)])
`),
  );
  for (const [n, start, stop, step, expected] of cases) {
    if (!isDeepStrictEqual(sliceIndices(n, start, stop, step), expected)) failures.push({ id: 'зріз', what: `[${start}:${stop}:${step}] для ${n} елементів`, actual: JSON.stringify(expected) });
  }
}

async function checkItem(rt, id, item, makePayload) {
  const good = await rt.run(makePayload(item.solution));
  await checkExplained(rt, id, makePayload(item.solution), good);
  const verdict = judge(item, good);
  if (!verdict.passed) {
    failures.push({
      id,
      what: `еталонний розв'язок не проходить: ${verdict.message}`,
      actual: good.error || good.stdout,
    });
  } else if (verbose) {
    report(id, good.stdout);
  }
  const bad = await rt.run(makePayload(item.starter));
  if (judge(item, bad).passed) {
    failures.push({ id, what: 'стартовий код уже проходить перевірку: перевірка нічого не перевіряє' });
  }
}

const total = { modules: modules.length, lessons: 0, exercises: 0, levels: levels.length, tasks: 0, steps: 0 };
for (const m of modules) { total.lessons += m.lessons.length; total.exercises += m.lessons.reduce((s, l) => s + l.exercises.length, 0); }
for (const l of levels) { total.tasks += l.tasks.length; total.steps += l.tasks.reduce((s, t) => s + t.steps.length, 0); }

console.log(`Контент: модулів ${total.modules}, уроків ${total.lessons}, вправ ${total.exercises}; рівнів ${total.levels}, задач ${total.tasks}, кроків ${total.steps}`);
if (!noRun) console.log(`Запущено: прикладів ${stats.examples}, вправ ${stats.exercises}, кроків ${stats.steps}; розборів по кроках ${stats.explained}, малюнків ${stats.visuals}`);
for (const p of problems) console.log(`СХЕМА  ${p}`);
for (const f of failures) {
  console.log(`ЗБІЙ   ${f.id}: ${f.what}`);
  if (f.actual !== undefined) console.log(String(f.actual).split('\n').map((l) => `        | ${l}`).join('\n'));
}
const bad = problems.length + failures.length;
console.log(bad ? `Проблем: ${bad}` : 'Усе зелене');
process.exit(bad ? 1 : 0);
