// Модуль virtual:functions: перелік функцій уроків і задач. Рахується під час збірки з контенту,
// тому окремого файла, який треба тримати свіжим, немає. Застосунок вантажить його, коли відкрили панель.
const ID = 'virtual:functions';

export function functionsPlugin() {
  return {
    name: 'trainer-functions',
    resolveId: (id) => (id === ID ? `\0${ID}` : null),
    async load(id) {
      if (id !== `\0${ID}`) return null;
      const { buildFunctions } = await import('./functions.mjs');
      return `export default JSON.parse(${JSON.stringify(JSON.stringify(await buildFunctions()))});`;
    },
  };
}
