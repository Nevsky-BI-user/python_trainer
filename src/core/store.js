// Прогрес і код учня в localStorage. Кожне читання і запис обгорнуті try/catch:
// у приватному вікні сховище може бути недоступне, застосунок тоді просто не пам'ятає.

const KEY = 'pytrainer:v2';
// Вправи, що переїхали в інший урок чи змінили номер. Прогрес, записаний до переїзду (без rev),
// переноситься один раз. Наступний переїзд: ще один запис у кінець MOVES.
const MOVES = [
  {
    'l1-2/e4': 'l2-1/e8',
    'l1-2/e5': 'l2-1/e9',
    'l1-2/e6': 'l1-2/e4',
    'l1-2/e7': 'l1-2/e5',
    'l1-4/e3': 'l2-1/e10',
    'l1-4/e4': 'l1-4/e3',
    'l1-4/e5': 'l1-4/e4',
    'l1-4/e6': 'l1-4/e5',
    'l2-2/e5': 'l3-dict/e2',
    'l2-2/e6': 'l4-2/e7',
    'l3-1/e6': 'l3-3/e8',
  },
];

const EMPTY = () => ({ done: {}, code: {}, theme: null, last: null });

export function createStore(storage = safeStorage()) {
  let state = load();
  let timer = null;
  const listeners = new Set();
  let onSave = null;

  function load() {
    try {
      const raw = storage?.getItem(KEY);
      if (!raw) return EMPTY();
      return sanitize(JSON.parse(raw));
    } catch {
      return EMPTY();
    }
  }

  function persist() {
    try {
      storage?.setItem(KEY, JSON.stringify({ ...state, rev: MOVES.length }));
    } catch {
      /* сховище недоступне або переповнене */
    }
    onSave?.();
  }

  function persistSoon() {
    clearTimeout(timer);
    timer = setTimeout(persist, 300);
  }

  function emit() {
    for (const fn of listeners) fn(state);
  }

  return {
    get state() {
      return state;
    },
    isDone: (id) => state.done[id] === true,
    getCode: (id) => state.code[id],
    setCode(id, code) {
      state.code[id] = code;
      persistSoon();
    },
    clearCode(id) {
      delete state.code[id];
      persistSoon();
    },
    markDone(id) {
      if (state.done[id]) return;
      state.done[id] = true;
      persist();
      emit();
    },
    setTheme(theme) {
      state.theme = theme;
      persist();
    },
    setLast(route) {
      state.last = route;
      persistSoon();
    },
    reset() {
      state = { ...EMPTY(), theme: state.theme };
      persist();
      emit();
    },
    exportJson() {
      return JSON.stringify({ app: 'python-trainer', version: 2, rev: MOVES.length, ...state }, null, 2);
    },
    importJson(text) {
      const data = JSON.parse(text);
      if (data.app !== 'python-trainer') throw new Error('Це не файл прогресу тренажера');
      state = sanitize(data);
      persist();
      emit();
    },
    flush() {
      clearTimeout(timer);
      persist();
    },
    /** fn після кожного збереження, і коду теж; subscribe сповіщає лише про зараховане. */
    onSave(fn) {
      onSave = fn;
    },
    subscribe(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
  };
}

function sanitize(data) {
  const out = EMPTY();
  if (data && typeof data === 'object') {
    const moves = MOVES.slice(Number.isInteger(data.rev) ? data.rev : 0);
    const place = (id) => moves.reduce((at, move) => move[at] ?? at, id);
    for (const [k, v] of Object.entries(data.done || {})) if (v === true) out.done[place(k)] = true;
    for (const [k, v] of Object.entries(data.code || {})) if (typeof v === 'string') out.code[place(k)] = v;
    if (data.theme === 'light' || data.theme === 'dark') out.theme = data.theme;
    if (typeof data.last === 'string') out.last = data.last;
  }
  return out;
}

function safeStorage() {
  try {
    const s = globalThis.localStorage;
    const probe = '__pytrainer_probe__';
    s.setItem(probe, '1');
    s.removeItem(probe);
    return s;
  } catch {
    return null;
  }
}
