// Коли код потребує навчального PySpark і чи не потрапили в пакет зайві файли.
import { describe, expect, it } from 'vitest';
import { files } from '../src/runtime/spark-files.js';
import { usesSpark, withImplied } from '../src/runtime/spark.js';

describe('навчальний PySpark', () => {
  it('потрібен лише коду, що його вживає', () => {
    expect(usesSpark('from pyspark.sql import functions as F')).toBe(true);
    expect(usesSpark('spark.sql("SELECT 1").show()')).toBe(true);
    expect(usesSpark('sparkling = 1\nimport pandas as pd')).toBe(false);
  });

  it('toPandas() тягне pandas без імпорту в коді', () => {
    expect(withImplied('df.toPandas()')).toMatch(/import pandas/);
    expect(withImplied('df.show()')).toBe('df.show()');
  });

  it('пакет складається лише з файлів Python і має головні частини', () => {
    const names = files.map(([name]) => name);
    expect(names).toEqual(expect.arrayContaining(['__init__.py', 'sql/__init__.py', 'sql/functions.py', 'sql/window.py', 'sql/session.py', 'sql/parser.py']));
    expect(names.filter((name) => !name.endsWith('.py'))).toEqual([]);
    expect(files.filter(([, text]) => /[\u2013\u2014]/.test(text)).map(([name]) => name)).toEqual([]);
  });
});
