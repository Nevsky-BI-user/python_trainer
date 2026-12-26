// Варіанти під час набору: список під рядком, кожен вид імені свого кольору. Вставляє Tab;
// Enter лишається новим рядком, доки варіант не вибрано стрілками. Esc ховає, Ctrl+Space відкриває.
import { EditorState, Prec, StateEffect, StateField } from '@codemirror/state';
import { EditorView, keymap, repositionTooltips, tooltips } from '@codemirror/view';
import { acceptCompletion, autocompletion, closeCompletion, completionStatus, insertCompletionText, moveCompletionSelection, startCompletion } from '@codemirror/autocomplete';
import { h } from './dom.js';
import { lazyNames, loadTable, parsed } from '../signatures/load.js';

const SIGN = { variable: 'x', function: 'ƒ', keyword: 'if', module: '{}', argument: '=', key: '""' };

const setChosen = StateEffect.define();

/** Чи вибирали варіант стрілками: лише тоді його вставляє Enter. */
const chosenField = StateField.define({
  create: () => false,
  update: (value, tr) => tr.effects.some((e) => e.is(setChosen)) || (value && !tr.docChanged && !tr.selection),
});

/** Чи щойно писали: після набраного слова Tab ним і лишається, після руху курсора зсуває рядок. */
const typedField = StateField.define({
  create: () => false,
  update: (value, tr) => (tr.docChanged ? tr.isUserEvent('input') : value && !tr.selection),
});

function toCompletion({ name, kind, detail }, state, pos) {
  const again = name.endsWith('=') && state.sliceDoc(pos, pos + 1) === '=';
  return { label: name, detail, kind, apply: again ? name.slice(0, -1) : name };
}

function result(names, state, pos, explicit) {
  const found = names.suggest(...parsed(state), pos, explicit);
  // Ім'я набрано повністю, і нічого іншого не підходить: радити нічого.
  if (!found || (found.options.length === 1 && found.options[0].name === state.sliceDoc(found.from, pos))) return null;
  const match = ({ label }) => {
    const at = label.toLowerCase().indexOf(found.word.toLowerCase());
    return found.word && at >= 0 ? [at, at + found.word.length] : [];
  };
  return {
    from: found.from,
    to: pos,
    filter: false,
    getMatch: match,
    options: found.options.map((o) => toCompletion(o, state, pos)),
    update: (_current, _from, _to, context) => result(names, context.state, context.pos, false),
  };
}

export function suggestions(prelude = '') {
  const names = lazyNames(prelude);
  loadTable();

  const move = (forward) => (view) => {
    if (!moveCompletionSelection(forward)(view)) return false;
    view.dispatch({ effects: setChosen.of(true) });
    return true;
  };

  function insert(view) {
    const status = completionStatus(view.state);
    if (status === 'active') return acceptCompletion(view);
    const { state } = view;
    const { main } = state.selection;
    const found = main.empty && names()?.suggest(...parsed(state), main.head);
    if (!found) return false;
    const { name } = found.options[0];
    // Набрали швидше, ніж відкрився список: вставити одразу.
    if (status === 'pending') view.dispatch(insertCompletionText(state, name, found.from, main.head));
    // Слово вже повне: Tab не має зсувати рядок.
    return status === 'pending' || (state.field(typedField) && name === state.sliceDoc(found.from, main.head));
  }

  return [
    chosenField,
    typedField,
    EditorState.phrases.of({ Completions: 'Варіанти' }),
    autocompletion({
      override: [(context) => names() && result(names(), context.state, context.pos, context.explicit)],
      activateOnTypingDelay: 0,
      interactionDelay: 0,
      defaultKeymap: false,
      icons: false,
      tooltipClass: () => 'suggest',
      optionClass: ({ kind }) => `is-${kind}`,
      addToOptions: [{ position: 20, render: ({ kind }) => h('span', { class: 'suggest-sign', 'aria-hidden': 'true' }, SIGN[kind]) }],
    }),
    // Поза редактором, бо рамка редактора обрізала б список; у межах сторінки, а не шапки чи панелі асистента.
    tooltips({ parent: document.body, tooltipSpace: pageSpace }),
    Prec.highest(
      keymap.of([
        { key: 'Tab', run: insert },
        { key: 'Enter', run: (view) => view.state.field(chosenField) && acceptCompletion(view) },
        { key: 'ArrowDown', run: move(true) },
        { key: 'ArrowUp', run: move(false) },
        { key: 'Escape', run: closeCompletion },
        { key: 'Ctrl-Space', run: startCompletion },
      ]),
    ),
    EditorView.updateListener.of(({ view }) => {
      if (completionStatus(view.state) !== 'active') return;
      view.requestMeasure({
        key: 'suggest',
        read: gapUnderLine,
        write(gap) {
          const list = document.querySelector('.suggest');
          if (!list || list.style.getPropertyValue('--gap') === `${gap}px`) return;
          list.style.setProperty('--gap', `${gap}px`);
          repositionTooltips(view);
        },
      });
    }),
  ];
}

function pageSpace(view) {
  const page = view.dom.closest('.main')?.getBoundingClientRect();
  const top = document.querySelector('.topbar')?.getBoundingClientRect().bottom ?? 0;
  const screen = window.visualViewport; // без екранної клавіатури
  const bottom = screen ? screen.offsetTop + screen.height : innerHeight;
  return { top, bottom, left: (page?.left ?? 0) + 8, right: (page?.right ?? document.documentElement.clientWidth) - 8 };
}

/** Рядок аргументів одразу під рядком коду лишається видимим: список стає під ним. */
function gapUnderLine(view) {
  const dock = view.dom.querySelector('.sig-dock:not([hidden])')?.getBoundingClientRect();
  const line = view.coordsAtPos(view.state.selection.main.head);
  const gap = dock && line ? dock.bottom - line.bottom : 0;
  return dock && dock.top >= line.bottom - 1 && gap < dock.height + 24 ? Math.round(gap) : 0;
}
