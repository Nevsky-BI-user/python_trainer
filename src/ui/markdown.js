// Відповідь асистента в DOM.
import { h } from './dom.js';
import { highlightedBlock } from './editor.js';
import { parseInline, parseMarkdown } from '../core/markdown.js';

const inline = (nodes) => nodes.map((n) => (n.type === 'text' ? n.text : n.type === 'code' ? h('code', {}, n.text) : h('strong', {}, inline(n.children))));

export function renderMarkdown(text) {
  return parseMarkdown(text).map((block) => {
    if (block.type === 'p') return h('p', {}, inline(block.inline));
    if (block.type === 'list') return h(block.ordered ? 'ol' : 'ul', { start: block.ordered && block.start !== 1 ? block.start : null }, block.items.map((i) => h('li', {}, inline(i))));
    return /^(python|py)?$/.test(block.lang) ? highlightedBlock(block.text) : h('pre', { class: 'code-static' }, h('code', {}, block.text));
  });
}

export const renderInline = (text) => inline(parseInline(text));
