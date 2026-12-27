// Прогрес учня текстом для Claude: загальна картина і робота над одним уроком чи задачею.
import { buildCatalog } from '../../src/core/catalog.js';
import { taskContext } from '../../src/core/assistant.js';
import { createStore } from '../../src/core/store.js';
import { parseHash } from '../../src/ui/router.js';

const SANDBOX = 'sandbox';

/** Читає збережене тим самим кодом, що й тренажер: він переносить прогрес, записаний до переїзду вправ. */
export function openProgress(content, saved) {
  const store = createStore({ getItem: () => JSON.stringify(saved), setItem() {} });
  const catalog = buildCatalog(content);
  const entries = [...catalog.lessons, ...catalog.tasks];
  return { store, catalog, entries, savedAt: new Date(saved.savedAt) };
}

const idOf = (entry) => (entry.lesson ?? entry.task).id;
const nameOf = (entry) => `${entry.lesson ? 'урок' : 'задача'} ${entry.number} «${(entry.lesson ?? entry.task).title}» (${idOf(entry)})`;

function stateOf(store, id) {
  if (store.isDone(id)) return 'зараховано';
  return store.getCode(id) === undefined ? 'не розпочато' : 'розпочато, ще не зараховано';
}

/** Що відкрито в тренажері: урок чи задача, 'sandbox' або null для огляду. */
function openPlace({ store, entries }) {
  const { name, id } = parseHash(store.state.last);
  return name === SANDBOX ? SANDBOX : (entries.find((e) => idOf(e) === id) ?? null);
}

export function overview(progress) {
  const { store, catalog, entries, savedAt } = progress;
  const totals = catalog.totals(store.isDone);
  const place = openPlace(progress);
  const next = catalog.nextUnsolved(store.isDone);
  const started = entries.flatMap((e) => e.itemIds).filter((id) => !store.isDone(id) && store.getCode(id) !== undefined);
  const list = (group) =>
    group.map((e) => {
      const { done, total } = catalog.count(e.itemIds, store.isDone);
      return `- ${nameOf(e)}: ${total ? `${done} з ${total}` : 'без вправ'}`;
    });
  return [
    `Записано: ${savedAt.toLocaleString('uk-UA', { dateStyle: 'short', timeStyle: 'short' })}.`,
    `Вправи уроків: зараховано ${totals.exercises.done} з ${totals.exercises.total}. Кроки задач практикуму: ${totals.steps.done} з ${totals.steps.total}.`,
    `Відкрита сторінка: ${place === SANDBOX ? 'пісочниця (sandbox)' : place ? nameOf(place) : 'огляд курсу'}.`,
    `Перше незараховане на шляху: ${next ? next.anchor : 'немає, усе зараховано'}.`,
    `Розпочато, ще не зараховано: ${started.join(', ') || 'немає'}.`,
    '',
    'Уроки:',
    ...list(catalog.lessons),
    '',
    'Практикум:',
    ...list(catalog.tasks),
  ].join('\n');
}

const code = (text) => `\`\`\`python\n${text.trimEnd()}\n\`\`\``;

/**
 * Умови і код учня. place: 'l5-2', 'l5-2/e3', 'p1-1', 'p1-1/s2', 'sandbox'; без нього те, що відкрито.
 * Еталонів і очікуваного виводу тут немає: учень розв'язує сам. Невідоме місце: null.
 */
export function work(progress, place) {
  const { store, entries } = progress;
  const [id, item] = place ? place.trim().split('/') : [];
  const entry = place ? (id === SANDBOX ? SANDBOX : entries.find((e) => idOf(e) === id)) : openPlace(progress);
  if (entry === SANDBOX) {
    const text = store.getCode(SANDBOX);
    return text === undefined ? 'У пісочниці початковий код тренажера, учень його не міняв.' : `Код учня в пісочниці:\n${code(text)}`;
  }
  if (!entry) return place ? null : 'Відкрито огляд курсу, а не урок чи задачу.';

  const items = entry.lesson ? entry.lesson.exercises : entry.task.steps;
  const only = item ? entry.itemIds.indexOf(`${id}/${item}`) : -1;
  if (item && only < 0) return null;
  return [
    entry.lesson ? `Урок ${entry.number} «${entry.lesson.title}», модуль «${entry.module.title}».` : taskContext(entry),
    ...items.flatMap((it, i) => (item && i !== only ? [] : [describe(store, entry, it, i)])),
  ].join('\n\n');
}

function describe(store, entry, { title, task, starter, hint }, index) {
  const id = entry.itemIds[index];
  const mine = store.getCode(id);
  return [
    `## ${entry.lesson ? 'Вправа' : 'Крок'} ${index + 1}${title ? ` «${title}»` : ''} (${id}): ${stateOf(store, id)}`,
    `Умова: ${task}`,
    hint && `Підказка: ${hint}`,
    `Стартовий код:\n${code(starter)}`,
    mine === undefined ? 'Код учня: стартовий, без змін.' : `Код учня:\n${code(mine)}`,
  ]
    .filter(Boolean)
    .join('\n');
}
