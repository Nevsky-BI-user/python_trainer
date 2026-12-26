// Асистент: кнопка і розмова під карткою вправи, теорією уроку чи пісочницею.
// Розмови живуть, поки відкрита вкладка; сервер і ключ: scripts/assistant/.
import { fill, h } from './dom.js';
import { icon } from './icons.js';
import { renderInline, renderMarkdown } from './markdown.js';
import { button } from './parts.js';
import { AssistantError, ask, assistantReady, questionText } from '../core/assistant.js';

// На GitHub Pages сервера з ключем немає, тому немає і кнопки.
const LOCAL = ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);
const NO_KEY = 'Ключа Claude API ще немає. Відкрий PowerShell у теці тренажера і виконай `npm run key`.';
const STOPPED = {
  max_tokens: 'Відповідь задовга і обрізана. Напиши «продовжуй».',
  refusal: 'Claude не відповідає на це питання. Спробуй поставити його інакше.',
};

/** Розмови за ідентифікатором місця: [{ role, content, question?, attempt? }]. */
const threads = new Map();

/**
 * id: місце розмови; context: () => текст про сторінку; attempt: () => стан коду учня або null;
 * prompts: готові питання для порожньої розмови.
 * Повертає { btn, box, destroy }; btn і box дорівнюють null там, де сервера немає.
 */
export function createAssistant({ id, context, attempt = () => null, prompts }) {
  if (!LOCAL) return { btn: null, box: null, destroy() {} };

  if (!threads.has(id)) threads.set(id, []);
  const thread = threads.get(id);
  let controller = null;

  const btn = button('chat', 'Асистент', 'ghost ask-btn', { 'aria-expanded': 'false', title: 'Асистент' });
  const log = h('div', { class: 'chat-log', role: 'log', tabindex: '0', 'aria-label': 'Розмова з асистентом' });
  const chips = h(
    'div',
    { class: 'chat-prompts' },
    prompts.map((text) => h('button', { class: 'btn small', type: 'button', onclick: () => send(text) }, text)),
  );
  const note = h('p', { class: 'chat-note', role: 'status', hidden: true });
  const input = h('textarea', { class: 'chat-input', rows: '1', placeholder: 'Твоє питання', 'aria-label': 'Питання до асистента' });
  const clearBtn = button('reset', null, 'ghost icon-only', { title: 'Нова розмова', 'aria-label': 'Нова розмова' });
  const sendBtn = h('button', { class: 'btn primary icon-only', type: 'submit' });
  const form = h('form', { class: 'chat-form' }, input, clearBtn, sendBtn);
  const box = h('div', { class: 'reveal assistant', hidden: true }, log, chips, note, form);

  const say = (text) => {
    note.hidden = !text;
    fill(note, text ? renderInline(text) : null);
  };

  function sync() {
    const busy = controller !== null;
    const label = busy ? 'Зупинити' : 'Надіслати';
    log.hidden = !thread.length;
    log.setAttribute('aria-busy', String(busy));
    chips.hidden = thread.length > 0;
    clearBtn.disabled = busy || !thread.length;
    sendBtn.title = label;
    sendBtn.setAttribute('aria-label', label);
    sendBtn.replaceChildren(icon(busy ? 'stop' : 'send'));
  }

  function grow() {
    input.style.height = 'auto';
    input.style.height = `${input.scrollHeight + 2}px`;
  }

  const questionEl = (text) => h('p', { class: 'chat-question' }, text);
  const answerEl = (...content) => h('div', { class: 'chat-answer prose' }, content);

  async function send(text) {
    const question = text.trim();
    if (!question || controller) return;
    controller = new AbortController();
    const { signal } = controller;
    const state = attempt();
    const previous = thread.findLast((m) => m.attempt)?.attempt;
    thread.push({ role: 'user', question, attempt: state, content: questionText(question, state, previous) });
    say(null);

    const asked = questionEl(question);
    const answer = answerEl(h('div', { class: 'result-pending' }, h('span', { class: 'spinner', 'aria-hidden': 'true' }), 'Думаю'));
    log.append(asked, answer);
    input.value = '';
    sync();
    grow();
    // Питання стає вгорі, відповідь друкується під ним: читати можна одразу, текст не тікає.
    log.scrollTop = asked.offsetTop;

    let reply = '';
    let frame = 0;
    const paint = () => {
      frame = 0;
      fill(answer, renderMarkdown(reply));
    };
    let problem = null;
    try {
      const stop = await ask(
        { context: context(), messages: thread.map(({ role, content }) => ({ role, content })) },
        {
          signal,
          onText(chunk) {
            reply += chunk;
            frame ||= requestAnimationFrame(paint);
          },
        },
      );
      problem = STOPPED[stop] ?? null;
      if (stop === 'refusal') reply = '';
      else if (!reply.trim()) problem = 'Відповідь порожня. Спитай ще раз.';
    } catch (err) {
      if (!signal.aborted) problem = err instanceof AssistantError ? err.message : `Асистент не відповів: ${err.message}`;
    }
    cancelAnimationFrame(frame);
    controller = null;

    if (reply.trim()) {
      thread.push({ role: 'assistant', content: reply });
      paint();
    } else {
      // Без відповіді питання повертається в поле, щоб не набирати його вдруге.
      thread.pop();
      asked.remove();
      answer.remove();
      input.value ||= question;
      grow();
    }
    say(problem);
    sync();
  }

  async function checkKey() {
    try {
      say((await assistantReady()) ? null : NO_KEY);
    } catch (err) {
      say(err.message);
    }
  }

  btn.addEventListener('click', () => {
    const open = box.hidden;
    box.hidden = !open;
    btn.setAttribute('aria-expanded', String(open));
    btn.classList.toggle('is-on', open);
    if (!open) return;
    checkKey();
    grow();
    input.focus();
  });
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    if (controller) controller.abort();
    else send(input.value);
  });
  input.addEventListener('input', grow);
  input.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' || e.shiftKey || e.isComposing) return;
    e.preventDefault();
    send(input.value);
  });
  clearBtn.addEventListener('click', () => {
    thread.length = 0;
    log.replaceChildren();
    say(null);
    sync();
    input.focus();
  });

  log.append(...thread.map((m) => (m.role === 'user' ? questionEl(m.question) : answerEl(renderMarkdown(m.content)))));
  sync();
  return { btn, box, destroy: () => controller?.abort() };
}
