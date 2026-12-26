// Розбір розмітки відповіді асистента в дерево: абзаци, списки, блоки коду, `код` і **жирний**.
// Без HTML: дерево малює src/ui/markdown.js через h(), тому вставити тег у сторінку неможливо.

const FENCE = /^\s*```\s*([\w+-]*)\s*$/;
const ITEM = /^\s*(?:([-*•])|(\d+)[.)])\s+(.*)$/;

/** [{ type: 'p', inline }, { type: 'list', ordered, start, items: [inline] }, { type: 'code', lang, text }] */
export function parseMarkdown(text) {
  const blocks = [];
  let open = null; // { type: 'p' | 'list', ... } з рядками, що ще збираються

  const close = () => {
    if (open?.type === 'p') blocks.push({ type: 'p', inline: parseInline(open.lines.join(' ')) });
    if (open?.type === 'list') blocks.push({ type: 'list', ordered: open.ordered, start: open.start, items: open.items.map((l) => parseInline(l.join(' '))) });
    open = null;
  };

  const lines = text.replace(/\r\n?/g, '\n').split('\n');
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    const fence = FENCE.exec(line);
    if (fence) {
      close();
      const indent = line.search(/\S/);
      const body = [];
      // Без закривальних ``` (відповідь ще друкується) код тягнеться до кінця тексту.
      for (i += 1; i < lines.length && !/^\s*```\s*$/.test(lines[i]); i += 1) body.push(dedent(lines[i], indent));
      blocks.push({ type: 'code', lang: fence[1], text: body.join('\n') });
      continue;
    }
    if (!line.trim()) {
      // Порожній рядок між пунктами не розриває список: його закриє наступний абзац.
      if (open?.type === 'list') open.gap = true;
      else close();
      continue;
    }
    const m = ITEM.exec(line);
    if (m) {
      const ordered = m[2] !== undefined;
      if (open?.type !== 'list' || open.ordered !== ordered) {
        close();
        open = { type: 'list', ordered, start: ordered ? Number(m[2]) : 1, items: [] };
      }
      open.items.push([m[3]]);
      open.gap = false;
      continue;
    }
    if (open?.type === 'list' && (!open.gap || /^\s/.test(line))) {
      open.items.at(-1).push(line.trim());
      continue;
    }
    if (open?.type !== 'p') {
      close();
      open = { type: 'p', lines: [] };
    }
    open.lines.push(line.trim().replace(/^#{1,6}\s+/, ''));
  }
  close();
  return blocks;
}

function dedent(line, indent) {
  const own = line.search(/\S/);
  return line.slice(own < 0 ? indent : Math.min(own, indent));
}

/** [{ type: 'text' | 'code', text } або { type: 'strong', children }] */
export function parseInline(text) {
  const out = [];
  let last = 0;
  for (const m of text.matchAll(/`([^`]+)`|\*\*(\S(?:.*?\S)?)\*\*/g)) {
    if (m.index > last) out.push({ type: 'text', text: text.slice(last, m.index) });
    if (m[1] !== undefined) out.push({ type: 'code', text: m[1] });
    else out.push({ type: 'strong', children: parseInline(m[2]) });
    last = m.index + m[0].length;
  }
  if (last < text.length) out.push({ type: 'text', text: text.slice(last) });
  return out;
}
