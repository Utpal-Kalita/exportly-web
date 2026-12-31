/* Pictures in and out of PDF files. Needs a canvas in a worker (all current browsers; Safari from 16.4). */
import { inspectImage } from '../images.js';
import { PDFArray, PDFContext, PDFDict, PDFName, PDFNumber, PDFRawStream, PDFString, deflate, filtersOf, inflate, name, save } from './pdf.js';

const MOST_PIXELS = 100e6;

/* What a JPEG says about itself: size, colours, how it must be turned and its colour profile. */
export function readJpeg(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const info = { width: 0, height: 0, components: 0, bits: 0, turn: 1, profile: null, ranges: [] };
  if (bytes.length < 4 || view.getUint16(0) !== 0xffd8) return null;
  const parts = [];
  const ascii = (at, length) => String.fromCharCode(...bytes.subarray(at, at + length));
  for (let at = 2; at + 4 <= bytes.length;) {
    if (bytes[at] !== 0xff) return null;
    const marker = bytes[at + 1];
    if (marker === 0xff) { at += 1; continue; }
    const length = view.getUint16(at + 2);
    if (length < 2 || at + 2 + length > bytes.length) return null;
    if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) Object.assign(info, { bits: bytes[at + 4], height: view.getUint16(at + 5), width: view.getUint16(at + 7), components: bytes[at + 9] });
    if (marker === 0xe1 && ascii(at + 4, 6) === 'Exif\0\0') { info.turn = readTurn(view, at + 10, at + 2 + length); info.ranges.push([at, at + 2 + length]); }
    if (marker === 0xe2 && ascii(at + 4, 12) === 'ICC_PROFILE\0') { parts[bytes[at + 16]] = bytes.subarray(at + 18, at + 2 + length); info.ranges.push([at, at + 2 + length]); }
    if (marker === 0xda) break;
    at += 2 + length;
  }
  if (parts.length) { const list = parts.filter(Boolean); info.profile = new Uint8Array(list.reduce((sum, part) => sum + part.length, 0)); let at = 0; for (const part of list) { info.profile.set(part, at); at += part.length; } }
  return info.width && info.height ? info : null;
}
function readTurn(view, start, end) {
  if (start + 8 > end) return 1;
  const little = view.getUint16(start) === 0x4949;
  const list = start + view.getUint32(start + 4, little);
  if (list + 2 > end) return 1;
  for (let i = 0, count = view.getUint16(list, little); i < count && list + 14 + i * 12 <= end; i += 1) {
    if (view.getUint16(list + 2 + i * 12, little) !== 0x0112) continue;
    const turn = view.getUint16(list + 10 + i * 12, little);
    return turn >= 1 && turn <= 8 ? turn : 1;
  }
  return 1;
}
/* Without its turn and profile, so that the browser hands out the values as they are stored: a PDF ignores both. */
function bare(bytes, { ranges }) {
  let from = 0;
  const parts = ranges.map(([start, end]) => { const part = bytes.subarray(from, start); from = end; return part; });
  return new Blob([...parts, bytes.subarray(from)], { type: 'image/jpeg' });
}

/* ---- a smaller copy of a picture in a PDF ---- */

/* 1 or 3 colours whose values can go into a JPEG as they are, or 0. */
function coloursOf(context, value) {
  const space = context.lookup(value);
  if (space instanceof PDFName) return { DeviceRGB: 3, DeviceGray: 1 }[space.decodeText()] || 0;
  if (!(space instanceof PDFArray) || !space.size()) return 0;
  const kind = context.lookup(space.get(0));
  if (kind === name('CalRGB')) return 3;
  if (kind === name('CalGray')) return 1;
  if (kind !== name('ICCBased')) return 0;
  const count = context.lookup(context.lookup(space.get(1))?.dict?.get(name('N')));
  return count instanceof PDFNumber && [1, 3].includes(count.asNumber()) ? count.asNumber() : 0;
}

/* Undoes the row prediction of PNG and TIFF, 8 bits a colour. */
export function unpredict(data, predictor, colours, width, height) {
  const row = width * colours;
  if (predictor === 1) return data.length >= row * height ? data : null;
  const out = new Uint8Array(row * height);
  if (predictor === 2) {
    if (data.length < out.length) return null;
    for (let y = 0; y < height; y += 1) for (let x = 0, at = y * row; x < row; x += 1, at += 1) out[at] = data[at] + (x >= colours ? out[at - colours] : 0);
    return out;
  }
  if (predictor < 10 || data.length < (row + 1) * height) return null;
  for (let y = 0; y < height; y += 1) {
    const kind = data[y * (row + 1)];
    for (let x = 0; x < row; x += 1) {
      const at = y * row + x;
      const left = x >= colours ? out[at - colours] : 0;
      const up = y ? out[at - row] : 0;
      const corner = y && x >= colours ? out[at - row - colours] : 0;
      out[at] = data[y * (row + 1) + 1 + x] + (kind === 1 ? left : kind === 2 ? up : kind === 3 ? (left + up) >> 1 : kind === 4 ? paeth(left, up, corner) : 0);
    }
  }
  return out;
}
function paeth(left, up, corner) {
  const a = Math.abs(up - corner);
  const b = Math.abs(left - corner);
  const c = Math.abs(left + up - 2 * corner);
  return a <= b && a <= c ? left : b <= c ? up : corner;
}

/* Returns a new stream, or null when the picture is better left alone: unusual colours, or no real gain. */
export async function redraw(context, picture, { most, quality }) {
  const { dict, contents } = picture;
  const number = (key) => { const value = context.lookup(dict.get(name(key))); return value instanceof PDFNumber ? value.asNumber() : 0; };
  const [width, height] = [number('Width'), number('Height')];
  if (!width || !height || width * height > MOST_PIXELS || contents.length < 8000 || number('BitsPerComponent') !== 8) return null;
  if (dict.get(name('ImageMask')) || dict.get(name('Decode')) || dict.get(name('SMaskInData'))) return null;
  if (context.lookup(dict.get(name('Mask'))) instanceof PDFArray) return null; // a colour that means "see-through"
  if (context.lookup(dict.get(name('SMask')))?.dict?.get(name('Matte'))) return null;
  const colours = coloursOf(context, dict.get(name('ColorSpace')));
  const filters = filtersOf(context, dict);
  if (!colours || filters.length !== 1) return null; // unwrap() has taken off the outer layers
  let given = context.lookup(dict.get(name('DecodeParms')));
  if (given instanceof PDFArray) given = context.lookup(given.get(0));
  let source;
  let gain = 0.85;
  if (filters[0] === 'DCTDecode') {
    if (given instanceof PDFDict && given.get(name('ColorTransform'))) return null;
    const info = readJpeg(contents);
    if (!info || info.components !== colours || info.bits !== 8 || info.width !== width || info.height !== height) return null;
    try { source = await createImageBitmap(bare(contents, info), { colorSpaceConversion: 'none' }); } catch (err) { return null; }
  } else if (filters[0] === 'FlateDecode') {
    gain = 0.5; // drawings and screenshots stay sharp: only photographs shrink this much
    const option = (key, usual) => { const value = given instanceof PDFDict ? context.lookup(given.get(name(key))) : null; return value instanceof PDFNumber ? value.asNumber() : usual; };
    const predictor = option('Predictor', 1);
    if (predictor > 1 && (option('Colors', 1) !== colours || option('Columns', 1) !== width || option('BitsPerComponent', 8) !== 8)) return null;
    const raw = await inflate(contents);
    const values = raw && unpredict(raw, predictor, colours, width, height);
    if (!values) return null;
    const pixels = new ImageData(width, height);
    for (let from = 0, to = 0; to < pixels.data.length; from += colours, to += 4) {
      pixels.data[to] = values[from]; pixels.data[to + 1] = values[colours === 3 ? from + 1 : from]; pixels.data[to + 2] = values[colours === 3 ? from + 2 : from]; pixels.data[to + 3] = 255;
    }
    source = await createImageBitmap(pixels);
  } else return null;
  const scale = Math.min(1, most / Math.max(width, height));
  const canvas = new OffscreenCanvas(Math.max(1, Math.round(width * scale)), Math.max(1, Math.round(height * scale)));
  const pen = canvas.getContext('2d', { alpha: false });
  pen.imageSmoothingQuality = 'high';
  pen.drawImage(source, 0, 0, canvas.width, canvas.height);
  source.close();
  const made = new Uint8Array(await (await canvas.convertToBlob({ type: 'image/jpeg', quality })).arrayBuffer());
  if (made.length > contents.length * gain) return null;
  const after = dict.clone(context);
  after.delete(name('DecodeParms'));
  after.set(name('Filter'), name('DCTDecode'));
  after.set(name('Width'), PDFNumber.of(canvas.width));
  after.set(name('Height'), PDFNumber.of(canvas.height));
  if (colours === 1) after.set(name('ColorSpace'), name('DeviceRGB'));
  return PDFRawStream.of(after, made);
}

/* ---- pictures to a PDF ---- */

export const PAPERS = { fit: null, a4: [595.28, 841.89], letter: [612, 792] };
/* The place and size of a picture w x h on its page. */
export function layOut(w, h, { paper = 'fit', margin = 0 }) {
  if (!PAPERS[paper]) {
    const scale = Math.min(0.75, 841.89 / Math.max(w, h)); // 96 pixels an inch, at most as long as A4
    return { page: [w * scale + 2 * margin, h * scale + 2 * margin], x: margin, y: margin, w: w * scale, h: h * scale };
  }
  const page = w > h ? [...PAPERS[paper]].reverse() : PAPERS[paper];
  const scale = Math.min((page[0] - 2 * margin) / w, (page[1] - 2 * margin) / h);
  return { page, x: (page[0] - w * scale) / 2, y: (page[1] - h * scale) / 2, w: w * scale, h: h * scale };
}
/* The turn a camera wrote into the picture -> a PDF matrix for the unit square. */
const TURNS = { 1: [1, 0, 0, 1, 0, 0], 2: [-1, 0, 0, 1, 1, 0], 3: [-1, 0, 0, -1, 1, 1], 4: [1, 0, 0, -1, 0, 1], 5: [0, -1, -1, 0, 1, 1], 6: [0, -1, 1, 0, 0, 1], 7: [0, 1, 1, 0, 0, 0], 8: [0, 1, -1, 0, 1, 0] };

async function pictureStream(context, bytes, file) {
  const jpeg = readJpeg(bytes);
  if (jpeg && jpeg.bits === 8 && [1, 3].includes(jpeg.components)) { // the file goes in as it is, without losing anything
    const device = jpeg.components === 3 ? 'DeviceRGB' : 'DeviceGray';
    const fits = jpeg.profile && new TextDecoder('latin1').decode(jpeg.profile.subarray(16, 20)) === (jpeg.components === 3 ? 'RGB ' : 'GRAY');
    const space = fits ? context.obj(['ICCBased', context.register(PDFRawStream.of(context.obj({ N: jpeg.components, Alternate: device, Filter: 'FlateDecode' }), await deflate(jpeg.profile)))]) : name(device);
    const dict = context.obj({ Type: 'XObject', Subtype: 'Image', Width: jpeg.width, Height: jpeg.height, ColorSpace: space, BitsPerComponent: 8, Filter: 'DCTDecode' });
    return { ref: context.register(PDFRawStream.of(dict, bytes)), width: jpeg.width, height: jpeg.height, turn: jpeg.turn };
  }
  const known = inspectImage(bytes);
  let source;
  try { source = await createImageBitmap(known ? new Blob([bytes], { type: known.type }) : file); } catch (err) { throw new Error(`${file.name}: this browser cannot read this kind of picture.${/\.hei[cf]$/i.test(file.name) ? ' Safari can read HEIC, or save the photo as JPEG first.' : ''}`); }
  const { width, height } = source;
  if (width * height > MOST_PIXELS) throw new Error(`${file.name} has more than ${MOST_PIXELS / 1e6} million pixels.`);
  const canvas = new OffscreenCanvas(width, height);
  const pen = canvas.getContext('2d', { willReadFrequently: true });
  pen.drawImage(source, 0, 0);
  source.close();
  const { data } = pen.getImageData(0, 0, width, height);
  const row = width * 3;
  const colour = new Uint8Array((row + 1) * height);
  const clear = new Uint8Array(width * height);
  let seen = false;
  const at = (x, y, c) => data[(y * width + x) * 4 + c];
  for (let y = 0; y < height; y += 1) {
    let to = y * (row + 1);
    colour[to] = 4;
    for (let x = 0; x < width; x += 1) {
      for (let c = 0; c < 3; c += 1) { to += 1; colour[to] = at(x, y, c) - paeth(x ? at(x - 1, y, c) : 0, y ? at(x, y - 1, c) : 0, x && y ? at(x - 1, y - 1, c) : 0); }
      const alpha = at(x, y, 3);
      clear[y * width + x] = alpha;
      if (alpha !== 255) seen = true;
    }
  }
  const size = { Type: 'XObject', Subtype: 'Image', Width: width, Height: height, BitsPerComponent: 8, Filter: 'FlateDecode' };
  const mask = seen ? { SMask: context.register(PDFRawStream.of(context.obj({ ...size, ColorSpace: 'DeviceGray' }), await deflate(clear))) } : {};
  const dict = context.obj({ ...size, ...mask, ColorSpace: 'DeviceRGB', DecodeParms: { Predictor: 15, Colors: 3, Columns: width } });
  return { ref: context.register(PDFRawStream.of(dict, await deflate(colour))), width, height, turn: 1 };
}

export async function picturesToPdf(files, options, progress = () => {}) {
  const context = PDFContext.create();
  const tree = context.nextRef();
  const pages = [];
  const n = (value) => Number(value.toFixed(3));
  for (const file of files) {
    const { ref, width, height, turn } = await pictureStream(context, new Uint8Array(await file.arrayBuffer()), file);
    const [w, h] = turn > 4 ? [height, width] : [width, height];
    const place = layOut(w, h, options);
    const content = `q ${n(place.w)} 0 0 ${n(place.h)} ${n(place.x)} ${n(place.y)} cm ${TURNS[turn].join(' ')} cm /P Do Q`;
    const stream = context.register(PDFRawStream.of(context.obj({}), new TextEncoder().encode(content)));
    pages.push(context.register(context.obj({ Type: 'Page', Parent: tree, MediaBox: [0, 0, ...place.page.map(n)], Resources: { XObject: { P: ref } }, Contents: stream })));
    progress(pages.length / files.length);
  }
  context.assign(tree, context.obj({ Type: 'Pages', Kids: pages, Count: pages.length }));
  context.trailerInfo.Root = context.register(context.obj({ Type: 'Catalog', Pages: tree }));
  context.trailerInfo.Info = context.register(context.obj({ Producer: PDFString.of('Exportly') }));
  return { bytes: await save(context), pages: pages.length };
}
