/* Fetches a document's pictures once, on import; exporting then needs no network.
 * Directly from the browser where the host allows it, otherwise through /api/image. */
import { LIMITS, checkImageUrl, inspectImage, readLimited } from './images.js';

export async function loadImages(sources, { direct = true } = {}) {
  const images = new Map();
  let total = 0;
  const queue = [...sources];
  const next = async () => {
    for (let src = queue.shift(); src !== undefined; src = queue.shift()) {
      if (images.size >= LIMITS.count) { images.set(src, { error: `Only the first ${LIMITS.count} pictures are loaded.` }); continue; }
      images.set(src, { error: 'It could not be loaded.' }); // holds its place while loading
      const found = await loadOne(src, direct);
      total += found.bytes ? found.bytes.length : 0;
      if (total > LIMITS.total) { images.set(src, { error: 'The pictures in this conversation are too large together.' }); continue; }
      images.set(src, found.bytes ? { ...found, url: URL.createObjectURL(new Blob([found.bytes], { type: found.type })) } : found);
    }
  };
  await Promise.all(Array.from({ length: 6 }, next));
  return images;
}

/* A picture from the visitor's own device. It stays in the browser. Large photos are made smaller,
 * and what Word files cannot hold becomes PNG or JPEG. -> { bytes, type, width, height, url } */
export async function readPicture(file) {
  const most = 2400;
  let bytes = new Uint8Array(await file.arrayBuffer());
  const known = inspectImage(bytes);
  let bitmap;
  try { bitmap = await createImageBitmap(known ? new Blob([bytes], { type: known.type }) : file); } catch (err) {
    throw new Error(`This browser cannot open ${file.name || 'that picture'}. Use a JPEG or PNG picture.`);
  }
  const { width, height } = bitmap;
  const asItIs = known && known.type !== 'image/webp' && bytes.length <= LIMITS.bytes && (known.type === 'image/gif' || Math.max(width, height) <= most) && known.width === width && known.height === height;
  if (!asItIs) {
    const scale = Math.min(1, most / Math.max(width, height));
    const canvas = Object.assign(document.createElement('canvas'), { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) });
    canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const as = async (type) => new Uint8Array(await (await new Promise((resolve) => { canvas.toBlob(resolve, type, 0.9); })).arrayBuffer());
    bytes = await as(known && known.type === 'image/jpeg' ? 'image/jpeg' : 'image/png');
    if (bytes.length > LIMITS.bytes) bytes = await as('image/jpeg');
  }
  bitmap.close();
  const found = accept(bytes);
  if (found.error) throw new Error(`${file.name || 'That picture'} could not be used. ${found.error}`);
  return { ...found, url: URL.createObjectURL(new Blob([found.bytes], { type: found.type })) };
}

async function loadOne(src, direct) {
  try {
    if (/^data:image\/(png|jpeg|gif|webp);base64,/i.test(src)) {
      if (src.length > LIMITS.bytes * 1.4) return { error: 'It is larger than 8 MB.' };
      return accept(Uint8Array.from(atob(src.slice(src.indexOf(',') + 1)), (ch) => ch.charCodeAt(0)));
    }
    if (src.startsWith('chart:')) { const { drawChart } = await import('./draw-chart.js'); return accept(await drawChart(src.slice(6))); }
    if (!checkImageUrl(src)) return { error: 'Its address is not a public web address.' };
    if (direct) {
      try {
        const response = await fetch(src, { mode: 'cors', credentials: 'omit', referrerPolicy: 'no-referrer', signal: AbortSignal.timeout(10000) });
        if (response.ok) return accept(await readLimited(response));
      } catch (err) { /* no direct access: ask the server */ }
    }
    const response = await fetch('/api/image', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ url: src }), signal: AbortSignal.timeout(20000) });
    if (!response.ok) return { error: (await response.json()).error };
    return accept(await readLimited(response));
  } catch (err) {
    return { error: 'It could not be loaded.' };
  }
}

function accept(bytes) {
  if (!bytes) return { error: 'It is larger than 8 MB.' };
  const image = inspectImage(bytes);
  return image ? { ...image, bytes } : { error: 'It is not a PNG, JPEG, GIF or WebP picture.' };
}
