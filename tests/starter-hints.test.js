import { describe, expect, it } from 'vitest';
import { history, undo } from '@codemirror/commands';
import { EditorState } from '@codemirror/state';
import { hintLines, setFocused, starterHints, textWithHints } from '../src/ui/starter-hints.js';

const STARTER = 'a = 5\nb = 7\n# обміняй і виведи\n';

function open(starter = STARTER, doc = starter) {
  let state = EditorState.create({ doc, extensions: [history(), starterHints(starter)] });
  const run = (spec) => {
    state = state.update(spec).state;
  };
  return {
    text: () => state.doc.toString(),
    saved: () => textWithHints(state),
    caret: () => state.selection.main.head,
    focus: () => run({ effects: setFocused.of(true) }),
    blur: () => run({ effects: setFocused.of(false) }),
    /** Курсор у кінець рядка n (з 1). */
    goto: (n) => run({ selection: { anchor: state.doc.line(n).to } }),
    select: (anchor, head) => run({ selection: { anchor, head } }),
    type(text) {
      const { from, to } = state.selection.main;
      run({ changes: { from, to, insert: text }, selection: { anchor: from + text.length }, userEvent: 'input.type' });
    },
    replaceAll: (text) => run({ changes: { from: 0, to: state.doc.length, insert: text } }),
    undo: () => undo({ state, dispatch: (tr) => (state = tr.state) }),
  };
}

describe('підказки в стартовому коді', () => {
  it('підказка: лише рядок, що цілком є коментарем', () => {
    expect([...hintLines('x = 1  # число\n    # твій код\n# clean = ...\n')]).toEqual(['# твій код', '# clean = ...']);
  });

  it('курсор стає на рядок, і текст зникає', () => {
    const ed = open();
    ed.focus();
    expect(ed.text()).toBe(STARTER);
    ed.goto(3);
    expect(ed.text()).toBe('a = 5\nb = 7\n\n');
    expect(ed.caret()).toBe(12);
  });

  it('без фокуса курсор на рядку нічого не ховає, фокус ховає', () => {
    const ed = open('# твій код\n');
    ed.goto(1);
    expect(ed.text()).toBe('# твій код\n');
    ed.focus();
    expect(ed.text()).toBe('\n');
  });

  it('порожній рядок лишили: підказка повертається', () => {
    const ed = open();
    ed.focus();
    ed.goto(3);
    ed.goto(1);
    expect(ed.text()).toBe(STARTER);
    ed.goto(3);
    ed.blur();
    expect(ed.text()).toBe(STARTER);
  });

  it('набраний код лишається, підказка не повертається', () => {
    const ed = open();
    ed.focus();
    ed.goto(3);
    ed.type('a, b = b, a');
    ed.goto(1);
    ed.blur();
    expect(ed.text()).toBe('a = 5\nb = 7\na, b = b, a\n');
  });

  it('відступ у тілі функції зберігається', () => {
    const starter = 'def f(x):\n    # твій код\n    return None\n';
    const ed = open(starter);
    ed.focus();
    ed.goto(2);
    expect(ed.text()).toBe('def f(x):\n    \n    return None\n');
    expect(ed.caret()).toBe(14);
    ed.blur();
    expect(ed.text()).toBe(starter);
    ed.focus();
    expect(ed.caret()).toBe(14);
  });

  it('перехід між сусідніми підказками: одна повертається, друга зникає', () => {
    const ed = open('# low = ...\n# high = ...\n');
    ed.focus();
    expect(ed.text()).toBe('\n# high = ...\n');
    ed.goto(2);
    expect(ed.text()).toBe('# low = ...\n\n');
    ed.goto(1);
    expect(ed.text()).toBe('\n# high = ...\n');
    ed.blur();
    expect(ed.text()).toBe('# low = ...\n# high = ...\n');
  });

  it('Enter на схованій підказці не повертає її', () => {
    const ed = open();
    ed.focus();
    ed.goto(3);
    ed.type('\n');
    ed.goto(1);
    expect(ed.text()).toBe('a = 5\nb = 7\n\n\n');
  });

  it('виділення тексту підказку не ховає', () => {
    const ed = open();
    ed.focus();
    ed.select(0, STARTER.length);
    expect(ed.text()).toBe(STARTER);
  });

  it('Ctrl+Z скасовує набране, а не появу підказки', () => {
    const ed = open();
    ed.focus();
    ed.goto(3);
    ed.type('x');
    ed.undo();
    expect(ed.text()).toBe('a = 5\nb = 7\n\n');
    ed.undo();
    expect(ed.text()).toBe('a = 5\nb = 7\n\n');
  });

  it('у сховище йде код із підказкою, поки її не замінили', () => {
    const ed = open();
    ed.focus();
    ed.goto(3);
    expect(ed.saved()).toBe(STARTER);
    ed.type('print(b, a)');
    expect(ed.saved()).toBe('a = 5\nb = 7\nprint(b, a)\n');
  });

  it('заміна всього коду скасовує сховану підказку', () => {
    const ed = open('# твій код\n');
    ed.focus();
    ed.replaceAll('\nprint(1)');
    ed.blur();
    expect(ed.text()).toBe('\nprint(1)');
  });
});
