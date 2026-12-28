// Web Worker з Pyodide: важкий Python не блокує інтерфейс, а нескінченний цикл
// зупиняється перезапуском воркера (див. client.js).
import harnessSource from './harness.py?raw';
import explainSource from './explain.py?raw';
import { installSpark, usesSpark, withImplied } from './spark.js';
import { firstWorking, mirrored } from './sources.js';
import { PYODIDE_SOURCES } from './version.js';

// Файли задач: вантажиться лише той, який просить задача.
const DATA = import.meta.glob('../content/data/*.csv', { query: '?raw', import: 'default' });

let pyodide = null;
let runJson = null;
let spark = null;

// Бібліотеки (pandas і решта) вантажаться пізніше за сам Python, і відмовити можуть лише в них.
self.fetch = mirrored(PYODIDE_SOURCES, self.fetch.bind(self));

const post = (msg) => self.postMessage(msg);

async function init() {
  post({ type: 'status', state: 'loading', detail: 'Завантажую Python' });
  pyodide = await firstWorking(PYODIDE_SOURCES, async (indexURL) => {
    const { loadPyodide } = await import(/* @vite-ignore */ `${indexURL}pyodide.mjs`);
    return loadPyodide({ indexURL, stdout: () => {}, stderr: () => {} });
  });
  pyodide.FS.mkdirTree('/home/pyodide/trainer');
  pyodide.FS.writeFile('/home/pyodide/trainer/trainer_harness.py', harnessSource);
  pyodide.FS.writeFile('/home/pyodide/trainer/trainer_explain.py', explainSource);
  pyodide.runPython('import sys\nsys.path.insert(0, "/home/pyodide/trainer")\nimport trainer_harness');
  runJson = pyodide.runPython('trainer_harness.run_json');
  post({ type: 'status', state: 'ready', detail: `Python ${pyodide.runPython('import sys; sys.version.split()[0]')}` });
}

const ready = init().catch((err) => {
  post({ type: 'status', state: 'failed', detail: String(err?.message || err) });
  throw err;
});

const HEAVY = ['numpy', 'pandas', 'matplotlib'];

async function loadPackagesFor(code) {
  const source = withImplied(code);
  if (usesSpark(source)) {
    spark ??= import('./spark-files.js').then(({ files }) => installSpark(pyodide, files));
    await spark;
  }
  const wanted = HEAVY.filter((name) => new RegExp(`(^|\\n)\\s*(import|from)\\s+${name}\\b`).test(source));
  if (!wanted.length && !/(^|\n)\s*(import|from)\s+/.test(source)) return;
  let announced = false;
  await pyodide.loadPackagesFromImports(source, {
    messageCallback: (message) => {
      if (!announced && /^Loading/.test(message)) {
        announced = true;
        post({ type: 'status', state: 'packages', detail: `Завантажую ${wanted.join(', ') || 'бібліотеки'}` });
      }
    },
    errorCallback: () => {},
  });
  if (announced) post({ type: 'status', state: 'ready', detail: 'Бібліотеки готові' });
}

self.onmessage = async ({ data }) => {
  if (data.type === 'prefetch') {
    try {
      await ready;
      await loadPackagesFor(data.source);
      for (const name of ['numpy', 'pandas', 'matplotlib.pyplot']) {
        if (data.source.includes(name)) pyodide.runPython(`import ${name}`);
      }
    } catch {
      /* передзавантаження не критичне */
    }
    return;
  }

  if (data.type === 'run') {
    const { id, payload } = data;
    try {
      await ready;
      const source = [payload.code, payload.check, ...(payload.prelude || [])].filter(Boolean).join('\n');
      await loadPackagesFor(source);
      // Щоразу свіжа копія: код учня міг її перезаписати.
      for (const name of payload.files || []) pyodide.FS.writeFile(name, await DATA[`../content/data/${name}`]());
      post({ type: 'started', id });
      const result = JSON.parse(runJson(JSON.stringify(payload)));
      post({ type: 'result', id, result });
    } catch (err) {
      post({ type: 'failed', id, message: String(err?.message || err) });
    }
  }
};
