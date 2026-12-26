// Ключ Claude API для асистента:
//   npm run key               запитати ключ, перевірити і зберегти
//   npm run key -- --delete   прибрати збережений ключ
//
// Ключ не показується на екрані й не передається аргументом, щоб не лишитися в історії термінала.
import { rmSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { Writable } from 'node:stream';
import Anthropic from '@anthropic-ai/sdk';
import { KEY_FILE, MODEL, writeKey } from './assistant/config.mjs';
import { explain } from './assistant/server.mjs';

if (process.argv.includes('--delete')) {
  rmSync(KEY_FILE, { force: true });
  console.log('Ключ прибрано.');
  process.exit();
}

console.log('Ключ створюється в Claude Console: https://platform.claude.com/settings/keys');
process.stdout.write('Встав ключ і натисни Enter (на екрані його не видно): ');
const key = await readHidden();
console.log();

if (!key) fail('Ключ порожній, нічого не змінено.');
if (/[^\x21-\x7e]/.test(key)) fail('У ключі зайві символи чи пробіли. Скопіюй його ще раз.');

try {
  // Дані моделі безкоштовні: перевірка не витрачає токенів.
  await new Anthropic({ apiKey: key, maxRetries: 1 }).models.retrieve(MODEL);
} catch (err) {
  fail(`${explain(err, Anthropic).replaceAll('`', '')}\nКлюч не збережено.`);
}
writeKey(key);
console.log(`Ключ працює, збережено: ${KEY_FILE}`);
console.log('Асистент готовий, перезапуск тренажера не потрібен.');

function readHidden() {
  const silent = new Writable({ write: (_chunk, _encoding, done) => done() });
  const rl = createInterface({ input: process.stdin, output: silent, terminal: Boolean(process.stdin.isTTY) });
  return new Promise((resolve) => {
    let answer = '';
    rl.once('line', (line) => {
      answer = line.trim();
      rl.close();
    });
    rl.once('close', () => resolve(answer));
  });
}

function fail(message) {
  console.error(message);
  process.exit(1);
}
