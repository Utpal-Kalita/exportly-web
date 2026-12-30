/* Reads and subsets TrueType fonts for the PDF writer.
 * Output holds only the tables a PDF needs, with hinting stripped. */

function tablesOf(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const tables = {};
  for (let i = 0; i < view.getUint16(4); i++) {
    const at = 12 + i * 16;
    const tag = String.fromCharCode(...bytes.subarray(at, at + 4));
    const offset = view.getUint32(at + 8);
    tables[tag] = bytes.subarray(offset, offset + view.getUint32(at + 12));
  }
  return tables;
}

const viewOf = (bytes) => new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);

/* Offsets of each component's glyph index, and where the components end. */
function components(glyph) {
  const view = viewOf(glyph);
  const at = [];
  let i = 10;
  let flags;
  do {
    flags = view.getUint16(i);
    at.push(i);
    i += 4 + (flags & 1 ? 4 : 2) + (flags & 8 ? 2 : flags & 0x40 ? 4 : flags & 0x80 ? 8 : 0);
  } while (flags & 0x20);
  return { at, end: i };
}

function stripHints(glyph) {
  if (!glyph.length) return glyph;
  const view = viewOf(glyph);
  const contours = view.getInt16(0);
  if (contours < 0) {
    const { at, end } = components(glyph);
    const out = glyph.slice(0, end);
    for (const i of at) viewOf(out).setUint16(i, view.getUint16(i) & ~0x100);
    return out;
  }
  const lengthAt = 10 + contours * 2;
  const hints = view.getUint16(lengthAt);
  const out = new Uint8Array(glyph.length - hints);
  out.set(glyph.subarray(0, lengthAt));
  out.set(glyph.subarray(lengthAt + 2 + hints), lengthAt + 2);
  return out;
}

export function advanceWidths(bytes) {
  const t = tablesOf(bytes);
  const count = viewOf(t.hhea).getUint16(34);
  const hmtx = viewOf(t.hmtx);
  return { upm: viewOf(t.head).getUint16(18), width: (gid) => hmtx.getUint16(Math.min(gid, count - 1) * 4) };
}

/* Glyph gids[n] becomes glyph n; parts of composite glyphs are appended after them. */
export function subsetTtf(bytes, gids) {
  const t = tablesOf(bytes);
  const longLoca = viewOf(t.head).getInt16(50) === 1;
  const loca = viewOf(t.loca);
  const start = (gid) => (longLoca ? loca.getUint32(gid * 4) : loca.getUint16(gid * 2) * 2);
  const hmtx = viewOf(t.hmtx);
  const metrics = viewOf(t.hhea).getUint16(34);

  const order = gids.slice();
  const newId = new Map(order.map((gid, i) => [gid, i]));
  const glyphs = [];
  for (let n = 0; n < order.length; n++) {
    const glyph = stripHints(t.glyf.slice(start(order[n]), start(order[n] + 1)));
    if (glyph.length && viewOf(glyph).getInt16(0) < 0) {
      for (const i of components(glyph).at) {
        const part = viewOf(glyph).getUint16(i + 2);
        if (!newId.has(part)) { newId.set(part, order.length); order.push(part); }
        viewOf(glyph).setUint16(i + 2, newId.get(part));
      }
    }
    glyphs.push(glyph);
  }

  const pad = (n) => (n + 3) & ~3;
  const newLoca = new Uint8Array((order.length + 1) * 4);
  const newHmtx = new Uint8Array(order.length * 4);
  const glyf = new Uint8Array(glyphs.reduce((sum, g) => sum + pad(g.length), 0));
  let at = 0;
  order.forEach((gid, n) => {
    viewOf(newLoca).setUint32(n * 4, at);
    glyf.set(glyphs[n], at);
    at += pad(glyphs[n].length);
    viewOf(newHmtx).setUint16(n * 4, hmtx.getUint16(Math.min(gid, metrics - 1) * 4));
    viewOf(newHmtx).setInt16(n * 4 + 2, gid < metrics ? hmtx.getInt16(gid * 4 + 2) : hmtx.getInt16(metrics * 4 + (gid - metrics) * 2));
  });
  viewOf(newLoca).setUint32(order.length * 4, at);

  const head = t.head.slice();
  viewOf(head).setUint32(8, 0);
  viewOf(head).setInt16(50, 1);
  const hhea = t.hhea.slice();
  viewOf(hhea).setUint16(34, order.length);
  const maxp = t.maxp.slice();
  viewOf(maxp).setUint16(4, order.length);
  viewOf(maxp).setUint16(26, 0); // no glyph instructions left
  return assemble({ glyf, head, hhea, hmtx: newHmtx, loca: newLoca, maxp });
}

function checksum(bytes) {
  let sum = 0;
  for (let i = 0; i < bytes.length; i += 4) {
    sum = (sum + (((bytes[i] << 24) | ((bytes[i + 1] || 0) << 16) | ((bytes[i + 2] || 0) << 8) | (bytes[i + 3] || 0)) >>> 0)) >>> 0;
  }
  return sum;
}

function assemble(tables) {
  const tags = Object.keys(tables).sort();
  const pad = (n) => (n + 3) & ~3;
  const headerSize = 12 + tags.length * 16;
  const out = new Uint8Array(headerSize + tags.reduce((sum, tag) => sum + pad(tables[tag].length), 0));
  const view = viewOf(out);
  const power = Math.floor(Math.log2(tags.length));
  view.setUint32(0, 0x00010000);
  view.setUint16(4, tags.length);
  view.setUint16(6, 16 << power);
  view.setUint16(8, power);
  view.setUint16(10, tags.length * 16 - (16 << power));
  let at = headerSize;
  let headAt = 0;
  tags.forEach((tag, i) => {
    const entry = 12 + i * 16;
    for (let c = 0; c < 4; c++) out[entry + c] = tag.charCodeAt(c);
    view.setUint32(entry + 4, checksum(tables[tag]));
    view.setUint32(entry + 8, at);
    view.setUint32(entry + 12, tables[tag].length);
    out.set(tables[tag], at);
    if (tag === 'head') headAt = at;
    at += pad(tables[tag].length);
  });
  view.setUint32(headAt + 8, (0xb1b0afba - checksum(out)) >>> 0);
  return out;
}

/* Unicode -> glyph id, from the best cmap the font has (format 12, else 4). */
export function readCmap(bytes) {
  const { cmap } = tablesOf(bytes);
  const view = viewOf(cmap);
  const map = new Map();
  const tables = Array.from({ length: view.getUint16(2) }, (_, i) => view.getUint32(8 + i * 8)).map((at) => ({ at, format: view.getUint16(at) }));
  const best = tables.find((table) => table.format === 12) || tables.find((table) => table.format === 4);
  if (!best) return map;
  const { at } = best;
  if (best.format === 12) {
    for (let g = 0; g < view.getUint32(at + 12); g++) {
      const group = at + 16 + g * 12;
      const first = view.getUint32(group);
      for (let cp = first; cp <= view.getUint32(group + 4); cp++) map.set(cp, view.getUint32(group + 8) + cp - first);
    }
    return map;
  }
  const segments = view.getUint16(at + 6) / 2;
  for (let s = 0; s < segments; s++) {
    const end = view.getUint16(at + 14 + s * 2);
    const start = view.getUint16(at + 16 + (segments + s) * 2);
    const delta = view.getUint16(at + 16 + (2 * segments + s) * 2);
    const offsetAt = at + 16 + (3 * segments + s) * 2;
    const offset = view.getUint16(offsetAt);
    for (let cp = start; cp <= end && cp !== 0xffff; cp++) {
      let gid = cp + delta;
      if (offset) {
        gid = view.getUint16(offsetAt + offset + (cp - start) * 2);
        if (!gid) continue;
        gid += delta;
      }
      if (gid & 0xffff) map.set(cp, gid & 0xffff);
    }
  }
  return map;
}
