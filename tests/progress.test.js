import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { loadContent } from '../scripts/lib/load-content.mjs';
import { readProgress } from '../scripts/progress/file.mjs';
import { openProgress, overview, share, work } from '../scripts/progress/report.mjs';
import { createProgressHandler } from '../scripts/progress/server.mjs';
import { mirrorProgress } from '../src/core/mirror.js';
import { createStore } from '../src/core/store.js';

const content = await loadContent();
const dir = mkdtempSync(join(tmpdir(), 'trainer-progress-'));
afterAll(() => rmSync(dir, { recursive: true }));

const memory = () => ({ getItem: () => null, setItem() {} });
const lesson = content.modules[0].lessons[0];
const task = content.levels[0].tasks[0];

/** Прогрес учня: перша вправа зарахована, друга розпочата, відкрито перший урок. */
function sample() {
  const store = createStore(memory());
  store.setCode(`${lesson.id}/e1`, 'print("моє")');
  store.markDone(`${lesson.id}/e1`);
  store.setCode(`${lesson.id}/e2`, 'x = 42');
  store.setLast(`#/lesson/${lesson.id}/e2`);
  return store;
}
const saved = (store) => ({ ...JSON.parse(store.exportJson()), savedAt: '2026-12-27T10:00:00.000Z' });

describe('копія прогресу на диску', () => {
  const fileFor = (port) => join(dir, `progress-${port}.json`);
  let server;
  let base;
  let port;
  beforeAll(async () => {
    server = createServer(createProgressHandler({ fileFor, now: () => new Date('2026-12-27T10:00:00Z') }));
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    port = server.address().port;
    base = `http://127.0.0.1:${port}`;
  });
  afterAll(() => server.close());
  beforeEach(() => rmSync(fileFor(port), { force: true }));

  const post = (body, headers = {}) => fetch(base, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body });

  it('сторінка надсилає прогрес, у файлі він з часом запису і без тимчасових решток', async () => {
    await mirrorProgress(sample(), (_url, options) => fetch(base, options));
    expect(readProgress(fileFor(port))).toMatchObject({ done: { [`${lesson.id}/e1`]: true }, code: { [`${lesson.id}/e2`]: 'x = 42' }, savedAt: '2026-12-27T10:00:00.000Z' });
    expect(readdirSync(dir).filter((f) => f.endsWith('.tmp'))).toEqual([]);
  });

  it('чужий сайт, не JSON і не прогрес відхиляються, файл не зʼявляється', async () => {
    const good = sample().exportJson();
    expect((await post(good, { origin: 'https://example.com' })).status).toBe(403);
    expect((await post(good, { 'content-type': 'text/plain' })).status).toBe(403);
    expect((await fetch(base)).status).toBe(405);
    expect((await post('{"done":{}}')).status).toBe(400);
    expect((await post('{')).status).toBe(400);
    expect(readProgress(fileFor(port))).toBeNull();
  });
});

describe('надсилання прогресу', () => {
  const sent = () => {
    const bodies = [];
    return { bodies, fetchFn: vi.fn(async (_url, { body }) => void bodies.push(JSON.parse(await body.text()))) };
  };

  it('порожній браузер мовчить, перша зміна надсилається, скидання теж', async () => {
    const store = createStore(memory());
    const { bodies, fetchFn } = sent();
    await mirrorProgress(store, fetchFn);
    store.setTheme('dark');
    expect(fetchFn).not.toHaveBeenCalled();
    store.markDone('l1-1/e1');
    await vi.waitFor(() => expect(bodies.at(-1)?.done).toEqual({ 'l1-1/e1': true }));
    store.reset();
    await vi.waitFor(() => expect(bodies.at(-1).done).toEqual({}));
  });

  it('зміни під час надсилання йдуть одним наступним запитом, вимкнений сервер не заважає', async () => {
    const store = sample();
    const { bodies, fetchFn } = sent();
    fetchFn.mockImplementationOnce(() => Promise.reject(new TypeError('Failed to fetch')));
    const first = mirrorProgress(store, fetchFn);
    store.markDone('a');
    store.markDone('b');
    await first;
    expect(fetchFn).toHaveBeenCalledTimes(2);
    expect(bodies.at(-1).done).toMatchObject({ a: true, b: true });
  });
});

describe('що бачить Claude', () => {
  const progress = openProgress(content, saved(sample()));

  it('загальна картина: підсумки, відкрита сторінка, розпочате, кожен урок і задача', () => {
    const text = overview(progress);
    const { catalog } = progress;
    const { exercises, steps } = catalog.totals(() => false);
    expect(text).toContain(`Зараховано разом: ${share({ done: 1, total: exercises.total + steps.total })}.`);
    expect(text).toContain(`Вправи уроків: ${share({ done: 1, total: exercises.total })}. Кроки задач практикуму: 0 з ${steps.total} (0 %)`);
    expect(text).toContain(`Відкрита сторінка: урок 1.1 «${lesson.title}» (${lesson.id})`);
    expect(text).toContain(`Перше незараховане на шляху: урок 1.1 «${lesson.title}» (${lesson.id}), вправа 2 (${lesson.id}/e2).`);
    expect(text).toContain(`Розпочато, ще не зараховано: урок 1.1 «${lesson.title}» (${lesson.id}), вправа 2 (${lesson.id}/e2).`);
    expect(text.match(/^- /gm)).toHaveLength(catalog.lessons.length + catalog.tasks.length);
  });

  it('відсоток з одним знаком; модулі й рівні разом дають підсумок, рядки уроків дають свій модуль', () => {
    expect([share({ done: 64, total: 271 }), share({ done: 23, total: 23 }), share({ done: 0, total: 19 })]).toEqual(['64 з 271 (23,6 %)', '23 з 23 (100 %)', '0 з 19 (0 %)']);
    const text = overview(progress);
    const pairs = (re) => [...text.matchAll(re)].map((m) => [Number(m[1]), Number(m[2])]);
    const sum = (list) => list.reduce(([a, b], [x, y]) => [a + x, b + y], [0, 0]);
    const total = pairs(/^Зараховано разом: (\d+) з (\d+)/gm)[0];
    expect(sum(pairs(/^(?:Модуль|Практикум).*: (\d+) з (\d+) \(/gm))).toEqual(total);
    expect(sum(pairs(/^- .*: (\d+) з (\d+)$/gm))).toEqual(total);
  });

  it('без коду місця показує відкритий урок: умови, стан і код учня', () => {
    const text = work(progress);
    expect(text).toContain(`(${lesson.id}/e1): зараховано`);
    expect(text).toContain(`(${lesson.id}/e2): розпочато, ще не зараховано`);
    expect(text).toContain('x = 42');
    expect(text).toContain(lesson.exercises.at(-1).task);
  });

  it('одна вправа, один крок, невідоме місце', () => {
    const one = work(progress, `${lesson.id}/e2`);
    expect(one).toContain(lesson.exercises[1].task);
    expect(one).not.toContain(lesson.exercises[0].task);
    expect(work(progress, `${task.id}/s1`)).toContain(task.steps[0].task);
    expect(work(progress, 'sandbox')).toContain('початковий код');
    for (const place of ['l99-9', `${lesson.id}/e99`, 'x']) expect(work(progress, place)).toBeNull();
  });

  it('еталонів немає в жодному місці курсу', () => {
    const code = (text) => text.trim();
    const shown = (it) => [it.starter, it.task, it.hint ?? ''].join('\n');
    for (const entry of progress.entries) {
      const items = entry.lesson ? entry.lesson.exercises : entry.task.steps;
      const text = work(progress, (entry.lesson ?? entry.task).id);
      for (const it of items) if (!shown(it).includes(code(it.solution)) && !(entry.task?.setup ?? '').includes(code(it.solution))) expect(text).not.toContain(`\n${code(it.solution)}\n`);
    }
  });
});

describe('MCP-сервер', () => {
  const file = join(dir, 'mcp.json');
  const script = fileURLToPath(new URL('../scripts/progress/mcp.mjs', import.meta.url));
  let child;
  let id = 0;
  const waiting = new Map();
  const noise = [];

  const write = (message) => child.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', ...message })}\n`);
  const request = (method, params = {}) =>
    new Promise((resolve) => {
      waiting.set(++id, resolve);
      write({ id, method, params });
    });
  const call = async (name, args = {}) => (await request('tools/call', { name, arguments: args })).result;

  beforeAll(async () => {
    child = spawn(process.execPath, [script, file]);
    createInterface({ input: child.stdout }).on('line', (line) => {
      try {
        const message = JSON.parse(line);
        waiting.get(message.id)?.(message);
      } catch {
        noise.push(line);
      }
    });
    const { result } = await request('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'test', version: '1' } });
    expect(result.serverInfo.name).toBe('python-trainer');
    expect(result.instructions).toContain('get_progress');
    write({ method: 'notifications/initialized' });
  }, 20_000);
  afterAll(() => child.kill());

  it('інструменти лише для читання', async () => {
    const { tools } = (await request('tools/list')).result;
    expect(tools.map((t) => t.name)).toEqual(['get_progress', 'get_work']);
    for (const t of tools) expect(t.annotations.readOnlyHint).toBe(true);
  });

  it('каже, що прогресу ще немає, а після запису читає свіжий файл', async () => {
    expect((await call('get_progress')).content[0].text).toContain('Прогресу ще немає');
    writeFileSync(file, JSON.stringify(saved(sample())));
    expect((await call('get_progress')).content[0].text).toContain('Зараховано разом: 1 з');
    expect((await call('get_work')).content[0].text).toContain('x = 42');
    const before = readFileSync(file, 'utf8');
    expect(await call('get_work', { place: 'l99-9' })).toMatchObject({ isError: true });
    expect(readFileSync(file, 'utf8')).toBe(before);
    expect(noise).toEqual([]);
  });

  it('пошкоджений файл: помилка, а не порожній прогрес', async () => {
    writeFileSync(file, '{');
    expect(await call('get_progress')).toMatchObject({ isError: true });
  });
});
