/**
 * Куди в набраному рядку стає ім'я з переліку функцій: code «np.mean», «.strip», «print»,
 * before текст рядка до курсора. Повертає { cut, text }: скільки набраного замінити і що вписати.
 * Почате ім'я дописується («text.st» і «.strip» → «text.strip»), крапка не подвоюється.
 */
export function insertion(code, before) {
  const starts = (tail) => tail && code.startsWith(tail) && (tail.startsWith('.') || !/[\w.]$/.test(before.slice(0, -tail.length)));
  for (let n = Math.min(code.length, before.length); n > 0; n -= 1) {
    if (starts(before.slice(-n))) return { cut: n, text: code };
  }
  // Після крапки чужого імені (axes[0].) досить останньої частини: bar, а не ax.bar.
  const [, part] = before.match(/\.(\w*)$/) ?? [];
  const name = code.split('.').at(-1);
  if (part !== undefined && name.startsWith(part)) return { cut: part.length, text: name };
  return { cut: 0, text: /\w$/.test(before) && /^\w/.test(code) ? ` ${code}` : code };
}
