// Одна версія Pyodide для браузера і для перевірки контенту в Node.
// Має збігатися з devDependencies.pyodide у package.json (це перевіряє тест).
export const PYODIDE_VERSION = '314.0.7';
// Основна адреса і запасна: ті самі файли jsDelivr через іншого провайдера. Запасна не описана в
// документації jsDelivr, тому стоїть другою. Як вона вмикається: sources.js.
export const PYODIDE_SOURCES = ['cdn', 'fastly'].map((host) => `https://${host}.jsdelivr.net/pyodide/v${PYODIDE_VERSION}/full/`);
