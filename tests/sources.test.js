import { describe, expect, it } from 'vitest';
import { firstWorking, mirrored } from '../src/runtime/sources.js';
import { PYODIDE_SOURCES, PYODIDE_VERSION } from '../src/runtime/version.js';

const MAIN = 'https://main.test/full/';
const SPARE = 'https://spare.test/full/';

/** Підставний fetch: answers[url] це код відповіді або помилка мережі. */
function network(answers) {
  const asked = [];
  const fetch = async (input, init) => {
    asked.push([String(input), init]);
    const answer = answers[String(input)] ?? 200;
    if (answer instanceof Error) throw answer;
    return { ok: answer < 400, status: answer, url: String(input) };
  };
  return { asked, fetch };
}

describe('адреси Python', () => {
  it('усі адреси віддають ту саму версію, основна перша', () => {
    expect(PYODIDE_SOURCES[0]).toBe(`https://cdn.jsdelivr.net/pyodide/v${PYODIDE_VERSION}/full/`);
    expect(PYODIDE_SOURCES.length).toBeGreaterThan(1);
    expect(new Set(PYODIDE_SOURCES.map((s) => new URL(s).pathname)).size).toBe(1);
    expect(new Set(PYODIDE_SOURCES.map((s) => new URL(s).host)).size).toBe(PYODIDE_SOURCES.length);
  });

  it('основна адреса працює: запасну не питають', async () => {
    const { asked, fetch } = network({});
    const res = await mirrored([MAIN, SPARE], fetch)(new URL(`${MAIN}a.whl`), { integrity: 'sha256-x' });
    expect(res.url).toBe(`${MAIN}a.whl`);
    expect(asked).toEqual([[`${MAIN}a.whl`, { integrity: 'sha256-x' }]]);
  });

  it.each([
    ['відмова 403', 403],
    ['помилка мережі', new TypeError('Failed to fetch')],
  ])('%s: той самий файл із запасної, з тією самою перевіркою вмісту', async (_name, answer) => {
    const { asked, fetch } = network({ [`${MAIN}a.whl`]: answer });
    const res = await mirrored([MAIN, SPARE], fetch)(`${MAIN}a.whl`, { integrity: 'sha256-x' });
    expect(res.url).toBe(`${SPARE}a.whl`);
    expect(asked[1]).toEqual([`${SPARE}a.whl`, { integrity: 'sha256-x' }]);
  });

  it('чужі запити не чіпає, навіть невдалі', async () => {
    const { asked, fetch } = network({ 'https://other.test/a.whl': 404 });
    const res = await mirrored([MAIN, SPARE], fetch)('https://other.test/a.whl');
    expect(res.status).toBe(404);
    expect(asked).toHaveLength(1);
  });

  it('не працює жодна: помилка основної адреси', async () => {
    const load = async (source) => {
      throw new Error(source);
    };
    await expect(firstWorking([MAIN, SPARE], load)).rejects.toThrow(MAIN);
  });
});
