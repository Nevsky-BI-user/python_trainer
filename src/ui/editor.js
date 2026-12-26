// Редактор коду (CodeMirror 6) і статичне підсвічування прикладів тим самим парсером.
import { EditorState, StateEffect, StateField } from '@codemirror/state';
import {
  EditorView,
  Decoration,
  keymap,
  lineNumbers,
  highlightActiveLine,
  highlightActiveLineGutter,
  drawSelection,
  highlightSpecialChars,
} from '@codemirror/view';
import { defaultKeymap, history, historyKeymap, indentWithTab } from '@codemirror/commands';
import { python, pythonLanguage } from '@codemirror/lang-python';
import { syntaxHighlighting, indentOnInput, bracketMatching, indentUnit } from '@codemirror/language';
import { closeBrackets, closeBracketsKeymap, closeCompletion } from '@codemirror/autocomplete';
import { classHighlighter, highlightCode, tagHighlighter, tags } from '@lezer/highlight';
import { nameMarks } from './name-marks.js';
import { blockSignatures, signatureHelp } from './signature-help.js';
import { starterHints, textWithHints } from './starter-hints.js';
import { suggestions } from './suggest.js';

// Виклик функції свого кольору, як у списку варіантів: print(…) не змінна.
const callHighlighter = tagHighlighter([{ tag: tags.function(tags.variableName), class: 'tok-call' }]);

const setErrorLine = StateEffect.define();
const errorLineMark = Decoration.line({ class: 'cm-error-line' });

const errorLineField = StateField.define({
  create: () => Decoration.none,
  update(deco, tr) {
    if (tr.docChanged) return Decoration.none;
    for (const e of tr.effects) {
      if (e.is(setErrorLine)) {
        const n = e.value;
        if (!n || n > tr.state.doc.lines) return Decoration.none;
        return Decoration.set([errorLineMark.range(tr.state.doc.line(n).from)]);
      }
    }
    return deco;
  },
  provide: (f) => EditorView.decorations.from(f),
});

const setStepLines = StateEffect.define();
const stepLineMark = Decoration.line({ class: 'cm-step-line' });

const stepLineField = StateField.define({
  create: () => Decoration.none,
  update(deco, tr) {
    if (tr.docChanged) return Decoration.none;
    for (const e of tr.effects) {
      if (!e.is(setStepLines)) continue;
      const [from, to] = e.value ?? [1, 0];
      const marks = [];
      for (let n = from; n <= Math.min(to, tr.state.doc.lines); n += 1) marks.push(stepLineMark.range(tr.state.doc.line(n).from));
      return Decoration.set(marks);
    }
    return deco;
  },
  provide: (f) => EditorView.decorations.from(f),
});

const theme = EditorView.theme({
  '&': { backgroundColor: 'var(--code-bg)', color: 'var(--code-fg)', fontSize: '13.5px' },
  '.cm-content': { fontFamily: 'var(--font-mono)', padding: '10px 0 var(--sig-h)', caretColor: 'var(--accent)' },
  '.cm-scroller': { fontFamily: 'var(--font-mono)', lineHeight: '1.6' },
  '.cm-gutters': { backgroundColor: 'var(--code-gutter)', color: 'var(--muted)', border: 'none', borderRight: '1px solid var(--line)' },
  '.cm-activeLine': { backgroundColor: 'var(--code-active)' },
  '.cm-activeLineGutter': { backgroundColor: 'var(--code-active)', color: 'var(--ink)' },
  '&.cm-focused': { outline: 'none' },
  '.cm-cursor': { borderLeftColor: 'var(--accent)', borderLeftWidth: '2px' },
  '&.cm-focused .cm-selectionBackground, .cm-selectionBackground, ::selection': { backgroundColor: 'var(--code-selection) !important' },
  '.cm-matchingBracket': { backgroundColor: 'var(--code-bracket)', outline: 'none' },
  '.cm-error-line': { backgroundColor: 'var(--err-line)' },
  '.cm-line.cm-step-line': { backgroundColor: 'var(--step-line)', boxShadow: 'inset 3px 0 0 var(--marker)' },
});

/**
 * Створює редактор. onRun/onCheck викликаються з Ctrl+Enter і Ctrl+Shift+Enter.
 * starter: стартовий код вправи, його рядки-коментарі працюють як підказки (starter-hints.js).
 * prelude: код, що виконується перед кодом учня, з нього підказки беруть імена й типи змінних.
 * Повертає { view, getValue, setValue, markError, markStep, focus }.
 */
export function createEditor(parent, { doc = '', starter = '', prelude = '', onChange, onRun, onCheck, label = 'Редактор коду' } = {}) {
  const runKeys = keymap.of([
    { key: 'Mod-Enter', run: (v) => (closeCompletion(v), onRun?.(), true) },
    { key: 'Mod-Shift-Enter', run: (v) => (closeCompletion(v), onCheck?.(), true) },
  ]);

  const view = new EditorView({
    parent,
    state: EditorState.create({
      doc,
      extensions: [
        runKeys,
        lineNumbers(),
        highlightActiveLineGutter(),
        highlightSpecialChars(),
        history(),
        drawSelection(),
        indentUnit.of('    '),
        EditorState.tabSize.of(4),
        indentOnInput(),
        bracketMatching(),
        closeBrackets(),
        highlightActiveLine(),
        EditorView.lineWrapping,
        python(),
        syntaxHighlighting(classHighlighter),
        syntaxHighlighting(callHighlighter),
        errorLineField,
        stepLineField,
        starterHints(starter),
        nameMarks(prelude),
        signatureHelp(prelude),
        suggestions(prelude),
        theme,
        keymap.of([...closeBracketsKeymap, ...defaultKeymap, ...historyKeymap, indentWithTab]),
        EditorView.contentAttributes.of({ 'aria-label': label, spellcheck: 'false', autocorrect: 'off', autocapitalize: 'off' }),
        EditorView.updateListener.of((u) => {
          if (u.docChanged) onChange?.(textWithHints(u.state));
        }),
      ],
    }),
  });

  return {
    view,
    getValue: () => view.state.doc.toString(),
    setValue(text) {
      view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: text } });
    },
    markError(line) {
      view.dispatch({ effects: setErrorLine.of(line || null) });
    },
    /** Рядки поточного кроку [від, до]; довгий редактор прокручується всередині, сторінка стоїть. */
    markStep(lines) {
      view.dispatch({ effects: setStepLines.of(lines || null) });
      if (!lines || lines[0] > view.state.doc.lines) return;
      const block = view.lineBlockAt(view.state.doc.line(lines[0]).from);
      const { scrollTop, clientHeight } = view.scrollDOM;
      if (block.top < scrollTop || block.bottom > scrollTop + clientHeight) view.scrollDOM.scrollTop = block.top - clientHeight / 3;
    },
    focus: () => view.focus(),
    /** Повернення до коду: курсор там, де був, редактор на екрані. */
    reveal() {
      view.dom.scrollIntoView({ block: 'nearest' });
      view.focus();
    },
  };
}

/**
 * Підсвічений код у <pre><code> без редактора (для прикладів і розв'язків), з підказкою на іменах функцій.
 * Кожен рядок окремий .line: довгий переноситься з відступом, поточний крок підсвічується (markLines).
 */
export function highlightedBlock(code, { prelude = '' } = {}) {
  const pre = document.createElement('pre');
  pre.className = 'code-static';
  const el = document.createElement('code');
  const tree = pythonLanguage.parser.parse(code);
  const lines = code.split('\n');
  let offset = 0;
  let row = null;
  const startRow = () => {
    const indent = lines[el.childElementCount].match(/^ */)[0].length;
    row = document.createElement('span');
    row.className = 'line';
    row.style.setProperty('--indent', indent);
    el.appendChild(row);
  };
  startRow();
  highlightCode(
    code,
    tree,
    [classHighlighter, callHighlighter],
    (text, classes) => {
      if (classes) {
        const span = document.createElement('span');
        span.className = classes;
        span.textContent = text;
        span.dataset.at = offset;
        row.appendChild(span);
      } else {
        row.appendChild(document.createTextNode(text));
      }
      offset += text.length;
    },
    () => {
      row.appendChild(document.createTextNode('\n'));
      offset += 1;
      startRow();
    },
  );
  pre.appendChild(el);
  blockSignatures(pre, { code, tree, prelude });
  return pre;
}

/** Підсвічує рядки [від, до] у блоці highlightedBlock; null знімає підсвітку. */
export function markLines(pre, lines) {
  pre.querySelectorAll('.line').forEach((row, i) => row.classList.toggle('is-now', Boolean(lines) && i + 1 >= lines[0] && i + 1 <= lines[1]));
}
