// Pyodide у Node з тим самим harness.py, що й у браузері.
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadPyodide } from 'pyodide';
import { installSpark, withImplied } from '../../src/runtime/spark.js';
import { PYODIDE_VERSION } from '../../src/runtime/version.js';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

/** Файли рушія Spark: [шлях у пакеті, текст][]. */
export async function sparkFiles() {
  const dir = path.join(ROOT, 'src', 'runtime', 'pyspark');
  const names = (await readdir(dir, { recursive: true })).filter((name) => name.endsWith('.py'));
  return Promise.all(names.map(async (name) => [name.replaceAll('\\', '/'), await readFile(path.join(dir, name), 'utf8')]));
}

export async function createNodeRuntime() {
  const pyodide = await loadPyodide({
    packageCacheDir: path.join(ROOT, '.pyodide-cache'),
    stdout: () => {},
    stderr: () => {},
  });
  if (pyodide.version !== PYODIDE_VERSION) {
    throw new Error(`Pyodide у Node ${pyodide.version}, а застосунок вантажить ${PYODIDE_VERSION}`);
  }
  pyodide.FS.mkdirTree('/home/pyodide/trainer');
  for (const name of ['harness', 'explain']) {
    const source = await readFile(path.join(ROOT, 'src', 'runtime', `${name}.py`), 'utf8');
    pyodide.FS.writeFile(`/home/pyodide/trainer/trainer_${name}.py`, source);
  }
  installSpark(pyodide, await sparkFiles());
  pyodide.runPython('import sys\nsys.path.insert(0, "/home/pyodide/trainer")\nimport trainer_harness');
  const runJson = pyodide.runPython('trainer_harness.run_json');

  return {
    version: pyodide.version,
    pyodide,
    async run(payload) {
      const sources = [payload.code, payload.check, ...(payload.prelude || [])].filter(Boolean).join('\n');
      await pyodide.loadPackagesFromImports(withImplied(sources), { messageCallback: () => {}, errorCallback: () => {} });
      for (const name of payload.files || []) pyodide.FS.writeFile(name, await readFile(path.join(ROOT, 'src', 'content', 'data', name), 'utf8'));
      return JSON.parse(runJson(JSON.stringify(payload)));
    },
  };
}
