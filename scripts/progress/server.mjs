// POST /api/progress: сторінка тренажера надсилає свій прогрес (store.exportJson), сервер кладе його
// у файл. Читає файл MCP-сервер (mcp.mjs). На GitHub Pages сервера немає, прогрес лишається в браузері.
import { guard, json, readJson } from '../lib/local-api.mjs';
import { progressFile, writeProgress } from './file.mjs';

const BODY_LIMIT = 10_000_000;

export function progressPlugin() {
  const mount = (server) => void server.middlewares.use('/api/progress', createProgressHandler());
  return { name: 'trainer-progress', configureServer: mount, configurePreviewServer: mount };
}

export function createProgressHandler({ fileFor = progressFile, now = () => new Date() } = {}) {
  return async function handle(req, res) {
    const refusal = guard(req);
    if (refusal) return json(res, 403, { error: refusal });
    if (req.method !== 'POST') return json(res, 405, { error: 'Метод не підтримується.' });
    try {
      const data = await readJson(req, BODY_LIMIT, 'Прогрес завеликий.');
      if (data?.app !== 'python-trainer') throw new Error('Це не прогрес тренажера.');
      const [, port = 80] = /:(\d+)$/.exec(req.headers.host) ?? [];
      writeProgress(fileFor(port), { ...data, savedAt: now().toISOString() });
    } catch (err) {
      return json(res, 400, { error: err.message });
    }
    json(res, 200, { saved: true });
  };
}
