// MCP-сервер «python-trainer»: через нього Claude Code бачить прогрес учня. Лише читає файл, який пише
// тренажер (server.mjs), тому працює і тоді, коли тренажер закрито. Підключення: .mcp.json у корені.
// stdout зайнятий протоколом: друкувати сюди нічого не можна.
import { McpServer } from '@modelcontextprotocol/server';
import { serveStdio } from '@modelcontextprotocol/server/stdio';
import { progressFile } from './file.mjs';
import { TOOLS, callTool } from './tools.mjs';

const file = process.argv[2] ?? progressFile();

const INSTRUCTIONS = `Прогрес учня в локальному тренажері Python: що зараховано, що розпочато і який код написано.
Спершу get_progress, далі get_work за кодом уроку чи задачі; get_work без коду показує те, що відкрито в тренажері.
Прогрес записує сам тренажер, поки відкритий: дивись на час запису. Дат виконання, помилок і кількості спроб він не зберігає, тож не вигадуй їх.
Вправи учень розв'язує сам: пояснюй, знаходь помилку в його коді, підказуй наступний крок. Готовий код показуй лише на пряме прохання.`;

function createServer() {
  const server = new McpServer({ name: 'python-trainer', version: '1.0.0' }, { instructions: INSTRUCTIONS });
  for (const { name, title, description, input } of TOOLS) {
    server.registerTool(name, { title, description, inputSchema: input, annotations: { readOnlyHint: true, openWorldHint: false } }, async (args) => {
      const { text, isError } = await callTool(name, args, file);
      return { content: [{ type: 'text', text }], isError };
    });
  }
  return server;
}

serveStdio(createServer, { onerror: (err) => console.error(err) });
