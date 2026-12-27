// Копія прогресу на локальному сервері (scripts/progress/): з неї його бачить Claude.

/**
 * Надсилає прогрес одразу і після кожного збереження. Порожній не надсилає, доки в цьому вікні нічого
 * не було: щойно відкритий інший браузер не затирає справжнього прогресу.
 */
export function mirrorProgress(store, fetchFn = fetch) {
  let any = false;
  let sending = false;
  let changed = false;

  async function send() {
    const { done, code } = store.state;
    any ||= Object.keys(done).length + Object.keys(code).length > 0;
    if (!any) return;
    changed = true;
    if (sending) return;
    sending = true;
    while (changed) {
      changed = false;
      const body = new Blob([store.exportJson()], { type: 'application/json' });
      // keepalive дописує останню зміну, коли вікно закривають; браузер дозволяє його лише до 64 кБ.
      // Сервер зупинено: наступне збереження чи запуск надішле все.
      await fetchFn('api/progress', { method: 'POST', body, keepalive: body.size < 60_000 }).catch(() => {});
    }
    sending = false;
  }

  store.onSave(send);
  return send();
}
