// Навчальний PySpark (пакет ./pyspark): кому він потрібен і куди його покласти.
export const usesSpark = (source) => /\b(pyspark|spark)\b/.test(source);

/** toPandas() тягне pandas, хоча в коді його імпорту немає. */
export const withImplied = (source) => (/\.toPandas\(/.test(source) ? `${source}\nimport pandas` : source);

/** files: [шлях усередині пакета, текст][]. */
export function installSpark(pyodide, files) {
  const home = '/home/pyodide/trainer/pyspark';
  for (const [name, text] of files) {
    const target = `${home}/${name}`;
    pyodide.FS.mkdirTree(target.slice(0, target.lastIndexOf('/')));
    pyodide.FS.writeFile(target, text);
  }
  pyodide.runPython('import importlib\nimportlib.invalidate_caches()');
}
