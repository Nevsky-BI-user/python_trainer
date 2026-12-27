import { createServer } from 'node:http';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createHandler } from '../scripts/assistant/server.mjs';
import { MODEL } from '../scripts/assistant/config.mjs';
import { ask, assistantReady, courseContext, describeAttempt, exerciseAbout, lessonContext, messageContent, questionText, stepAbout, taskContext } from '../src/core/assistant.js';
import { parseInline, parseMarkdown } from '../src/core/markdown.js';
import { buildCatalog } from '../src/core/catalog.js';
import { loadContent } from '../scripts/lib/load-content.mjs';

const catalog = buildCatalog(await loadContent());
const listen = (server) => new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve(`http://127.0.0.1:${server.address().port}`)));

/* ---------- Сервер: справжній SDK проти підставного Claude API ---------- */

describe('сервер асистента', () => {
  const dir = mkdtempSync(join(tmpdir(), 'trainer-'));
  const keyFile = join(dir, 'key');
  const requests = [];
  let reply;
  let api;
  let app;
  let base;

  const events = (...list) => list.map((e) => `event: ${e.type}\ndata: ${JSON.stringify(e)}\n\n`).join('');
  const answer = (texts, stop = 'end_turn') => (res) => {
    res.writeHead(200, { 'content-type': 'text/event-stream' });
    res.end(
      events(
        { type: 'message_start', message: { id: 'm', type: 'message', role: 'assistant', model: MODEL, content: [], stop_reason: null, stop_sequence: null, usage: { input_tokens: 5, output_tokens: 1 } } },
        { type: 'content_block_start', index: 0, content_block: { type: 'text', text: '' } },
        ...texts.map((text) => ({ type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text } })),
        { type: 'content_block_stop', index: 0 },
        { type: 'message_delta', delta: { stop_reason: stop, stop_sequence: null }, usage: { output_tokens: 9 } },
        { type: 'message_stop' },
      ),
    );
  };
  const fail = (status, type, message, headers = {}) => (res) => {
    res.writeHead(status, { 'content-type': 'application/json', ...headers });
    res.end(JSON.stringify({ type: 'error', error: { type, message } }));
  };

  beforeAll(async () => {
    api = createServer(async (req, res) => {
      let body = '';
      for await (const chunk of req) body += chunk;
      requests.push({ url: req.url, auth: req.headers.authorization, body: JSON.parse(body) });
      reply(res);
    });
    app = createServer(createHandler({ keyFile, baseURL: await listen(api), maxRetries: 0, log() {} }));
    base = await listen(app);
  });
  afterAll(() => {
    api.close();
    app.close();
    rmSync(dir, { recursive: true });
  });
  beforeEach(() => {
    requests.length = 0;
    writeFileSync(keyFile, 'test-key\n');
  });

  const local = (_path, options) => fetch(base, options);
  const talk = { context: 'Урок 1.1', messages: [{ role: 'user', content: 'що таке зріз?' }] };
  async function chat(body = talk) {
    let text = '';
    const stop = await ask(body, { fetchFn: local, onText: (t) => (text += t) });
    return { text, stop };
  }

  it('каже, чи є ключ, і не віддає сам ключ', async () => {
    expect(await assistantReady(local)).toBe(true);
    expect(await (await fetch(base)).text()).not.toContain('test-key');
    rmSync(keyFile);
    expect(await assistantReady(local)).toBe(false);
    await expect(chat()).rejects.toThrow('npm run key');
    expect(requests).toEqual([]);
  });

  it('передає відповідь частинами, а в запиті є модель, сторінка і розмова', async () => {
    reply = answer(['Зріз бере ', 'частину рядка']);
    expect(await chat()).toEqual({ text: 'Зріз бере частину рядка', stop: 'end_turn' });
    const [{ url, auth, body }] = requests;
    expect(url).toContain('/v1/messages');
    expect(auth).toBe('Bearer test-key');
    expect(body).toMatchObject({ model: MODEL, stream: true, messages: talk.messages });
    expect(body.system.at(-1).text).toContain('Урок 1.1');
  });

  it('зображення йдуть у Claude API перед текстом, чужі поля й формати відхиляються', async () => {
    reply = answer(['Бачу таблицю']);
    const image = { type: 'image/png', data: 'iVBORw0KGgo=' };
    const content = messageContent('Питання: що тут?', [image]);
    await chat({ ...talk, messages: [{ role: 'user', content }] });
    expect(requests[0].body.messages).toEqual([
      { role: 'user', content: [{ type: 'image', source: { type: 'base64', media_type: 'image/png', data: image.data } }, { type: 'text', text: 'Питання: що тут?' }] },
    ]);
    const bad = (block) => chat({ ...talk, messages: [{ role: 'user', content: [block] }] });
    await expect(bad({ type: 'image', source: { type: 'url', url: 'https://example.com/a.png' } })).rejects.toThrow('пошкоджено');
    await expect(bad({ type: 'image', source: { type: 'base64', media_type: 'image/bmp', data: 'AA==' } })).rejects.toThrow('пошкоджено');
    await expect(bad({ type: 'document' })).rejects.toThrow('пошкоджено');
    await expect(chat({ ...talk, messages: [{ role: 'user', content: [] }] })).rejects.toThrow('пошкоджено');
    expect(requests).toHaveLength(1);
  });

  it.each([
    [401, 'authentication_error', 'invalid x-api-key', 'не приймає ключ'],
    [400, 'invalid_request_error', 'Your credit balance is too low', 'закінчились кошти'],
    [429, 'rate_limit_error', 'rate limit', 'через 7 с'],
    [529, 'overloaded_error', 'Overloaded', 'перевантажений'],
  ])('помилка %i %s пояснюється словами', async (status, type, message, expected) => {
    reply = fail(status, type, message, { 'retry-after': '7' });
    await expect(chat()).rejects.toThrow(expected);
  });

  it('чужий сайт, чужий хост і не JSON відхиляються без запиту до API', async () => {
    const post = (headers) => fetch(base, { method: 'POST', headers, body: JSON.stringify(talk) });
    expect((await post({ 'content-type': 'application/json', origin: 'https://example.com' })).status).toBe(403);
    expect((await post({ 'content-type': 'text/plain' })).status).toBe(403);
    expect((await post({ 'content-type': 'application/json' })).status).toBe(200);
    expect(requests).toHaveLength(1);
  });
});

/* ---------- Що бачить асистент ---------- */

describe('контекст асистента', () => {
  it('урок: теорія без малюнків спільна, умова й еталон лише своєї вправи', () => {
    const entry = catalog.lessonById.get('l1-2');
    const page = lessonContext(entry);
    expect(page).toContain(entry.lesson.theory.replace(/<figure[^>]*><\/figure>\n?/g, ''));
    expect(page).not.toContain('<figure');
    expect(page).toContain(entry.lesson.intro);
    expect(page).not.toContain(entry.lesson.exercises[1].task);
    const about = exerciseAbout(entry, 1);
    expect(about).toContain(entry.lesson.exercises[1].solution);
    expect(about).not.toContain(entry.lesson.exercises[2].task);
  });

  it('крок задачі: дані й попередні кроки є, наступних немає', () => {
    const entry = catalog.tasks.find((t) => t.task.setup && t.task.steps.length > 2);
    const { setup, steps } = entry.task;
    expect(taskContext(entry)).toContain(setup.trimEnd());
    const text = stepAbout(entry, 1);
    for (const part of [steps[0].solution, steps[1].solution]) expect(text).toContain(part.trimEnd());
    expect(text).not.toContain(steps[2].task);
  });

  it('огляд: усі уроки й задачі з виконаним', () => {
    const [first] = catalog.lessons;
    const text = courseContext(catalog, (id) => id === first.itemIds[0]);
    expect(text).toContain(`${first.number} ${first.lesson.title}: виконано 1 з ${first.itemIds.length}`);
    expect(text.match(/^- /gm)).toHaveLength(catalog.lessons.length + catalog.tasks.length);
  });

  it('спроба: код, помилка і чи змінився код після запуску', () => {
    const result = { stdout: '', stderr: '', error: "NameError: name 'x' is not defined", images: [] };
    expect(describeAttempt({ code: 'print(x)' })).toContain('ще не запускали');
    const same = describeAttempt({ code: 'print(x)', last: { code: 'print(x)', result, verdict: null } });
    expect(same).toContain('NameError');
    expect(same).toContain('Останній запуск цього коду');
    expect(describeAttempt({ code: 'x = 1', last: { code: 'print(x)', result, verdict: null } })).toContain('до останніх правок');
  });

  it('питання несе місце і стан, удруге лише те, що змінилось', () => {
    const two = { about: 'УМОВА', state: 'КОД' };
    const first = questionText('чому?', two);
    for (const part of ['УМОВА', 'КОД', 'Питання: чому?']) expect(first).toContain(part);
    expect(questionText('а далі?', two, two)).not.toMatch(/УМОВА|КОД/);
    const edited = questionText('а так?', { ...two, state: 'НОВИЙ' }, two);
    expect(edited).toContain('НОВИЙ');
    expect(edited).not.toContain('УМОВА');
    expect(questionText('що таке цикл?', {})).toBe('що таке цикл?');
  });

  it('без зображень повідомлення лишається текстом, кілька зображень підписано номерами', () => {
    const image = (data) => ({ type: 'image/png', data });
    expect(messageContent('чому?')).toBe('чому?');
    const blocks = messageContent('чим різняться?', [image('AA=='), image('BB==')]);
    expect(blocks.map((b) => b.text ?? b.source.data)).toEqual(['Зображення 1:', 'AA==', 'Зображення 2:', 'BB==', 'чим різняться?']);
  });
});

describe('розмітка відповіді', () => {
  it('абзаци, списки, код', () => {
    const blocks = parseMarkdown('Дивись:\n\n- `strip()` прибирає пробіли\n- друге\n\n```python\nprint(1)\n```\nГотово.');
    expect(blocks.map((b) => b.type)).toEqual(['p', 'list', 'code', 'p']);
    expect(blocks[2]).toMatchObject({ text: 'print(1)' });
  });

  it('недописаний блок коду показується, поки відповідь друкується', () => {
    expect(parseMarkdown('```python\nprint(').at(-1)).toMatchObject({ type: 'code', text: 'print(' });
  });

  it('HTML лишається текстом', () => {
    expect(JSON.stringify(parseInline('<img src=x onerror=1> **так**'))).toContain('<img src=x onerror=1>');
  });
});
