// Інструменти, через які Claude бачить прогрес учня. Одні на двох: асистент у тренажері
// (../assistant/server.mjs) і MCP-сервер для Claude Code (mcp.mjs).
import * as z from 'zod';
import { loadContent } from '../lib/load-content.mjs';
import { readProgress } from './file.mjs';
import { openProgress, overview, work } from './report.mjs';

const EMPTY = 'Прогресу ще немає: тренажер його не записав. Відкрий тренажер з ярлика, він запише сам.';

export const TOOLS = [
  {
    name: 'get_progress',
    title: 'Прогрес у тренажері Python',
    description:
      'Скільки вправ і кроків зараховано: разом, за модулями й рівнями практикуму (з відсотками), за кожним уроком і задачею. Також яку сторінку відкрито, що розпочато і що далі.',
    input: z.object({}),
    run: (progress) => ({ text: overview(progress) }),
  },
  {
    name: 'get_work',
    title: 'Код учня в уроці чи задачі',
    description: 'Умови вправ уроку або кроків задачі, їхній стан і код, який учень зараз має в редакторі. Без еталонних розв\'язків.',
    input: z.object({
      place: z
        .string()
        .optional()
        .describe('Код з get_progress: урок l5-2, вправа l5-2/e3, задача p1-1, крок p1-1/s2, пісочниця sandbox. Без нього: те, що відкрито в тренажері.'),
    }),
    run(progress, { place }) {
      const text = work(progress, place);
      return text ? { text } : { text: `У тренажері немає «${place}». Коди уроків і задач показує get_progress.`, isError: true };
    },
  },
];

/** Те саме для Claude API. */
export const apiTools = () => TOOLS.map(({ name, description, input }) => ({ name, description, input_schema: z.toJSONSchema(input) }));

/** Повертає { text, isError }. Файл читається на кожен виклик: прогрес завжди свіжий. */
export async function callTool(name, input, file) {
  try {
    const tool = TOOLS.find((t) => t.name === name);
    if (!tool) throw new Error(`Інструмента «${name}» немає.`);
    const args = tool.input.parse(input ?? {});
    const saved = readProgress(file);
    return saved ? { isError: false, ...tool.run(openProgress(await loadContent(), saved), args) } : { text: EMPTY, isError: false };
  } catch (err) {
    return { text: `Прогрес не прочитано: ${err.message}`, isError: true };
  }
}
