// Таблиця сигнатур для підказок редактора: src/signatures/table.json.
//   npm run signatures    зняти заново (після зміни версії Pyodide)
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { loadPyodide } from 'pyodide';
import { installSpark } from '../src/runtime/spark.js';
import { ROOT, sparkFiles } from './lib/node-runtime.mjs';

const py = await loadPyodide({ packageCacheDir: path.join(ROOT, '.pyodide-cache') });
await py.loadPackage(['numpy', 'pandas', 'matplotlib'], { messageCallback() {} });
installSpark(py, await sparkFiles());
py.runPython('import sys\nsys.path.insert(0, "/home/pyodide/trainer")');
py.runPython(await readFile(path.join(ROOT, 'scripts', 'lib', 'signatures.py'), 'utf8'));
const table = { pyodide: py.version, ...JSON.parse(py.runPython('build()')) };
const file = path.join(ROOT, 'src', 'signatures', 'table.json');
const text = JSON.stringify(table);
await writeFile(file, `${text}\n`);
const count = (group, key) => Object.values(table[group]).reduce((n, g) => n + Object.keys(g[key]).length, 0);
console.log(`Сигнатур: методів ${count('types', 'methods')}, функцій ${count('modules', 'functions')}; ${Math.round(text.length / 1024)} КБ`);
