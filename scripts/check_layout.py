"""Ворота розкладки і смоук інтерфейсу за рендером.

    python scripts/check_layout.py
    python scripts/check_layout.py --only lesson --widths 1440 --no-python

Збирає застосунок, піднімає vite preview, відкриває сторінки в Chromium без
голови (звук вимкнено, рух зменшено) і перевіряє на кожній ширині:
  * немає горизонтальної прокрутки, вміст не виходить за колонку сторінки;
  * блоки однієї колонки мають спільні межі, блоки одного ряду однаковий top і висоту;
  * колонки в стосах рядків (бічна панель, задачі рівнів) мають спільні межі;
  * сталі кнопки не зсуваються між станами (підказка, розв'язок, крок, тема);
  * лічильники на екрані дорівнюють кількостям, порахованим з контенту окремо;
  * прокрутка лише там, де вміст справді ширший за блок (смуги прокрутки справжні, не приховані);
  * малюнки теорії (visuals) в усіх уроках: межі, обрізані клітинки, вкладки й кроки без стрибків;
  * проміжні ширини (adaptive): 1100, 900, 768 і 640;
  * заголовок сторінки (head): від 1280 стоїть у шапці на лінії тексту, жодна назва не обрізана,
    номери вправ ведуть до вправ, «Теорія» вгору; вужче заголовок над текстом;
  * помічники (help): підказка стартового коду, рядок аргументів унизу редактора;
  * асистент (chat): панель праворуч поруч із текстом, рядок під час читання не стрибає, питання
    несе видиме місце; відповіді підставні, до Claude API нічого не надсилається;
  * перелік функцій (functions): та сама панель, рядки в одній колонці, номери уроків в іншій,
    рядків стільки, скільки в переліку зі збірки, ім'я стає в редактор на місце курсора.
Потім на одній ширині справжній Python: вправа, крок задачі з еталонами
попередніх, графік matplotlib, пісочниця; запасна адреса, коли основна не віддає Python (sources).
Решта частин Python не завантажує. Знімки сторінок: .local/layout/.
Код виходу 1, якщо знайдено хоч одну розбіжність.
"""

import argparse
import base64
import json
import re
import subprocess
import sys
import time
import urllib.request
from pathlib import Path

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
VITE = ROOT / 'node_modules' / 'vite' / 'bin' / 'vite.js'
SHOTS = ROOT / '.local' / 'layout'
TOL = 1.0
# Найбільший проміжок між текстом найдовшої назви і числом: проміжок сітки 10 px плюс запас на ch і округлення.
SLACK = 24
PAGES = ('home', 'lesson', 'task', 'sandbox', 'notfound', 'head', 'help', 'chat', 'functions', 'visuals', 'adaptive', 'mobile', 'canary', 'python', 'sources', 'spark')
WIDE = 1280  # від цієї ширини заголовок сторінки стоїть у шапці (main.js), а асистент поруч із текстом
ADAPTIVE = (1100, 900, 768, 640)
TEXT_LESSON = 'l1-2'  # урок, у переліку якого є і функції (print), і методи (.strip)
PY_TIMEOUT = 240_000

# Заміри в сторінці. Кожна функція повертає { checks, problems }.
PROBE = r"""
(() => {
  const T = 1;
  const R = (el) => el.getBoundingClientRect();
  const px = (v) => parseFloat(v) || 0;
  const f = (n) => Math.round(n * 10) / 10;
  const shown = (el) => {
    if (!el || el.hidden) return false;
    const cs = getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden') return false;
    const r = R(el);
    return r.width > 0 && r.height > 0;
  };
  const inFlow = (el) => {
    const cs = getComputedStyle(el);
    return cs.position !== 'absolute' && cs.position !== 'fixed' && !cs.display.startsWith('inline');
  };
  const label = (el) => {
    let s = el.tagName.toLowerCase();
    if (el.id) s += '#' + el.id;
    const cls = typeof el.className === 'string' ? el.className.trim().split(/\s+/).filter(Boolean) : [];
    if (cls.length) s += '.' + cls.join('.');
    return s;
  };
  const contentBox = (el) => {
    const r = R(el);
    const cs = getComputedStyle(el);
    return {
      left: r.left + px(cs.borderLeftWidth) + px(cs.paddingLeft),
      right: r.right - px(cs.borderRightWidth) - px(cs.paddingRight),
    };
  };
  const spread = (vs) => Math.max(...vs) - Math.min(...vs);
  const textRange = (el) => {
    const range = document.createRange();
    range.selectNodeContents(el);
    return range;
  };
  const textRect = (el) => textRange(el).getBoundingClientRect();
  const wraps = (el) => new Set([...textRange(el).getClientRects()].map((q) => Math.round(q.top))).size > 1;
  const groupRows = (items) => {
    const rows = [];
    for (const el of items) {
      const r = R(el);
      const row = rows.find((g) => r.top < g.bottom - T && r.bottom > g.top + T);
      if (row) {
        row.items.push(el);
        row.top = Math.min(row.top, r.top);
        row.bottom = Math.max(row.bottom, r.bottom);
      } else rows.push({ items: [el], top: r.top, bottom: r.bottom });
    }
    rows.forEach((g) => g.items.sort((a, b) => R(a).left - R(b).left));
    return rows.sort((a, b) => a.top - b.top);
  };
  // Лише власна прокрутка виправдовує вихід за край; overflow: hidden обрізає вміст і теж дефект.
  const scrolls = (el, stop) => {
    for (let p = el.parentElement; p && p !== stop; p = p.parentElement) {
      if (['auto', 'scroll'].includes(getComputedStyle(p).overflowX)) return true;
    }
    return false;
  };

  window.__probe = {
    overflow() {
      const iw = document.documentElement.clientWidth;
      const sw = document.documentElement.scrollWidth;
      const problems = [];
      if (sw > iw + T) {
        const culprits = [...document.querySelectorAll('body *')]
          .filter((el) => shown(el) && R(el).right > iw + T && !scrolls(el, document.body))
          .slice(0, 6)
          .map(label);
        problems.push(`горизонтальна прокрутка: документ ${sw}px при вікні ${iw}px; за краєм: ${culprits.join(', ')}`);
      }
      let checks = 1;
      const page = document.querySelector('.main > .page');
      if (page) {
        const pr = R(page);
        const out = [...page.querySelectorAll('*')].filter((el) => {
          if (!shown(el) || scrolls(el, page)) return false;
          const r = R(el);
          return r.right > pr.right + T || r.left < pr.left - T;
        });
        checks += 1;
        if (out.length) problems.push(`вміст виходить за колонку сторінки: ${out.slice(0, 6).map(label).join(', ')}`);
      }
      return { checks, problems };
    },

    // Рядок тексту довший за свій блок: довге слово вилазить на поле картки чи за її межу.
    spill(sel) {
      const problems = [];
      let checks = 0;
      for (const el of document.querySelectorAll(sel)) {
        const cs = getComputedStyle(el);
        const texts = [...el.childNodes].filter((n) => n.nodeType === Node.TEXT_NODE && n.data.trim());
        if (!texts.length || !shown(el) || cs.display.startsWith('inline') || cs.overflowX !== 'visible') continue;
        checks += 1;
        const by = f(Math.max(...texts.map((t) => textRect(t).right)) - contentBox(el).right);
        if (by > T) problems.push(`${label(el)} «${el.textContent.trim().slice(0, 40)}»: текст ширший за блок на ${by}px`);
      }
      return { checks, problems };
    },

    // Смуга прокрутки є, а весь текст і малюнки вміщаються: прокрутка зайва.
    needless(sel = '.main *') {
      const problems = [];
      let checks = 0;
      for (const el of document.querySelectorAll(sel)) {
        if (!shown(el) || !['auto', 'scroll'].includes(getComputedStyle(el).overflowX)) continue;
        checks += 1;
        const extra = el.scrollWidth - el.clientWidth;
        if (extra <= 0) continue;
        const inside = R(el).left + el.clientLeft + el.clientWidth - px(getComputedStyle(el).paddingRight);
        const solid = [...el.querySelectorAll('.cell, td, th, img, canvas, svg')].filter(shown).map((c) => R(c).right);
        // Лише рядки тексту: прямокутник цілого Range містить і рамки блоків, які й спричиняють зайву прокрутку.
        const texts = [];
        const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
        while (walk.nextNode()) if (walk.currentNode.data.trim()) texts.push(textRect(walk.currentNode).right);
        const right = Math.max(...texts, ...solid) + el.scrollLeft;
        if (right <= inside + T) problems.push(`${label(el)}: прокрутка на ${extra}px, хоча вміст коротший за блок на ${f(inside - right)}px`);
      }
      return { checks, problems };
    },

    // Малюнки теорії: усе в межах блоку, клітинки не обрізані, номери на картинці, таблиці ряду з одним верхом.
    visuals(sel = '.visual') {
      const problems = [];
      let checks = 0;
      for (const fig of document.querySelectorAll(sel)) {
        const name = fig.dataset.visual;
        const box = contentBox(fig);
        const all = [...fig.querySelectorAll('*')].filter(shown);
        checks += 1;
        const out = all.filter((el) => !scrolls(el, fig) && (R(el).right > box.right + T || R(el).left < box.left - T) && !el.matches('.is-now, .is-now *'));
        if (out.length) problems.push(`${name}: виходить за межі блоку ${out.slice(0, 4).map(label).join(', ')}`);
        const cut = all.filter((el) => el.matches('.cell, td, th, .v-tab, .v-num, .v-part, .v-result, .steps-name') && el.clientWidth && el.scrollWidth > el.clientWidth + T);
        checks += 1;
        if (cut.length) problems.push(`${name}: текст не вміщається у ${cut.slice(0, 4).map((el) => `${label(el)} «${el.textContent.slice(0, 20)}»`).join(', ')}`);
        for (const image of fig.querySelectorAll('.v-image')) {
          const b = R(image);
          const marks = [...image.querySelectorAll('.v-mark')].map(R);
          checks += 1;
          if (marks.some((m) => m.left < b.left - T || m.right > b.right + T || m.top < b.top - T || m.bottom > b.bottom + T)) problems.push(`${name}: номер за межами картинки`);
          const near = marks.some((a, i) => marks.slice(i + 1).some((c) => Math.hypot(a.left - c.left, a.top - c.top) < a.width * 0.8));
          if (near) problems.push(`${name}: номери налізли один на одного`);
        }
        for (const set of fig.querySelectorAll('.v-frames')) {
          if (!shown(set)) continue;
          for (const g of groupRows([...set.querySelectorAll('.vt')].filter(shown))) {
            checks += 1;
            const tops = g.items.map((t) => R(t).top);
            if (spread(tops) > T) problems.push(`${name}: таблиці ряду на різній висоті, різниця ${f(spread(tops))}px`);
          }
        }
        for (const rows of fig.querySelectorAll('.rows')) {
          if (!shown(rows)) continue;
          const first = rows.querySelector('.cell');
          checks += 1;
          if (R(first).left < R(rows).left - T / 2) problems.push(`${name}: лівий край клітинок обрізано`);
        }
      }
      return { checks, problems };
    },

    // Вкладки малюнка і кнопки кроків: клацає всі, елементи керування стоять, висота не стрибає.
    play(sel = '.visual') {
      const problems = [];
      let checks = 0;
      const add = (res) => {
        checks += res.checks;
        problems.push(...res.problems);
      };
      const same = (name, before, after) => {
        checks += 1;
        const bad = before.findIndex((b, i) => ['left', 'top', 'width', 'height'].some((k) => Math.abs(b[k] - after[i][k]) > T));
        if (bad >= 0) problems.push(`${name}: елемент керування ${bad + 1} зсунувся`);
      };
      for (const fig of document.querySelectorAll(sel)) {
        const name = fig.dataset.visual ?? label(fig);
        const own = fig.dataset.visual ? `[data-visual="${name}"]` : sel;
        const at = (els) => els.map((el) => {
          const r = R(el);
          const o = R(fig);
          return { left: r.left - o.left, top: r.top - o.top, width: r.width, height: r.height };
        });
        const tabs = [...fig.querySelectorAll('.v-tab')];
        const still = at([...tabs, ...fig.querySelectorAll('.v-num')]);
        const height = R(fig).height;
        for (const tab of tabs) {
          tab.click();
          same(name, still, at([...tabs, ...fig.querySelectorAll('.v-num')]));
          checks += 1;
          if (Math.abs(R(fig).height - height) > T) problems.push(`${name}: на «${tab.textContent}» висота ${f(R(fig).height)} замість ${f(height)}px`);
          add(this.visuals(own));
        }
        for (const steps of fig.querySelectorAll('.steps')) {
          const [back, next] = steps.querySelectorAll('.steps-bar .btn');
          const bar = [...steps.querySelectorAll('.steps-bar > *')];
          const start = at(bar);
          let tall = R(steps).height;
          const lefts = [];
          let turns = 0;
          const look = () => {
            same(name, start, at(bar));
            checks += 1;
            if (R(steps).height < tall - T) problems.push(`${name}: на кроці ${steps.querySelector('.steps-count').textContent} панель стала нижчою`);
            tall = R(steps).height;
            lefts.push(...[...steps.querySelectorAll('.steps-result')].filter(shown).map((el) => R(el).left));
            if (fig.dataset.visual) add(this.visuals(own));
          };
          look();
          while (!next.disabled && turns < 60) {
            next.click();
            turns += 1;
            look();
          }
          while (!back.disabled && turns < 120) {
            back.click();
            turns += 1;
            look();
          }
          checks += 1;
          if (spread(lefts) > T) problems.push(`${name}: колонка значень гуляє на ${f(spread(lefts))}px між кроками`);
        }
      }
      return { checks, problems: [...new Set(problems)] };
    },

    // Прямі нащадки в потоці мають спільний лівий (і правий) край із вмістом контейнера.
    edges(sel, mode) {
      const problems = [];
      let checks = 0;
      for (const box of document.querySelectorAll(sel)) {
        if (!shown(box)) continue;
        const cb = contentBox(box);
        for (const c of box.children) {
          if (!shown(c) || !inFlow(c)) continue;
          const r = R(c);
          checks += 1;
          if (Math.abs(r.left - cb.left) > T) problems.push(`${label(box)} > ${label(c)}: лівий край зсунуто на ${f(r.left - cb.left)}px`);
          if (mode === 'both' && Math.abs(r.right - cb.right) > T) problems.push(`${label(box)} > ${label(c)}: правий край зсунуто на ${f(r.right - cb.right)}px`);
        }
      }
      return { checks, problems };
    },

    // Елементи одного ряду: однакові top, висота, центр чи ширина.
    row(sel, childSel, props) {
      const problems = [];
      let checks = 0;
      const pick = { top: (r) => r.top, height: (r) => r.height, center: (r) => (r.top + r.bottom) / 2, width: (r) => r.width };
      for (const box of document.querySelectorAll(sel)) {
        if (!shown(box)) continue;
        const items = [...box.querySelectorAll(childSel)].filter((el) => shown(el) && inFlowOrFlex(el) && el.closest(sel) === box);
        for (const g of groupRows(items)) {
          if (g.items.length < 2) continue;
          for (const p of props) {
            const vs = g.items.map((el) => pick[p](R(el)));
            checks += 1;
            if (spread(vs) > T) problems.push(`${label(box)}: ${p} у ряду різниться на ${f(spread(vs))}px (${g.items.map((el, i) => `${label(el)}=${f(vs[i])}`).join(', ')})`);
          }
        }
      }
      return { checks, problems };
      function inFlowOrFlex(el) {
        const cs = getComputedStyle(el);
        return cs.position !== 'absolute' && cs.position !== 'fixed';
      }
    },

    // Сітка карток: у кожному ряду ті самі ліві межі, що й у першому.
    grid(sel, childSel) {
      const problems = [];
      let checks = 0;
      for (const box of document.querySelectorAll(sel)) {
        const rows = groupRows([...box.querySelectorAll(childSel)].filter(shown));
        if (rows.length < 2) continue;
        const first = rows[0].items.map((el) => R(el).left);
        rows.slice(1).forEach((g, ri) =>
          g.items.forEach((el, i) => {
            checks += 1;
            const d = R(el).left - first[i];
            if (Math.abs(d) > T) problems.push(`${label(box)}: ряд ${ri + 2}, картка ${i + 1} зсунута від колонки на ${f(d)}px`);
          }),
        );
      }
      return { checks, problems };
    },

    // Стос рядків: частини рядка стоять в однакових колонках у всіх рядах.
    columns(rowSel, parts) {
      const problems = [];
      let checks = 0;
      const rows = [...document.querySelectorAll(rowSel)].filter(shown);
      if (rows.length < 2) return { checks, problems };
      for (const [ps, mode] of parts) {
        const cells = rows.map((r) => r.querySelector(ps)).filter(shown);
        if (cells.length < 2) continue;
        for (const edge of mode === 'both' ? ['left', 'right'] : [mode]) {
          const vs = cells.map((c) => R(c)[edge]);
          checks += 1;
          if (spread(vs) > T) {
            const lo = cells[vs.indexOf(Math.min(...vs))];
            const hi = cells[vs.indexOf(Math.max(...vs))];
            problems.push(`${rowSel} ${ps}: ${edge === 'left' ? 'лівий' : 'правий'} край гуляє на ${f(spread(vs))}px між рядами («${lo.textContent.trim().slice(0, 24)}» і «${hi.textContent.trim().slice(0, 24)}»)`);
          }
        }
      }
      return { checks, problems };
    },

    // Однакові проміжки між сусідніми однотипними блоками стосу.
    gaps(sel, childSel) {
      const problems = [];
      let checks = 0;
      for (const box of document.querySelectorAll(sel)) {
        const kids = [...box.children].filter(shown);
        const gs = [];
        for (let i = 1; i < kids.length; i++) {
          if (kids[i].matches(childSel) && kids[i - 1].matches(childSel)) gs.push(R(kids[i]).top - R(kids[i - 1]).bottom);
        }
        if (gs.length < 2) continue;
        checks += 1;
        if (spread(gs) > T) problems.push(`${label(box)} > ${childSel}: проміжки між блоками різні (${gs.map(f).join(', ')}px)`);
      }
      return { checks, problems };
    },

    // Логотип намальований, квадрат 34 px, по центру назви; значок вкладки з того самого файла.
    logo() {
      const img = document.querySelector('.brand-mark');
      const r = R(img);
      const text = R(document.querySelector('.brand-text'));
      const problems = [];
      if (!img.naturalWidth) problems.push('логотип не завантажився');
      if (Math.abs(r.width - 34) > T || Math.abs(r.height - 34) > T) problems.push(`логотип ${f(r.width)}x${f(r.height)} замість 34x34`);
      if (text.height && Math.abs((r.top + r.bottom - text.top - text.bottom) / 2) > T) problems.push('логотип не по центру назви');
      if (!/^data:image\/svg|logo[^/]*\.svg$/.test(document.querySelector('link[rel=icon]').href)) problems.push('значок вкладки не з logo.svg');
      return { checks: 4, problems };
    },

    // Число стоїть одразу за найдовшою назвою стосу. Міряється текст, бо комірка буває ширшою
    // за нього; назва, що переноситься, заповнює колонку цілком.
    slack(rowSel, nameSel, numSel, limit) {
      const rows = [...document.querySelectorAll(rowSel)].filter(shown);
      const names = rows.map((r) => r.querySelector(nameSel)).filter(shown);
      const nums = rows.map((r) => r.querySelector(numSel)).filter(shown);
      if (!names.length || !nums.length) return { checks: 0, problems: [], gap: null };
      const right = Math.max(...names.map((el) => (wraps(el) ? R(el).right : Math.min(textRect(el).right, R(el).right))));
      const left = Math.min(...nums.map((el) => textRect(el).left));
      const gap = f(left - right);
      return { checks: 1, problems: gap > limit ? [`${rowSel}: між найдовшою назвою і числом ${gap}px, межа ${limit}px`] : [], gap };
    },

    rects(sel, refSel) {
      const ref = refSel ? document.querySelector(refSel) : null;
      const o = ref ? R(ref) : { left: 0, top: 0 };
      return [...document.querySelectorAll(sel)].filter(shown).map((el) => {
        const r = R(el);
        return { name: label(el), x: f(r.left - o.left), y: f(r.top - o.top), w: f(r.width), h: f(r.height) };
      });
    },

    text(sel) {
      return [...document.querySelectorAll(sel)].map((el) => el.textContent.replace(/\s+/g, ' ').trim());
    },

    home() {
      const t = (root, sel) => (root.querySelector(sel)?.textContent || '').replace(/\s+/g, ' ').trim();
      return {
        stats: [...document.querySelectorAll('.stat')].map((s) => ({ label: t(s, '.stat-label'), done: t(s, '.stat-done'), total: t(s, '.stat-total') })),
        modules: [...document.querySelectorAll('.module-card')].map((c) => ({ title: t(c, '.module-title'), meta: t(c, '.module-meta'), count: t(c, '.module-count') })),
        levels: [...document.querySelectorAll('.level-card')].map((c) => ({
          title: t(c, '.level-title'),
          count: t(c, '.level-count'),
          tasks: [...c.querySelectorAll('.level-task')].map((a) => ({ title: t(a, '.level-task-title'), count: t(a, '.level-task-count') })),
        })),
      };
    },

    sidebar() {
      const t = (root, sel) => (root.querySelector(sel)?.textContent || '').replace(/\s+/g, ' ').trim();
      return {
        total: t(document, '.side-progress-count'),
        groups: [...document.querySelectorAll('.side-group')].map((g) => ({
          title: t(g, '.side-summary .side-title'),
          count: t(g, '.side-summary .side-count'),
          items: [...g.querySelectorAll('.side-item')].map((a) => t(a, '.side-title')),
        })),
      };
    },
  };
})();
"""


def node_content():
    """Кількості з контенту через Node-завантажувач (окремий від застосунку шлях)."""
    js = (
        "import { loadContent } from './scripts/lib/load-content.mjs';"
        "const { modules, levels } = await loadContent();"
        "console.log(JSON.stringify({"
        "modules: modules.map((m) => ({ id: m.id, title: m.title, lessons: m.lessons.map((l) => ({ id: l.id, title: l.title,"
        " exercises: l.exercises.length, expected: l.exercises.map((e) => e.expected ?? null), visuals: Object.keys(l.visuals || {}).length, hints: l.exercises.filter((e) => e.hint).length, examples: (l.examples || []).length,"
        " practice: levels.flatMap((v) => v.tasks).filter((t) => t.after === l.id).length, images: (l.examples || []).some((e) => e.images), firstImage: (l.examples || []).findIndex((e) => e.images) })) })),"
        "levels: levels.map((v) => ({ id: v.id, level: v.level, title: v.title, tasks: v.tasks.map((t) => ({ id: t.id, title: t.title,"
        " steps: t.steps.length, setup: Boolean(t.setup), source: Boolean(t.source) })) })),"
        "}));"
    )
    out = subprocess.run(['node', '--input-type=module', '-e', js], cwd=ROOT, capture_output=True, text=True, encoding='utf-8')
    if out.returncode:
        sys.exit(f'Не вдалося прочитати контент:\n{out.stderr}')
    return json.loads(out.stdout)


def fraction(text):
    m = re.fullmatch(r'(\d+)\s*/\s*(\d+)', text.replace('/ ', '/').strip())
    return (int(m.group(1)), int(m.group(2))) if m else None


class Report:
    def __init__(self):
        self.failed = 0
        self.checks = 0

    def add(self, scope, res):
        n, problems = res['checks'], res['problems']
        self.checks += n
        self.failed += len(problems)
        print(f'  {scope:<44} {"ok" if not problems else "FAIL":<4} {n:>4}', flush=True)
        for p in problems:
            print(f'      - {p}', flush=True)

    def expect(self, scope, pairs):
        """pairs: [(опис, на екрані, очікувано)]"""
        problems = [f'{what}: на екрані {got!r}, очікувано {want!r}' for what, got, want in pairs if got != want]
        self.add(scope, {'checks': len(pairs), 'problems': problems})


def same_rects(before, after):
    if len(before) != len(after):
        return [f'кількість елементів змінилась: {len(before)} → {len(after)}']
    out = []
    for a, b in zip(before, after):
        moved = [k for k in ('x', 'y', 'w', 'h') if abs(a[k] - b[k]) > TOL]
        if moved:
            out.append(f'{a["name"]} зсунувся: ' + ', '.join(f'{k} {a[k]} → {b[k]}' for k in moved))
    return out


def moved(page, sel, ref, action):
    before = page.evaluate('([s, r]) => window.__probe.rects(s, r)', [sel, ref])
    action()
    page.wait_for_timeout(120)
    after = page.evaluate('([s, r]) => window.__probe.rects(s, r)', [sel, ref])
    return {'checks': max(len(before), 1), 'problems': same_rects(before, after)}


def stable(rep, page, scope, sel, ref, action):
    rep.add(scope, moved(page, sel, ref, action))


def probe(page, fn, *args):
    return page.evaluate(f'(a) => window.__probe.{fn}(...a)', list(args))


# Частинам, що не запускають коду, Python не потрібен: замість завантаження з CDN на кожну сторінку
# (сотні запитів поспіль, на які CDN відповідав відмовою) вони дістають заглушку з готовим станом.
NO_PYTHON = """export const loadPyodide = async () => ({
  FS: { mkdirTree() {}, writeFile() {} },
  runPython: (code) => (code.includes('sys.version') ? '3.14.2' : () => { throw new Error('Python у цій частині перевірок вимкнено'); }),
  loadPackagesFromImports: async () => {},
});"""
PYTHON_FILES = '**/pyodide/v*/full/**'


def without_python(browser):
    """Нові вікна браузера дістають заглушку. Повертає функцію, що вмикає справжній Python."""
    real = browser.new_context

    def new_context(**options):
        ctx = real(**options)
        ctx.route(PYTHON_FILES, lambda route: route.fulfill(content_type='text/javascript', headers={'Access-Control-Allow-Origin': '*'}, body=NO_PYTHON))
        return ctx

    browser.new_context = new_context
    return lambda: setattr(browser, 'new_context', real)


def open_page(ctx, base, route, errors):
    page = ctx.new_page()
    page.on('pageerror', lambda e: errors.append(f'{route}: {e}'))
    page.on('console', lambda m: errors.append(f'{route}: {m.text}') if m.type == 'error' else None)
    page.add_init_script(PROBE)
    page.goto(f'{base}#{route}')
    page.wait_for_selector('.main > .page')
    page.evaluate('document.fonts.ready.then(() => true)')
    page.wait_for_timeout(150)
    return page


def shot(page, name):
    page.screenshot(path=str(SHOTS / f'{name}.png'), full_page=True)


def shot_view(page, name):
    page.screenshot(path=str(SHOTS / f'{name}.png'))


def common_layout(rep, page, w, name):
    rep.add(f'{w} {name}: прокрутка і межі колонки', probe(page, 'overflow'))
    rep.add(f'{w} {name}: зайва прокрутка', probe(page, 'needless'))
    rep.add(f'{w} {name}: блоки сторінки в одній колонці', probe(page, 'edges', '.main > .page', 'both'))
    rep.add(f'{w} {name}: шапка по центру ряду', probe(page, 'row', '.topbar', ':scope > *', ['center']))


def exercise_progress(page):
    """(виконано, усього) за номерами вправ у заголовку уроку."""
    return page.locator('.ex-strip .ex-link.is-done').count(), page.locator('.ex-strip .ex-link').count()


HEAD = """(wide) => {
  const q = (s) => document.querySelector(s), R = (el) => el.getBoundingClientRect();
  const head = q('.page-head'), title = q('.page-title'), page = R(q('.main > .page')), name = title.textContent;
  const out = [];
  if (document.querySelectorAll('h1').length !== 1) out.push(`${name}: заголовків h1 ${document.querySelectorAll('h1').length}`);
  if (Boolean(head.closest('.topbar')) !== wide) out.push(`${name}: заголовок ${wide ? 'не в шапці' : 'у шапці вузького вікна'}`);
  if (Math.abs(R(head).left - page.left) > 1) out.push(`${name}: заголовок не на лінії тексту, ${R(head).left} і ${page.left}`);
  if (title.scrollWidth > title.clientWidth) out.push(`${name}: назву обрізано на ${title.scrollWidth - title.clientWidth}px`);
  if (wide && R(head.lastElementChild).right > R(q('#py-status')).left - 8) out.push(`${name}: заголовок налазить на стан Python`);
  if (wide && R(head).height > R(q('.topbar')).height) out.push(`${name}: заголовок вищий за шапку`);
  return out;
}"""


def heads(page, w, routes):
    """Усі сторінки з найдовшим станом Python у шапці."""
    problems = []
    for route in routes:
        page.evaluate('(r) => { location.hash = r; }', f'#{route}')
        page.wait_for_timeout(15)
        page.evaluate("document.querySelector('.py-text').textContent = 'Завантажую matplotlib, numpy, pandas'")
        problems += page.evaluate(HEAD, w >= WIDE)
    return {'checks': 5 * len(routes), 'problems': problems}


def check_head(rep, browser, base, data, errors):
    lessons = [l for m in data['modules'] for l in m['lessons']]
    routes = [f'/lesson/{l["id"]}' for l in lessons] + [f'/task/{t["id"]}' for v in data['levels'] for t in v['tasks']] + ['/sandbox']
    lesson = max(lessons, key=lambda l: l['exercises'])
    n = lesson['exercises']
    ctx = browser.new_context(viewport={'width': WIDE, 'height': 900}, reduced_motion='reduce', color_scheme='light', locale='uk-UA')
    try:
        page = open_page(ctx, base, routes[0], errors)
        for w in (WIDE, 1360, 1440, 1600, 1760, 1920, WIDE - 1):
            page.set_viewport_size({'width': w, 'height': 900})
            page.wait_for_timeout(100)
            rep.add(f'{w} заголовки: {len(routes)} сторінок', heads(page, w, routes))
        page.close()

        page = open_page(ctx, base, f'/lesson/{lesson["id"]}', errors)
        rep.add(f'{WIDE} шапка уроку: один ряд', probe(page, 'row', '.page-head', ':scope > *', ['center']))
        rep.add(f'{WIDE} шапка уроку: номери вправ', probe(page, 'row', '.ex-strip', '.ex-link, .ex-theory', ['top', 'height']))
        gap = "(i) => Math.round(document.querySelectorAll('.card.exercise')[i].getBoundingClientRect().top - document.querySelector('.topbar').getBoundingClientRect().bottom)"
        pairs = [('номерів вправ', exercise_progress(page), (0, n))]
        link = lambda i: page.locator('.ex-link').nth(i)
        for what, i in (('клік на вправу 2', 1), ('клік на вправу 1', 0)):
            link(i).click()
            page.wait_for_timeout(120)
            pairs.append((f'{what}: картка під шапкою', 0 <= page.evaluate(gap, i) <= 40, True))
        page.locator('.ex-theory').click()
        page.wait_for_timeout(120)
        pairs.append(('«Теорія»: початок сторінки', page.evaluate('scrollY'), 0))
        link(1).click()
        page.wait_for_timeout(120)
        page.evaluate('window.scrollTo(0, 0)')
        link(1).click()
        page.wait_for_timeout(120)
        pairs.append(('повторний клік на ту саму вправу', 0 <= page.evaluate(gap, 1) <= 40, True))
        page.locator('.head-arrows a').last.click()
        page.wait_for_timeout(120)
        pairs.append(('стрілка веде до сусіднього уроку', f'/{lesson["id"]}' not in page.url, True))
        rep.expect(f'{WIDE} шапка уроку: переходи', pairs)
        page.close()
    finally:
        ctx.close()


def merged(*results):
    return {'checks': sum(r['checks'] for r in results), 'problems': [p for r in results for p in r['problems']]}


def check_visuals(rep, browser, base, w, lessons, errors):
    """Малюнки теорії в кожному уроці: усі вкладки і всі кроки розбору."""
    ctx = browser.new_context(viewport={'width': w, 'height': 900}, reduced_motion='reduce', color_scheme='light', locale='uk-UA')
    try:
        for lesson in lessons:
            page = open_page(ctx, base, f'/lesson/{lesson["id"]}', errors)
            page.evaluate("Promise.all([...document.querySelectorAll('.visual img')].map((i) => { i.loading = 'eager'; return i.decode(); })).then(() => true)")
            drawn = page.locator('.visual').count()
            empty = page.evaluate("[...document.querySelectorAll('.visual')].filter((f) => !f.childElementCount || !f.textContent.trim()).length")
            res = merged(probe(page, 'overflow'), probe(page, 'needless'), probe(page, 'visuals'), probe(page, 'play'), probe(page, 'needless'), probe(page, 'overflow'))
            count = [f'{what}: {got} замість {want}' for what, got, want in (('малюнків на сторінці', drawn, lesson['visuals']), ('порожніх малюнків', empty, 0)) if got != want]
            rep.add(f'{w} малюнки {lesson["id"]} ({drawn})', merged(res, {'checks': 2, 'problems': count}))
            page.close()
    finally:
        ctx.close()


def check_adaptive(rep, browser, base, lesson, task, errors):
    """Проміжні ширини: між телефоном і ноутбуком теж нічого не вилазить і не прокручується."""
    for w in ADAPTIVE:
        ctx = browser.new_context(viewport={'width': w, 'height': 900}, reduced_motion='reduce', color_scheme='light', locale='uk-UA')
        try:
            for route, name in (('/', 'огляд'), (f'/lesson/{lesson["id"]}', f'урок {lesson["id"]}'), (f'/task/{task["id"]}', f'задача {task["id"]}'), ('/sandbox', 'пісочниця')):
                page = open_page(ctx, base, route, errors)
                common_layout(rep, page, w, name)
                rep.add(f'{w} {name}: кнопки дій', probe(page, 'row', '.actions', '.btn', ['top', 'height']))
                rep.add(f'{w} {name}: рядок прикладу', probe(page, 'row', '.example-bar', '.btn', ['top', 'height']))
                shot(page, f'{w}-{route.strip("/").replace("/", "-") or "home"}')
                page.close()
        finally:
            ctx.close()


def check_home(rep, ctx, base, w, data, errors):
    page = open_page(ctx, base, '/', errors)
    common_layout(rep, page, w, 'огляд')
    rep.add(f'{w} огляд: логотип', probe(page, 'logo'))
    rep.add(f'{w} огляд: текст у межах блоків', probe(page, 'spill', '.main *'))
    rep.add(f'{w} огляд: секції в колонці', probe(page, 'edges', '.home-section', 'both'))
    rep.add(f'{w} огляд: перший екран з лівого краю', probe(page, 'edges', '.hero', 'left'))
    rep.add(f'{w} огляд: кнопки першого екрана', probe(page, 'row', '.hero-actions', '.btn', ['top', 'height']))
    rep.add(f'{w} огляд: плитки прогресу', probe(page, 'row', '.stats', '.stat', ['top', 'height', 'width']))
    rep.add(f'{w} огляд: картки модулів у ряду', probe(page, 'row', '.module-grid', '.module-card', ['top', 'height', 'width']))
    rep.add(f'{w} огляд: картки модулів у колонках', probe(page, 'grid', '.module-grid', '.module-card'))
    rep.add(f'{w} огляд: картки рівнів у колонці', probe(page, 'edges', '.levels', 'both'))
    rep.add(f'{w} огляд: проміжки між рівнями', probe(page, 'gaps', '.levels', '.level-card'))
    rep.add(
        f'{w} огляд: колонки карток рівнів',
        probe(page, 'columns', '.level-card', [['.level-side', 'both'], ['.level-main', 'both'], ['.level-progress', 'both'], ['.level-progress .bar', 'both']]),
    )
    rep.add(
        f'{w} огляд: колонки задач у рівнях',
        probe(page, 'columns', '.level-task', [['.level-task-num', 'left'], ['.level-task-title', 'both'], ['.level-task-count', 'right'], ['.ring', 'both']]),
    )
    rep.add(f'{w} огляд: лічильник задач одразу за назвами', probe(page, 'slack', '.level-task', '.level-task-title', '.level-task-count', SLACK))
    rep.add(
        f'{w} огляд: колонки груп бічної панелі',
        probe(page, 'columns', '.side-summary', [['.side-num', 'left'], ['.side-title', 'both'], ['.side-count', 'right']]),
    )

    lessons = [l for m in data['modules'] for l in m['lessons']]
    tasks = [t for v in data['levels'] for t in v['tasks']]
    total_ex = sum(l['exercises'] for l in lessons)
    total_steps = sum(t['steps'] for t in tasks)
    h = probe(page, 'home')
    stats = {s['label']: (int(s['done']), int(re.search(r'\d+', s['total']).group())) for s in h['stats']}
    rep.expect(
        f'{w} огляд: плитки = контент',
        [
            ('вправи уроків', stats.get('Вправи уроків'), (0, total_ex)),
            ('кроки задач', stats.get('Кроки задач'), (0, total_steps)),
            ('уроки з вправами', stats.get('Уроки пройдено'), (0, sum(1 for l in lessons if l['exercises']))),
            ('задачі', stats.get("Задачі розв'язано"), (0, len(tasks))),
        ],
    )
    mods = [m for m in data['modules'] if m['lessons']]
    pairs = [('кількість модулів', len(h['modules']), len(mods))]
    for card, m in zip(h['modules'], mods):
        pairs.append((f'модуль «{m["title"]}»: назва', card['title'], m['title']))
        pairs.append((f'модуль «{m["title"]}»: уроків', int(card['meta'].split()[0]), len(m['lessons'])))
        pairs.append((f'модуль «{m["title"]}»: вправ', fraction(card['count']), (0, sum(l['exercises'] for l in m['lessons']))))
    pairs.append(('сума вправ модулів = плитка', sum(fraction(c['count'])[1] for c in h['modules']), total_ex))
    rep.expect(f'{w} огляд: модулі = контент', pairs)
    pairs = [('кількість рівнів', len(h['levels']), len(data['levels']))]
    for card, v in zip(h['levels'], data['levels']):
        pairs.append((f'рівень {v["level"]}: кроків', fraction(card['count']), (0, sum(t['steps'] for t in v['tasks']))))
        pairs.append((f'рівень {v["level"]}: задачі', [t['title'] for t in card['tasks']], [t['title'] for t in v['tasks']]))
        pairs.append((f'рівень {v["level"]}: кроки задач', [fraction(t['count']) for t in card['tasks']], [(0, t['steps']) for t in v['tasks']]))
        pairs.append((f'рівень {v["level"]}: сума задач = рівень', sum(fraction(t['count'])[1] for t in card['tasks']), fraction(card['count'])[1]))
    pairs.append(('сума кроків рівнів = плитка', sum(fraction(c['count'])[1] for c in h['levels']), total_steps))
    rep.expect(f'{w} огляд: рівні = контент', pairs)
    s = probe(page, 'sidebar')
    groups = [(m['title'], sum(l['exercises'] for l in m['lessons']), [l['title'] for l in m['lessons']]) for m in mods]
    groups += [(v['title'], sum(t['steps'] for t in v['tasks']), [t['title'] for t in v['tasks']]) for v in data['levels']]
    pairs = [('загальний прогрес', fraction(s['total']), (0, total_ex + total_steps)), ('кількість груп', len(s['groups']), len(groups))]
    for g, (title, total, items) in zip(s['groups'], groups):
        pairs.append((f'група «{title}»: лічильник', fraction(g['count']), (0, total)))
        pairs.append((f'група «{title}»: пункти', g['items'], items))
    rep.expect(f'{w} бічна панель = контент', pairs)

    stable(rep, page, f'{w} огляд: шапка не зсувається від теми', '.topbar > .brand, #theme-btn, #menu-btn', None, lambda: page.click('#theme-btn'))
    if w == 1440:
        shot(page, f'{w}-home-dark')
    page.click('#theme-btn')
    page.wait_for_timeout(100)
    shot(page, f'{w}-home')
    page.close()


def check_lesson(rep, ctx, base, w, lesson, errors):
    page = open_page(ctx, base, f'/lesson/{lesson["id"]}', errors)
    name = f'урок {lesson["id"]}'
    common_layout(rep, page, w, name)
    rep.add(f'{w} {name}: вміст карток вправ', probe(page, 'edges', '.card.exercise', 'both'))
    rep.add(f'{w} {name}: вміст прикладів', probe(page, 'edges', '.example', 'both'))
    rep.add(f'{w} {name}: текст з лівого краю', probe(page, 'edges', '.prose', 'left'))
    rep.add(f'{w} {name}: кнопки дій', probe(page, 'row', '.actions', '.btn', ['top', 'height']))
    rep.add(f'{w} {name}: шапки карток', probe(page, 'row', '.card-head', ':scope > *', ['center']))
    rep.add(f'{w} {name}: рядок виводу прикладу', probe(page, 'row', '.example-bar', '.btn', ['top', 'height']))
    rep.add(f'{w} {name}: шапка сторінки', probe(page, 'row', '.page-head', ':scope > *', ['center']))
    rep.add(f'{w} {name}: гортання', probe(page, 'row', '.pager', ':scope > *', ['top', 'height', 'width']))
    rep.add(f'{w} {name}: проміжки між вправами', probe(page, 'gaps', '.main > .page', '.card.exercise'))
    rep.add(f'{w} {name}: проміжки між прикладами', probe(page, 'gaps', '.main > .page', '.example'))
    page.evaluate("document.querySelectorAll('.side-group').forEach((d) => { d.open = true; })")
    page.wait_for_timeout(100)
    rep.add(
        f'{w} {name}: колонки пунктів бічної панелі',
        probe(page, 'columns', '.side-items > .side-item', [['.side-num', 'left'], ['.side-title', 'both'], ['.ring', 'both']]),
    )
    rep.add(f'{w} {name}: кнопки під панеллю', probe(page, 'row', '.side-actions', '.btn', ['top', 'height']))
    rep.expect(
        f'{w} {name}: лічильники = контент',
        [
            ('вправ на сторінці', page.locator('.card.exercise').count(), lesson['exercises']),
            ('прикладів на сторінці', page.locator('.example').count(), lesson['examples']),
            ('номери вправ у шапці', exercise_progress(page), (0, lesson['exercises'])),
            ('задач практикуму', page.locator('.practice-card').count(), lesson['practice']),
        ],
    )
    if lesson['practice']:
        check_practice(rep, page, w, name)
    page.evaluate("document.querySelector('.card.exercise').dataset.probe = 'card'")
    card = page.locator('[data-probe=card]')
    keep = '[data-probe=card] .actions .btn, [data-probe=card] .card-head > *'
    if lesson['hints']:
        hint = card.get_by_role('button', name='Підказка')
        if hint.count():
            stable(rep, page, f'{w} {name}: кнопки на місці з підказкою', keep, '[data-probe=card]', hint.click)
            hint.click()
    sol = card.get_by_role('button', name="Розв'язок")
    stable(rep, page, f"{w} {name}: кнопки на місці з розв'язком", keep, '[data-probe=card]', sol.click)
    rep.add(f"{w} {name}: шапка розв'язку", probe(page, 'row', '[data-probe=card] .reveal-head', ':scope > *', ['center']))
    sol.click()
    shot(page, f'{w}-lesson-{lesson["id"]}')
    page.close()


def practice(page):
    """Картки «Далі практикум»: спільні колонки номерів, назв і лічильників, рівні проміжки, нічого не обрізано."""
    parts = [
        probe(page, 'columns', '.practice-card', [['.practice-num', 'left'], ['.practice-text', 'both'], ['.practice-count', 'right'], ['.ico', 'both']]),
        probe(page, 'gaps', '.practice-list', '.practice-card'),
        probe(page, 'row', '.practice-card', ':scope > *', ['center']),
        probe(page, 'edges', '.main > .page', 'both'),
    ]
    return {'checks': sum(p['checks'] for p in parts), 'problems': [x for p in parts for x in p['problems']]}


def check_practice(rep, page, w, name):
    rep.add(f'{w} {name}: далі практикум', practice(page))


def check_task(rep, ctx, base, w, task, errors):
    page = open_page(ctx, base, f'/task/{task["id"]}', errors)
    name = f'задача {task["id"]}'
    common_layout(rep, page, w, name)
    rep.add(f'{w} {name}: вміст кроку', probe(page, 'edges', '.step-host', 'both'))
    rep.add(f'{w} {name}: вміст картки кроку', probe(page, 'edges', '.card.exercise', 'both'))
    rep.add(f'{w} {name}: текст з лівого краю', probe(page, 'edges', '.prose', 'left'))
    rep.add(f'{w} {name}: кроки в ряду', probe(page, 'row', '.stepper', '.step-chip', ['top', 'height', 'width']))
    rep.add(f'{w} {name}: кнопки дій', probe(page, 'row', '.actions', '.btn', ['top', 'height']))
    rep.add(f'{w} {name}: шапка сторінки', probe(page, 'row', '.page-meta', ':scope > *', ['center']))
    rep.add(f'{w} {name}: рядок даних задачі', probe(page, 'row', '.data-summary', ':scope > *', ['center']))
    rep.add(f'{w} {name}: гортання', probe(page, 'row', '.pager', ':scope > *', ['top', 'height', 'width']))
    rep.expect(
        f'{w} {name}: лічильники = контент',
        [
            ('кроків у смузі', page.locator('.stepper .step-chip').count(), task['steps']),
            ('чип прогресу', fraction(page.locator('.page-meta .chip-count').inner_text()), (0, task['steps'])),
            ('підпис кроку', page.locator('.step-host .badge').inner_text().strip(), f'Крок 1 з {task["steps"]}'),
            ('панель даних', page.locator('details.data-panel').count(), 1 if task['setup'] else 0),
            ('урок і джерело під історією', page.locator('.task-refs > *').count(), 2 if task['source'] else 1),
        ],
    )
    if task['setup']:
        stable(rep, page, f'{w} {name}: рядок даних не зсувається', '.data-summary, .page-head', '.main > .page', lambda: page.click('.data-summary'))
        rep.add(f'{w} {name}: вміст панелі даних', probe(page, 'edges', 'details.data-panel', 'both'))
        page.click('.data-summary')
    stable(
        rep,
        page,
        f'{w} {name}: смуга кроків стоїть на місці',
        '.stepper .step-chip, .step-host .card-head .badge',
        '.stepper',
        lambda: (page.click('.stepper .step-chip >> nth=1'), page.wait_for_function("document.querySelector('.step-host .badge').textContent.startsWith('Крок 2')")),
    )
    shot(page, f'{w}-task-{task["id"]}')
    page.close()


ANSWER = 'Метод `strip()` прибирає пробіли по краях:\n\n- на початку\n- у кінці\n\n```python\nprint("  Київ ".strip())\n```\nСпробуй на своєму рядку.'


def fake_assistant(ctx, sent, error=None, held=None):
    """Відповідає замість /api/assistant: справжнього ключа і запитів до Claude API перевірка не чіпає.

    held: список, куди запит кладеться замість негайної відповіді; викликати, щоб відповісти."""

    def handle(route):
        if route.request.method == 'GET':
            route.fulfill(status=200, content_type='application/json', body=json.dumps({'ready': True}))
            return
        sent.append(route.request.post_data_json)
        lines = [{'error': error}] if error else [{'text': ANSWER[:40]}, {'text': ANSWER[40:]}, {'stop': 'end_turn'}]
        reply = lambda: route.fulfill(status=200, content_type='application/x-ndjson; charset=utf-8', body='\n'.join(json.dumps(x) for x in lines) + '\n')
        reply() if held is None else held.append(reply)

    ctx.route('**/api/assistant', handle)


def starter_hint(page, text):
    """Курсор на рядку-підказці: текст зникає; курсор пішов з порожнього рядка: повертається."""
    lines = lambda: page.evaluate("[...document.querySelector('[data-probe=card]').querySelectorAll('.cm-line')].map((l) => l.textContent.trim())")
    problems = []
    if text not in lines():
        problems.append(f'немає рядка «{text}»')
        return {'checks': 1, 'problems': problems}
    page.locator('[data-probe=card] .cm-line', has_text=text).first.click()
    page.wait_for_timeout(60)
    if text in lines():
        problems.append(f'курсор на рядку, а «{text}» лишається')
    page.locator('.page-title').click()
    page.evaluate('document.activeElement?.blur()')
    page.wait_for_timeout(60)
    if text not in lines():
        problems.append(f'рядок порожній, курсор пішов, а «{text}» не повернувся')
    return {'checks': 3, 'problems': problems}


def signature_line(page, code, name, active):
    """Набраний код показує виклик у рядку внизу редактора: код відкритий, кнопки на місці."""
    set_code(page, page.locator('[data-probe=card]'), code[:-1])
    page.wait_for_timeout(60)
    before = page.evaluate("document.querySelector('[data-probe=card] .actions').getBoundingClientRect().top + scrollY")
    page.keyboard.type(code[-1])
    page.wait_for_timeout(80)
    problems = page.evaluate(
        """([name, active, before]) => {
          const card = document.querySelector('[data-probe=card]');
          const dock = card.querySelector('.sig-dock');
          if (!dock || dock.hidden) return ['підказки немає'];
          const out = [];
          const text = (sel) => dock.querySelector(sel)?.textContent;
          if (text('.sig-name') !== name) out.push(`функція ${text('.sig-name')}, очікувано ${name}`);
          if ((text('.sig-param.is-active') || '').replace(/^\\*+|=.*/g, '') !== active) out.push(`виділено ${text('.sig-param.is-active')}, очікувано ${active}`);
          if (!text('.sig-note')) out.push('немає пояснення');
          const d = dock.getBoundingClientRect();
          for (const line of card.querySelectorAll('.cm-line')) {
            const r = line.getBoundingClientRect();
            if (r.bottom > d.top + 1 && r.top < d.bottom - 1) out.push(`підказка закриває рядок «${line.textContent}»`);
          }
          const shell = card.querySelector('.editor-shell').getBoundingClientRect();
          if (d.left < shell.left || d.right > shell.right || d.bottom > shell.bottom) out.push('підказка поза редактором');
          for (const el of dock.children) {
            if (el.scrollWidth > el.clientWidth || el.getBoundingClientRect().height > d.height) out.push(`обрізано: ${el.textContent}`);
          }
          const shift = card.querySelector('.actions').getBoundingClientRect().top + scrollY - before;
          if (Math.abs(shift) > 1) out.push(`кнопки зсунулись на ${shift}px`);
          if (document.querySelector('.cm-tooltip, .sig-popup')) out.push('над кодом щось спливло');
          return out;
        }""",
        [name, active, before],
    )
    return {'checks': 8, 'problems': problems}


SUGGEST = """([names, kinds]) => {
  const out = [], card = document.querySelector('[data-probe=card]');
  const list = document.querySelector('.suggest > ul');
  if (!list) return ['списку варіантів немає'];
  const R = (el) => el.getBoundingClientRect(), rows = [...list.children];
  const got = rows.map((r) => r.querySelector('.cm-completionLabel').textContent);
  if (names.some((n, i) => got[i] !== n)) out.push(`варіанти ${got.slice(0, names.length + 1)}, очікувано ${names}`);
  const box = R(list), caret = R(card.querySelector('.cm-cursor-primary')), page = R(document.querySelector('.main'));
  const dock = card.querySelector('.sig-dock:not([hidden])'), above = list.parentElement.classList.contains('cm-tooltip-above');
  const under = dock && !above && R(dock).top - caret.bottom < 24 ? R(dock).bottom : caret.bottom;
  const gap = above ? caret.top - box.bottom : box.top - under;
  if (gap < -1 || gap > 10) out.push(`список за ${gap}px від рядка, який пишуть`);
  if (box.left < page.left || box.right > page.right || box.bottom > innerHeight || box.top < R(document.querySelector('.topbar')).bottom) out.push('список виходить за сторінку');
  for (const part of ['.suggest-sign', '.cm-completionLabel', '.cm-completionDetail']) {
    const left = rows.map((r) => r.querySelector(part)).filter(Boolean).map((el) => R(el).left);
    if (Math.max(...left) - Math.min(...left) > 1) out.push(`${part}: лівий край гуляє, ${Math.min(...left)}..${Math.max(...left)}`);
  }
  const height = rows.map((r) => R(r).height);
  if (Math.max(...height) - Math.min(...height) > 1) out.push(`рядки різної висоти: ${height}`);
  for (const r of rows) {
    const name = r.querySelector('.cm-completionLabel');
    if (name.scrollWidth > name.clientWidth + 1) out.push(`назву обрізано: ${name.textContent}`);
  }
  const color = (kind) => { const el = list.querySelector(`.is-${kind} .cm-completionLabel`); return el && getComputedStyle(el).color; };
  const colors = kinds.map(color);
  if (colors.includes(null) || new Set(colors).size !== kinds.length) out.push(`кольори видів ${kinds}: ${colors}`);
  const call = card.querySelector('.tok-call');
  if (call && kinds.includes('function') && getComputedStyle(call).color !== color('function')) out.push('функція в коді й у списку різного кольору');
  return out;
}"""

PD = 'import pandas as pd\ndf = pd.DataFrame({"shop": ["a"], "sales": [1]})\n'


def typed(page, code, wait=120):
    """Набір коду: усе одразу, останній знак з клавіатури."""
    page.keyboard.press('Escape')
    set_code(page, page.locator('[data-probe=card]'), code[:-1])
    page.keyboard.type(code[-1])
    page.wait_for_timeout(wait)


def suggestion(page, code, names, kinds=()):
    typed(page, code)
    return {'checks': 9, 'problems': page.evaluate(SUGGEST, [list(names), list(kinds)])}


def suggest_keys(page):
    """Клавіші списку: (опис, на екрані, очікувано)."""
    lines = lambda: page.evaluate("[...document.querySelectorAll('[data-probe=card] .cm-line')].map((l) => l.textContent).join('|')")
    shown = lambda: page.locator('.suggest').count()
    press = lambda *keys: [page.keyboard.press(k) for k in keys] and page.wait_for_timeout(60)
    out = []
    typed(page, 'price = 1\npri')
    press('Tab')
    out += [('Tab вставляє перший варіант', lines(), 'price = 1|price'), ('після вставки списку немає', shown(), 0)]
    press('Tab')
    out.append(('Tab після готового слова рядка не зсуває', lines(), 'price = 1|price'))
    typed(page, 'price = 1\npri')
    press('Enter')
    out += [('Enter без вибору: новий рядок', lines(), 'price = 1|pri|'), ('після Enter списку немає', shown(), 0)]
    typed(page, 'price = 1\npri')
    press('ArrowDown', 'Enter')
    out.append(('вибрано стрілкою: Enter вставляє', lines(), 'price = 1|print'))
    typed(page, 'price = 1\npri')
    press('Escape')
    out += [('Esc ховає список', shown(), 0), ('Esc лишає код', lines(), 'price = 1|pri')]
    press('Home', 'Tab')
    out.append(('Tab на початку рядка: відступ', lines(), 'price = 1|    pri'))
    typed(page, 'x = 1\nprint(')
    press('Control+Space')
    out.append(('Ctrl+Space на порожньому місці відкриває', shown(), 1))
    page.keyboard.press('Escape')
    typed(page, 'nums = [1]\nnums.')
    page.locator('.suggest li').nth(1).click()
    page.wait_for_timeout(60)
    out.append(('клік вставляє', lines(), 'nums = [1]|nums.extend'))
    return out


def name_marks(page):
    """Підкреслене невідоме ім'я з порадою і всі місця змінної під курсором."""
    marks = lambda cls: page.evaluate("(c) => [...document.querySelectorAll(`[data-probe=card] .${c}`)].map((e) => e.textContent)", cls)
    dock = page.locator('[data-probe=card] .sig-dock')
    typed(page, 'total = 5\nprint(totl)', 700)
    out = [('невідоме імʼя підкреслено', marks('cm-unknown-name'), ['totl']), ('порада в рядку підказки', dock.inner_text().split('\n'), ['totl', 'Такого імені немає. Може, total?'])]
    typed(page, 'total = 5\nprint(total)', 700)
    out.append(('виправлено: позначки немає', marks('cm-unknown-name'), []))
    page.keyboard.press('ArrowLeft')
    page.wait_for_timeout(60)
    out.append(('усі місця змінної', marks('cm-same-name'), ['total', 'total']))
    typed(page, 'revenue', 700)
    out.append(('імʼя, яке ще пишуть, не помилка', marks('cm-unknown-name'), []))
    return out


def check_suggest(rep, page, w):
    names = 'price = 1\ndef priority(x):\n    return x\n\n'
    for what, code, options, kinds in (
        ('імена', f'{names}print(1)\npri', ['priority', 'price', 'print'], ['function', 'variable']),
        ('слова мови', 'fin = 1\nf', ['fin'], ['variable', 'function', 'keyword']),
        ('аргументи', 'nums = [3, 1]\na = 1\nb = 2\nprint(nums)\nsorted(nums, re', ['reverse='], ['argument', 'function']),
        ('колонки', f'{PD}df["s', ['shop', 'sales'], ['key']),
        ('методи', 'nums = [3, 1]\nnums.', ['append', 'extend'], ['function']),
    ):
        rep.add(f'{w} варіанти: {what}', suggestion(page, code, options, kinds))
        if what == 'імена':
            shot_view(page, f'{w}-help-suggest')
    rep.expect(f'{w} варіанти: клавіші', suggest_keys(page))
    rep.expect(f'{w} позначки на іменах', name_marks(page))


PANEL = """(wide) => {
  const R = (s) => document.querySelector(s).getBoundingClientRect(), out = [];
  const chat = R('.panel:not([hidden])'), page = R('.main > .page'), top = R('.topbar'), right = document.documentElement.clientWidth;
  const near = (what, a, b) => { if (Math.abs(a - b) > 1) out.push(`${what}: ${a} і ${b}`); };
  near('верх панелі не під шапкою', chat.top, top.bottom);
  near('низ панелі не внизу вікна', chat.bottom, document.documentElement.clientHeight);
  near('правий край панелі не край вікна', chat.right, right);
  if (chat.left < -1) out.push(`панель виходить ліворуч на ${-chat.left}px`);
  if (wide && page.right > chat.left - 16) out.push(`панель налазить на текст: ${page.right} і ${chat.left}`);
  if (wide && page.width < 540) out.push(`тексту лишилось ${page.width}px`);
  if (document.querySelectorAll('.panel:not([hidden])').length > 1) out.push('відкрито дві панелі');
  if (document.querySelector('.chat').hidden) return out;
  const foot = document.querySelector('.chat-form').getBoundingClientRect();
  const asked = [...document.querySelectorAll('.chat-question')].at(-1), answer = [...document.querySelectorAll('.chat-answer')].at(-1);
  if (asked) {
    near('питання і поле: правий край', asked.getBoundingClientRect().right, foot.right);
    near('відповідь і поле: лівий край', answer.getBoundingClientRect().left, foot.left);
    near('відповідь і поле: правий край', answer.getBoundingClientRect().right, foot.right);
  }
  return out;
}"""


def assistant_panel(page, w):
    """Панель на своєму місці, вміст в одній колонці, поле питання і кнопка в одному ряду."""
    return merged(
        {'checks': 10, 'problems': page.evaluate(PANEL, w >= WIDE)},
        probe(page, 'edges', '.chat-foot', 'both'),
        probe(page, 'row', '.chat-form', ':scope > *', ['top', 'height']),
        probe(page, 'row', '.chat-shots', ':scope > *', ['top', 'height']),
        probe(page, 'row', '#assistant .panel-head', ':scope > *', ['center']),
        probe(page, 'overflow'),
        probe(page, 'needless'),
    )


def mouse_click(page, sel):
    """Клік мишею без прокрутки, яку locator.click() робить для кнопок у липкій шапці."""
    r = page.locator(sel).bounding_box()
    page.mouse.click(r['x'] + r['width'] / 2, r['y'] + r['height'] / 2)
    page.wait_for_timeout(120)


def reading_stays(page, y, btn='#chat-btn'):
    """Відкрили і закрили панель посеред тексту: верхній видимий блок і кнопки шапки не рушили."""
    page.evaluate('(y) => window.scrollTo(0, y)', y)
    page.wait_for_timeout(80)
    page.evaluate("window.__block = [...document.querySelectorAll('.theory > *, .card.exercise > *')].find((e) => e.getBoundingClientRect().bottom > document.querySelector('.topbar').getBoundingClientRect().bottom + 12)")
    state = lambda: page.evaluate("[window.__block, ...document.querySelectorAll('.brand, #functions-btn, #py-status, #chat-btn, #theme-btn')].map((e) => { const r = e.getBoundingClientRect(); return [e.id || e.className || e.tagName, Math.round(r.top), e === window.__block ? 0 : Math.round(r.left)]; })")
    before, problems = state(), []
    for what in ('відкрили', 'закрили'):
        mouse_click(page, btn)
        problems += [f'{what}: {a} → {b}' for a, b in zip(before, state()) if abs(a[1] - b[1]) > 2 or abs(a[2] - b[2]) > 1]
    return {'checks': 2 * len(before), 'problems': problems}


CONTRAST = """async (png) => {
  const img = await createImageBitmap(await (await fetch('data:image/png;base64,' + png)).blob());
  const ctx = new OffscreenCanvas(img.width, img.height).getContext('2d');
  ctx.drawImage(img, 0, 0);
  const green = ctx.getImageData(0, 0, img.width, img.height).data.filter((_, i) => i % 4 === 1);
  return green.reduce((a, b) => Math.max(a, b)) - green.reduce((a, b) => Math.min(a, b));
}"""


def scroll_bars(page, log='.chat-log'):
    """Смуги панелі і сторінки стоять впритул: видно лише ту, над чиєю областю курсор."""
    y = page.viewport_size['height'] / 2
    spots = page.evaluate("""(sel) => {
      const log = document.querySelector(sel), r = log.getBoundingClientRect(), root = document.documentElement;
      return {
        long: log.scrollHeight > log.clientHeight && root.scrollHeight > root.clientHeight,
        chat: { x: r.right - 11, y: r.top, width: 11, height: r.height },
        page: { x: root.clientWidth, y: 0, width: innerWidth - root.clientWidth, height: innerHeight },
        over: { панель: r.left + 40, урок: r.left - 200 },
      };
    }""", log)
    if not spots['long']:
        return {'checks': 1, 'problems': ['панель або урок закороткі для перевірки смуг']}
    problems = []
    for over, x in spots['over'].items():
        page.mouse.move(x, y)
        page.wait_for_timeout(120)
        for bar, name in (('chat', 'панель'), ('page', 'урок')):
            # Смуга темніша за тло; без неї вся ділянка одного тону.
            seen = page.evaluate(CONTRAST, base64.b64encode(page.screenshot(clip=spots[bar])).decode()) > 40
            if seen != (name == over):
                problems.append(f'курсор: {over}, смуга: {name}, видно: {seen}')
    return {'checks': 4, 'problems': problems}


def one_row(page):
    """Дії кожної вправи в одному ряду."""
    rows = page.evaluate("[...document.querySelectorAll('.actions')].map((a) => new Set([...a.querySelectorAll('.btn')].filter((b) => b.offsetWidth).map((b) => b.offsetTop)).size)")
    return {'checks': len(rows), 'problems': [f'вправа {i + 1}: рядів кнопок {n}' for i, n in enumerate(rows) if n != 1]}


def check_chat(rep, browser, base, widths, lesson, task, errors):
    routes = ((f'/lesson/{lesson["id"]}', 'урок'), ('/', 'огляд'), (f'/task/{task["id"]}', 'задача'), ('/sandbox', 'пісочниця'))
    for w in widths:
        ctx = browser.new_context(viewport={'width': w, 'height': 900}, reduced_motion='reduce', color_scheme='light', locale='uk-UA')
        fake_assistant(ctx, [])
        try:
            page = open_page(ctx, base, routes[0][0], errors)
            for y in (900, 2600):
                rep.add(f'{w} асистент: рядок на місці, {y}', reading_stays(page, y))
            mouse_click(page, '#chat-btn')
            for route, name in routes:
                page.evaluate('(r) => { location.hash = r; }', f'#{route}')
                page.wait_for_timeout(100)
                rep.add(f'{w} асистент, {name}: панель', assistant_panel(page, w))
                rep.add(f'{w} асистент, {name}: шапка по центру ряду', probe(page, 'row', '.topbar', ':scope > *', ['center']))
                if w >= WIDE:
                    rep.add(f'{w} асистент, {name}: кнопки в один ряд', one_row(page))
                    if name != 'огляд':
                        rep.add(f'{w} асистент, {name}: заголовок', heads(page, w, [route]))
                shot_view(page, f'{w}-chat-{route.strip("/").split("/")[0] or "home"}')
            page.close()
        finally:
            ctx.close()


def check_talk(rep, browser, base, w, lesson, task, errors):
    """Розмова: про що питання, що надсилається; нова вправа, крок чи приклад починають порожню, стара чекає на своєму місці."""
    sent, held = [], []
    ctx = browser.new_context(viewport={'width': w, 'height': 900}, reduced_motion='reduce', color_scheme='light', locale='uk-UA')
    fake_assistant(ctx, sent)
    route = f'/lesson/{lesson["id"]}'
    try:
        page = open_page(ctx, base, route, errors)
        field, title, log = page.locator('.chat-input'), page.locator('#assistant .panel-title'), page.locator('.chat-log')
        focused = lambda: page.evaluate("document.activeElement.className || document.activeElement.id")

        def go(r):
            page.evaluate('(r) => { location.hash = r; }', f'#{r}')
            page.wait_for_timeout(100)

        def ask(text):
            n = page.locator('.chat-answer').count()
            field.fill(text)
            field.press('Enter')
            page.wait_for_function('(n) => document.querySelectorAll(".chat-answer .code-static").length > n', arg=n)
            return sent[-1]['messages'][-1]['content']

        keys = [('закрито на старті', page.locator('.chat').is_visible(), False)]
        page.locator('.card.exercise .cm-content').first.click()
        page.keyboard.press('Control+i')
        keys += [('Ctrl+I з редактора відкриває', title.inner_text(), 'Про вправу 1'), ('фокус у полі', focused(), 'chat-input')]
        page.keyboard.press('Escape')
        page.wait_for_timeout(60)
        keys += [('Esc закриває', page.locator('.chat').is_visible(), False), ('фокус повертається в редактор', 'cm-content' in focused(), True)]
        page.keyboard.press('Control+i')
        page.keyboard.press('Control+i')
        page.wait_for_timeout(60)
        keys.append(('Ctrl+I удруге: у код, панель на місці', ('cm-content' in focused(), page.locator('.chat').is_visible()), (True, True)))
        page.keyboard.press('Control+i')
        page.wait_for_timeout(60)
        keys.append(('Ctrl+I утретє: знову питання', focused(), 'chat-input'))
        page.keyboard.press('Escape')
        page.wait_for_timeout(60)
        rep.expect(f'{w} асистент: клавіші', keys)

        page.evaluate('window.scrollTo(0, 0)')
        mouse_click(page, '#chat-btn')
        seen = page.evaluate("document.querySelector('.theory > *').innerText.trim().slice(0, 60)")
        unseen = page.evaluate("document.querySelector('.theory > :last-child').innerText.trim().slice(0, 60)")
        first = [('на початку уроку', title.inner_text(), 'Про теорію'), ('теорія без «До коду»', page.locator('#assistant .panel-head').get_by_role('button', name='До коду').is_visible(), False)]
        page.locator('.chat-prompts .btn').first.click()
        page.locator('.chat-answer .code-static').wait_for()
        asked = sent[-1]['messages'][-1]['content']
        first += [
            ('видимий текст у питанні', seen in asked, True),
            ('невидимого тексту немає', unseen in asked, False),
            ('пунктів списку', page.locator('.chat-answer li').count(), 2),
            ('код у відповіді', page.locator('.chat-answer .code-static').inner_text().strip(), 'print("  Київ ".strip())'),
            ('готові питання зникли', page.locator('.chat-prompts').is_visible(), False),
        ]
        rep.expect(f'{w} асистент: питання про теорію', first)
        rep.add(f'{w} асистент: панель з відповіддю', assistant_panel(page, w))

        named = []
        for i in range(lesson['exercises']):
            page.locator('.ex-link').nth(i).click()
            page.wait_for_timeout(120)
            named.append((f'перехід до вправи {i + 1}', title.inner_text(), f'Про вправу {i + 1}'))
            named.append((f'вправа {i + 1}: чат порожній', (log.locator('.chat-question').count(), page.locator('.chat-prompts').is_visible()), (0, True)))
        rep.expect(f'{w} асистент: місце за прокруткою', named)

        card = page.locator('.card.exercise').nth(1)
        set_code(page, card, 'x = 42')
        one, two = ask('чому?'), ask('а далі?')
        rep.expect(
            f'{w} асистент: питання про вправу',
            [
                ('умова вправи', "Вправа 2, її зараз розв'язує учень" in one, True),
                ('код учня', 'x = 42' in one, True),
                ('удруге без повтору', 'x = 42' in two or 'Еталонний' in two, False),
                ('лише питання цієї вправи', log.locator('.chat-question').all_inner_texts(), ['чому?', 'а далі?']),
                ('розмова про теорію не надсилається', len(sent[-1]['messages']), 3),
                ('останнє питання зверху', page.evaluate("Math.abs([...document.querySelectorAll('.chat-question')].at(-1).getBoundingClientRect().top - document.querySelector('.chat-log').getBoundingClientRect().top - 14) <= 2"), True),
            ],
        )
        rep.add(f'{w} асистент: панель з розмовою', assistant_panel(page, w))
        rep.add(f'{w} асистент: видно одну смугу прокрутки', scroll_bars(page))
        shot_view(page, f'{w}-chat-talk')

        ctx.unroute('**/api/assistant')
        fake_assistant(ctx, sent, held=held)
        field.fill('довге питання')
        field.press('Enter')
        page.wait_for_timeout(100)
        go(f'/task/{task["id"]}')
        other = [('на задачі своя розмова', log.locator('.chat-question').count(), 0), ('місце', title.inner_text(), 'Про крок 1')]
        page.locator('.stepper .step-chip').nth(1).click()
        page.wait_for_timeout(120)
        other.append(('інший крок', title.inner_text(), 'Про крок 2'))
        held.pop()()
        page.wait_for_timeout(150)
        go('/')
        other.append(('на огляді', title.inner_text(), 'Про курс'))
        go(route)
        other += [('розмова про теорію на місці', log.locator('.chat-question').count(), 1)]
        page.locator('.ex-link').nth(1).click()
        page.wait_for_timeout(120)
        other += [('розмова вправи 2 на місці', log.locator('.chat-question').count(), 3), ('відповідь прийшла без нас', log.locator('.chat-answer .code-static').count(), 3)]
        rep.expect(f'{w} асистент: перехід між сторінками', other)

        ctx.unroute('**/api/assistant')
        fake_assistant(ctx, sent, error='Ключа немає. Виконай `npm run key`.')
        field.fill('що таке зріз?')
        field.press('Enter')
        page.locator('.chat-note code').wait_for()
        rep.expect(f'{w} асистент: помилка', [('питання лишається в полі', field.input_value(), 'що таке зріз?')])
        rep.add(f'{w} асистент: панель з помилкою', assistant_panel(page, w))
        page.locator('.ex-link').nth(2).click()
        page.wait_for_timeout(120)
        rep.expect(f'{w} асистент: чужої помилки немає', [('примітка', page.locator('.chat-note').is_visible(), False)])
        page.locator('.ex-link').nth(1).click()
        page.wait_for_timeout(120)
        page.get_by_role('button', name='Нова розмова').click()
        rep.expect(f'{w} асистент: нова розмова', [('питань', log.locator('.chat-question').count(), 0), ('готові питання знову є', page.locator('.chat-prompts').is_visible(), True)])
        page.close()
    finally:
        ctx.close()


PASTE = """async ([sel, width, height, text]) => {
  const canvas = new OffscreenCanvas(width, height), draw = canvas.getContext('2d');
  draw.fillStyle = '#fff';
  draw.fillRect(0, 0, width, height);
  draw.fillStyle = '#1a4';
  draw.fillRect(0, 0, width / 2, height / 2);
  const data = new DataTransfer();
  data.items.add(new File([await canvas.convertToBlob()], 'image.png', { type: 'image/png' }));
  if (text) data.setData('text/plain', text);
  document.querySelector(sel).dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }));
}"""


def paste_image(page, sel='.chat-input', width=3000, height=1500, text=''):
    """Подія вставки зі своїм вмістом: системного буфера обміну перевірка не чіпає."""
    page.evaluate(PASTE, [sel, width, height, text])
    page.wait_for_timeout(350)


def pasted_panel(page, w):
    mouse_click(page, '#chat-btn')
    for _ in range(3):
        paste_image(page, width=300, height=200)
    return assistant_panel(page, w)


def check_images(rep, browser, base, w, lesson, errors):
    """Знімок екрана в питанні: вставити, прибрати, надіслати, повернути в поле без відповіді."""
    sent = []
    ctx = browser.new_context(viewport={'width': w, 'height': 900}, reduced_motion='reduce', color_scheme='light', locale='uk-UA')
    fake_assistant(ctx, sent)
    try:
        page = open_page(ctx, base, f'/lesson/{lesson["id"]}', errors)
        shots, field, note = page.locator('.chat-shot'), page.locator('.chat-input'), page.locator('.chat-note')
        paste_image(page, 'body')
        mouse_click(page, '#chat-btn')
        seen = [('панель закрита: вставка не для асистента', shots.count(), 0)]
        paste_image(page, '.card.exercise .cm-content')
        seen.append(('у редакторі коду: теж ні', shots.count(), 0))
        paste_image(page, text='Київ\t120')
        seen.append(('клітинки Excel вставляються текстом', shots.count(), 0))
        page.evaluate('document.activeElement.blur()')
        paste_image(page, 'body')
        seen += [('знімок над полем', shots.count(), 1), ('фокус у полі', page.evaluate('document.activeElement.className'), 'chat-input')]
        rep.expect(f'{w} зображення: куди вставляється', seen)
        for _ in range(5):
            paste_image(page, width=200, height=700)
        rep.expect(f'{w} зображення: не більше пʼяти', [('знімків', shots.count(), 5), ('примітка', 'можна додати 5' in note.inner_text(), True)])
        rep.add(f'{w} зображення: панель зі знімками', assistant_panel(page, w))
        shot_view(page, f'{w}-chat-images')
        for _ in range(3):
            shots.last.get_by_role('button').click()
        rep.expect(f'{w} зображення: зайві прибрано', [('знімків', shots.count(), 2), ('примітка', note.is_visible(), False)])
        field.fill('що тут?')
        field.press('Enter')
        page.locator('.chat-answer .code-static').wait_for()
        content = sent[-1]['messages'][-1]['content']
        size = page.evaluate("""async ({ media_type, data }) => {
          const img = await createImageBitmap(await (await fetch(`data:${media_type};base64,${data}`)).blob());
          return [img.width, img.height];
        }""", content[1]['source'])
        rep.expect(f'{w} зображення: у запиті', [
            ('блоки', [b['type'] for b in content], ['text', 'image', 'text', 'image', 'text']),
            ('підписи', [content[0]['text'], content[2]['text']], ['Зображення 1:', 'Зображення 2:']),
            ('питання наприкінці', content[-1]['text'].endswith('Питання: що тут?'), True),
            ('великий знімок зменшено', size, [2000, 1000]),
            ('над полем порожньо', page.locator('.chat-shots').is_visible(), False),
            ('знімки в розмові', page.locator('.chat-question img').count(), 2),
            ('видно намальованими', page.evaluate("[...document.querySelectorAll('.chat-question img')].every((i) => i.naturalWidth > 0 && i.offsetHeight > 0 && i.offsetHeight <= 181)"), True),
            ('питання зверху', page.evaluate("Math.abs(document.querySelector('.chat-question').getBoundingClientRect().top - document.querySelector('.chat-log').getBoundingClientRect().top - 14) <= 2"), True),
        ])
        rep.add(f'{w} зображення: панель з розмовою', assistant_panel(page, w))
        shot_view(page, f'{w}-chat-images-sent')

        ctx.unroute('**/api/assistant')
        fake_assistant(ctx, sent, error='Немає звʼязку.')
        paste_image(page, width=300, height=200)
        field.press('Enter')
        note.wait_for()
        page.wait_for_timeout(100)
        rep.expect(f'{w} зображення: без тексту і без відповіді', [
            ('питання є і без тексту', sent[-1]['messages'][-1]['content'][-1]['text'].endswith('Питання: дивись зображення'), True),
            ('знімок повернувся в поле', (shots.count(), field.input_value()), (1, '')),
            ('у розмові лише попереднє', page.locator('.chat-question').count(), 1),
        ])
        page.close()
    finally:
        ctx.close()


def check_sandbox_talk(rep, browser, base, w, lesson, errors):
    """Пісочниця: інший приклад відкривається з порожнім чатом, той самий зі своєю розмовою."""
    ctx = browser.new_context(viewport={'width': w, 'height': 900}, reduced_motion='reduce', color_scheme='light', locale='uk-UA')
    fake_assistant(ctx, [])
    try:
        page = open_page(ctx, base, f'/lesson/{lesson["id"]}', errors)
        page.set_default_timeout(5000)
        questions = page.locator('.chat-log .chat-question')

        def example(i):
            page.evaluate('(r) => { location.hash = r; }', f'#/lesson/{lesson["id"]}')
            page.locator('.example').nth(i).get_by_role('button', name='У пісочницю').click()
            page.wait_for_timeout(120)
            if page.locator('dialog[open]').count():
                page.click('#dialog-ok')
            page.locator('.page.sandbox').wait_for()
            page.wait_for_timeout(120)

        example(0)
        page.locator('.page.sandbox .ask-btn').click()
        page.wait_for_timeout(120)
        seen = [('«Запитати» відкриває', page.locator('#assistant .panel-title').inner_text(), 'Про код у пісочниці')]
        page.locator('.chat-input').fill('поясни')
        page.locator('.chat-input').press('Enter')
        page.locator('.chat-answer .code-static').wait_for()
        page.locator('.cm-content').click()
        page.keyboard.type('# моя правка')
        seen.append(('правка коду чат не чіпає', questions.count(), 1))
        example(1)
        seen.append(('інший приклад: порожньо', questions.count(), 0))
        example(0)
        seen.append(('той самий приклад: своя розмова', questions.count(), 1))
        page.get_by_role('button', name='Початковий код').click()
        page.wait_for_timeout(120)
        if page.locator('dialog[open]').count():
            page.click('#dialog-ok')
        page.wait_for_timeout(120)
        seen.append(('початковий код: порожньо', questions.count(), 0))
        rep.expect(f'{w} асистент: приклади в пісочниці', seen)

        # Довгий результат або розбір по кроках відсуває код за край екрана.
        example(1)
        page.evaluate("document.querySelector('.page.sandbox .result').style.minHeight = '2400px'")
        to_code = page.locator('#assistant .panel-head').get_by_role('button', name='До коду')
        ways = []
        for width, stays in ((w, True), (1100, False)):
            page.set_viewport_size({'width': width, 'height': 900})
            for way, back in (('кнопка', lambda: to_code.click()), ('Ctrl+I', lambda: page.keyboard.press('Control+i'))):
                page.locator('.cm-content').click(position={'x': 30, 'y': 12})
                page.evaluate('window.scrollTo(0, 1600)')
                page.keyboard.press('Control+i')
                page.wait_for_timeout(80)
                ways.append((f'{width} {way}: до питання', page.evaluate('document.activeElement.className'), 'chat-input'))
                back()
                page.wait_for_timeout(120)
                ways.append((f'{width} {way}: код на екрані, курсор у ньому, панель', page.evaluate("""() => {
                  const r = document.querySelector('.cm-editor').getBoundingClientRect();
                  const seen = r.top >= document.querySelector('.topbar').getBoundingClientRect().bottom && r.bottom <= innerHeight;
                  return [seen, document.activeElement.classList.contains('cm-content'), !document.querySelector('.chat').hidden];
                }"""), [True, True, stays]))
        rep.expect(f'{w} асистент: до коду і назад', ways)

        for width in (WIDE, w):
            page.set_viewport_size({'width': width, 'height': 900})
            page.wait_for_timeout(80)
            if not page.locator('.chat').is_visible():
                mouse_click(page, '#chat-btn')
            rep.add(f'{width} асистент, приклад у пісочниці: панель', assistant_panel(page, width))
            rep.add(f'{width} асистент, приклад у пісочниці: заголовок', heads(page, width, ['/sandbox']))
            rep.add(f'{width} асистент, приклад у пісочниці: ряд заголовка', probe(page, 'row', '.page-head', ':scope > *', ['center']))
        shot_view(page, f'{w}-chat-sandbox-from-lesson')
        page.locator('.page-head a').click()
        page.wait_for_timeout(150)
        gap = page.evaluate("Math.round(document.querySelectorAll('.example')[1].getBoundingClientRect().top - document.querySelector('.topbar').getBoundingClientRect().bottom)")
        rep.expect(f'{w} пісочниця: назад до свого прикладу', [('приклад під шапкою', 0 <= gap <= 40, True)])
        page.close()
    finally:
        ctx.close()


def check_reload(rep, browser, base, lesson, errors):
    """Сервер віддав нову збірку: програма перезавантажується сама, сторінка, код і місце ті самі."""
    ctx = browser.new_context(viewport={'width': 1440, 'height': 900}, reduced_motion='reduce', locale='uk-UA')
    try:
        page, _ = open_help_page(ctx, base, f'/lesson/{lesson["id"]}', errors)
        page.wait_for_timeout(300)
        typed(page, 'saved = 1')
        page.evaluate('window.__old = true')
        state = lambda: page.evaluate("[location.hash, Math.round(scrollY), document.querySelector('.card.exercise .cm-line').textContent]")
        before, html = state(), urllib.request.urlopen(base).read().decode('utf-8')
        old = lambda: page.evaluate('window.__old === true')
        page.wait_for_timeout(3500)
        same = old()
        page.route(base, lambda r: r.fulfill(body=html + '<!-- нова збірка -->', content_type='text/html'))
        page.keyboard.press('Shift')
        page.wait_for_timeout(1500)
        typing = old()
        page.wait_for_function('window.__old !== true', timeout=9000)
        page.wait_for_selector('.card.exercise .cm-line')
        page.wait_for_timeout(400)
        after = state()
        rep.expect('нова збірка: програма оновлюється сама', [
            ('збірка та сама: без перезавантаження', same, True),
            ('щойно друкували: чекає', typing, True),
            ('сторінка', after[0], before[0]),
            ('код учня', after[2], before[2]),
            ('місце на сторінці', abs(after[1] - before[1]) <= 2, True),
        ])
        page.close()
    finally:
        ctx.close()


def check_progress(rep, browser, base, lesson, errors):
    """Прогрес лягає у файл, з якого його читає Claude; щойно відкритий порожній браузер файла не чіпає."""
    file = ROOT / '.local' / f'progress-{base.rstrip("/").rsplit(":", 1)[1]}.json'
    file.unlink(missing_ok=True)
    ctx = browser.new_context(viewport={'width': 1440, 'height': 900}, reduced_motion='reduce', locale='uk-UA')
    try:
        page, _ = open_help_page(ctx, base, f'/lesson/{lesson["id"]}', errors)
        page.wait_for_timeout(700)
        empty = file.exists()
        typed(page, 'mine = 7')
        page.wait_for_timeout(700)
        saved = json.loads(file.read_text(encoding='utf-8')) if file.exists() else {}
        rep.expect('Прогрес для Claude', [
            ('порожній не записується', empty, False),
            ('код учня у файлі', list(saved.get('code', {}).values()), ['mine = 7']),
            ('відкрита сторінка', saved.get('last'), f'#/lesson/{lesson["id"]}'),
        ])
        page.close()
    finally:
        ctx.close()


def check_edges(rep, browser, base, lesson, errors):
    """Сторінку тягнуть пальцем за край: шапка і низ меню на місці, порожнечі не видно (пружна прокрутка Edge)."""
    ctx = browser.new_context(viewport={'width': 1440, 'height': 900}, has_touch=True, reduced_motion='reduce', locale='uk-UA')
    try:
        page = open_page(ctx, base, f'/lesson/{lesson["id"]}', errors)
        touch = ctx.new_cdp_session(page)
        send = lambda kind, *at: touch.send('Input.dispatchTouchEvent', {'type': kind, 'touchPoints': [{'x': x, 'y': y} for x, y in at]})
        # Логотип угорі й підпис прогресу внизу: зсув сторінки змінює обидва знімки.
        marks = lambda: [page.screenshot(clip={'x': 0, 'y': y, 'width': 280, 'height': 50}) for y in (0, 850)]
        moved = []
        for edge, top, way in (('верхній', 0, 1), ('нижній', 'document.documentElement.scrollHeight', -1)):
            page.evaluate(f'window.scrollTo(0, {top})')
            page.wait_for_timeout(100)
            before = marks()
            send('touchStart', (700, 450))
            for step in range(1, 16):
                send('touchMove', (700, 450 + way * step * 20))
                page.wait_for_timeout(16)
            page.wait_for_timeout(60)
            moved.append((f'{edge} край: інтерфейс на місці', marks() == before, True))
            send('touchEnd')
            page.wait_for_timeout(200)
        rep.expect('Прокрутка за край сторінки', moved)
        page.close()
    finally:
        ctx.close()


def check_online(rep, browser, lesson, errors):
    """Не на цьому компʼютері (GitHub Pages) сервера з ключем немає: ні кнопок, ні панелі асистента. Перелік функцій є."""
    ctx = browser.new_context(viewport={'width': 1440, 'height': 900}, reduced_motion='reduce', locale='uk-UA')
    host = 'https://trainer.example/'
    ctx.route(f'{host}**', lambda r: r.fulfill(path=str(ROOT / 'dist' / (r.request.url.split('#')[0].split('?')[0][len(host):] or 'index.html'))))
    try:
        page = open_page(ctx, host, f'/lesson/{lesson["id"]}', errors)
        page.keyboard.press('Control+i')
        rep.expect('Сайт без асистента', [(sel, page.locator(sel).count() and page.locator(sel).first.is_visible(), want) for sel, want in (('#chat-btn', False), ('.chat', False), ('.ask-btn', 0), ('#functions-btn', True))])
        page.click('#functions-btn')
        page.wait_for_selector('.fn-row')
        rep.expect('Сайт без асистента: перелік функцій', [('панель відкрита', page.locator('#functions').is_visible(), True)])
        page.close()
    finally:
        ctx.close()


FUNCTIONS = """() => {
  const R = (el) => el.getBoundingClientRect(), out = [];
  const title = document.querySelector('#functions .panel-title'), left = R(title).left;
  const homes = [...document.querySelectorAll('.fn-home')], right = homes.length ? R(homes[0]).right : 0;
  const near = (what, a, b) => { if (Math.abs(a - b) > 1) out.push(`${what}: ${a} і ${b}`); };
  document.querySelectorAll('.fn-group').forEach((g) => near(`назва «${g.textContent}» і заголовок`, R(g).left, left));
  document.querySelectorAll('.fn-row').forEach((row) => {
    const name = row.querySelector('.fn-name'), example = row.querySelector('.fn-example');
    near(`${name.textContent} і заголовок`, R(name).left, left);
    if (example) near(`приклад ${name.textContent}`, R(example).left, left);
    if (row.scrollWidth > row.clientWidth + 1) out.push(`${name.textContent}: ширше за рядок`);
  });
  homes.forEach((a) => { near(`номер ${a.textContent}: правий край`, R(a).right, right); near(`номер ${a.textContent}: ширина`, R(a).width, R(homes[0]).width); });
  const close = R(document.querySelector('#functions .panel-head .btn .ico'));
  if (homes.length && right > close.right + 8) out.push(`номери за краєм шапки панелі: ${right} і ${close.right}`);
  return out;
}"""


def functions_panel(page, w):
    """Панель на своєму місці, назви й приклади від лінії заголовка, номери уроків в одній колонці."""
    page.wait_for_selector('.fn-row')
    rows = page.locator('.fn-row').count()
    return merged(
        {'checks': 6, 'problems': page.evaluate(PANEL, w >= WIDE)},
        {'checks': 3 * rows, 'problems': page.evaluate(FUNCTIONS)},
        probe(page, 'row', '#functions .panel-head', ':scope > *', ['center']),
        probe(page, 'overflow'),
        probe(page, 'needless'),
    )


def node_functions(ids):
    """Перелік із контенту окремо від збірки: заголовок і назви рядків."""
    js = (
        "import { buildFunctions } from './scripts/lib/functions.mjs';"
        "const lists = await buildFunctions();"
        f"console.log(JSON.stringify(Object.fromEntries({json.dumps(ids)}.map((id) => [id, [...lists[id].fresh, ...lists[id].known].map((r) => r.code)]))));"
    )
    return json.loads(subprocess.run(['node', '--input-type=module', '-e', js], cwd=ROOT, capture_output=True, text=True, encoding='utf-8', check=True).stdout)


def check_functions(rep, browser, base, widths, lesson, task, errors):
    routes = ((f'/lesson/{lesson["id"]}', 'урок'), (f'/task/{task["id"]}', 'задача'))
    for w in widths:
        ctx = browser.new_context(viewport={'width': w, 'height': 900}, reduced_motion='reduce', color_scheme='light', locale='uk-UA')
        fake_assistant(ctx, [])
        try:
            page = open_page(ctx, base, routes[0][0], errors)
            for y in (900, 2600):
                rep.add(f'{w} функції: рядок на місці, {y}', reading_stays(page, y, '#functions-btn'))
            for route, name in routes:
                page.evaluate('(r) => { location.hash = r; }', f'#{route}')
                page.wait_for_timeout(120)
                if not page.locator('#functions').is_visible():
                    mouse_click(page, '#functions-btn')
                rep.add(f'{w} функції, {name}: панель', functions_panel(page, w))
                rep.add(f'{w} функції, {name}: шапка по центру ряду', probe(page, 'row', '.topbar', ':scope > *', ['center']))
                if w >= WIDE:
                    rep.add(f'{w} функції, {name}: кнопки в один ряд', one_row(page))
                    rep.add(f'{w} функції, {name}: заголовок', heads(page, w, [route]))
                    if name == 'задача':
                        rep.add(f'{w} функції, {name}: смуги', scroll_bars(page, '.fn-list'))
                shot_view(page, f'{w}-functions-{route.strip("/").split("/")[0]}')
            page.close()
        finally:
            ctx.close()


def check_pick(rep, browser, base, w, task, errors):
    """Вибрати функцію: з клавіатури й мишею, у редактор, де писали, чи в той, що видно; одна панель за раз."""
    lists = node_functions([TEXT_LESSON, task['id']])
    ctx = browser.new_context(viewport={'width': w, 'height': 900}, reduced_motion='reduce', color_scheme='light', locale='uk-UA')
    fake_assistant(ctx, [])
    try:
        page, _ = open_help_page(ctx, base, f'/lesson/{TEXT_LESSON}', errors)
        code = lambda sel='[data-probe=card]': page.evaluate("(s) => [...document.querySelector(s).querySelectorAll('.cm-line')].map((l) => l.textContent).join('|')", sel)
        open_now = lambda: [page.locator(s).is_visible() for s in ('#functions', '#assistant')]
        names = lambda: page.evaluate("[...document.querySelectorAll('.fn-name')].map((e) => e.textContent)")
        row = lambda text: page.locator('button.fn-row', has=page.locator('.fn-name', has_text=re.compile(f'^{re.escape(text)}$')))
        focus = lambda: page.evaluate("document.activeElement.closest('.cm-editor') ? 'редактор' : document.activeElement.querySelector?.('.fn-name')?.textContent ?? document.activeElement.id")

        typed(page, 'x = 1\nx.')
        page.keyboard.press('Escape')
        page.keyboard.press('Control+k')
        page.wait_for_selector('.fn-row')
        page.wait_for_timeout(120)
        seen = [('Ctrl+K відкриває', open_now(), [True, False]), ('рядки ті самі, що в контенті', names(), lists[TEXT_LESSON])]
        first = page.evaluate("[...document.querySelectorAll('button.fn-row .fn-name')].slice(0, 2).map((e) => e.textContent)")
        seen.append(('фокус на першій функції', focus(), first[0]))
        page.keyboard.press('ArrowDown')
        seen.append(('стрілка вниз', focus(), first[1]))
        page.keyboard.press('Escape')
        page.wait_for_timeout(80)
        seen += [('Esc закриває', open_now(), [False, False]), ('Esc повертає в редактор', focus(), 'редактор')]
        rep.expect(f'{w} функції: клавіатура', seen)

        page.keyboard.press('Control+k')
        page.wait_for_timeout(120)
        method = next(n for n in names() if re.fullmatch(r'\.\w+', n) and row(n).count())
        row(method).click()
        page.wait_for_timeout(80)
        seen = [('метод після крапки', code(), f'x = 1|x{method}'), ('курсор у редакторі', focus(), 'редактор'), ('панель лишилась', open_now(), [True, False])]
        typed(page, 'x = 1\n')
        row('print').click()
        page.wait_for_timeout(80)
        seen.append(('функція в порожньому рядку', code(), 'x = 1|print'))
        page.keyboard.type('(x')
        seen.append(('далі пише учень', code(), 'x = 1|print(x)'))
        rep.expect(f'{w} функції: клік вписує імʼя', seen)

        # Інша вправа на екрані, у ній ще не писали: імʼя стає в кінець її коду.
        page.evaluate("""() => { const card = [...document.querySelectorAll('.card.exercise')].at(-1); card.dataset.last = '1'; card.scrollIntoView({ block: 'center' }); }""")
        page.wait_for_timeout(120)
        before = code('[data-last]')
        row('print').click()
        page.wait_for_timeout(80)
        glue = ' ' if re.search(r'\w$', before) else ''
        rep.expect(f'{w} функції: вправа, яку видно', [('імʼя в кінці коду', code('[data-last]'), f'{before}{glue}print')])

        mouse_click(page, '#chat-btn')
        seen = [('асистент замінює перелік', open_now(), [False, True])]
        mouse_click(page, '#functions-btn')
        seen += [('перелік замінює асистента', open_now(), [True, False]), ('кнопки', page.evaluate("['#functions-btn', '#chat-btn'].map((s) => document.querySelector(s).getAttribute('aria-expanded'))"), ['true', 'false'])]
        page.evaluate("document.querySelector('.fn-list').scrollTop = 300")
        page.evaluate('(r) => { location.hash = r; }', f'#/task/{task["id"]}')
        page.wait_for_timeout(200)
        seen += [('задача: свій перелік', names(), lists[task['id']]), ('заголовок задачі', page.locator('#functions .panel-title').inner_text(), 'Функції задачі'), ('новий перелік згори', page.evaluate("document.querySelector('.fn-list').scrollTop"), 0)]
        home = page.locator('.fn-home').first
        number = home.inner_text()
        home.click()
        page.wait_for_timeout(200)
        seen.append(('номер веде в урок', page.locator('.topbar .page-num').inner_text(), number))
        page.evaluate("location.hash = '#/'")
        page.wait_for_timeout(150)
        seen += [('огляд: панелі немає', open_now(), [False, False]), ('огляд: кнопки немає', page.locator('#functions-btn').is_visible(), False)]
        page.keyboard.press('Control+k')
        page.wait_for_timeout(80)
        seen.append(('огляд: Ctrl+K нічого не відкриває', open_now(), [False, False]))
        rep.expect(f'{w} функції: одна панель, своя для кожної сторінки', seen)
        page.close()
    finally:
        ctx.close()

    ctx = browser.new_context(viewport={'width': 390, 'height': 844}, reduced_motion='reduce', locale='uk-UA', has_touch=True)
    try:
        page, _ = open_help_page(ctx, base, f'/lesson/{TEXT_LESSON}', errors)
        page.locator('[data-probe=card] .cm-content').scroll_into_view_if_needed()
        typed(page, 'x = 1\npr')
        page.keyboard.press('Escape')
        page.click('#functions-btn')
        page.wait_for_selector('.fn-row')
        page.locator('button.fn-row', has=page.locator('.fn-name', has_text=re.compile('^print$'))).tap()
        page.wait_for_timeout(120)
        rep.expect('390 функції: вибір закриває панель', [
            ('панель', page.locator('#functions').is_visible(), False),
            ('код', page.evaluate("[...document.querySelectorAll('[data-probe=card] .cm-line')].map((l) => l.textContent).join('|')"), 'x = 1|print'),
        ])
        page.close()
    finally:
        ctx.close()


def open_help_page(ctx, base, route, errors):
    """Урок, де перша картка з рядком-підказкою позначена data-probe=card; повертає (page, текст підказки)."""
    page = open_page(ctx, base, route, errors)
    hint = page.evaluate(
        """() => {
          const line = [...document.querySelectorAll('.card.exercise .cm-line')].find((l) => l.textContent.trim().startsWith('#'));
          line.closest('.card.exercise').dataset.probe = 'card';
          return line.textContent.trim();
        }"""
    )
    return page, hint


def check_help(rep, browser, base, w, lesson, errors, height=900):
    ctx = browser.new_context(viewport={'width': w, 'height': height}, reduced_motion='reduce', color_scheme='light', locale='uk-UA')
    try:
        page, hint = open_help_page(ctx, base, f'/lesson/{lesson["id"]}', errors)
        rep.add(f'{w} підказка стартового коду', starter_hint(page, hint))
        for code, fn, active in (
            ('print(', 'print', 'args'),
            ('nums = [3, 1]\nsorted(nums, reverse=', 'sorted', 'reverse'),
            ('import pandas as pd\ndf = pd.DataFrame({"a": [1]})\ndf.rank(method=', 'rank', 'method'),
            ('import pandas as pd\ndf = pd.DataFrame({"a": [1]})\ndf.pivot_table(values="a", index=', 'pivot_table', 'index'),
            ('a = 1\nb = 2\nc = 3\nd = 4\ne = 5\nprint(a, b,', 'print', 'args'),
        ):
            rep.add(f'{w} підказка аргументів: {fn}, {active}', signature_line(page, code, fn, active))
        shot_view(page, f'{w}-help-signature')
        dock = page.locator('[data-probe=card] .sig-dock')
        set_code(page, page.locator('[data-probe=card]'), 'x = round(2.5, 1)')
        gone = [('за дужками немає', dock.is_visible(), False)]
        page.keyboard.press('ArrowLeft')
        gone.append(('курсор у дужках: є', dock.is_visible(), True))
        page.keyboard.press('Home')
        gone.append(('курсор перед викликом: немає', dock.is_visible(), False))
        page.locator('[data-probe=card] .cm-line span', has_text='round').first.hover()
        page.wait_for_timeout(400)
        gone.append(('вказівник на функції: у тому ж рядку', dock.locator('.sig-name').inner_text(), 'round'))
        gone.append(('вказівник на функції: над кодом нічого', page.locator('.sig-popup, .cm-tooltip').count(), 0))
        page.mouse.move(2, 2)
        page.wait_for_timeout(80)
        gone.append(('вказівник пішов: немає', dock.is_visible(), False))
        page.keyboard.press('End')
        page.keyboard.press('ArrowLeft')
        page.evaluate('document.activeElement.blur()')
        page.wait_for_timeout(80)
        gone.append(('редактор без фокуса: немає', dock.is_visible(), False))
        rep.expect(f'{w} підказка аргументів: коли видно', gone)
        check_suggest(rep, page, w)

        call = page.locator('.example .code-static span[data-at]', has_text=re.compile(r'^(print|type|len)$')).first
        call.hover()
        page.wait_for_selector('.sig-popup')
        rep.expect(f'{w} підказка на прикладі', [('функція', page.locator('.sig-popup .sig-name').first.inner_text(), call.inner_text())])
        shot_view(page, f'{w}-help-hover')
        page.mouse.move(2, 2)
        rep.expect(f'{w} підказка на прикладі зникає', [('кількість', page.locator('.sig-popup').count(), 0)])
        page.close()
    finally:
        ctx.close()


def check_simple(rep, ctx, base, w, route, name, errors):
    page = open_page(ctx, base, route, errors)
    common_layout(rep, page, w, name)
    rep.add(f'{w} {name}: вміст картки', probe(page, 'edges', '.card.exercise', 'both'))
    rep.add(f'{w} {name}: кнопки дій', probe(page, 'row', '.actions', '.btn', ['top', 'height']))
    shot(page, f'{w}-{route.strip("/").replace("/", "-") or "home"}')
    page.close()


def check_mobile(rep, browser, base, data, lesson, task, errors):
    w = 390
    ctx = browser.new_context(viewport={'width': w, 'height': 844}, reduced_motion='reduce', color_scheme='light', locale='uk-UA', has_touch=True)
    try:
        for route, name in (('/', 'огляд'), (f'/lesson/{lesson["id"]}', f'урок {lesson["id"]}'), (f'/task/{task["id"]}', f'задача {task["id"]}'), ('/sandbox', 'пісочниця')):
            page = open_page(ctx, base, route, errors)
            rep.add(f'{w} {name}: прокрутка і межі колонки', probe(page, 'overflow'))
            rep.add(f'{w} {name}: зайва прокрутка', probe(page, 'needless'))
            rep.add(f'{w} {name}: рядок прикладу', probe(page, 'row', '.example-bar', '.btn', ['top', 'height']))
            tall = page.evaluate("Math.max(0, ...[...document.querySelectorAll('.example-bar')].map((b) => b.offsetHeight))")
            rep.expect(f'{w} {name}: кнопки прикладу в один ряд', [('висота ряду до 36px', tall <= 36, True)])
            rep.add(f'{w} {name}: блоки сторінки в одній колонці', probe(page, 'edges', '.main > .page', 'both'))
            rep.add(f'{w} {name}: шапка по центру ряду', probe(page, 'row', '.topbar', ':scope > *', ['center']))
            r = page.evaluate("(() => { const r = document.querySelector('.main > .page').getBoundingClientRect(); return [r.left, innerWidth - r.right]; })()")
            rep.expect(f'{w} {name}: поля по боках', [('ліве поле не менше 16px', r[0] >= 16 - TOL, True), ('праве поле не менше 16px', r[1] >= 16 - TOL, True)])
            if name == 'огляд':
                rep.add(f'{w} огляд: плитки прогресу', probe(page, 'row', '.stats', '.stat', ['top', 'height', 'width']))
                state = lambda: page.evaluate(
                    "(() => { const s = document.getElementById('sidebar').getBoundingClientRect();"
                    " return { open: document.getElementById('app').classList.contains('nav-open'), inert: document.getElementById('sidebar').inert,"
                    " visible: s.right > 1 && s.left > -1 }; })()"
                )
                closed = state()
                page.click('#menu-btn')
                page.wait_for_timeout(150)
                opened = state()
                page.keyboard.press('Escape')
                page.wait_for_timeout(150)
                again = state()
                rep.expect(
                    f'{w} шухляда змісту',
                    [
                        ('закрита на старті', closed, {'open': False, 'inert': True, 'visible': False}),
                        ('відкривається кнопкою', opened, {'open': True, 'inert': False, 'visible': True}),
                        ('закривається Escape', again, closed),
                    ],
                )
            if name.startswith('задача'):
                rep.add(f'{w} {name}: кроки в ряду', probe(page, 'row', '.stepper', '.step-chip', ['top', 'height', 'width']))
            rep.add(f'{w} {name}: кнопки дій', probe(page, 'row', '.actions', '.btn', ['top', 'height']))
            shot(page, f'{w}-{route.strip("/").replace("/", "-") or "home"}')
            page.close()
    finally:
        ctx.close()


def check_canaries(rep, browser, base, lesson, task, practice_lesson):
    """Навмисні дефекти: кожна перевірка мусить їх помітити, інакше нуль знахідок нічого не доводить."""
    w = 1440
    lesson_route, task_route = f'/lesson/{lesson["id"]}', f'/task/{task["id"]}'
    practice_route = f'/lesson/{practice_lesson["id"]}'
    canaries = [
        ('/', 'задачі другого рівня зсунуто', '.level-card:nth-child(2) .level-tasks { padding-left: 3px }', 'columns', ['.level-task', [['.level-task-num', 'left']]]),
        ('/', 'лічильник задач далеко від назв', '.page.home { --task-title-w: 9999px !important }', 'slack', ['.level-task', '.level-task-title', '.level-task-count', SLACK]),
        ('/', 'плитка нижча за сусідні', '.stat:nth-child(3) { align-self: start; padding-bottom: 6px }', 'row', ['.stats', '.stat', ['height']]),
        ('/', 'картка модуля поза колонкою', '.module-card:nth-child(5) { margin-left: 4px }', 'grid', ['.module-grid', '.module-card']),
        ('/', 'група панелі з іншою колонкою', '.side-group:nth-of-type(3) .side-summary { padding-left: 14px }', 'columns', ['.side-summary', [['.side-num', 'left']]]),
        ('/', 'лічильник групи іншої ширини', '.side-group:nth-of-type(2) .side-count { min-width: 9ch }', 'columns', ['.side-summary', [['.side-title', 'both']]]),
        ('/', 'вміст ширший за колонку', '.hero-actions { min-width: 2600px }', 'overflow', []),
        (lesson_route, 'вміст обрізано контейнером', '.card.exercise .actions { overflow: hidden; min-width: 0 } .card.exercise .actions .btn.primary { min-width: 1400px }', 'overflow', []),
        ('/', 'назва модуля ширша за картку', '.module-title { font-size: 16px }', 'spill', ['.main *']),
        ('/', 'логотип сплюснуто', '.brand-mark { height: 26px }', 'logo', []),
        ('/', 'кнопка теми не по центру шапки', '#theme-btn { margin-top: 8px }', 'row', ['.topbar', ':scope > *', ['center']]),
        (lesson_route, 'умова вправи зсунута', '.card.exercise .task-text { margin-left: 3px }', 'edges', ['.card.exercise', 'both']),
        (lesson_route, 'кнопка дій вища', '.card.exercise .actions .btn.primary { height: 46px }', 'row', ['.actions', '.btn', ['height']]),
        (lesson_route, 'інший проміжок між вправами', '.card.exercise:nth-child(2 of .card.exercise) { margin-bottom: 40px }', 'gaps', ['.main > .page', '.card.exercise']),
        (lesson_route, 'гортання ширше за колонку', '.pager { margin-right: -6px }', 'edges', ['.main > .page', 'both']),
        (lesson_route, "кнопка розв'язку ширшає", '.btn.is-on { padding-inline: 26px }', 'stable', []),
        ('/lesson/l8-3', 'малюнок: зайва прокрутка', '.visual .rows { position: relative } .visual .rows::after { content: ""; position: absolute; left: 0; width: 3000px; height: 1px }', 'needless', []),
        ('/lesson/l8-3', 'малюнок: клітинка вужча за текст', '.visual .rows .cell { width: 20px; min-width: 0; overflow: hidden }', 'visuals', []),
        (lesson_route, 'малюнок: ширший за блок', '.visual .v-parts { width: 1400px; max-width: none }', 'visuals', []),
        ('/lesson/l6-1', 'малюнок: таблиці на різній висоті', '.v-gap { display: none }', 'visuals', []),
        ('/lesson/l9-1', 'малюнок: номер поза картинкою', '.v-mark { margin-left: -300px }', 'visuals', []),
        ('/lesson/l1-2', 'малюнок: висота стрибає між вкладками', '.v-slice + .v-view .picks { grid-template-rows: none }', 'play', []),
        ('/lesson/l3-2', 'розбір: повзунок рухається між кроками', '.steps-count { min-width: 0 }', 'play', []),
        ('/lesson/l3-2', 'розбір: колонка значень гуляє', '.steps-var, .steps-value { grid-template-columns: max-content 1fr }', 'play', []),
        ('/lesson/l3-2', 'розбір: панель стискається', '.steps-body { min-height: 0 !important }', 'play', []),
        (practice_route, 'лічильник практикуму не в колонці', '.practice-card:nth-child(2) .practice-count { margin-right: 5px }', 'columns', ['.practice-card', [['.practice-count', 'right']]]),
        (task_route, 'крок у смузі нижче', '.stepper-item:first-child .step-chip { margin-top: 3px }', 'row', ['.stepper', '.step-chip', ['top']]),
        (task_route, 'абзац історії зсунуто', '.prose.story > :first-child { margin-left: 2px }', 'edges', ['.prose', 'left']),
    ]
    ctx = browser.new_context(viewport={'width': w, 'height': 900}, reduced_motion='reduce', color_scheme='light', locale='uk-UA')
    try:
        for route, name, css, fn, args in canaries:
            page = open_page(ctx, base, route, [])
            page.add_style_tag(content=css)
            page.wait_for_timeout(80)
            if fn == 'stable':
                page.evaluate("document.querySelector('.card.exercise').dataset.probe = 'card'")
                sol = page.locator('[data-probe=card]').get_by_role('button', name="Розв'язок")
                res = moved(page, '[data-probe=card] .actions .btn', '[data-probe=card]', sol.click)
            else:
                res = probe(page, fn, *args)
            fired = bool(res['problems'])
            rep.add(f'{w} канарка: {name}', {'checks': 1, 'problems': [] if fired else ['перевірка не помітила навмисного дефекту']})
            page.close()

        ctx.add_init_script('localStorage.clear()')  # код попередньої канарки не має лишатись у вправі
        fake_assistant(ctx, [])
        chat = lambda p: (mouse_click(p, '#chat-btn'), assistant_panel(p, w))[1]
        listed = lambda p: (p.evaluate("(id) => { location.hash = `#/lesson/${id}`; }", 'l1-format'), p.wait_for_timeout(150), mouse_click(p, '#functions-btn'), functions_panel(p, w))[-1]
        helpers = [
            ('функцію зсунуто', '.fn-rows > li:nth-child(3) .fn-row { margin-left: 0 }', listed),
            ('номер уроку не в колонці', '.fn-rows > li:nth-child(2) .fn-home { position: relative; right: 6px }', listed),
            ('приклад ширший за панель', '.fn-row { white-space: nowrap }', listed),
            ('чужий коментар не зникає', '', lambda p: (set_code(p, p.locator('[data-probe=card]'), 'a = 1\n# мій коментар'), starter_hint(p, '# мій коментар'))[1]),
            ('підказка закриває рядок', '.sig-dock { height: 125px }', lambda p: signature_line(p, 'print(', 'print', 'args')),
            ('підказка зсуває кнопки', '.sig-dock { position: static }', lambda p: signature_line(p, 'print(', 'print', 'args')),
            ('пояснення обрізано', '.sig-dock > .sig-note { max-width: 60px }', lambda p: signature_line(p, 'print(', 'print', 'args')),
            ('список далеко від рядка', '.suggest { margin-top: 30px }', lambda p: suggestion(p, 'price = 1\npri', ['price'])),
            ('пояснення варіантів не в колонці', '.suggest li:nth-child(2) .cm-completionDetail { margin-left: 22px !important }', lambda p: suggestion(p, 'price = 1\npri', ['price'])),
            ('види імен одного кольору', '.suggest li { --kind: red !important }', lambda p: suggestion(p, 'price = 1\npri', ['price'], ['variable', 'function'])),
            ('список закриває рядок аргументів', '.suggest { padding-top: 3px !important }', lambda p: suggestion(p, 'a = [1]\nb = 1\nc = 1\nd = 1\nsorted(a, re', ['reverse='])),
            ('виділено не той аргумент', '', lambda p: signature_line(p, 'print(1, sep=', 'print', 'args')),
            ('заголовок не на лінії тексту', '.topbar-slot { margin-left: 16px }', lambda p: heads(p, w, [lesson_route])),
            ('назву в шапці обрізано', '.topbar-slot .page-title { max-width: 60px }', lambda p: heads(p, w, [lesson_route])),
            ('заголовок налазить на стан Python', '.topbar-slot .ex-strip { min-width: 900px }', lambda p: heads(p, w, [lesson_route])),
            ('поле питання зсунуто', '.chat-form { margin-left: 4px }', chat),
            ('кнопка асистента нижча', '.chat-form .btn { height: 30px }', chat),
            ('вставлений знімок нижче за сусідні', '.chat-shot:nth-child(2) { margin-top: 4px }', lambda p: pasted_panel(p, w)),
            ('вставлені знімки зсунуто', '.chat-shots { margin-left: 4px }', lambda p: pasted_panel(p, w)),
            ('панель поверх тексту', '.panel-open .app { grid-template-columns: var(--sidebar-w) minmax(0, 1fr) 0 } .panel { margin-left: -340px }', chat),
            ('рядок стрибає з панеллю', 'body { --test: 1 }', lambda p: (p.evaluate('window.scrollBy = () => {}'), reading_stays(p, 900))[1]),
            ('дії вправи у два ряди', '.actions .btn { min-width: 200px }', one_row),
        ]
        for name, css, run in helpers:
            page, _ = open_help_page(ctx, base, lesson_route, [])
            if css:
                page.add_style_tag(content=css)
            res = run(page)
            rep.add(f'{w} канарка: {name}', {'checks': 1, 'problems': [] if res['problems'] else ['перевірка не помітила навмисного дефекту']})
            page.close()
    finally:
        ctx.close()


def set_code(page, card, code):
    card.locator('.cm-content').click()
    page.keyboard.press('Control+A')
    page.keyboard.press('Delete')
    page.keyboard.insert_text(code)


def no_answer(card, expected, mine):
    """Після невдалої перевірки видно лише вивід учня: ні правильного виводу, ні розв'язку."""
    shown = card.locator('.result').inner_text()
    lines = [line.strip() for line in (expected or '').splitlines() if line.strip() and line.strip() not in mine]
    return [
        ('правильний вивід у результаті', [line for line in lines if line in shown], []),
        ("розв'язок сховано", card.locator('.reveal.solution').is_visible(), False),
        ("кнопка «Розв'язок» відпущена", card.get_by_role('button', name="Розв'язок").get_attribute('aria-expanded'), 'false'),
        ('блоків виводу', card.locator('.result .out-block').count(), 1),
        ('неправильний рядок позначено', card.locator('.out-line.wrong').all_inner_texts(), [f'1{mine[0]}']),
    ]


def check_python(rep, browser, base, data, lesson, task, image_lesson, errors):
    w = 1440
    ctx = browser.new_context(viewport={'width': w, 'height': 900}, reduced_motion='reduce', color_scheme='light', locale='uk-UA')
    try:
        page = open_page(ctx, base, f'/lesson/{lesson["id"]}', errors)
        cards = page.locator('.card.exercise')
        c1 = cards.nth(0)
        c1.get_by_role('button', name="Розв'язок").click()
        c1.get_by_role('button', name='Вставити в редактор').click()
        t0 = time.time()
        c1.get_by_role('button', name='Перевірити').click()
        c1.locator('.verdict').wait_for(timeout=PY_TIMEOUT)
        first_run = time.time() - t0
        verdict = c1.locator('.verdict').get_attribute('class')
        rep.expect(
            f'{w} Python: еталон вправи 1 зараховано ({first_run:.0f} с з завантаженням)',
            [
                ('вердикт', verdict, 'verdict ok'),
                ('штамп картки', c1.locator('.card-state').text_content().strip(), 'Зараховано'),
                ('номери вправ у шапці', exercise_progress(page), (1, lesson['exercises'])),
            ],
        )
        if lesson['exercises'] > 1:
            c2 = cards.nth(1)
            mine = ['не те', 'і це не те']
            set_code(page, c2, '\n'.join(f'print("{line}")' for line in mine))
            c2.get_by_role('button', name="Розв'язок").click()
            c2.get_by_role('button', name='Перевірити').click()
            c2.locator('.verdict').wait_for(timeout=PY_TIMEOUT)
            rep.expect(
                f'{w} Python: хибна відповідь не зараховується',
                [
                    ('вердикт', c2.locator('.verdict').get_attribute('class'), 'verdict fail'),
                    ('номери вправ у шапці не змінились', exercise_progress(page), (1, lesson['exercises'])),
                ],
            )
            expected = lesson['expected'][1]
            rep.expect(f'{w} Python: невдала перевірка не показує відповіді', no_answer(c2, expected, mine))
            if expected:
                c2.locator('.result').evaluate('(el, text) => el.append(Object.assign(document.createElement("pre"), { textContent: text }))', expected)
                fired = no_answer(c2, expected, mine)[0][1] != []
                rep.expect(f'{w} канарка: правильний вивід на екрані', [('перевірка помітила дефект', fired, True)])
                c2.locator('.result > pre').evaluate('(el) => el.remove()')
            page.evaluate("document.querySelectorAll('.card.exercise')[1].dataset.probe = 'c2'")
            rep.add(f'{w} Python: результат у колонці картки', probe(page, 'edges', '[data-probe=c2] .result', 'both'))
            rep.add(f'{w} Python: вивід з номерами рядків без зайвої прокрутки', probe(page, 'needless', '[data-probe=c2] .result *'))
            shot(page, f'{w}-python-wrong')
            style = page.add_style_tag(content='.out-lines { margin: 0 } .out-line { width: auto; min-width: 0; margin: 0 -6px }')
            fired = bool(probe(page, 'needless', '[data-probe=c2] .result *')['problems'])
            rep.expect(f'{w} канарка: зайва прокрутка у виводі', [('перевірка помітила дефект', fired, True)])
            style.evaluate('(el) => el.remove()')
            page.set_viewport_size({'width': 390, 'height': 844})
            page.wait_for_timeout(150)
            rep.add('390 Python: вивід з номерами рядків без зайвої прокрутки', merged(probe(page, 'needless', '[data-probe=c2] .result *'), probe(page, 'overflow')))
            page.set_viewport_size({'width': w, 'height': 900})
        if lesson['exercises'] > 2:
            c3 = cards.nth(2)
            set_code(page, c3, 'print(1')
            c3.get_by_role('button', name='Запустити').click()
            c3.locator('.out-block.error').wait_for(timeout=PY_TIMEOUT)
            rep.expect(f'{w} Python: синтаксична помилка з поясненням', [('пояснення помилки', c3.locator('.explain').count() > 0, True)])
        ex = page.locator('.example').first
        ex.get_by_role('button', name='По кроках').click()
        ex.locator('.steps').wait_for(timeout=PY_TIMEOUT)
        page.wait_for_timeout(200)
        page.evaluate("document.querySelector('.example').dataset.probe = 'steps'")
        rep.add(f'{w} Python: розбір прикладу, усі кроки', probe(page, 'play', '[data-probe=steps]'))
        rep.add(f'{w} Python: розбір прикладу без зайвої прокрутки', merged(probe(page, 'needless'), probe(page, 'overflow')))
        page.set_viewport_size({'width': 390, 'height': 844})
        page.wait_for_timeout(200)
        rep.add('390 Python: розбір прикладу, усі кроки', merged(probe(page, 'play', '[data-probe=steps]'), probe(page, 'needless'), probe(page, 'overflow')))
        page.set_viewport_size({'width': w, 'height': 900})
        total = ex.locator('.steps-range').get_attribute('max')
        ex.locator('.steps-range').fill(total)
        rep.expect(
            f'{w} Python: розбір прикладу',
            [
                ('останній крок', re.sub(r'\s', '', ex.locator('.steps-count').inner_text()), f'{total}/{total}'),
                ('рядок коду підсвічено', ex.locator('.code-static .line.is-now').count() > 0, True),
            ],
        )
        ex.get_by_role('button', name='По кроках').click()
        rep.expect(f'{w} Python: розбір закрито', [('панель', ex.locator('.steps').count(), 0), ('підсвічені рядки', ex.locator('.line.is-now').count(), 0)])
        shot(page, f'{w}-python-lesson')
        page.close()

        page = open_page(ctx, base, f'/task/{task["id"]}', errors)
        n = task['steps']
        done = []
        for step in (1, 2, n):
            if step == 2:
                page.locator('.step-nav a', has_text='Крок 2').click()
            elif step == n and n > 2:
                page.goto(f'{base}#/task/{task["id"]}/s{n}')
            page.wait_for_function(f"document.querySelector('.step-host .badge')?.textContent === 'Крок {step} з {n}'")
            card = page.locator('.step-host .card.exercise')
            card.get_by_role('button', name="Розв'язок").click()
            card.get_by_role('button', name='Вставити в редактор').click()
            card.get_by_role('button', name='Перевірити').click()
            card.locator('.verdict').wait_for(timeout=PY_TIMEOUT)
            done.append((f'крок {step}', card.locator('.verdict').get_attribute('class'), 'verdict ok'))
            imgs = card.locator('.figures img')
            for i in range(imgs.count()):
                done.append((f'крок {step}: графік {i + 1} намальовано', imgs.nth(i).evaluate('(im) => im.complete && im.naturalWidth > 0'), True))
        done.append(('чип прогресу', fraction(page.locator('.page-meta .chip-count').inner_text()), (len({1, 2, n}), n)))
        done.append(('позначені кроки в смузі', page.locator('.stepper .step-chip.is-done').count(), len({1, 2, n})))
        rep.expect(f'{w} Python: еталони кроків 1, 2 і {n} задачі {task["id"]}', done)
        shot(page, f'{w}-python-task')
        page.close()

        page = open_page(ctx, base, f'/lesson/{image_lesson["id"]}', errors)
        ex = page.locator('.example').nth(image_lesson['firstImage'])
        ex.scroll_into_view_if_needed()
        img = ex.locator('.figures img').first
        img.wait_for(timeout=PY_TIMEOUT)
        rep.expect(f'{w} Python: графік прикладу {image_lesson["id"]}', [('картинка намальована', img.evaluate('(im) => im.complete && im.naturalWidth > 0'), True)])
        rep.add(f'{w} Python: графік у межах прикладу', probe(page, 'overflow'))
        shot(page, f'{w}-python-figure')
        page.close()

        src = (ROOT / 'src' / 'ui' / 'views' / 'sandbox.js').read_text(encoding='utf-8')
        revenue = re.search(r'"виручка": \[([^\]]+)\]', src).group(1)
        want = sum(int(x.strip().replace('_', '')) for x in revenue.split(','))
        page = open_page(ctx, base, '/sandbox', errors)
        page.get_by_role('button', name='Запустити').click()
        page.locator('.result .out').first.wait_for(timeout=PY_TIMEOUT)
        out = page.locator('.result .out').first.inner_text()
        got = re.search(r'Разом:\s*(\d+)', out)
        rep.expect(f'{w} Python: пісочниця рахує суму виручки', [('сума', int(got.group(1)) if got else out, want)])
        page.close()

        page = open_page(ctx, base, '/', errors)
        h = probe(page, 'home')
        stats = {s['label']: int(s['done']) for s in h['stats']}
        rep.expect(
            f'{w} Python: прогрес на огляді після перевірок',
            [('вправи уроків', stats.get('Вправи уроків'), 1), ('кроки задач', stats.get('Кроки задач'), len({1, 2, n}))],
        )
        page.close()
    finally:
        ctx.close()


def build():
    print('Збірка...', flush=True)
    out = subprocess.run(['node', str(VITE), 'build', '--logLevel', 'warn'], cwd=ROOT, capture_output=True, text=True, encoding='utf-8')
    if out.returncode:
        sys.exit(f'Збірка впала:\n{out.stdout}\n{out.stderr}')


def start_preview(port):
    log = open(SHOTS / 'preview.log', 'w', encoding='utf-8')
    proc = subprocess.Popen(
        ['node', str(VITE), 'preview', '--port', str(port), '--strictPort', '--host', '127.0.0.1'],
        cwd=ROOT,
        stdout=log,
        stderr=subprocess.STDOUT,
    )
    base = f'http://127.0.0.1:{port}/'
    deadline = time.time() + 30
    while time.time() < deadline:
        if proc.poll() is not None:
            log.close()
            sys.exit(f'vite preview не стартував (порт {port} зайнятий?): {(SHOTS / "preview.log").read_text(encoding="utf-8")}')
        try:
            with urllib.request.urlopen(base, timeout=2) as r:
                if r.status == 200:
                    return proc, log, base
        except OSError:
            time.sleep(0.3)
    proc.kill()
    sys.exit('vite preview не відповів за 30 с')


def check_sources(rep, browser, base):
    """Основна адреса Python відмовляє (усім файлам або лише бібліотекам): решту віддає запасна.
    Обидві відмовляють: стан «не завантажився», тобто відмова в перевірці справжня.
    Основну адресу грає node_modules/pyodide: перевірка не залежить від того, як CDN відповідає зараз."""
    core = ROOT / 'node_modules' / 'pyodide'
    main, spare = 'https://cdn.jsdelivr.net/pyodide/', 'https://fastly.jsdelivr.net/pyodide/'
    cases = [
        ('основна адреса не відповідає', lambda url: url.startswith(main), 'ready'),
        ('основна адреса не віддає бібліотек', lambda url: url.startswith(main) and url.endswith('.whl'), 'ready'),
        ('канарка: не відповідають обидві', lambda url: url.startswith((main, spare)), 'failed'),
    ]
    for name, blocked, state in cases:
        ctx = browser.new_context(viewport={'width': 1440, 'height': 900}, reduced_motion='reduce', locale='uk-UA')
        refused, served = [], []

        def answer(route):
            url = route.request.url
            if blocked(url):
                refused.append(url)
                route.fulfill(status=403, body='')
            elif url.startswith(main):
                route.fulfill(path=core / url.rsplit('/', 1)[1], headers={'Access-Control-Allow-Origin': '*', 'Content-Type': 'application/wasm' if url.endswith('.wasm') else 'text/javascript'})
            else:
                route.continue_()

        try:
            ctx.route(PYTHON_FILES, answer)
            ctx.on('response', lambda r: served.append(r.url) if r.ok and r.url.startswith(spare) else None)
            page = open_page(ctx, base, '/sandbox', [])
            page.wait_for_selector(f'#py-status[data-state={state}]', timeout=PY_TIMEOUT)
            pairs = [('відмови були', bool(refused), True)]
            if state == 'ready':
                set_code(page, page.locator('.main'), 'import pandas as pd\nprint(pd.Series([1, 2]).sum())')
                page.get_by_role('button', name='Запустити').click()
                page.locator('.result .out').first.wait_for(timeout=PY_TIMEOUT)
                pairs += [('вивід pandas', page.locator('.result .out').first.text_content().strip(), '3'), ('файли із запасної', bool(served), True)]
            rep.expect(f'1440 Python: {name}', pairs)
        finally:
            ctx.close()


def check_spark(rep, browser, base, lesson, task, errors):
    """Навчальний PySpark у воркері браузера: приклад по кроках, крок задачі на даних з файлу, команда поза тренажером."""
    w = 1440
    ctx = browser.new_context(viewport={'width': w, 'height': 900}, reduced_motion='reduce', color_scheme='light', locale='uk-UA')
    try:
        page = open_page(ctx, base, f'/lesson/{lesson["id"]}', errors)
        ex = page.locator('.example').first
        ex.get_by_role('button', name='По кроках').click()
        ex.locator('.steps').wait_for(timeout=PY_TIMEOUT)
        page.wait_for_timeout(200)
        page.evaluate("document.querySelector('.example').dataset.probe = 'steps'")
        rep.add(f'{w} Spark: розбір прикладу, усі кроки', merged(probe(page, 'play', '[data-probe=steps]'), probe(page, 'needless'), probe(page, 'overflow')))
        page.set_viewport_size({'width': 390, 'height': 844})
        page.wait_for_timeout(200)
        rep.add('390 Spark: розбір прикладу, усі кроки', merged(probe(page, 'play', '[data-probe=steps]'), probe(page, 'needless'), probe(page, 'overflow')))
        page.set_viewport_size({'width': w, 'height': 900})
        card = page.locator('.card.exercise').first
        set_code(page, card, 'spark.range(3).rdd')
        card.get_by_role('button', name='Запустити').click()
        card.locator('.out-block.error').wait_for(timeout=PY_TIMEOUT)
        rep.expect(f'{w} Spark: команда поза тренажером', [('помилка каже про це', 'UnsupportedInTrainer' in card.locator('.out-block.error').inner_text(), True)])
        shot(page, f'{w}-spark-lesson')
        page.close()

        page = open_page(ctx, base, f'/task/{task["id"]}', errors)
        page.goto(f'{base}#/task/{task["id"]}/s{task["steps"]}')
        page.wait_for_function(f"document.querySelector('.step-host .badge')?.textContent === 'Крок {task['steps']} з {task['steps']}'")
        card = page.locator('.step-host .card.exercise')
        card.get_by_role('button', name="Розв'язок").click()
        card.get_by_role('button', name='Вставити в редактор').click()
        card.get_by_role('button', name='Перевірити').click()
        card.locator('.verdict').wait_for(timeout=PY_TIMEOUT)
        rep.expect(f'{w} Spark: еталон останнього кроку задачі {task["id"]}', [('вердикт', card.locator('.verdict').get_attribute('class'), 'verdict ok')])
        rep.add(f'{w} Spark: вивід таблиці в картці', merged(probe(page, 'needless'), probe(page, 'overflow')))
        shot(page, f'{w}-spark-task')
        page.close()
    finally:
        ctx.close()


def main():
    sys.stdout.reconfigure(encoding='utf-8')
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--widths', default='1440,1920', help='ширини через кому (типово 1440,1920)')
    ap.add_argument('--only', default='', help=f'лише ці перевірки через кому: {", ".join(PAGES)}')
    ap.add_argument('--no-build', action='store_true', help='не збирати, взяти наявний dist/')
    ap.add_argument('--no-python', action='store_true', help='без справжнього Python у браузері (без мережі до CDN)')
    ap.add_argument('--port', type=int, default=4319)
    args = ap.parse_args()

    only = {x.strip() for x in args.only.split(',') if x.strip()}
    unknown = only - set(PAGES)
    if unknown:
        sys.exit(f'Невідомі перевірки: {", ".join(sorted(unknown))}. Є: {", ".join(PAGES)}')
    want = lambda k: not only or k in only
    widths = [int(x) for x in args.widths.split(',') if x.strip()]
    SHOTS.mkdir(parents=True, exist_ok=True)

    data = node_content()
    lessons = [l for m in data['modules'] for l in m['lessons']]
    lesson = next(l for l in lessons if l['exercises'] >= 3 and l['examples'])
    image_lesson = next(l for l in lessons if l['images'])
    practice_lesson = max(lessons, key=lambda l: l['practice'])
    # Задача з графіками: у PySpark їх немає, тому рівень p6 перевіряється окремо.
    task = next(t for t in next(l for l in data['levels'] if l['id'] == 'p5')['tasks'] if t['steps'] >= 3)
    spark_lesson = next(l for l in lessons if l['id'] == 'l10-1')
    spark_task = next(l for l in data['levels'] if l['id'] == 'p6')['tasks'][0]

    if not args.no_build:
        build()
    proc, log, base = start_preview(args.port)
    rep = Report()
    errors = []
    t0 = time.time()
    try:
        with sync_playwright() as pw:
            # Без --hide-scrollbars смуги прокрутки такі, як у звичайному вікні: зайву видно в розкладці.
            # ElasticOverscroll: край сторінки пружинить, як в Edge, де відкривається тренажер.
            browser = pw.chromium.launch(headless=True, args=['--mute-audio', '--enable-features=ElasticOverscroll'], ignore_default_args=['--hide-scrollbars'])
            with_python = without_python(browser)
            try:
                for w in widths:
                    print(f'Ширина {w}', flush=True)
                    ctx = browser.new_context(viewport={'width': w, 'height': 900}, reduced_motion='reduce', color_scheme='light', locale='uk-UA')
                    try:
                        if want('home'):
                            check_home(rep, ctx, base, w, data, errors)
                        if want('lesson'):
                            check_lesson(rep, ctx, base, w, lesson, errors)
                            check_lesson(rep, ctx, base, w, practice_lesson, errors)
                        if want('task'):
                            check_task(rep, ctx, base, w, task, errors)
                        if want('sandbox'):
                            check_simple(rep, ctx, base, w, '/sandbox', 'пісочниця', errors)
                        if want('notfound'):
                            check_simple(rep, ctx, base, w, '/немає-такої', '404', errors)
                    finally:
                        ctx.close()
                    if want('help'):
                        check_help(rep, browser, base, w, lesson, errors)
                    if want('visuals'):
                        check_visuals(rep, browser, base, w, lessons, errors)
                if want('lesson'):
                    check_edges(rep, browser, base, lesson, errors)
                    check_reload(rep, browser, base, lesson, errors)
                    check_progress(rep, browser, base, lesson, errors)
                if want('head'):
                    print('Заголовки', flush=True)
                    check_head(rep, browser, base, data, errors)
                if want('chat'):
                    print('Асистент', flush=True)
                    check_chat(rep, browser, base, (WIDE, 1440, 1680, 1920, 1100, 390), lesson, task, errors)
                    check_talk(rep, browser, base, 1440, lesson, task, errors)
                    check_sandbox_talk(rep, browser, base, 1440, lesson, errors)
                    for w in (WIDE, 1440):
                        check_images(rep, browser, base, w, lesson, errors)
                    check_online(rep, browser, lesson, errors)
                if want('functions'):
                    print('Перелік функцій', flush=True)
                    check_functions(rep, browser, base, (WIDE, 1440, 1920, 1100, 390), lesson, task, errors)
                    check_pick(rep, browser, base, 1440, task, errors)
                    check_online(rep, browser, lesson, errors)
                if want('adaptive'):
                    print('Проміжні ширини', flush=True)
                    check_adaptive(rep, browser, base, lesson, task, errors)
                if want('mobile'):
                    print('Мобільна 390', flush=True)
                    check_mobile(rep, browser, base, data, lesson, task, errors)
                    check_help(rep, browser, base, 390, lesson, errors, height=844)
                if want('canary'):
                    print('Канарки', flush=True)
                    check_canaries(rep, browser, base, lesson, task, practice_lesson)
                with_python()
                if want('python') and not args.no_python:
                    print('Справжній Python у браузері', flush=True)
                    check_python(rep, browser, base, data, lesson, task, image_lesson, errors)
                if want('sources') and not args.no_python:
                    print('Запасна адреса Python', flush=True)
                    check_sources(rep, browser, base)
                if want('spark') and not args.no_python:
                    print('PySpark у браузері', flush=True)
                    check_spark(rep, browser, base, spark_lesson, spark_task, errors)
            finally:
                browser.close()
    finally:
        proc.terminate()
        try:
            proc.wait(timeout=10)
        except subprocess.TimeoutExpired:
            proc.kill()
        log.close()

    rep.add('помилки в консолі браузера', {'checks': 1, 'problems': errors[:20]})
    print(f'\nПеревірок: {rep.checks}, розбіжностей: {rep.failed}, {time.time() - t0:.0f} с. Знімки: {SHOTS.relative_to(ROOT)}')
    return 1 if rep.failed else 0


if __name__ == '__main__':
    sys.exit(main())
