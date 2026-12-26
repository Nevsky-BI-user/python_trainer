// Перераховує малюнки теорії: src/visuals/data.json і картинки графіків у src/visuals/plots/.
//   npm run visuals                усі
//   npm run visuals -- --only l1   лише уроки, що починаються з l1, решта лишається як є
import { mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { createNodeRuntime } from './lib/node-runtime.mjs';
import { loadContent } from './lib/load-content.mjs';
import { createVisuals, DATA_FILE, IMAGE_DIR, imageName } from './lib/visuals.mjs';

const args = process.argv.slice(2);
const only = args.includes('--only') ? args[args.indexOf('--only') + 1] : '';
const { modules } = await loadContent();
const before = JSON.parse(await readFile(DATA_FILE, 'utf8').catch(() => '{}'));
const compute = await createVisuals(await createNodeRuntime());
await mkdir(IMAGE_DIR, { recursive: true });

const data = {};
const images = new Set();
let failed = 0;
for (const lesson of modules.flatMap((m) => m.lessons)) {
  for (const [key, spec] of Object.entries(lesson.visuals ?? {})) {
    if (spec.kind === 'plot') images.add(imageName(lesson.id, key));
    const same = before[lesson.id]?.[key];
    data[lesson.id] ??= {};
    if (same && !lesson.id.startsWith(only)) {
      data[lesson.id][key] = same;
      continue;
    }
    try {
      const done = await compute(spec);
      data[lesson.id][key] = done.data;
      if (done.image) await writeFile(path.join(IMAGE_DIR, imageName(lesson.id, key)), Buffer.from(done.image, 'base64'));
    } catch (err) {
      failed += 1;
      console.log(`ЗБІЙ   ${lesson.id} ${key}: ${String(err.message).trim().split('\n').slice(-3).join(' | ')}`);
    }
  }
}
for (const name of await readdir(IMAGE_DIR)) if (!images.has(name)) await rm(path.join(IMAGE_DIR, name));

// Кожен малюнок окремим рядком: зміну видно в порівнянні версій.
const lines = Object.entries(data).map(([id, set]) => `${JSON.stringify(id)}: {\n${Object.entries(set).map(([key, v]) => `${JSON.stringify(key)}: ${JSON.stringify(v)}`).join(',\n')}\n}`);
await writeFile(DATA_FILE, `{\n${lines.join(',\n')}\n}\n`);
console.log(`Малюнків: ${Object.values(data).reduce((n, set) => n + Object.keys(set).length, 0)}, графіків: ${images.size}${failed ? `, збоїв: ${failed}` : ''}`);
process.exit(failed ? 1 : 0);
