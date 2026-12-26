// Підказки в стартовому коді («# твій код», «# clean = ...») поводяться як placeholder:
// курсор стає на рядок, і текст зникає; рядок лишили порожнім, і текст повертається.
import { ChangeSet, EditorState, StateEffect, StateField, Transaction } from '@codemirror/state';
import { EditorView } from '@codemirror/view';

/** Фокус редактора як ефект: без фокуса курсор лише «стоїть» на початку документа. */
export const setFocused = StateEffect.define();
const setHidden = StateEffect.define();

const focusedField = StateField.define({
  create: () => false,
  update: (value, tr) => tr.effects.findLast((e) => e.is(setFocused))?.value ?? value,
});

/** Схована підказка: { pos: початок її рядка, text: рядок цілком, з відступом } або null. */
const hiddenField = StateField.define({
  create: () => null,
  update(value, tr) {
    const effect = tr.effects.findLast((e) => e.is(setHidden));
    return effect ? effect.value : track(value, tr);
  },
});

/** Місце схованої підказки після змін; заміна всього документа її скасовує. */
function track(hidden, tr) {
  if (!hidden || !tr.docChanged) return hidden;
  let replaced = false;
  tr.changes.iterChangedRanges((from, to) => {
    if (from === 0 && to === tr.changes.length) replaced = true;
  });
  return replaced ? null : { ...hidden, pos: tr.changes.mapPos(hidden.pos, -1) };
}

/** Рядок, на який повертається підказка, або null, якщо там уже є код. */
function emptyLine(doc, hidden) {
  const line = doc.lineAt(hidden.pos);
  return line.text.trim() ? null : line;
}

function restore(line, text) {
  // Дописати відсутнє, а не замінити рядок: курсор лишається після відступу.
  return text.startsWith(line.text) ? { from: line.to, insert: text.slice(line.text.length) } : { from: line.from, to: line.to, insert: text };
}

/** Рядки стартового коду, що цілком є коментарем. */
export function hintLines(starter) {
  return new Set(
    starter
      .split('\n')
      .map((line) => line.trim())
      .filter((line) => line.startsWith('#')),
  );
}

export function starterHints(starter) {
  const hints = hintLines(starter);
  if (!hints.size) return [];

  // Лише рух курсора і фокус: правки учня фільтр не чіпає. Зміни не йдуть в історію,
  // тож Ctrl+Z скасовує набране, а не появу підказки.
  const filter = EditorState.transactionFilter.of((tr) => {
    const focus = tr.effects.findLast((e) => e.is(setFocused));
    if (!tr.selection && !focus) return tr;

    const doc = tr.newDoc;
    const { main, ranges } = tr.newSelection;
    const focused = focus ? focus.value : tr.startState.field(focusedField);
    const before = track(tr.startState.field(hiddenField), tr);
    const changes = [];
    let hidden = before;

    if (before) {
      const line = doc.lineAt(before.pos);
      const here = focused && main.from <= line.to && main.to >= line.from;
      if (!here) {
        if (!tr.docChanged && emptyLine(doc, before)) changes.push(restore(line, before.text));
        hidden = null;
      }
    }

    const caret = doc.lineAt(main.head);
    if (focused && !tr.docChanged && ranges.length === 1 && main.empty && hints.has(caret.text.trim())) {
      changes.push({ from: caret.from + caret.text.search(/\S/), to: caret.to });
      hidden = { pos: ChangeSet.of(changes, doc.length).mapPos(caret.from, -1), text: caret.text };
    }

    if (hidden === before) return tr;
    return [tr, { changes, effects: setHidden.of(hidden), sequential: true, annotations: changes.length ? Transaction.addToHistory.of(false) : [] }];
  });

  return [focusedField, hiddenField, filter, EditorView.focusChangeEffect.of((_state, focusing) => setFocused.of(focusing))];
}

/** Код для збереження: схована, але не замінена підказка лишається на своєму місці. */
export function textWithHints(state) {
  const hidden = state.field(hiddenField, false);
  const line = hidden && emptyLine(state.doc, hidden);
  return (line ? state.update({ changes: restore(line, hidden.text), filter: false }).newDoc : state.doc).toString();
}
