// Асистент: стовпчик праворуч, що відкривається кнопкою в шапці з будь-якої сторінки (Ctrl+I) або
// кнопкою «Запитати» у вправі. Питання стосується місця, яке зараз перед очима.
// Розмова своя на кожне місце (теорія, вправа, крок, приклад у пісочниці) і живе, поки відкрита вкладка;
// сервер і ключ: scripts/assistant/.
import { fill, h, seenPart } from './dom.js';
import { icon } from './icons.js';
import { encodeImage, imageUrl, pastedImages } from './images.js';
import { LOCAL } from './local.js';
import { renderInline, renderMarkdown } from './markdown.js';
import { button } from './parts.js';
import { createSidePanel, onShortcut } from './side-panel.js';
import { AssistantError, ask, assistantReady, messageContent, questionText } from '../core/assistant.js';

const NO_KEY = 'Ключа Claude API ще немає. Відкрий PowerShell у теці тренажера і виконай `npm run key`.';
const STOPPED = {
  max_tokens: 'Відповідь задовга і обрізана. Напиши «продовжуй».',
  refusal: 'Claude не відповідає на це питання. Спробуй поставити його інакше.',
};
const MAX_IMAGES = 5;
const IMAGE_HEIGHT = 180; // найвище зображення в розмові

/**
 * btn: кнопка в шапці, panel: порожній <aside>, main: сторінка, onOpen: () => void.
 * Повертає null там, де сервера з ключем немає (GitHub Pages), інакше { show(page), ask(place), close() }.
 *
 * page: { context: () => текст про сторінку, places: () => [place] }, перше місце типове.
 * place: { id, title, el, about, state: () => текст, prompts, toCode }: чия розмова, підпис панелі
 * («Про вправу 2»), картка на сторінці або нічого, умова, код чи видимий текст, готові питання,
 * повернення в редактор (без коду немає).
 */
export function createAssistant({ btn, panel, main, onOpen }) {
  if (!LOCAL) return null;

  const talks = new Map(); // id місця → { thread, log, controller, problem, unsent: { text, images }, top }
  let page = null;
  let talk = null;
  let place = null; // місце, чия розмова зараз у відкритій панелі
  let touched = null; // вправа, до якої перейшли, де клацали чи писали
  let keyProblem = null;
  let images = []; // вставлені до питання, яке ще пишуть
  let encoding = Promise.resolve(); // щойно вставлене зображення ще кодується

  const title = h('h2', { class: 'panel-title' });
  const codeBtn = button('left', 'До коду', 'small ghost', { title: 'До коду (Ctrl+I)' });
  const clearBtn = button('reset', null, 'ghost icon-only', { title: 'Нова розмова', 'aria-label': 'Нова розмова' });
  const closeBtn = button('close', null, 'ghost icon-only', { title: 'Закрити (Esc)', 'aria-label': 'Закрити асистента' });
  const chips = h('div', { class: 'chat-prompts' });
  const note = h('p', { class: 'chat-note', role: 'status', hidden: true });
  const input = h('textarea', { class: 'chat-input', rows: '1', placeholder: 'Питання або знімок (Ctrl+V)', 'aria-label': 'Питання до асистента' });
  const sendBtn = h('button', { class: 'btn primary icon-only', type: 'submit' });
  const form = h('form', { class: 'chat-form' }, input, sendBtn);
  const shots = h('div', { class: 'chat-shots', hidden: true });
  const slot = h('div', { class: 'chat-slot' });
  panel.append(h('header', { class: 'panel-head' }, title, codeBtn, clearBtn, closeBtn), slot, h('div', { class: 'chat-foot' }, chips, note, shots, form));
  btn.append(icon('chat'), h('span', {}, 'Асистент'));
  btn.hidden = false;

  /* ---------- Стан панелі ---------- */

  function talkOf(id) {
    if (!talks.has(id)) {
      const log = h('div', { class: 'chat-log panel-scroll', role: 'log', tabindex: '0', 'aria-label': 'Розмова з асистентом' });
      talks.set(id, { thread: [], log, controller: null, problem: null, unsent: null, top: 0 });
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

  /* ---------- Зображення ---------- */

  function renderShots() {
    shots.hidden = !images.length;
    fill(
      shots,
      images.map((image, i) =>
        h(
          'div',
          { class: 'chat-shot' },
          h('img', { src: imageUrl(image), alt: `Зображення ${i + 1}` }),
          h('button', { type: 'button', title: 'Прибрати', 'aria-label': `Прибрати зображення ${i + 1}`, onclick: () => removeShot(image) }, icon('close')),
        ),
      ),
    );
  }

  function removeShot(image) {
    images = images.filter((x) => x !== image);
    talk.problem = null;
    renderShots();
    sync();
    input.focus();
  }

  async function addImages(files) {
    talk.problem = null;
    for (const file of files) {
      if (images.length === MAX_IMAGES) {
        talk.problem = `До одного питання можна додати ${MAX_IMAGES} зображень.`;
        break;
      }
      try {
        images = [...images, await encodeImage(file)];
      } catch {
        talk.problem = 'Це зображення не відкривається. Збережи його як PNG або JPEG.';
      }
    }
    renderShots();
    sync();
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
    await encoding;
    const question = text.trim();
    syncPlace();
    const t = talk;
    if (!(question || images.length) || t.controller) return;
    const attached = images;
    t.controller = new AbortController();
    const { signal } = t.controller;
    touched = place; // поки вправу видно, прокрутка не відбирає її розмову
    const now = { about: place.about, state: place.state?.() ?? null };
    const last = t.thread.findLast((m) => m.role === 'user');
    t.thread.push({ role: 'user', content: messageContent(questionText(question || 'дивись зображення', now, last), attached), state: now.state });
    const request = { context: page.context(), messages: t.thread.map(({ role, content }) => ({ role, content })) };
    t.problem = null;

    const asked = h(
      'div',
      { class: 'chat-question' },
      // Місце під зображення відоме до того, як воно намалюється: розмова не стрибає.
      attached.map((image, i) => {
        const ratio = image.width / image.height;
        const width = Math.min(image.width, Math.round(IMAGE_HEIGHT * ratio));
        return h('img', { src: imageUrl(image), alt: `Зображення ${i + 1}`, style: `width: ${width}px; aspect-ratio: ${ratio}` });
      }),
      question ? h('p', {}, question) : null,
    );
    const answer = h('div', { class: 'chat-answer prose' }, h('div', { class: 'result-pending' }, h('span', { class: 'spinner', 'aria-hidden': 'true' }), 'Думаю'));
    t.log.querySelector('.chat-answer:last-child')?.style.removeProperty('min-height');
    t.log.append(asked, answer);
    input.value = '';
    images = [];
    renderShots();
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
      t.unsent = { text: question, images: attached };
    }
    if (place && t === talk) restoreUnsent();
    sync();
  }

  function restoreUnsent() {
    if (talk.unsent && !input.value && !images.length) {
      input.value = talk.unsent.text;
      images = talk.unsent.images;
      renderShots();
    }
    talk.unsent = null;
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

  const side = createSidePanel({
    btn,
    panel,
    main,
    onLeave: leave,
    onOpen() {
      onOpen();
      syncPlace();
      checkKey();
    },
  });
  const { close } = side;

  function open() {
    side.open();
    syncPlace();
    grow();
    input.focus({ preventScroll: true });
  }

  /** Назад у редактор. Панель лишається, якщо стоїть поруч із кодом, а не поверх нього. */
  function backToCode() {
    const { toCode } = place;
    if (side.covers()) close();
    toCode();
  }

  btn.addEventListener('click', () => (panel.hidden ? open() : close()));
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
  // Знімок вставляється в питання звідки завгодно, крім чужого поля чи редактора коду.
  document.addEventListener('paste', (e) => {
    const other = e.target.closest?.('input, textarea, [contenteditable="true"]');
    const files = panel.hidden || (other && other !== input) ? [] : pastedImages(e);
    if (!files.length) return;
    e.preventDefault();
    input.focus();
    encoding = encoding.then(() => addImages(files));
  });
  // У редакторі Ctrl+I сам по собі виділяє шматок коду.
  onShortcut('KeyI', () => {
    if (panel.hidden || !panel.contains(document.activeElement)) open();
    else if (place.toCode) backToCode();
    else close();
  });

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
