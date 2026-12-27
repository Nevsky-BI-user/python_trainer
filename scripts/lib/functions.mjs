// Перелік функцій кожного уроку й задачі: що вживає їхній код і що пояснює теорія. Збирається з
// контенту під час збірки (scripts/lib/functions-plugin.mjs), руками його не пишуть. Пояснення
// з src/signatures/notes.js, приклад з готових прикладів уроку чи з тексту теорії. З еталона
// вправи береться лише те, що функція потрібна; сам виклик у перелік не потрапляє. Готового
// короткого виклику ніде немає: він записаний у CALLS (src/content/notations.js).
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { pythonLanguage } from '@codemirror/lang-python';
import { CALLS, NOTATIONS } from '../../src/content/notations.js';
import { createSignatures } from '../../src/signatures/infer.js';
import { noteFor } from '../../src/signatures/notes.js';
import { loadContent } from './load-content.mjs';
import { ROOT } from './node-runtime.mjs';

// Перед крапкою стоїть саме це ім'я, а не змінна учня: np.mean, F.col, ax.bar.
const FIXED = new Set(['', 'np.', 'np.random.', 'pd.', 'plt.', 'F.', 'math.', 'json.', 'spark.', 'spark.read.', 'spark.catalog.', 'Window.', 'ax.', 'fig.', 'rng.']);
const INSERTED = /^(\w+)?\.[\w.]+$/; // записи, що вставляються в редактор: .shape, np.nan
const LONG = 64; // довший ланцюжок у прикладі починається з останньої крапки, довший приклад поступається коротшому
const CHARS = { '&lt;': '<', '&gt;': '>', '&quot;': '"', '&amp;': '&' };

/** Код із тексту теорії чи умови. */
const codeIn = (html) => [...html.matchAll(/<code[^>]*>([\s\S]*?)<\/code>/g)].map(([, code]) => code.replace(/<[^>]+>/g, '').replace(/&(lt|gt|quot|amp);/g, (m) => CHARS[m]));

// Метод таблиці й колонки pandas той самий рядок: .sort_values у df і в df["ціна"] пояснюють раз.
const PANDAS = /^(DataFrame|Series|Index|\w*(GroupBy|Rolling|Expanding|Resampler))\.$/;
const keysOf = ({ code, about, label }) => [`${code} ${about}`, ...(PANDAS.test(label) ? [`pandas ${code}`] : [])];

/** Однакові рядки зливаються, лишається перший. */
function unique(rows) {
  const seen = new Set();
  return rows.filter((f) => {
    const keys = keysOf(f);
    const first = !keys.some((key) => seen.has(key));
    keys.forEach((key) => seen.add(key));
    return first;
  });
}

/** Спершу виклик з аргументами, далі без вкладених викликів, далі коротший. */
const simplest = (calls) => [...calls].sort((a, b) => a.empty - b.empty || a.nested - b.nested || a.call.length - b.call.length)[0];

/**
 * Виклики бібліотечних функцій у коді: code як її пишуть («np.mean», «.strip»), name ім'я для
 * редактора, about пояснення. Тип не видно (уривок з теорії): keys усі можливі значення.
 */
function callsIn(source, signatures) {
  const given = source.startsWith('.') ? `_${source}` : source;
  // Функцію передають і без виклику, key=prices.get: дописаний у кінці виклик дає їй рядок, але не приклад.
  const code = [given, ...[...given.matchAll(/\bkey=(\w+\.\w+)(?!\()/g)].map(([, name]) => `${name}()`)].join('\n');
  const tree = pythonLanguage.parser.parse(code);
  const text = (node) => code.slice(node.from, node.to);
  const found = [];
  tree.iterate({
    enter({ node }) {
      if (node.name !== 'CallExpression') return;
      const callee = node.firstChild;
      const name = callee.name === 'MemberExpression' ? callee.lastChild : callee;
      const known = (signatures.hover(code, tree, name.from)?.variants ?? []).map((v) => ({ ...v, about: noteFor(v.label, v.name).summary })).filter((v) => v.about);
      if (!known.length) return;
      const [{ label, about }] = known;
      const fixed = FIXED.has(label) || (!label.startsWith('df.') && text(callee) === label + text(name));
      const line = (from) => code.slice(from, node.to).replace(/,\s*\n\s*(?=[\])}])/g, '').replace(/,\s*\n\s*/g, ', ').replace(/\s*\n\s*/g, '').replace(/^_(?=\.)/, '');
      const call = line(node.from);
      found.push({
        code: fixed ? label + text(name) : `.${label.split('.').slice(1).join('.')}${text(name)}`,
        name: text(name),
        about,
        label,
        keys: known.map((v) => keysOf({ code: `.${text(name)}`, about: v.about, label: v.label }).at(-1)),
        call: call.length > LONG && !fixed && callee.name === 'MemberExpression' ? line(name.from - 1) : call,
        vague: node.from >= given.length || /\(\.\.\.\)$/.test(call),
        nested: call.split('(').length - 2,
        empty: /\(\s*\)$/.test(call) ? 1 : 0,
      });
    },
  });
  return found;
}

/**
 * { id уроку чи задачі: { fresh: [рядок], known: [рядок] } }, рядок: { code, name, about, example, home }.
 * fresh: пояснено тут уперше, у порядку вжитку. known: пояснено раніше, в уроці home, найсвіжіші першими.
 * Записи мови (формати, зрізи) йдуть без name: у редактор вставляються лише імена.
 */
export async function buildFunctions() {
  const table = JSON.parse(await readFile(path.join(ROOT, 'src', 'signatures', 'table.json'), 'utf8'));
  const { modules, levels } = await loadContent();
  const calls = (codes, prelude = '') => {
    const signatures = createSignatures(table, prelude);
    return codes.flatMap((code) => callsIn(code, signatures));
  };
  const pages = {};
  const shown = new Map(); // урок → виклики, які він показує готовими: приклади, далі теорія
  const taught = new Map(); // рядок → { home, place }: де пояснено вперше

  function addPage(id, { ready, text, needed, html, code, homes }) {
    shown.set(id, [ready, text]);
    const plain = code.replace(/#.*$/gm, '');
    const told = text.filter((c) => new Set(c.keys).size === 1 && !ready.some((r) => r.name === c.name));
    const all = [...ready, ...needed, ...told, ...NOTATIONS.filter((n) => n.used.test(plain) || (!homes.has(keysOf(n)[0]) && n.told.test(html)))];
    const rows = unique(all);
    const homeOf = (f) => keysOf(f).map((key) => homes.get(key)).find(Boolean);

    const row = (f) => {
      const home = homeOf(f)?.home ?? id;
      const { code, about, name, keys } = f;
      if (!keys) return { code, about, home, ...(f.example && { example: f.example }), ...(INSERTED.test(code) && { name: code.split('.').at(-1) }) };
      const places = [id, home, ...[...homes.values()].map((h) => h.home)].map((place) => shown.get(place));
      const same = (list) => {
        const calls = list.filter((c) => c.code === code && !c.vague && keysOf(c).some((key) => keysOf(f).includes(key)));
        return simplest(calls.filter((c) => c.about === about)) ?? simplest(calls);
      };
      const calls = [0, 1].flatMap((kind) => places.map((lists) => same(lists[kind]))).filter(Boolean).map((c) => c.call);
      // Спершу виклик зі змінною перед крапкою: з нього видно, до чого функцію дописують.
      const example = calls.find((call) => call.length <= LONG && !call.startsWith('.')) ?? CALLS[code] ?? calls[0];
      return { code, name, about, example, home };
    };
    const place = (f) => homeOf(f)?.place;
    const fresh = rows.filter((f) => place(f) === undefined);
    const known = rows.filter((f) => place(f) !== undefined && !f.basic).sort((a, b) => place(b) - place(a));
    pages[id] = { fresh: fresh.map(row), known: known.map(row) };
    return fresh;
  }

  for (const lesson of modules.flatMap((m) => m.lessons)) {
    const examples = lesson.examples.map((e) => e.code);
    const solutions = lesson.exercises.map((e) => e.solution);
    const fresh = addPage(lesson.id, {
      ready: calls(examples),
      text: calls(codeIn(lesson.theory), examples.join('\n')),
      needed: calls(solutions),
      html: lesson.theory,
      code: [...examples, ...solutions].join('\n'),
      homes: new Map(taught),
    });
    for (const f of fresh) for (const key of keysOf(f)) if (!taught.has(key)) taught.set(key, { home: lesson.id, place: taught.size });
  }

  const order = modules.flatMap((m) => m.lessons.map((l) => l.id));
  for (const task of levels.flatMap((l) => l.tasks)) {
    const before = order.indexOf(task.after);
    const html = [task.story, ...task.steps.map((s) => s.task)].join('\n');
    const solutions = task.steps.map((s) => s.solution);
    const setup = task.setup ?? '';
    addPage(task.id, {
      ready: [],
      text: calls(codeIn(html), [setup, ...solutions].join('\n')),
      needed: solutions.flatMap((code, i) => calls([code], [setup, ...solutions.slice(0, i)].join('\n'))),
      html,
      code: solutions.join('\n'),
      homes: new Map([...taught].filter(([, { home }]) => order.indexOf(home) <= before)),
    });
  }
  return pages;
}
