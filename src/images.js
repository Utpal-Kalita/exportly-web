/* Picture checks shared by the page and the server. Imported conversations are untrusted. */
export const LIMITS = { bytes: 8 * 1024 * 1024, pixels: 50e6, count: 80, total: 60 * 1024 * 1024 };

/* Only public https hosts by name: no addresses, ports, credentials or local names. */
export function checkImageUrl(raw) {
  let url;
  try { url = new URL(String(raw)); } catch (err) { return null; }
  const host = url.hostname.toLowerCase().replace(/\.$/, '');
  if (url.protocol !== 'https:' || url.port || url.username || url.password || String(raw).length > 4096) return null;
  if (!/^(?:[a-z0-9_](?:[a-z0-9_-]*[a-z0-9_])?\.)+[a-z][a-z0-9-]*[a-z0-9]$/.test(host)) return null; // refuses every IP form
  if (/(?:^|\.)(?:localhost|local|internal|intranet|lan|home|corp|private|test|invalid|example|onion|arpa)$/.test(host)) return null;
  // names that resolve to an address written inside them
  if (/(?:^|\.)(?:nip\.io|sslip\.io|xip\.io|localtest\.me|lvh\.me)$/.test(host)) return null;
  return url;
}

/* Bytes -> { type, width, height }, judged by content; null when it is not a picture we accept. SVG can carry scripts, so it is not. */
export function inspectImage(bytes) {
  if (bytes.length < 26) return null;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const ascii = (from, length) => String.fromCharCode(...bytes.subarray(from, from + length));
  let found = null;
  if (view.getUint32(0) === 0x89504e47) found = { type: 'image/png', width: view.getUint32(16), height: view.getUint32(20) };
  else if (/^GIF8[79]a$/.test(ascii(0, 6))) found = { type: 'image/gif', width: view.getUint16(6, true), height: view.getUint16(8, true) };
  else if (view.getUint16(0) === 0xffd8) {
    for (let at = 2; at + 9 < bytes.length;) {
      if (bytes[at] !== 0xff) break;
      const marker = bytes[at + 1];
      if (marker === 0xff) { at++; continue; }
      if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) {
        found = { type: 'image/jpeg', width: view.getUint16(at + 7), height: view.getUint16(at + 5) };
        break;
      }
      at += 2 + view.getUint16(at + 2);
    }
  } else if (ascii(0, 4) === 'RIFF' && ascii(8, 4) === 'WEBP' && bytes.length >= 30) {
    const kind = ascii(12, 4);
    const u24 = (at) => bytes[at] | (bytes[at + 1] << 8) | (bytes[at + 2] << 16);
    if (kind === 'VP8X') found = { width: u24(24) + 1, height: u24(27) + 1 };
    else if (kind === 'VP8 ') found = { width: view.getUint16(26, true) & 0x3fff, height: view.getUint16(28, true) & 0x3fff };
    else if (kind === 'VP8L') { const bits = view.getUint32(21, true); found = { width: (bits & 0x3fff) + 1, height: ((bits >>> 14) & 0x3fff) + 1 }; }
    if (found) found.type = 'image/webp';
  }
  return found && found.width && found.height && found.width * found.height <= LIMITS.pixels ? found : null;
}

/* Reads a body up to the size limit, whatever its headers claim; null when it is larger. */
export async function readLimited(response, limit = LIMITS.bytes) {
  if (Number(response.headers.get('content-length')) > limit) return null;
  const chunks = [];
  let size = 0;
  const reader = response.body.getReader();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > limit) { await reader.cancel(); return null; }
    chunks.push(value);
  }
  const out = new Uint8Array(size);
  let at = 0;
  for (const chunk of chunks) { out.set(chunk, at); at += chunk.length; }
  return out;
}
