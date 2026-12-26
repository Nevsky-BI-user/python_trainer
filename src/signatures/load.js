// Таблиця сигнатур: окремий файл, вантажиться з першим редактором.
import { pythonLanguage } from '@codemirror/lang-python';
import { createNames } from './suggest.js';

let table = null;
let loading = null;

export function loadTable() {
  loading ??= import('./table.json').then(
    (m) => {
      table = m.default;
    },
    () => {
      loading = null; // без мережі підказок немає, наступний редактор спробує ще раз
    },
  );
  return loading;
}

/** Імена й сигнатури з урахуванням prelude; null, поки таблиця не завантажилась. */
export function lazyNames(prelude = '') {
  let ready = null;
  return () => (ready ??= table && createNames(table, prelude));
}

const trees = new WeakMap();

/** [текст, дерево] документа; один розбір на всі підказки. */
export function parsed({ doc }) {
  if (!trees.has(doc)) {
    const text = doc.toString();
    trees.set(doc, [text, pythonLanguage.parser.parse(text)]);
  }
  return trees.get(doc);
}
