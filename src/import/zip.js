/* Reads chosen files out of a ZIP without loading the rest, as exports can hold gigabytes of pictures. */
const view = async (file, from, to) => new DataView(await file.slice(from, to).arrayBuffer());
const broken = () => new Error('That ZIP file could not be read. It may be incomplete: download it again, or unpack it and choose the file inside.');

/* file: a Blob. -> [{ name, size, text() }] */
export async function readZip(file) {
  const tail = await view(file, Math.max(0, file.size - 65557), file.size);
  let end = tail.byteLength - 22;
  while (end >= 0 && tail.getUint32(end, true) !== 0x06054b50) end--;
  if (end < 0) throw broken();
  const from = tail.getUint32(end + 16, true);
  const directory = await view(file, from, from + tail.getUint32(end + 12, true));
  const entries = [];
  for (let at = 0; at + 46 <= directory.byteLength && directory.getUint32(at, true) === 0x02014b50;) {
    const [method, packed, size, nameSize, extra, comment, start] = [directory.getUint16(at + 10, true), directory.getUint32(at + 20, true), directory.getUint32(at + 24, true),
      directory.getUint16(at + 28, true), directory.getUint16(at + 30, true), directory.getUint16(at + 32, true), directory.getUint32(at + 42, true)];
    const name = new TextDecoder().decode(new Uint8Array(directory.buffer, at + 46, nameSize));
    entries.push({
      name, size,
      async text(limit) {
        const local = await view(file, start, start + 30);
        if (local.byteLength < 30 || local.getUint32(0, true) !== 0x04034b50 || ![0, 8].includes(method)) throw broken();
        const data = start + 30 + local.getUint16(26, true) + local.getUint16(28, true);
        const raw = file.slice(data, data + packed).stream();
        const reader = (method ? raw.pipeThrough(new DecompressionStream('deflate-raw')) : raw).getReader();
        const decoder = new TextDecoder();
        let out = '';
        let read = 0;
        for (;;) { // counted while unpacking: the stated size may be a lie
          let step;
          try { step = await reader.read(); } catch (err) { throw broken(); }
          if (step.done) return out + decoder.decode();
          read += step.value.length;
          if (read > limit) { reader.cancel(); throw new Error('That export is too large to open in a browser.'); }
          out += decoder.decode(step.value, { stream: true });
        }
      }
    });
    at += 46 + nameSize + extra + comment;
  }
  if (!entries.length) throw broken();
  return entries;
}
