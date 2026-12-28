// Файли Python з кількох адрес: не віддала перша, береться наступна.

/** Перший вдалий load(адреса). Не вийшло ніде: помилка основної адреси. */
export async function firstWorking(sources, load) {
  let failure = null;
  for (const source of sources) {
    try {
      return await load(source);
    } catch (err) {
      failure ??= err;
    }
  }
  throw failure;
}

/** fetch, що файл із sources шукає і на решті адрес. Інші запити йдуть без змін. */
export function mirrored(sources, fetch) {
  return (input, init) => {
    const url = String(input?.url ?? input);
    const home = sources.find((source) => url.startsWith(source));
    if (!home) return fetch(input, init);
    const file = url.slice(home.length);
    return firstWorking([home, ...sources.filter((source) => source !== home)], async (source) => {
      const res = await fetch(source + file, init);
      if (!res.ok) throw new Error(`${source}${file}: ${res.status}`);
      return res;
    });
  };
}
