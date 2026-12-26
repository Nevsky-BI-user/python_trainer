// Файли навчального PySpark одним шматком: воркер бере його, лише коли код просить spark.
const found = import.meta.glob('./pyspark/**/*.py', { query: '?raw', import: 'default', eager: true });

export const files = Object.entries(found).map(([path, text]) => [path.replace('./pyspark/', ''), text]);
