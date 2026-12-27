// Панель результату запуску: вердикт, вивід, помилка з поясненням, графіки.
import { h } from './dom.js';
import { icon } from './icons.js';
import { explainError } from '../core/errors.js';
import { normalizeOutput } from '../core/evaluate.js';

/** Порожня панель-заглушка під час виконання. */
export function renderPending(target, text) {
  target.replaceChildren(h('div', { class: 'result-pending' }, h('span', { class: 'spinner', 'aria-hidden': 'true' }), text));
}

/** Збій інфраструктури: Python не завантажився чи воркер упав. */
export function renderInfra(target, message) {
  target.replaceChildren(
    h('div', { class: 'verdict fail' }, icon('close'), h('span', {}, message)),
  );
}

/**
 * result: відповідь harness; verdict: результат judge або null (простий запуск);
 * plain: без підпису «Вивід» (у прикладах підпис уже стоїть над блоком).
 * Після невдалої перевірки правильного виводу немає: лише вивід учня з позначеним рядком.
 */
export function renderResult(target, { result, verdict = null, plain = false }) {
  const parts = [];

  if (verdict) {
    if (verdict.passed) {
      parts.push(h('div', { class: 'verdict ok' }, icon('check'), h('span', {}, 'Зараховано')));
    } else if (verdict.kind !== 'error') {
      parts.push(h('div', { class: 'verdict fail' }, icon('close'), h('span', {}, verdict.message)));
    }
  }

  if (result.error) {
    parts.push(errorBlock(result));
  }

  const hasImages = Boolean(result.images && result.images.length);
  if (result.stdout || (!result.error && !(plain && hasImages))) {
    parts.push(outputBlock(result.stdout, { truncated: result.truncated, plain, wrong: verdict?.mismatch ? verdict.line : null }));
  }

  if (result.stderr && result.stderr.trim()) {
    parts.push(h('div', { class: 'out-block warn' }, h('div', { class: 'out-label' }, 'Попередження'), h('pre', { class: 'out' }, result.stderr.trimEnd())));
  }

  if (hasImages) {
    parts.push(figuresBlock(result.images));
  }

  target.replaceChildren(...parts);
}

/** wrong: номер першого неправильного рядка; з ним вивід іде з номерами рядків. */
function outputBlock(stdout, { truncated, plain, wrong }) {
  const text = normalizeOutput(stdout);
  let body = h('pre', { class: 'out empty' }, 'Порожньо');
  if (text) body = wrong ? h('pre', { class: 'out out-lines' }, markedLines(text, wrong)) : h('pre', { class: 'out' }, text);
  if (plain) return h('div', { class: 'out-plain' }, body, truncated ? h('span', { class: 'out-note' }, 'обрізано') : null);
  return h(
    'div',
    { class: 'out-block' },
    h('div', { class: 'out-label' }, 'Вивід', truncated ? h('span', { class: 'out-note' }, 'обрізано') : null),
    body,
  );
}

function errorBlock(result) {
  const explanation = explainError(result.errorType);
  return h(
    'div',
    { class: 'out-block error' },
    h('div', { class: 'out-label' }, result.errorType || 'Помилка', result.errorLine ? h('span', { class: 'out-note' }, `рядок ${result.errorLine}`) : null),
    h('pre', { class: 'out' }, result.error.trimEnd()),
    explanation ? h('p', { class: 'explain' }, explanation) : null,
  );
}

function markedLines(text, wrong) {
  return text
    .split('\n')
    .map((content, i) => h('span', { class: `out-line${i + 1 === wrong ? ' wrong' : ''}` }, h('span', { class: 'ln' }, String(i + 1)), content || ' '));
}

function figuresBlock(images) {
  return h(
    'div',
    { class: 'figures' },
    images.map((b64, i) => h('img', { class: 'figure', src: `data:image/png;base64,${b64}`, alt: `Графік ${i + 1}`, loading: 'lazy' })),
  );
}
