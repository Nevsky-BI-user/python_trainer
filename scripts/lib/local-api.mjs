// Спільне для адрес /api/* локального сервера: хто може звертатись, читання тіла, відповідь.

const LOCAL_HOST = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/;

/** Запити лише зі сторінки самого тренажера: інший сайт не має ні питати, ні писати. null: можна. */
export function guard(req) {
  const { host = '', origin } = req.headers;
  if (!LOCAL_HOST.test(host)) return 'Тренажер відповідає лише на цьому компʼютері.';
  if (origin && origin !== `http://${host}`) return 'Запит не зі сторінки тренажера.';
  if (req.method === 'POST' && !/^application\/json\b/.test(req.headers['content-type'] || '')) return 'Очікується JSON.';
  return null;
}

/** Тіло запиту як JSON; завелике або пошкоджене: помилка з текстом для людини. */
export async function readJson(req, limit, tooLarge) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > limit) throw new Error(tooLarge);
    chunks.push(chunk);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    throw new Error('Запит пошкоджено.');
  }
}

export function json(res, status, data) {
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
  res.end(JSON.stringify(data));
}
