// Копія прогресу учня на диску: .local/progress-<порт>.json (поза git). Браузер тримає прогрес окремо
// для кожної адреси з портом, тому й файл свій на кожен порт: перевірки й `npm run dev` чужого не чіпають.
import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');

/** Порт тренажера з ярлика: там справжній прогрес. */
export const TRAINER_PORT = 5317;

export const progressFile = (port = TRAINER_PORT) => join(ROOT, '.local', `progress-${port}.json`);

/** Порт, з якого відкрито сторінку, що надіслала запит. */
export const portOf = (req) => /:(\d+)$/.exec(req.headers.host)?.[1] ?? 80;

/** Через сусідній файл: хто читає саме зараз, бачить старе ціле, а не нове недописане. */
export function writeProgress(file, data) {
  mkdirSync(dirname(file), { recursive: true });
  const next = `${file}.${process.pid}.tmp`;
  writeFileSync(next, JSON.stringify(data));
  renameSync(next, file);
}

/** Прогрес із полем savedAt або null, якщо тренажер його ще не записав. */
export function readProgress(file) {
  try {
    return JSON.parse(readFileSync(file, 'utf8'));
  } catch (err) {
    if (err.code === 'ENOENT') return null;
    throw err;
  }
}
