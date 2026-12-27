// MCP-сервер «python-trainer»: через нього Claude Code бачить прогрес учня. Лише читає файл, який пише
// тренажер (server.mjs), тому працює і тоді, коли тренажер закрито. Підключення: .mcp.json у корені.
// stdout зайнятий протоколом: друкувати сюди нічого не можна.
import { McpServer } from '@modelcontextprotocol/server';
import { serveStdio } from '@modelcontextprotocol/server/stdio';
import * as z from 'zod';
import { loadContent } from '../lib/load-content.mjs';
import { progressFile, readProgress } from './file.mjs';
import { openProgress, overview, work } from './report.mjs';

const file = process.argv[2] ?? progressFile();

const INSTRUCTIONS = `Прогрес учня в локальному тренажері Python: що зараховано, що розпочато і який код написано.
Спершу get_progress, далі get_work за кодом уроку чи задачі; get_work без коду показує те, що відкрито в тренажері.
Прогрес записує сам тренажер, поки відкритий: дивись на час запису. Дат виконання, помилок і кількості спроб він не зберігає, тож не вигадуй їх.
Вправи учень розв'язує сам: пояснюй, знаходь помилку в його коді, підказуй наступний крок. Готовий код показуй лише на пряме прохання.`;
const EMPTY = 'Прогресу ще немає: тренажер його не записав. Відкрий тренажер з ярлика, він запише сам.';

const text = (value, isError = false) => ({ content: [{ type: 'text', text: value }], isError });

/** Файл читається на кожен виклик: прогрес свіжий, навіть коли сесія Claude відкрита давно. */
async function answer(describe) {
  const saved = readProgress(file);
  return saved ? describe(openProgress(await loadContent(), saved)) : text(EMPTY);
}

function createServer() {
  const server = new McpServer({ name: 'python-trainer', version: '1.0.0' }, { instructions: INSTRUCTIONS });
  const annotations = { readOnlyHint: true, openWorldHint: false };
  server.registerTool(
    'get_progress',
    {
      title: 'Прогрес у тренажері Python',
      description: 'Скільки вправ і кроків зараховано за уроками й задачами, яку сторінку відкрито, що розпочато і що далі.',
      annotations,
    },
    () => answer((progress) => text(overview(progress))),
  );
  server.registerTool(
    'get_work',
    {
      title: 'Код учня в уроці чи задачі',
      description: 'Умови вправ уроку або кроків задачі, їхній стан і код, який учень зараз має в редакторі. Без еталонних розвʼязків.',
      inputSchema: z.object({
        place: z
          .string()
          .optional()
          .describe('Код з get_progress: урок l5-2, вправа l5-2/e3, задача p1-1, крок p1-1/s2, пісочниця sandbox. Без нього: те, що відкрито в тренажері.'),
      }),
      annotations,
    },
    ({ place }) =>
      answer((progress) => {
        const found = work(progress, place);
        return found ? text(found) : text(`У тренажері немає «${place}». Коди уроків і задач показує get_progress.`, true);
      }),
  );
  return server;
}

serveStdio(createServer, { onerror: (err) => console.error(err) });
