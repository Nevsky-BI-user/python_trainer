// Запуск тренажера одним кліком: ярлик на робочому столі (scripts/shortcut.ps1) або
//   npm start                  зібрати за потреби, підняти сервер і відкрити вікно застосунку
//   npm start -- --no-open     те саме без вікна
//
// dist збирається, лише коли код новіший за збірку. Сервер vite preview стоїть на сталому
// порту, поки відкрите вікно консолі. Якщо тренажер уже працює, відкривається ще одне вікно;
// якщо працює стара версія, новий запуск сам її зупиняє і стає на її місце.
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, unwatchFile, watchFile, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { TRAINER_PORT } from './progress/file.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
// Порт сталий: прогрес і код учня лежать у localStorage, а він прив'язаний до адреси з портом.
// TRAINER_PORT лише для перевірки самого запуску поруч із працюючим тренажером.
const PORT = Number(process.env.TRAINER_PORT) || TRAINER_PORT;
const APP_URL = `http://localhost:${PORT}/`;
const SOURCES = ['src', 'scripts/lib', 'index.html', 'vite.config.js', 'package-lock.json'];
// Те, що сервер читає один раз на старті: після зміни допоможе лише новий процес.
const SERVER_SOURCES = ['scripts/start.mjs', 'scripts/assistant', 'scripts/progress', 'scripts/lib/local-api.mjs', 'vite.config.js', 'package-lock.json'];
const STARTED = Date.now();
// { pid, started } сервера на цьому порту. Новий запуск пише сюди себе, старий це бачить і виходить.
const SERVER_FILE = join(ROOT, '.local', `server-${PORT}.json`);
const LOCK = join(ROOT, '.local', `start-${PORT}.lock`);
const LOCK_MS = 5 * 60_000;
const noOpen = process.argv.includes('--no-open');

process.title = 'Python тренажер';
process.chdir(ROOT);

try {
  const running = await isTrainer();
  if (running && !outdated()) {
    openApp();
  } else if (takeLock()) {
    await serve(running);
  } else {
    // Інший запуск саме збирає чи піднімає сервер: дочекатися його, а не збирати вдруге.
    console.log('Тренажер уже запускається в іншому вікні, чекаю.');
    if (!(await waitTrainer(LOCK_MS))) {
      rmSync(LOCK, { force: true });
      throw new Error('Тренажер не запустився за 5 хвилин. Закрийте інші вікна тренажера і спробуйте ще раз.');
    }
    openApp();
  }
} catch (err) {
  console.error(`\n${err.message}`);
  if (process.stdin.isTTY) {
    console.error('\nНатисніть Enter, щоб закрити вікно.');
    await new Promise((resolve) => process.stdin.once('data', resolve));
  }
  process.exit(1);
}

async function serve(replace) {
  let up = false;
  try {
    if (replace) await stopOld();
    if (depsChanged()) {
      console.log('Ставлю залежності: npm ci');
      if (spawnSync('npm ci', { shell: true, stdio: 'inherit' }).status !== 0) throw new Error('npm ci завершився з помилкою.');
    }
    const { build, preview } = await import('vite');
    if (stale(join('dist', 'index.html'), SOURCES)) {
      console.log('Збираю застосунок.');
      await build({ logLevel: 'warn' });
    }
    try {
      await preview({ logLevel: 'warn', preview: { port: PORT, strictPort: true } });
    } catch (err) {
      if (!/already in use/.test(err.message)) throw err;
      if (!(await isTrainer())) throw new Error(`Порт ${PORT} зайнятий іншою програмою. Закрийте її і запустіть тренажер знову.`);
      return openApp();
    }
    register();
    up = true;
  } finally {
    // Невдалий запуск не лишає запису про себе: інакше старий сервер виглядав би свіжим.
    if (!up) rmSync(SERVER_FILE, { force: true });
    rmSync(LOCK, { force: true });
  }
  yieldToNewer();
  console.log(`Тренажер працює: ${APP_URL}`);
  console.log('Закрийте це вікно, щоб зупинити сервер.');
  openApp();
}

/** На порту відповідає саме тренажер, а не інша програма. */
async function isTrainer() {
  try {
    const res = await fetch(APP_URL, { signal: AbortSignal.timeout(1500) });
    return (await res.text()).includes('<title>Python тренажер</title>');
  } catch {
    return false;
  }
}

const waitTrainer = (ms) => until(ms, async () => !existsSync(LOCK) && (await isTrainer()));

async function until(ms, ready) {
  for (const end = Date.now() + ms; Date.now() < end; await new Promise((r) => setTimeout(r, 300))) {
    if (await ready()) return true;
  }
  return false;
}

/** Сервер запущено раніше, ніж змінився його код, або збірка старіша за джерела. */
function outdated() {
  let started = 0; // сервер без запису про себе: версія, що ще не вміла поступатись місцем
  try {
    ({ started } = JSON.parse(readFileSync(SERVER_FILE, 'utf8')));
  } catch {
    // запису немає
  }
  return SERVER_SOURCES.some((p) => existsSync(p) && newest(p) > started) || stale(join('dist', 'index.html'), SOURCES);
}

function register() {
  writeFileSync(SERVER_FILE, JSON.stringify({ pid: process.pid, started: STARTED }));
}

/** Поступитись новішому запуску: вийти без помилки, щоб закрилось і вікно консолі. */
function yieldToNewer() {
  watchFile(SERVER_FILE, { interval: 400 }, () => {
    try {
      if (JSON.parse(readFileSync(SERVER_FILE, 'utf8')).pid === process.pid) return;
    } catch {
      return; // файл саме переписують або його прибрали
    }
    unwatchFile(SERVER_FILE);
    process.exit(0);
  });
}

async function stopOld() {
  console.log('Працює стара версія тренажера, замінюю її.');
  register();
  const free = async () => !(await isTrainer());
  if (await until(3000, free)) return;
  // Версії до цієї правки запису не читають: зупиняємо процес, що тримає порт, якщо це справді start.mjs.
  const query =
    `$c = Get-NetTCPConnection -State Listen -LocalPort ${PORT} -ErrorAction SilentlyContinue | Select-Object -First 1; ` +
    `if ($c) { $p = Get-CimInstance Win32_Process -Filter "ProcessId=$($c.OwningProcess)"; if ($p.CommandLine -like '*start.mjs*') { $p.ProcessId } }`;
  const found = process.platform === 'win32' ? spawnSync('powershell.exe', ['-NoProfile', '-Command', query], { encoding: 'utf8' }) : null;
  const pid = Number(found?.stdout.trim());
  if (pid) process.kill(pid);
  if (!pid || !(await until(5000, free))) throw new Error('Не вдалося зупинити стару версію тренажера. Закрийте її вікно консолі і запустіть ярлик ще раз.');
}

/**
 * Встановлені пакети розходяться з package-lock.json. Порівнюються версії, а не дати файлів: git
 * оновлює дату без змін у вмісті, а зайвий npm ci спорожнює node_modules під працюючим сервером.
 */
function depsChanged() {
  const packages = (path) => JSON.parse(readFileSync(path, 'utf8')).packages;
  try {
    const have = packages(join('node_modules', '.package-lock.json'));
    return Object.entries(packages('package-lock.json')).some(([path, p]) => path && !p.optional && have[path]?.version !== p.version);
  } catch {
    return true; // залежностей ще немає або встановлення обірвалось
  }
}

/** Ціль застаріла: її немає або щось із джерел змінилося пізніше. */
function stale(target, sources) {
  if (!existsSync(target)) return true;
  const built = statSync(target).mtimeMs;
  return sources.filter((p) => existsSync(p)).some((p) => newest(p) > built);
}

function newest(path) {
  const st = statSync(path);
  if (!st.isDirectory()) return st.mtimeMs;
  return Math.max(st.mtimeMs, ...readdirSync(path).map((name) => newest(join(path, name))));
}

/**
 * Замок на час збирання і запуску: другий швидкий клік чекає перший, а не збирає dist
 * разом із ним. Замок закритого вікна (мертвий процес) чи давній замок забирається.
 */
function takeLock() {
  mkdirSync(dirname(LOCK), { recursive: true });
  try {
    writeFileSync(LOCK, String(process.pid), { flag: 'wx' });
    return true;
  } catch {
    const pid = Number(readFileSync(LOCK, 'utf8'));
    if (alive(pid) && Date.now() - statSync(LOCK).mtimeMs < LOCK_MS) return false;
    writeFileSync(LOCK, String(process.pid));
    return true;
  }
}

function alive(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch (err) {
    return err.code === 'EPERM';
  }
}

/** Окреме вікно застосунку в Edge; без Edge відкривається браузер за замовчуванням. */
function openApp() {
  if (noOpen || process.platform !== 'win32') return;
  const edge = [process.env['ProgramFiles(x86)'], process.env.ProgramFiles, process.env.LOCALAPPDATA]
    .filter(Boolean)
    .map((dir) => join(dir, 'Microsoft', 'Edge', 'Application', 'msedge.exe'))
    .find((p) => existsSync(p));
  const [cmd, args] = edge ? [edge, [`--app=${APP_URL}`]] : ['explorer.exe', [APP_URL]];
  spawn(cmd, args, { detached: true, stdio: 'ignore' }).unref();
}
