// Відкрита програма сама переходить на нову збірку, коли локальний сервер перезапущено після
// оновлення: та сама сторінка, код учня вже збережено. Поки людина друкує, чекає паузи.
import { LOCAL } from './local.js';

const EVERY = 3000;

export function reloadOnUpdate() {
  if (!LOCAL) return;
  const page = () => fetch('./', { cache: 'no-store' }).then((r) => (r.ok ? r.text() : null), () => null);
  const loaded = page();
  let typed = 0;
  addEventListener('keydown', () => (typed = Date.now()), true);
  setInterval(async () => {
    const [old, now] = [await loaded, await page()];
    if (old && now && old !== now && Date.now() - typed > EVERY) location.reload();
  }, EVERY);
}
