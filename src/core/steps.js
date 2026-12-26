// Розбір по кроках: з відповіді explain.py (src/runtime/explain.py) готує те, що видно на одному кроці.

const SHORT = 30; // довше значення в текст виразу не підставляється

const quote = (text) => `"${text.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\n/g, '\\n').replace(/\t/g, '\\t')}"`;

/** Текст клітинки [вид, текст] так, як його пишуть у коді. */
export const cellText = ([kind, text]) => (kind === 's' ? quote(text) : text);

/** Коротке значення рядком для підстановки у вираз; null, якщо воно довге або не пишеться текстом. */
export function shortText(pic) {
  let text = null;
  if (pic?.c && !(pic.c[0] === 'o' && pic.c[1] !== 'None')) text = cellText(pic.c);
  else if (pic?.items && ['list', 'tuple'].includes(pic.t) && pic.items.length === pic.n) {
    const inner = pic.items.map(cellText).join(', ');
    text = pic.t === 'list' ? `[${inner}]` : `(${inner}${pic.n === 1 ? ',' : ''})`;
  }
  return text !== null && text.length <= SHORT ? text : null;
}

/** Вираз, у якому вже пораховані частини замінено на значення: round(price * 2, 1) стає round(39.98, 1). */
function fill(answer, code, node, done) {
  const inside = done.filter((r) => {
    const n = answer.nodes[r.n];
    return r.v !== undefined && n !== node && n.from >= node.from && n.to <= node.to;
  });
  const outer = inside.filter((r) => !inside.some((o) => o !== r && answer.nodes[o.n].from <= answer.nodes[r.n].from && answer.nodes[o.n].to >= answer.nodes[r.n].to));
  let text = '';
  let at = node.from;
  for (const r of outer.sort((a, b) => answer.nodes[a.n].from - answer.nodes[b.n].from)) {
    const n = answer.nodes[r.n];
    const value = shortText(answer.pics[r.v]);
    if (value === null || n.from < at) continue;
    text += code.slice(at, n.from) + value;
    at = n.to;
  }
  return text + code.slice(at, node.to);
}

const squeeze = (text) => text.replace(/\s*\n\s*/g, ' ');

/**
 * Крок index: {
 *   lines: [від, до], fn, turn, again, call: функція, в яку заходить наступний крок,
 *   values: [{ code, filled, pic, base, pick, rows, out, at }],
 *   vars: [{ name, pic, was, fresh }],
 *   out, added: надрукований до кроку і на кроці текст
 * }
 */
export function describeStep(answer, code, index) {
  const step = answer.steps[index];
  const pic = (i) => (i === undefined ? undefined : answer.pics[i]);

  const before = answer.steps.slice(0, index).findLast((s) => s.f === step.f && s.d === step.d);
  const old = new Map(before?.v);
  const vars = step.v.map(([name, i]) => ({
    name,
    pic: pic(i),
    fresh: old.get(name) !== i,
    was: old.has(name) && old.get(name) !== i ? pic(old.get(name)) : null,
  }));
  const assigned = new Set(step.v.filter(([name, i]) => old.get(name) !== i).map(([, i]) => i));

  const values = [];
  step.r.forEach((r, k) => {
    if (r.name) return;
    const node = answer.nodes[r.n];
    const value = pic(r.v);
    // Таблиця чи список, що одразу стали змінною, видно у змінних.
    if (value && !value.c && !r.pick && !r.rows && assigned.has(r.v) && k === step.r.length - 1) return;
    if (value?.groups && values.at(-1)?.pic?.groups) return;
    const text = squeeze(code.slice(node.from, node.to));
    const filled = node.k === 'JoinedStr' || r.rows ? text : squeeze(fill(answer, code, node, step.r.slice(0, k)));
    values.push({ code: text, filled: filled === text ? null : filled, pic: value ?? pic(r.self), changed: r.self !== undefined, base: pic(r.base), pick: r.pick, rows: r.rows, out: r.out, at: node.fn ? node.at : null });
  });

  const start = index ? answer.steps[index - 1].o : 0;
  const next = answer.steps[index + 1];
  const call = next && (next.d ?? 0) > (step.d ?? 0) ? (next.f ?? null) : null;
  return { lines: step.l, call, fn: step.f ?? null, turn: step.i ?? null, again: Boolean(step.again), values, vars, out: answer.out.slice(0, start), added: answer.out.slice(start, step.o) };
}

/** Номери елементів, які бере зріз Python: s[start:stop:step]; порожні межі null. */
export function sliceIndices(n, start, stop, step) {
  const by = step ?? 1;
  if (!by) return null;
  const clamp = (v, low, high) => Math.min(Math.max(v < 0 ? v + n : v, low), high);
  const from = start === null ? (by > 0 ? 0 : n - 1) : clamp(start, by > 0 ? 0 : -1, by > 0 ? n : n - 1);
  const to = stop === null ? (by > 0 ? n : -1) : clamp(stop, by > 0 ? 0 : -1, by > 0 ? n : n - 1);
  const out = [];
  for (let i = from; by > 0 ? i < to : i > to; i += by) out.push(i);
  return out;
}

/**
 * Ділить код на шматки для кольорових частин: [{ text, part: номер або null }].
 * Частини йдуть у коді в тому самому порядку, що й у переліку.
 */
export function splitParts(code, parts) {
  const out = [];
  let at = 0;
  parts.forEach((part, i) => {
    const found = code.indexOf(part, at);
    if (found < 0) throw new Error(`У коді «${code}» немає частини «${part}»`);
    if (found > at) out.push({ text: code.slice(at, found), part: null });
    out.push({ text: part, part: i });
    at = found + part.length;
  });
  if (at < code.length) out.push({ text: code.slice(at), part: null });
  return out;
}
