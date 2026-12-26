// Позначки на іменах у редакторі: усі місця змінної, на якій стоїть курсор, і підкреслені імена,
// яких ще немає. Що не так з іменем, пише рядок підказки внизу редактора (signature-help.js).
import { StateEffect, StateField } from '@codemirror/state';
import { Decoration, ViewPlugin } from '@codemirror/view';
import { lazyNames, loadTable, parsed } from '../signatures/load.js';

const PAUSE = 400; // поки пишуть, нових підкреслень немає
const NAMES_ONLY = /^\s*(for\s+)?[\p{L}_][\p{L}\p{N}_]*(\s*,\s*[\p{L}\p{N}_]*)*\s*$/u;

const setUnknown = StateEffect.define();
const sameMark = Decoration.mark({ class: 'cm-same-name' });
const unknownMark = Decoration.mark({ class: 'cm-unknown-name' });

const unknownField = StateField.define({
  create: () => [],
  update(list, tr) {
    const effect = tr.effects.findLast((e) => e.is(setUnknown));
    if (effect) return effect.value;
    if (!tr.docChanged || !list.length) return list;
    return list
      .map((u) => ({ ...u, from: tr.changes.mapPos(u.from, 1), to: tr.changes.mapPos(u.to, -1) }))
      .filter((u) => u.to > u.from && tr.newDoc.sliceString(u.from, u.to) === u.name);
  },
});

/** Невідомі імена без того, яке зараз пишуть: «total» до знака «=» ще не помилка. */
export function unknownNames(state, focused) {
  const list = state.field(unknownField, false) ?? [];
  if (!focused || !list.length) return list;
  const { head } = state.selection.main;
  const line = state.doc.lineAt(head);
  return list.filter((u) => {
    if (u.from < line.from || u.to > line.to) return true;
    if (u.from <= head && head <= u.to) return false;
    return !NAMES_ONLY.test(line.text) && line.text.slice(u.to - line.from).trim() !== '';
  });
}

export function nameMarks(prelude = '') {
  const names = lazyNames(prelude);
  return [
    unknownField,
    ViewPlugin.fromClass(
      class {
        constructor(view) {
          this.view = view;
          this.decorations = Decoration.none;
          loadTable().then(() => this.check());
        }

        update(u) {
          if (u.docChanged) {
            clearTimeout(this.timer);
            this.timer = setTimeout(() => this.check(), PAUSE);
          }
          if (u.docChanged || u.selectionSet || u.focusChanged || u.startState.field(unknownField) !== u.state.field(unknownField)) this.decorations = this.draw();
        }

        check() {
          if (!this.view || !names()) return;
          const found = names().unknown(...parsed(this.view.state));
          if (found.length || this.view.state.field(unknownField).length) this.view.dispatch({ effects: setUnknown.of(found) });
        }

        draw() {
          const { state, hasFocus } = this.view;
          const { main } = state.selection;
          const same = (hasFocus && main.empty && names()?.same(...parsed(state), main.head)) || [];
          const marks = [...same.map((s) => sameMark.range(s.from, s.to)), ...unknownNames(state, hasFocus).map((u) => unknownMark.range(u.from, u.to))];
          return Decoration.set(marks, true);
        }

        destroy() {
          clearTimeout(this.timer);
          this.view = null;
        }
      },
      { decorations: (plugin) => plugin.decorations },
    ),
  ];
}
