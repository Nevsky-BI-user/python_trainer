// Асистент: стовпчик праворуч, що відкривається кнопкою в шапці з будь-якої сторінки (Ctrl+I) або
// кнопкою «Запитати» у вправі. Питання стосується місця, яке зараз перед очима.
// Розмова своя на кожне місце (теорія, вправа, крок, приклад у пісочниці) і живе, поки відкрита вкладка;
// сервер і ключ: scripts/assistant/.
import { fill, h, seenPart } from './dom.js';
import { icon } from './icons.js';
import { renderInline, renderMarkdown } from './markdown.js';
import { button } from './parts.js';
import { AssistantError, ask, assistantReady, questionText } from '../core/assistant.js';

// На GitHub Pages сервера з ключем немає, тому немає і кнопок.
const LOCAL = ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);
const NO_KEY = 'Ключа Claude API ще немає. Відкрий PowerShell у теці тренажера і виконай `npm run key`.';
const STOPPED = {
  max_tokens: 'Відповідь задовга і обрізана. Напиши «продовжуй».',
  refusal: 'Claude не відповідає на це питання. Спробуй поставити його інакше.',
};

/**
 * btn: кнопка в шапці, panel: порожній <aside>, main: сторінка, onOpen: () => void.
 * Повертає null там, де сервера немає, інакше { show(page), ask(place), close() }.
 *
 * page: { context: () => текст про сторінку, places: () => [place] }, перше місце типове.
 * place: { id, title, el, about, state: () => текст, prompts, toCode }: чия розмова, підпис панелі
 * («Про вправу 2»), картка на сторінці або нічого, умова, код чи видимий текст, готові питання,
 * повернення в редактор (без коду немає).
 */
export function createAssistant({ btn, panel, main, onOpen }) {
  if (!LOCAL) return null;

  const talks = new Map(); // id місця → { thread, log, controller, problem, unsent, top }
  let page = null;
  let talk = null;
  let place = null; // місце, чия розмова зараз у відкритій панелі
  let touched = null; // вправа, до якої перейшли, де клацали чи писали
  let keyProblem = null;
  let returnTo = null;

  const title = h('h2', { class: 'chat-title' });
  const codeBtn = button('left', 'До коду', 'small ghost', { title: 'До коду (Ctrl+I)' });
  const clearBtn = button('reset', null, 'ghost icon-only', { title: 'Нова розмова', 'aria-label': 'Нова розмова' });
  const closeBtn = button('close', null, 'ghost icon-only', { title: 'Закрити (Esc)', 'aria-label': 'Закрити асистента' });
  const chips = h('div', { class: 'chat-prompts' });
  const note = h('p', { class: 'chat-note', role: 'status', hidden: true });
  const input = h('textarea', { class: 'chat-input', rows: '1', placeholder: 'Твоє питання', 'aria-label': 'Питання до асистента' });
  const sendBtn = h('button', { class: 'btn primary icon-only', type: 'submit' });
  const form = h('form', { class: 'chat-form' }, input, sendBtn);
  const slot = h('div', { class: 'chat-slot' });
  panel.append(h('header', { class: 'chat-head' }, title, codeBtn, clearBtn, closeBtn), slot, h('div', { class: 'chat-foot' }, chips, note, form));
  btn.append(icon('chat'), h('span', {}, 'Асистент'));
  btn.hidden = false;

  /* ---------- Стан панелі ---------- */

  function talkOf(id) {
    if (!talks.has(id)) {
      const log = h('div', { class: 'chat-log', role: 'log', tabindex: '0', 'aria-label': 'Розмова з асистентом' });
      talks.set(id, { thread: [], log, controller: null, problem: null, unsent: '', top: 0 });
    }
    return talks.get(id);
  }

  function sync() {
    const { thread, log, controller, problem } = talk;
    const label = controller ? 'Зупинити' : 'Надіслати';
    const text = problem ?? keyProblem;
    log.setAttribute('aria-busy', String(controller !== null));
    chips.hidden = thread.length > 0;
    clearBtn.disabled = controller !== null || !thread.length;
    note.hidden = !text;
    fill(note, text ? renderInline(text) : null);
    sendBtn.title = label;
    sendBtn.setAttribute('aria-label', label);
    sendBtn.replaceChildren(icon(controller ? 'stop' : 'send'));
  }

  function grow() {
    input.style.height = 'auto';
    input.style.height = `${input.scrollHeight + 2}px`;
  }

  /** Вправа, з якою щойно працювали, поки її видно; інакше та, до якої догорнули; інакше типове місце. */
  function findPlace() {
    const places = page.places();
    if (touched?.el && places.includes(touched) && seenPart(touched.el) > 1 / 3) return touched;
    const line = window.innerHeight * 0.45;
    return places.findLast((p) => p.el && p.el.getBoundingClientRect().top <= line) ?? places[0];
  }

  /** Панель закривають або показують інше місце: розмова запам'ятовує, де її читали. */
  function leave() {
    if (place) talk.top = talk.log.scrollTop;
    place = null;
  }

  function syncPlace() {
    if (panel.hidden) return;
    const now = findPlace();
    if (now === place) return;
    leave();
    place = now;
    talk = talkOf(place.id);
    slot.replaceChildren(talk.log);
    talk.log.scrollTop = talk.top;
    restoreUnsent();
    sync();
    title.textContent = place.title;
    codeBtn.hidden = !place.toCode;
    fill(chips, place.prompts.map((text) => h('button', { class: 'btn small', type: 'button', onclick: () => send(text) }, text)));
  }

  /* ---------- Розмова ---------- */

  async function send(text) {
    const question = text.trim();
    syncPlace();
    const t = talk;
    if (!question || t.controller) return;
    t.controller = new AbortController();
    const { signal } = t.controller;
    touched = place; // поки вправу видно, прокрутка не відбирає її розмову
    const now = { about: place.about, state: place.state?.() ?? null };
    const last = t.thread.findLast((m) => m.role === 'user');
    t.thread.push({ role: 'user', content: questionText(question, now, last), state: now.state });
    const request = { context: page.context(), messages: t.thread.map(({ role, content }) => ({ role, content })) };
    t.problem = null;

    const asked = h('div', { class: 'chat-question' }, h('p', {}, question));
    const answer = h('div', { class: 'chat-answer prose' }, h('div', { class: 'result-pending' }, h('span', { class: 'spinner', 'aria-hidden': 'true' }), 'Думаю'));
    t.log.querySelector('.chat-answer:last-child')?.style.removeProperty('min-height');
    t.log.append(asked, answer);
    input.value = '';
    grow();
    sync();
    // Питання стає вгорі, відповідь друкується під ним: читати можна одразу, текст не тікає.
    const style = getComputedStyle(t.log);
    const free = t.log.clientHeight - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom) - parseFloat(style.rowGap) - asked.offsetHeight;
    answer.style.minHeight = `${Math.max(0, Math.floor(free))}px`;
    t.log.scrollTop = asked.offsetTop - parseFloat(style.paddingTop);

    let reply = '';
    let frame = 0;
    const paint = () => {
      frame = 0;
      fill(answer, renderMarkdown(reply));
    };
    try {
      const stop = await ask(request, {
        signal,
        onText(chunk) {
          reply += chunk;
          frame ||= requestAnimationFrame(paint);
        },
      });
      t.problem = STOPPED[stop] ?? null;
      if (stop === 'refusal') reply = '';
      else if (!reply.trim()) t.problem = 'Відповідь порожня. Спитай ще раз.';
    } catch (err) {
      if (!signal.aborted) t.problem = err instanceof AssistantError ? err.message : `Асистент не відповів: ${err.message}`;
    }
    cancelAnimationFrame(frame);
    t.controller = null;

    if (reply.trim()) {
      t.thread.push({ role: 'assistant', content: reply });
      paint();
    } else {
      // Без відповіді питання повертається в поле, щоб не набирати його вдруге.
      t.thread.pop();
      asked.remove();
      answer.remove();
      t.unsent = question;
    }
    if (place && t === talk) restoreUnsent();
    sync();
  }

  function restoreUnsent() {
    if (talk.unsent && !input.value) input.value = talk.unsent;
    talk.unsent = '';
    grow();
  }

  async function checkKey() {
    try {
      keyProblem = (await assistantReady()) ? null : NO_KEY;
    } catch (err) {
      keyProblem = err.message;
    }
    sync();
  }

  /* ---------- Відкрити, закрити ---------- */

  /** Поруч із панеллю текст вужчий і перетікає: рядок, який читали, лишається на місці. */
  function keepReading(change) {
    const { left, width } = main.getBoundingClientRect();
    const from = document.querySelector('.topbar').getBoundingClientRect().bottom + 8;
    let block = null;
    for (let y = from; !block && window.scrollY > 0 && y < window.innerHeight; y += 16) {
      block = document.elementFromPoint(left + width / 2, y)?.closest('.theory > *, .card > *, .page > *');
    }
    const before = block?.getBoundingClientRect().top;
    change();
    if (block) window.scrollBy(0, block.getBoundingClientRect().top - before);
  }

  function setOpen(open) {
    if (open === !panel.hidden) return;
    keepReading(() => {
      panel.hidden = !open;
      document.documentElement.classList.toggle('chat-open', open);
    });
    btn.setAttribute('aria-expanded', String(open));
    btn.classList.toggle('is-on', open);
    if (!open) return;
    onOpen();
    syncPlace();
    checkKey();
  }

  function open() {
    if (!panel.contains(document.activeElement)) returnTo = document.activeElement;
    setOpen(true);
    syncPlace();
    grow();
    input.focus({ preventScroll: true });
  }

  function close() {
    if (panel.hidden) return;
    const back = panel.contains(document.activeElement) || document.activeElement === btn;
    leave();
    setOpen(false);
    if (back) (returnTo?.isConnected && returnTo !== document.body ? returnTo : btn).focus({ preventScroll: true });
  }

  const toggle = () => (panel.hidden ? open() : close());

  /** Назад у редактор. Панель лишається, якщо стоїть поруч із кодом, а не поверх нього. */
  function backToCode() {
    const { toCode } = place;
    if (getComputedStyle(panel).position === 'fixed') close();
    toCode();
  }

  btn.addEventListener('click', toggle);
  codeBtn.addEventListener('click', backToCode);
  closeBtn.addEventListener('click', close);
  clearBtn.addEventListener('click', () => {
    talk.thread.length = 0;
    talk.log.replaceChildren();
    talk.problem = null;
    sync();
    input.focus();
  });
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    if (talk.controller) talk.controller.abort();
    else send(input.value);
  });
  input.addEventListener('input', grow);
  input.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' || e.shiftKey || e.isComposing) return;
    e.preventDefault();
    send(input.value);
  });
  panel.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !e.isComposing) close();
  });
  // Раніше за редактор: у ньому Ctrl+I виділяє шматок коду. code, а не key: розкладка може бути українська.
  document.addEventListener(
    'keydown',
    (e) => {
      if (e.code !== 'KeyI' || !(e.ctrlKey || e.metaKey) || e.shiftKey || e.altKey || document.querySelector('dialog[open]')) return;
      e.preventDefault();
      e.stopPropagation();
      if (panel.hidden || !panel.contains(document.activeElement)) open();
      else if (place.toCode) backToCode();
      else close();
    },
    true,
  );

  const touch = (e) => {
    touched = page.places().find((p) => p.el?.contains(e.target)) ?? null;
    syncPlace();
  };
  for (const type of ['focusin', 'pointerdown', 'visit']) main.addEventListener(type, touch);
  let frame = 0;
  const watch = () => {
    frame ||= requestAnimationFrame(() => {
      frame = 0;
      syncPlace();
    });
  };
  window.addEventListener('scroll', watch, { passive: true });
  window.addEventListener('resize', watch);

  return {
    /** Сторінка змінилась. Недописане питання лишається в полі. */
    show(next) {
      leave();
      page = next;
      touched = null;
      syncPlace();
    },
    /** Місце на сторінці змінилось без переходу: інший крок задачі, початковий код пісочниці. */
    refresh: syncPlace,
    ask(about) {
      touched = about;
      open();
    },
    close,
  };
}
