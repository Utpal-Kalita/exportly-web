/* Placed pages (pages.js) -> a PDF file, in the browser: selectable text in embedded, subsetted
 * fonts, vector equations, working links, bookmarks, running header and page numbers. */
import { advanceWidths, readCmap, subsetTtf } from './ttf.js';
import { formatDate } from '../document/model.js';

const PT = 0.75; // CSS pixels to points
const n = (value) => String(Math.round(value * 1000) / 1000);
const hex4 = (value) => value.toString(16).padStart(4, '0');
const utf16 = (text) => text.split('').map((unit) => hex4(unit.charCodeAt(0))).join('');
const string = (text) => `<feff${utf16(text)}>`;

async function deflate(data) {
  const bytes = typeof data === 'string' ? new TextEncoder().encode(data) : data;
  return new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new CompressionStream('deflate'))).arrayBuffer());
}

const NO_FONTS = 'A document font could not be loaded. Check your connection, turn off content blockers for this site, and reload the page.';

/* Font files stay in memory, so that an export needs no connection. */
const files = new Map();
function loadFont(url) {
  if (!files.has(url)) {
    const loading = fetch(url).then(async (response) => {
      if (!response.ok) throw new Error('A document font could not be loaded. Check your connection and try again.');
      const bytes = new Uint8Array(await response.arrayBuffer());
      return { url, bytes, cmap: readCmap(bytes), ...advanceWidths(bytes) };
    });
    loading.catch(() => files.delete(url));
    files.set(url, loading);
  }
  return files.get(url);
}

/* Loads every font a laid out document will embed. */
export async function loadFonts({ doc, pages }) {
  const fonts = new Fonts(doc);
  for (const page of pages) for (const { item } of page) if (item.text) await fonts.split(item.text, item.font);
}

/* The fonts the page itself used, found through its own @font-face rules. */
class Fonts {
  constructor(doc) {
    this.faces = [];
    this.used = new Map();
    this.stacks = new Map();
    for (const sheet of doc.styleSheets) {
      let rules;
      try { rules = sheet.cssRules; } catch (err) { throw new Error(NO_FONTS); } // it did not load
      for (const rule of rules) {
        if (rule.type !== 5) continue; // @font-face
        const { style } = rule;
        const ranges = style.getPropertyValue('unicode-range');
        this.faces.push({
          family: style.getPropertyValue('font-family').replace(/["']/g, ''), italic: style.getPropertyValue('font-style') === 'italic',
          weight: { normal: 400, bold: 700 }[style.getPropertyValue('font-weight')] || Number(style.getPropertyValue('font-weight')) || 400,
          url: new URL(/url\(["']?([^"')]+)/.exec(style.getPropertyValue('src'))[1], sheet.href || doc.baseURI).href,
          ranges: ranges ? ranges.split(',').map((part) => { const [a, b] = part.trim().slice(2).split('-'); return [parseInt(a, 16), parseInt(b || a, 16)]; }) : null
        });
      }
    }
  }

  /* Faces to try for a font, best first: family order, then style and weight. */
  stack(font) {
    const key = `${font.family}|${font.weight}|${font.style}`;
    if (!this.stacks.has(key)) {
      const italic = font.style === 'italic';
      this.stacks.set(key, font.family.split(',').map((name) => name.trim().replace(/["']/g, '')).flatMap((family) => {
        const all = this.faces.filter((face) => face.family === family);
        const styled = all.some((face) => face.italic === italic) ? all.filter((face) => face.italic === italic) : all;
        const weights = [...new Set(styled.map((face) => face.weight))].sort((a, b) =>
          Math.abs(a - font.weight) - Math.abs(b - font.weight) || (font.weight > 500 ? b - a : a - b));
        return styled.filter((face) => face.weight === weights[0]);
      }));
    }
    return this.stacks.get(key);
  }

  /* -> [{ file, text }], consecutive characters set in the same file. */
  async split(text, font) {
    const runs = [];
    for (const ch of text) {
      const cp = ch.codePointAt(0);
      if (cp === 0xfe0f || cp === 0xfe0e || cp === 0xad) continue;
      const file = await this.find(cp, font);
      const last = runs[runs.length - 1];
      if (last && last.file === file) last.text += ch;
      else runs.push({ file, text: ch });
    }
    return runs;
  }

  async find(cp, font) {
    const known = font.known || (font.known = new Map());
    if (!known.has(cp)) {
      let found = null;
      for (const face of this.stack(font)) {
        if (face.ranges && !face.ranges.some(([a, b]) => cp >= a && cp <= b)) continue;
        const file = await loadFont(face.url);
        if (file.cmap.has(cp)) { found = file; break; }
      }
      known.set(cp, found);
    }
    return known.get(cp);
  }

  /* The glyph's number in the embedded subset. */
  glyph(file, cp) {
    if (!this.used.has(file)) this.used.set(file, { name: `F${this.used.size + 1}`, glyphs: new Map() });
    const { glyphs } = this.used.get(file);
    if (!glyphs.has(cp)) glyphs.set(cp, glyphs.size + 1);
    return glyphs.get(cp);
  }
}

/* pages: from pages.js. */
export async function renderPdf(model, { doc, pages, headings }, onProgress = () => {}) {
  const { page } = model.theme;
  const file = new PdfFile();
  const fonts = new Fonts(doc);
  const images = new Map();
  const missing = new Set();
  let written = 0; // characters

  const drawText = async (item, ops, x, y, used) => { // x, y: top left of the word, in points
    const { font } = item;
    const base = y - item.baseline * PT;
    if (item.type === 'shaped') { await drawShaped(item, ops, x, y, base, used); return; }
    const runs = await fonts.split(item.text, font);
    const size = font.size * PT;
    const measured = runs.map((run) => (run.file ? [...run.text].reduce((sum, ch) => sum + run.file.width(run.file.cmap.get(ch.codePointAt(0))) / run.file.upm, 0) * size : size * [...run.text].length));
    const natural = measured.reduce((a, b) => a + b, 0);
    const spacing = (item.width * PT - natural) / Math.max(1, [...item.text].length); // kerning and tracking, spread over the word
    let at = x;
    for (let i = 0; i < runs.length; i++) {
      const run = runs[i];
      const chars = [...run.text];
      if (!run.file) { chars.forEach((ch) => missing.add(ch)); }
      else {
        written += chars.length;
        const glyphs = chars.map((ch) => hex4(fonts.glyph(run.file, ch.codePointAt(0)))).join('');
        const { name } = fonts.used.get(run.file);
        used.fonts.add(name);
        ops.push(`BT ${item.colour.map(n).join(' ')} rg /${name} ${n(size)} Tf ${n(spacing)} Tc ${n(at)} ${n(base)} Td <${glyphs}> Tj ET`);
      }
      at += measured[i] + spacing * chars.length;
    }
  };

  /* Scripts whose letters join or stack need the browser's shaping, which it does not share:
     the word is painted by the browser, with its text underneath for selecting and searching. */
  const drawShaped = async (item, ops, x, y, base, used) => {
    const scale = 5;
    const pad = Math.ceil(item.font.size * 0.5);
    const canvas = doc.createElement('canvas');
    canvas.width = Math.ceil((item.width + pad * 2) * scale);
    canvas.height = Math.ceil((item.bottom - item.top + pad * 2) * scale);
    const context = canvas.getContext('2d');
    context.scale(scale, scale);
    context.font = `${item.font.style} ${item.font.weight} ${item.font.size}px ${item.font.family}`;
    context.fillStyle = `rgb(${item.colour.map((part) => Math.round(part * 255)).join(' ')})`;
    context.direction = item.rtl ? 'rtl' : 'ltr';
    context.textAlign = 'left';
    context.fillText(item.text, pad, pad + item.baseline);
    const name = await addPixels(context.getImageData(0, 0, canvas.width, canvas.height), true);
    used.images.add(name);
    const [w, h] = [(canvas.width / scale) * PT, (canvas.height / scale) * PT];
    ops.push(`q ${n(w)} 0 0 ${n(h)} ${n(x - pad * PT)} ${n(y + pad * PT - h)} cm /${name} Do Q`);
    const runs = (await fonts.split(item.text, item.font)).filter((run) => run.file);
    const total = runs.reduce((sum, run) => sum + [...run.text].reduce((all, ch) => all + run.file.width(run.file.cmap.get(ch.codePointAt(0))) / run.file.upm, 0), 0) * item.font.size;
    let at = x;
    for (const run of runs) {
      const { file: source } = run;
      const chars = [...run.text];
      const glyphs = chars.map((ch) => hex4(fonts.glyph(source, ch.codePointAt(0)))).join('');
      used.fonts.add(fonts.used.get(source).name);
      const stretch = total ? item.width / total : 1;
      ops.push(`BT 3 Tr /${fonts.used.get(source).name} ${n(item.font.size * PT)} Tf 0 Tc ${n(stretch * 100)} Tz ${n(at)} ${n(base)} Td <${glyphs}> Tj 100 Tz 0 Tr ET`);
      at += chars.reduce((sum, ch) => sum + source.width(source.cmap.get(ch.codePointAt(0))) / source.upm, 0) * item.font.size * PT * stretch;
    }
  };

  let pictures = 0;
  const addObject = (dict, data) => { const name = `I${++pictures}`; file.pictures[name] = file.add(dict, data); return name; };
  const addPixels = async ({ data, width, height: rows }, text) => {
    const alpha = new Uint8Array(width * rows);
    const rgb = new Uint8Array(width * rows * 3);
    let clear = false;
    for (let i = 0, p = 0; i < alpha.length; i++, p += 4) {
      alpha[i] = data[p + 3];
      if (alpha[i] !== 255) clear = true;
      rgb.set([data[p], data[p + 1], data[p + 2]], i * 3);
    }
    const dict = (space) => `/Type /XObject /Subtype /Image /Width ${width} /Height ${rows} /ColorSpace /${space} /BitsPerComponent 8 /Filter /FlateDecode`;
    const mask = clear || text ? file.add(dict('DeviceGray'), await deflate(alpha)) : null;
    return addObject(`${dict('DeviceRGB')}${mask ? ` /SMask ${mask} 0 R` : ''}`, await deflate(rgb));
  };
  const addImage = async (element) => {
    const source = [...model.images.values()].find((image) => image.url === element.src);
    const jpeg = source && source.type === 'image/jpeg' && plainJpeg(source.bytes);
    if (jpeg) {
      return addObject(`/Type /XObject /Subtype /Image /Width ${source.width} /Height ${source.height} /ColorSpace /${jpeg === 1 ? 'DeviceGray' : 'DeviceRGB'} /BitsPerComponent 8 /Filter /DCTDecode`, source.bytes);
    }
    const scale = Math.min(1, 2400 / Math.max(element.naturalWidth, element.naturalHeight));
    const canvas = doc.createElement('canvas');
    canvas.width = Math.max(1, Math.round(element.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(element.naturalHeight * scale));
    const context = canvas.getContext('2d');
    context.drawImage(element, 0, 0, canvas.width, canvas.height);
    return addPixels(context.getImageData(0, 0, canvas.width, canvas.height));
  };

  const drawn = [];
  for (const [index, placed] of pages.entries()) {
    const ops = [];
    const links = [];
    const used = { fonts: new Set(), images: new Set() };
    for (const { item, x, top, bottom, width } of placed) { // points from the top left of the page
      const y = page.height - top;
      const low = page.height - bottom;
      const h = bottom - top;
      if (item.type === 'link') links.push({ url: item.url, entry: item.entry, box: [x, low, x + width, y] });
      else if (item.type === 'box') {
        ops.push(`${item.colour.map(n).join(' ')} ${item.dashed ? 'RG' : 'rg'}`);
        if (item.dashed) {
          const flat = width > h;
          ops.push(`${n(Math.min(width, h))} w [3 2.2] 0 d ${n(flat ? x : x + width / 2)} ${n(flat ? y - h / 2 : y)} m ${n(flat ? x + width : x + width / 2)} ${n(flat ? y - h / 2 : low)} l S [] 0 d`);
        } else if (item.radius) ops.push(rounded(x, low, width, h, Math.min(item.radius * PT, width / 2, h / 2)));
        else ops.push(`${n(x)} ${n(low)} ${n(width)} ${n(h)} re f`);
        if (item.link) links.push({ url: item.link, box: [x, y - (item.linkBottom - item.top) * PT, x + width, y + (item.top - item.linkTop) * PT] });
      } else if (item.type === 'path') {
        const [a, b, c, d, e, f] = item.matrix;
        ops.push(`q ${n(x)} ${n(low)} ${n(width)} ${n(h)} re W n ` +
          `${[a * PT, -b * PT, c * PT, -d * PT, e * PT, y - (f - item.top) * PT].map((value) => value.toFixed(5)).join(' ')} cm ${item.colour.map(n).join(' ')} ${item.stroke ? 'RG' : 'rg'} ${pathOps(item.d)} ${item.stroke ? `${item.stroke} w S` : 'f'} Q`);
      } else if (item.type === 'image') {
        if (!images.has(item.element.src)) images.set(item.element.src, await addImage(item.element));
        const name = images.get(item.element.src);
        used.images.add(name);
        ops.push(`q ${n(width)} 0 0 ${n(h)} ${n(x)} ${n(low)} cm /${name} Do Q`);
      } else await drawText(item, ops, x, y, used);
    }
    drawn.push({ ops, links, used });
    onProgress((index + 1) / pages.length);
    if (index % 4 === 3) await new Promise((resolve) => { setTimeout(resolve); }); // let the page breathe
  }

  const fontIds = {};
  for (const [source, { name, glyphs }] of fonts.used) fontIds[name] = await file.font(source, [...glyphs.keys()], name);
  const pageIds = [];
  for (const { ops, links, used } of drawn) {
    const content = file.add('/Filter /FlateDecode', await deflate(ops.join('\n')));
    const annotations = links.map(({ url, entry, box }) => file.add(entry !== undefined ? `<< /Type /Annot /Subtype /Link /Border [0 0 0] /Rect [${box.map(n).join(' ')}] /Dest /entry${entry} >>` : `<< /Type /Annot /Subtype /Link /Border [0 0 0] /Rect [${box.map(n).join(' ')}] /A << /S /URI /URI (${encodeURI(decodeSafe(url)).replace(/[()\\]/g, '\\$&')}) >> >>`));
    pageIds.push(file.add(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${page.width} ${page.height}] /Resources << /Font << ${[...used.fonts].map((name) => `/${name} ${fontIds[name]} 0 R`).join(' ')} >> ` +
      `/XObject << ${[...used.images].map((name) => `/${name} ${file.pictures[name]} 0 R`).join(' ')} >> >> /Contents ${content} 0 R${annotations.length ? ` /Annots [${annotations.map((id) => `${id} 0 R`).join(' ')}]` : ''} >>`));
  }
  const outline = file.outline(headings.map((heading) => ({ ...heading, page: pageIds[heading.page], y: page.height - heading.top + 6 })));
  const stamp = `D:${model.exportedAt.toISOString().replace(/[-:T]/g, '').slice(0, 14)}Z`;
  const info = file.add(`<< /Title ${string(model.title)} ${model.options.author ? `/Author ${string(model.options.author)} ` : ''}${model.options.date === false ? '' : `/Subject ${string(`${model.options.source ? `${model.source.replace(/\n/g, ', ')}, exported` : 'Exported'} ${formatDate(model.exportedAt)}`)} `}/Creator (Exportly) /Producer (Exportly) /CreationDate (${stamp}) >>`);
  const bytes = file.finish({ pages: pageIds, outline, info, entries: headings.filter(({ entry }) => entry !== null).map((heading) => `/entry${heading.entry} [${pageIds[heading.page]} 0 R /XYZ 0 ${n(page.height - heading.top + 6)} 0]`), language: model.language || 'en' });
  if (missing.size && !written) throw new Error(NO_FONTS); // better no file than an empty-looking one
  return { blob: new Blob(bytes, { type: 'application/pdf' }), pages: pages.length, missing: [...missing] };
}

const decodeSafe = (url) => { try { return decodeURI(url); } catch (err) { return url; } };

/* Components of a JPEG that can go in unchanged; 0 for CMYK or one the camera stored turned. */
function plainJpeg(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  for (let at = 2; at + 9 < bytes.length;) {
    if (bytes[at] !== 0xff) return 0;
    const marker = bytes[at + 1];
    if (marker === 0xff) { at++; continue; }
    if (marker === 0xe1 && view.getUint32(at + 4) === 0x45786966) return 0; // Exif: let the browser apply the rotation
    if (marker >= 0xc0 && marker <= 0xc2) return [1, 3].includes(bytes[at + 9]) ? bytes[at + 9] : 0;
    at += 2 + view.getUint16(at + 2);
  }
  return 0;
}

function rounded(x, y, w, h, r) {
  const k = r * 0.4477;
  const p = (...values) => values.map(n).join(' ');
  return `${p(x + r, y)} m ${p(x + w - r, y)} l ${p(x + w - k, y, x + w, y + k, x + w, y + r)} c ${p(x + w, y + h - r)} l ${p(x + w, y + h - k, x + w - k, y + h, x + w - r, y + h)} c ` +
    `${p(x + r, y + h)} l ${p(x + k, y + h, x, y + h - k, x, y + h - r)} c ${p(x, y + r)} l ${p(x, y + k, x + k, y, x + r, y)} c f`;
}

/* SVG path data -> PDF operators. */
export function pathOps(d) {
  const out = [];
  const tokens = d.match(/[a-z]|[-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/gi) || [];
  let i = 0;
  let [x, y, sx, sy, cx, cy] = [0, 0, 0, 0, 0, 0];
  let command = '';
  let before = '';
  const next = () => Number(tokens[i++]);
  const emit = (op, ...values) => out.push(`${values.map(n).join(' ')} ${op}`);
  while (i < tokens.length) {
    if (/[a-z]/i.test(tokens[i])) command = tokens[i++];
    const relative = command === command.toLowerCase();
    const upper = command.toUpperCase();
    const point = () => { const px = next(); const py = next(); return relative ? [x + px, y + py] : [px, py]; };
    const curve = (a, b, c) => { emit('c', ...a, ...b, ...c); [cx, cy] = b; [x, y] = c; };
    const quadratic = (q, to) => {
      const from = [x, y];
      emit('c', ...from.map((v, k) => v + (2 / 3) * (q[k] - v)), ...to.map((v, k) => v + (2 / 3) * (q[k] - v)), ...to);
      [cx, cy] = q;
      [x, y] = to;
    };
    if (upper === 'M') { [x, y] = point(); [sx, sy] = [x, y]; emit('m', x, y); command = relative ? 'l' : 'L'; }
    else if (upper === 'L') { [x, y] = point(); emit('l', x, y); }
    else if (upper === 'H') { x = relative ? x + next() : next(); emit('l', x, y); }
    else if (upper === 'V') { y = relative ? y + next() : next(); emit('l', x, y); }
    else if (upper === 'C') { const a = point(); const b = point(); curve(a, b, point()); }
    else if (upper === 'S') { const a = /[CS]/.test(before) ? [2 * x - cx, 2 * y - cy] : [x, y]; const b = point(); curve(a, b, point()); }
    else if (upper === 'Q') { const q = point(); quadratic(q, point()); }
    else if (upper === 'T') { const q = /[QT]/.test(before) ? [2 * x - cx, 2 * y - cy] : [x, y]; quadratic(q, point()); }
    else if (upper === 'Z') { out.push('h'); [x, y] = [sx, sy]; }
    else break; // arcs do not occur in KaTeX's drawings
    before = upper;
  }
  return out.join(' ');
}

class PdfFile {
  constructor() {
    this.objects = new Map();
    this.next = 3; // 1 is the catalogue, 2 the page tree
    this.pictures = {};
  }

  add(dict, stream) {
    this.objects.set(this.next, stream === undefined ? [`${dict}\n`] : [`<< /Length ${stream.length} ${dict} >>\nstream\n`, stream, '\nendstream\n']);
    return this.next++;
  }

  async font(source, cps, name) {
    const base = `${'EXPORT'.slice(0, 6 - name.length)}${name.replace(/\d/g, (digit) => 'ABCDEFGHIJ'[digit])}+${source.url.split('/').pop().replace(/\.ttf.*$/, '').replace(/[^\w-]/g, '')}`;
    const subset = subsetTtf(source.bytes, [0, ...cps.map((cp) => source.cmap.get(cp))]);
    const widths = cps.map((cp) => Math.round((source.width(source.cmap.get(cp)) * 1000) / source.upm)).join(' ');
    const program = this.add(`/Length1 ${subset.length} /Filter /FlateDecode`, await deflate(subset));
    const chunks = [];
    for (let i = 0; i < cps.length; i += 100) {
      const part = cps.slice(i, i + 100).map((cp, k) => `<${hex4(i + k + 1)}> <${utf16(String.fromCodePoint(cp))}>`);
      chunks.push(`${part.length} beginbfchar\n${part.join('\n')}\nendbfchar`);
    }
    const unicode = this.add('/Filter /FlateDecode', await deflate('/CIDInit /ProcSet findresource begin 12 dict begin begincmap /CIDSystemInfo << /Registry (Adobe) /Ordering (UCS) /Supplement 0 >> def ' +
      `/CMapName /Adobe-Identity-UCS def /CMapType 2 def 1 begincodespacerange <0000> <ffff> endcodespacerange\n${chunks.join('\n')}\nendcmap CMapName currentdict /CMap defineresource pop end end`));
    const descriptor = this.add(`<< /Type /FontDescriptor /FontName /${base} /Flags 4 /FontBBox [-1000 -500 2500 1500] /ItalicAngle 0 /Ascent 950 /Descent -250 /CapHeight 700 /StemV 80 /FontFile2 ${program} 0 R >>`);
    const cid = this.add(`<< /Type /Font /Subtype /CIDFontType2 /BaseFont /${base} /CIDSystemInfo << /Registry (Adobe) /Ordering (Identity) /Supplement 0 >> /FontDescriptor ${descriptor} 0 R /DW 1000 /W [1 [${widths}]] /CIDToGIDMap /Identity >>`);
    return this.add(`<< /Type /Font /Subtype /Type0 /BaseFont /${base} /Encoding /Identity-H /DescendantFonts [${cid} 0 R] /ToUnicode ${unicode} 0 R >>`);
  }

  /* Bookmarks, nested by heading level. */
  outline(headings) {
    if (headings.length < 2) return null;
    const root = { id: this.next++, children: [], level: 0 };
    const open = [root];
    for (const heading of headings) {
      while (open[open.length - 1].level >= heading.level) open.pop();
      const entry = { ...heading, id: this.next++, children: [], parent: open[open.length - 1] };
      entry.parent.children.push(entry);
      open.push(entry);
    }
    const all = (entry) => entry.children.reduce((sum, child) => sum + 1 + all(child), 0);
    const write = (entry) => {
      const { children, parent } = entry;
      const family = children.length ? ` /First ${children[0].id} 0 R /Last ${children[children.length - 1].id} 0 R /Count ${all(entry)}` : '';
      if (parent) {
        const at = parent.children.indexOf(entry);
        const near = `${at ? ` /Prev ${parent.children[at - 1].id} 0 R` : ''}${parent.children[at + 1] ? ` /Next ${parent.children[at + 1].id} 0 R` : ''}`;
        this.objects.set(entry.id, [`<< /Title ${string(entry.text.slice(0, 200))} /Parent ${parent.id} 0 R${near}${family} /Dest [${entry.page} 0 R /XYZ 0 ${n(entry.y)} 0] >>\n`]);
      } else this.objects.set(entry.id, [`<< /Type /Outlines${family} >>\n`]);
      children.forEach(write);
    };
    write(root);
    return root.id;
  }

  finish({ pages, outline, info, language, entries = [] }) {
    this.objects.set(1, [`<< /Type /Catalog /Pages 2 0 R /Lang (${language}) /ViewerPreferences << /DisplayDocTitle true >>${outline ? ` /Outlines ${outline} 0 R` : ''}${entries.length ? ` /Dests << ${entries.join(' ')} >>` : ''} >>\n`]);
    this.objects.set(2, [`<< /Type /Pages /Count ${pages.length} /Kids [${pages.map((id) => `${id} 0 R`).join(' ')}] >>\n`]);
    const parts = [];
    let size = 0;
    const write = (part) => { const bytes = typeof part === 'string' ? new TextEncoder().encode(part) : part; parts.push(bytes); size += bytes.length; };
    write('%PDF-1.7\n');
    write(Uint8Array.of(0x25, 0xe2, 0xe3, 0xcf, 0xd3, 10));
    const offsets = [];
    for (let id = 1; id < this.next; id++) {
      offsets[id] = size;
      write(`${id} 0 obj\n`);
      this.objects.get(id).forEach(write);
      write('endobj\n');
    }
    const xref = size;
    write(`xref\n0 ${this.next}\n0000000000 65535 f \n${offsets.slice(1).map((offset) => `${String(offset).padStart(10, '0')} 00000 n \n`).join('')}`);
    write(`trailer\n<< /Size ${this.next} /Root 1 0 R /Info ${info} 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
    return parts;
  }
}
