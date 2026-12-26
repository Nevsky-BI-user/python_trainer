// Рахує дані малюнків теорії в Pyodide: спільне для npm run visuals і для перевірки контенту.
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { ROOT } from './node-runtime.mjs';

export const DATA_FILE = path.join(ROOT, 'src', 'visuals', 'data.json');
export const IMAGE_DIR = path.join(ROOT, 'src', 'visuals', 'plots');

export async function createVisuals(rt) {
  const source = await readFile(path.join(ROOT, 'scripts', 'lib', 'visuals.py'), 'utf8');
  rt.pyodide.FS.writeFile('/home/pyodide/trainer/trainer_visuals.py', source);
  rt.pyodide.runPython('import trainer_visuals');
  const compute = rt.pyodide.runPython('trainer_visuals.visual_json');
  return async (spec) => {
    const code = [spec.setup, spec.code].filter(Boolean).join('\n');
    await rt.pyodide.loadPackagesFromImports(code, { messageCallback: () => {}, errorCallback: () => {} });
    const { image = null, ...data } = JSON.parse(compute(JSON.stringify(spec)));
    return { data, image };
  };
}

export const imageName = (id, key) => `${id}-${key}.png`;
