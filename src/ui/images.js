// Зображення з буфера обміну: дістати, зменшити, закодувати для Claude API.

// Більшого модель усе одно не роздивляється дрібніше, а токенів забирає більше.
const MAX_SIDE = 2000;
// Знімок екрана в PNG займає менше; фото, що не вміщається, стискається в JPEG.
const MAX_BYTES = 3_000_000;

/** Зображення з події paste. Скопійовані клітинки Excel мають і текст, і картинку: там потрібен текст. */
export function pastedImages({ clipboardData }) {
  if (!clipboardData || clipboardData.types.includes('text/plain')) return [];
  return [...clipboardData.files].filter((f) => f.type.startsWith('image/'));
}

/** { type, data: base64, width, height }; помилка, якщо браузер не вміє такого формату. */
export async function encodeImage(file) {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const width = Math.max(1, Math.round(bitmap.width * scale));
  const height = Math.max(1, Math.round(bitmap.height * scale));
  const canvas = new OffscreenCanvas(width, height);
  const draw = canvas.getContext('2d');
  draw.fillStyle = '#fff';
  draw.fillRect(0, 0, width, height);
  draw.imageSmoothingQuality = 'high';
  draw.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();
  let blob = await canvas.convertToBlob({ type: 'image/png' });
  if (blob.size > MAX_BYTES) blob = await canvas.convertToBlob({ type: 'image/jpeg', quality: 0.9 });
  return { type: blob.type, data: await base64(blob), width, height };
}

const base64 = (blob) =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result.slice(reader.result.indexOf(',') + 1));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });

export const imageUrl = ({ type, data }) => `data:${type};base64,${data}`;
