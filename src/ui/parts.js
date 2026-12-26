// Дрібні спільні частини сторінок: кнопки, шапка, смужки прогресу, гортання.
import { h, visit } from './dom.js';
import { icon } from './icons.js';

export function button(iconName, label, cls = '', attrs = {}) {
  return h(
    'button',
    { class: `btn ${cls}`.trim(), type: 'button', ...attrs },
    iconName ? icon(iconName) : null,
    label ? h('span', {}, label) : null,
  );
}

export function progressBar(done, total, label) {
  const pct = total ? (done / total) * 100 : 0;
  return h(
    'div',
    { class: 'bar', role: 'progressbar', 'aria-label': label, 'aria-valuemin': 0, 'aria-valuemax': total, 'aria-valuenow': done },
    h('span', { class: 'bar-fill', style: `width:${pct}%` }),
  );
}

/** Чип «2/5» з кільцем, що оновлюється на місці. */
export function progressChip() {
  const count = h('span', { class: 'chip-count' });
  const el = h('span', { class: 'chip progress-chip' }, count);
  return {
    el,
    update(done, total) {
      count.textContent = `${done}/${total}`;
      el.classList.toggle('is-full', total > 0 && done === total);
    },
  };
}

/** Сходинки складності: max стовпчиків, перші level зафарбовані. */
export function meter(level, max = 5) {
  return h(
    'span',
    { class: 'meter', role: 'img', 'aria-label': `Складність ${level} з ${max}` },
    Array.from({ length: max }, (_, i) => h('span', { class: `meter-bar${i < level ? ' on' : ''}`, style: `height:${6 + i * 3}px` })),
  );
}

/**
 * Заголовок сторінки: стрілки до сусідів, номер, назва і все, що треба бачити під час прокрутки.
 * Де він стоїть, у шапці чи над текстом, вирішує placeHead у main.js.
 * prev/next = { href, number, title } або null; undefined в обох: стрілок немає.
 */
export function pageHead({ number = null, title, prev, next, prevLabel, nextLabel, extra = [] }) {
  const arrow = (entry, name, label) =>
    entry
      ? h('a', { class: 'icon-btn', href: entry.href, title: `${entry.number} ${entry.title}`, 'aria-label': `${label}: ${entry.number} ${entry.title}` }, icon(name))
      : h('span', { class: 'icon-btn is-off', 'aria-hidden': 'true' }, icon(name));
  return h(
    'div',
    { class: 'page-head' },
    prev === undefined && next === undefined ? null : h('div', { class: 'head-arrows' }, arrow(prev, 'left', prevLabel), arrow(next, 'right', nextLabel)),
    h('h1', { class: 'page-title', title }, number ? h('span', { class: 'page-num' }, number) : null, title),
    extra,
  );
}

/**
 * Смужка вправ уроку: до теорії і до кожної вправи одним кліком, виконані позначено.
 * items: [{ id, href }]; id збігається з id картки вправи.
 */
export function exerciseStrip(items, theoryHref) {
  const links = items.map(({ id, href }, i) => h('a', { class: 'ex-link', href, onclick: () => goTo(id) }, String(i + 1)));
  const el = h(
    'nav',
    { class: 'ex-strip', 'aria-label': 'Частини уроку' },
    h('a', { class: 'ex-theory', href: theoryHref, onclick: () => window.scrollTo(0, 0) }, 'Теорія'),
    h('span', { class: 'ex-label' }, 'Вправи'),
    links,
  );
  return {
    el,
    update(isDone) {
      items.forEach(({ id }, i) => {
        const label = `Вправа ${i + 1}${isDone(id) ? ', виконано' : ''}`;
        links[i].classList.toggle('is-done', isDone(id));
        links[i].setAttribute('aria-label', label);
        links[i].title = label;
      });
    },
  };
}

// Повторний клік на ту саму вправу адреси не міняє, тому маршрутизатор його не бачить.
const goTo = (id) => {
  const card = document.getElementById(id);
  if (card) visit(card);
};

/** Задачі практикуму, що стали до снаги після уроку: питання з життя і скільки кроків уже зроблено. */
export function practiceCards(entries, href) {
  const counts = entries.map(() => h('span', { class: 'practice-count' }));
  const el = h(
    'div',
    { class: 'practice-list' },
    entries.map(({ task, number }, i) =>
      h(
        'a',
        { class: 'practice-card', href: href(task.id) },
        h('span', { class: 'practice-num' }, number),
        h('span', { class: 'practice-text' }, h('span', { class: 'practice-title' }, task.title), h('span', { class: 'practice-question' }, task.question)),
        counts[i],
        icon('right'),
      ),
    ),
  );
  return {
    el,
    update(isDone) {
      entries.forEach(({ itemIds }, i) => {
        const done = itemIds.filter(isDone).length;
        counts[i].textContent = `${done}/${itemIds.length}`;
        counts[i].classList.toggle('is-full', done === itemIds.length);
      });
    },
  };
}

/** Гортання між сусідами: prev/next = { href, number, title } або null. */
export function pager(prev, next, { prevLabel, nextLabel, label }) {
  const link = (entry, dir) => {
    if (!entry) return h('span', { class: 'pager-empty' });
    return h(
      'a',
      { class: `pager-link ${dir}`, href: entry.href },
      dir === 'prev' ? icon('left') : null,
      h(
        'span',
        { class: 'pager-text' },
        h('span', { class: 'pager-kicker' }, dir === 'prev' ? prevLabel : nextLabel),
        h('span', { class: 'pager-title' }, h('span', { class: 'pager-num' }, entry.number), entry.title),
      ),
      dir === 'next' ? icon('right') : null,
    );
  };
  return h('nav', { class: 'pager', 'aria-label': label }, link(prev, 'prev'), link(next, 'next'));
}
