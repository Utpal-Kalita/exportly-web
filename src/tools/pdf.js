/* Reads, joins, splits and shrinks PDF files. pdf-lib reads and writes the file; everything about pages is here,
 * because its own page copying loses links between pages, bookmarks, form fields and hidden layers.
 * Runs in a worker (pdf-worker.js). */
import { PDFArray, PDFContext, PDFDict, PDFHexString, PDFInvalidObject, PDFName, PDFNull, PDFNumber, PDFParser, PDFRawStream, PDFRef, PDFStream, PDFStreamWriter, PDFString, decodePDFRawStream } from 'pdf-lib';

export const name = (text) => PDFName.of(text);
const isText = (value) => value instanceof PDFString || value instanceof PDFHexString;
const MOST_BOOKMARKS = 20000;

/* ---- reading ---- */

/* The numbers that stand alone in an object, by its name: "12 0 obj 3620 endobj". */
function loneNumbers(bytes) {
  const found = new Map();
  const decoder = new TextDecoder('latin1');
  const STEP = 8e6;
  for (let from = 0; from < bytes.length; from += STEP) for (const [, object, version, value] of decoder.decode(bytes.subarray(from, from + STEP + 100)).matchAll(/(\d{1,10})\s+(\d{1,5})\s+obj\s+(\d{1,10})\s+endobj/g)) found.set(`${object} ${version} R`, Number(value));
  return found;
}
/* Where a stream's length is in another object, pdf-lib guesses the end from the bytes, and cuts off a last byte that
 * looks like a line break or stops at a word in the data. This tells it the length; it still checks that it is right. */
class Reader extends PDFParser {
  constructor(bytes) { super(bytes, Infinity); this.lengths = loneNumbers(bytes); }
  parseDict() {
    const dict = super.parseDict();
    const length = dict instanceof PDFDict && dict.get(name('Length'));
    if (length instanceof PDFRef && this.lengths.has(length.toString())) dict.set(name('Length'), PDFNumber.of(this.lengths.get(length.toString())));
    return dict;
  }
}

export async function openPdf(bytes) {
  const start = new TextDecoder('latin1').decode(bytes.subarray(0, 1024));
  if (!start.includes('%PDF-')) throw new Error('This is not a PDF file.');
  let context;
  const { warn } = console;
  console.warn = () => {}; // pdf-lib reports each damaged object there
  try { context = await new Reader(bytes).parseDocument(); } catch (err) { throw new Error('This PDF is damaged and cannot be read.'); } finally { console.warn = warn; }
  if (context.trailerInfo.Encrypt) throw new Error('This PDF is protected. If you may change it, save a copy without protection in your PDF program first.');
  const root = context.lookup(context.trailerInfo.Root);
  if (!(root instanceof PDFDict)) throw new Error('This PDF is damaged and cannot be read.');
  const pages = pagesOf(context, root);
  if (!pages.length) throw new Error('No pages were found in this PDF.');
  return { context, root, pages };
}

const INHERITED = ['Resources', 'MediaBox', 'CropBox', 'Rotate'].map(name);
/* Every page in order: { ref, dict, inherited }. */
function pagesOf(context, root) {
  const pages = [];
  const seen = new Set();
  const stack = [{ value: root.get(name('Pages')), inherited: new Map() }];
  while (stack.length) {
    const { value, inherited } = stack.pop();
    const dict = context.lookup(value);
    if (!(dict instanceof PDFDict) || (seen.has(dict) && dict.get(name('Kids')))) continue;
    seen.add(dict);
    const kids = context.lookup(dict.get(name('Kids')));
    if (kids instanceof PDFArray) {
      const below = new Map(inherited);
      for (const key of INHERITED) if (dict.get(key)) below.set(key, dict.get(key));
      for (let i = kids.size() - 1; i >= 0; i -= 1) stack.push({ value: kids.get(i), inherited: below });
    } else pages.push({ ref: value instanceof PDFRef ? value : null, dict, inherited });
  }
  return pages;
}

/* The places a PDF gives a name to, for links and bookmarks. */
function namedPlaces({ context, root }) {
  const places = new Map();
  const old = context.lookup(root.get(name('Dests')));
  if (old instanceof PDFDict) for (const [key, value] of old.entries()) places.set(key.decodeText(), value);
  const names = context.lookup(root.get(name('Names')));
  const stack = names instanceof PDFDict ? [names.get(name('Dests'))] : [];
  const seen = new Set();
  while (stack.length) {
    const node = context.lookup(stack.pop());
    if (!(node instanceof PDFDict) || seen.has(node)) continue;
    seen.add(node);
    const kids = context.lookup(node.get(name('Kids')));
    if (kids instanceof PDFArray) stack.push(...kids.asArray());
    const pairs = context.lookup(node.get(name('Names')));
    if (pairs instanceof PDFArray) for (let i = 0; i + 1 < pairs.size(); i += 2) { const key = context.lookup(pairs.get(i)); if (isText(key)) places.set(key.decodeText(), pairs.get(i + 1)); }
  }
  /* A named or direct place -> its array, or null. */
  return (given) => {
    let place = context.lookup(given);
    if (isText(place) || place instanceof PDFName) place = context.lookup(places.get(place.decodeText()));
    if (place instanceof PDFDict) place = context.lookup(place.get(name('D')));
    return place instanceof PDFArray ? place : null;
  };
}

function bookmarksOf({ context, root }, placeOf) {
  const seen = new Set();
  const read = (first) => {
    const list = [];
    for (let at = first; at && seen.size < MOST_BOOKMARKS;) {
      const node = context.lookup(at);
      if (!(node instanceof PDFDict) || seen.has(node)) break;
      seen.add(node);
      const title = context.lookup(node.get(name('Title')));
      const action = context.lookup(node.get(name('A')));
      const place = node.get(name('Dest')) || (action instanceof PDFDict && action.get(name('S')) === name('GoTo') ? action.get(name('D')) : undefined);
      const count = context.lookup(node.get(name('Count')));
      list.push({ title: isText(title) ? title.decodeText() : '', place: place ? placeOf(place) : null, open: count instanceof PDFNumber && count.asNumber() > 0, children: node.get(name('First')) ? read(node.get(name('First'))) : [] });
      at = node.get(name('Next'));
    }
    return list;
  };
  const outlines = context.lookup(root.get(name('Outlines')));
  return outlines instanceof PDFDict ? read(outlines.get(name('First'))) : [];
}

/* ---- copying ---- */

const LEFT_OUT = new Set(['Parent', 'StructParents', 'B', 'Thumb', 'PieceInfo'].map(name));

/* Copies what the chosen pages need, and nothing that only the others use. */
class Copier {
  constructor(source, target, chosen) {
    this.source = source;
    this.context = source.context;
    this.target = target;
    this.map = new Map();
    this.queue = [];
    this.placeOf = namedPlaces(source);
    this.damaged = 0;
    const kept = new Set(chosen);
    this.widgets = new Set(); // form fields that can be seen on the chosen pages
    for (const page of source.pages) if (page.ref) this.map.set(page.ref, PDFNull);
    for (const page of source.pages) {
      const annots = this.context.lookup(page.dict.get(name('Annots')));
      if (!(annots instanceof PDFArray)) continue;
      for (const ref of annots.asArray()) if (ref instanceof PDFRef) { if (kept.has(page)) this.widgets.add(ref); else if (!this.widgets.has(ref)) this.map.set(ref, PDFNull); }
    }
    for (const ref of this.widgets) this.map.delete(ref);
    this.pages = new Map();
    for (const page of kept) { const ref = target.nextRef(); this.pages.set(page, ref); if (page.ref) this.map.set(page.ref, ref); }
  }
  copy(value) {
    if (value instanceof PDFRef) {
      if (!this.map.has(value)) {
        const found = this.context.lookup(value);
        if (found === undefined || found === PDFNull) this.map.set(value, PDFNull);
        else if (found instanceof PDFDict && found.get(name('Type')) === name('Pages')) this.map.set(value, PDFNull);
        else { this.map.set(value, this.target.nextRef()); this.queue.push(value); }
      }
      return this.map.get(value);
    }
    if (value instanceof PDFDict) return this.dict(value);
    if (value instanceof PDFArray) return this.array(value);
    if (value instanceof PDFRawStream) return PDFRawStream.of(this.dict(value.dict), value.contents);
    if (value instanceof PDFInvalidObject || value instanceof PDFStream) { this.damaged += 1; return PDFNull; }
    return value; // numbers, names and text do not change
  }
  array(from, skipGone = false) {
    const to = PDFArray.withContext(this.target);
    for (const item of from.asArray()) { const copied = this.copy(item); if (!skipGone || copied !== PDFNull) to.push(copied); }
    return to;
  }
  dict(from, without) {
    const to = PDFDict.withContext(this.target);
    const jump = from.get(name('S')) === name('GoTo');
    for (const [key, value] of from.entries()) {
      if (without && without.has(key)) continue;
      if ((key === name('Dest') || (jump && key === name('D'))) && !(value instanceof PDFArray)) { // names are not unique in the new file
        const place = this.placeOf(value);
        if (place) to.set(key, this.array(place));
        continue;
      }
      if (key === name('StructParent')) continue;
      const whole = key === name('Kids') || key === name('Annots') ? this.context.lookup(value) : null;
      const copied = whole instanceof PDFArray ? this.array(whole, true) : this.copy(value);
      if (copied !== PDFNull) to.set(key, copied);
    }
    return to;
  }
  page(page, ref = this.pages.get(page)) {
    const dict = this.dict(page.dict, LEFT_OUT);
    for (const [key, value] of page.inherited) if (!page.dict.get(key)) dict.set(key, this.copy(value));
    if (!dict.get(name('MediaBox'))) dict.set(name('MediaBox'), this.target.obj([0, 0, 612, 792]));
    this.target.assign(ref, dict);
    return dict;
  }
  finish() { while (this.queue.length) { const ref = this.queue.pop(); this.target.assign(this.map.get(ref), this.copy(this.context.lookup(ref))); } }
}

/* What belongs to the whole document and must follow its pages: form fields and layers. */
class Shared {
  constructor(target) { this.target = target; this.fields = []; this.names = new Set(); this.form = null; this.layers = { all: [], off: [], order: [], auto: [] }; this.notes = new Set(); }
  addForm(copier) {
    const { context, root } = copier.source;
    const form = context.lookup(root.get(name('AcroForm')));
    if (!(form instanceof PDFDict)) return;
    const seen = new Set();
    const isShown = (ref) => {
      if (copier.widgets.has(ref)) return true;
      const dict = context.lookup(ref);
      if (!(dict instanceof PDFDict) || seen.has(dict)) return false;
      seen.add(dict);
      const kids = context.lookup(dict.get(name('Kids')));
      const shown = kids instanceof PDFArray ? kids.asArray().map(isShown).includes(true) : false;
      if (!shown && ref instanceof PDFRef) copier.map.set(ref, PDFNull);
      return shown;
    };
    const fields = context.lookup(form.get(name('Fields')));
    const shown = fields instanceof PDFArray ? fields.asArray().filter((ref) => ref instanceof PDFRef && isShown(ref)) : [];
    if (!shown.length) return;
    const flags = context.lookup(form.get(name('SigFlags')));
    if (flags instanceof PDFNumber && flags.asNumber() & 1) this.notes.add('A digital signature is only valid in the original file. In the new file it is just a picture.');
    for (const ref of shown) {
      const copied = copier.copy(ref);
      const title = context.lookup(context.lookup(ref).get(name('T')));
      const label = isText(title) ? title.decodeText() : '';
      let free = label;
      for (let i = 2; this.names.has(free); i += 1) free = `${label}_${i}`; // equal names would share one value
      this.names.add(free);
      this.fields.push({ ref: copied, rename: free === label ? null : free });
    }
    const resources = context.lookup(form.get(name('DR')));
    if (!this.form) {
      this.form = PDFDict.withContext(this.target);
      for (const key of ['DA', 'Q', 'NeedAppearances'].map(name)) if (form.get(key)) this.form.set(key, copier.copy(form.get(key)));
      this.form.set(name('DR'), PDFDict.withContext(this.target));
    }
    if (resources instanceof PDFDict) for (const [kind, value] of resources.entries()) {
      const from = context.lookup(value);
      const all = this.form.get(name('DR'));
      if (!(from instanceof PDFDict)) { if (!all.get(kind)) all.set(kind, copier.copy(value)); continue; }
      if (!all.get(kind)) all.set(kind, PDFDict.withContext(this.target));
      const to = all.get(kind);
      if (to instanceof PDFDict) for (const [key, entry] of from.entries()) if (!to.get(key)) to.set(key, copier.copy(entry));
    }
  }
  addLayers(copier) {
    const { context, root } = copier.source;
    const layers = context.lookup(root.get(name('OCProperties')));
    if (!(layers instanceof PDFDict)) return;
    const refs = (dict, key) => { const list = dict instanceof PDFDict ? context.lookup(dict.get(name(key))) : null; return list instanceof PDFArray ? list.asArray() : []; };
    const usual = context.lookup(layers.get(name('D')));
    const all = refs(layers, 'OCGs');
    const base = usual instanceof PDFDict && usual.get(name('BaseState')) === name('OFF');
    const on = refs(usual, 'ON');
    const add = (list, items) => list.push(...items.map((item) => copier.copy(item)));
    add(this.layers.all, all);
    add(this.layers.off, base ? all.filter((ref) => !on.includes(ref)) : refs(usual, 'OFF'));
    add(this.layers.order, refs(usual, 'Order'));
    add(this.layers.auto, refs(usual, 'AS'));
  }
  finish(root) {
    if (this.form) {
      for (const { ref, rename } of this.fields) if (rename) this.target.lookup(ref).set(name('T'), PDFHexString.fromText(rename));
      this.form.set(name('Fields'), this.target.obj(this.fields.map(({ ref }) => ref)));
      root.set(name('AcroForm'), this.target.register(this.form));
    }
    const { all, off, order, auto } = this.layers;
    if (all.length) root.set(name('OCProperties'), this.target.obj({ OCGs: all, D: { OFF: off, Order: order, AS: auto } }));
  }
}

function writeBookmarks(context, root, list) {
  if (!list.length) return;
  const write = (items, parent) => {
    const refs = items.map(() => context.nextRef());
    let visible = 0;
    items.forEach((item, i) => {
      const dict = context.obj({ Title: PDFHexString.fromText(item.title), Parent: parent, ...(item.place && { Dest: item.place }), ...(i && { Prev: refs[i - 1] }), ...(i < refs.length - 1 && { Next: refs[i + 1] }) });
      visible += 1;
      if (item.children.length) {
        const below = write(item.children, refs[i]);
        dict.set(name('First'), below.first); dict.set(name('Last'), below.last); dict.set(name('Count'), PDFNumber.of(item.open ? below.visible : -below.visible));
        if (item.open) visible += below.visible;
      }
      context.assign(refs[i], dict);
    });
    return { first: refs[0], last: refs.at(-1), visible };
  };
  const ref = context.nextRef();
  const { first, last, visible } = write(list, ref);
  context.assign(ref, context.obj({ Type: 'Outlines', First: first, Last: last, Count: visible }));
  root.set(name('Outlines'), ref);
}

const TITLE_KEYS = ['Title', 'Author', 'Subject', 'Keywords'];
export const save = async (context) => PDFStreamWriter.forContext(context, Infinity, true, 50).serializeToBuffer();

/* parts: [{ pdf, pages: indexes, label }] -> { bytes, notes }. A label puts a bookmark in front of the part. */
export async function assemble(parts, { title, keepInfo = false, progress = () => {} } = {}) {
  const context = PDFContext.create();
  const tree = context.nextRef();
  const root = context.obj({ Type: 'Catalog', Pages: tree });
  const shared = new Shared(context);
  const refs = [];
  const bookmarks = [];
  let damaged = 0;
  parts.forEach(({ pdf, pages: indexes, label }, number) => {
    const chosen = indexes.map((index) => pdf.pages[index]);
    const copier = new Copier(pdf, context, chosen);
    shared.addForm(copier);
    shared.addLayers(copier);
    const used = new Set();
    const first = refs.length;
    for (const page of chosen) {
      const ref = used.has(page) ? context.nextRef() : copier.pages.get(page); // a page may be chosen twice
      used.add(page);
      const dict = copier.page(page, ref);
      dict.set(name('Parent'), tree);
      refs.push(ref);
    }
    const keep = (list) => list.flatMap((item) => {
      const children = keep(item.children);
      const place = item.place && item.place.size() ? copier.array(item.place) : null;
      const there = place && place.get(0) instanceof PDFRef ? place : null;
      return there || children.length ? [{ ...item, place: there, children }] : [];
    });
    const own = keep(bookmarksOf(pdf, copier.placeOf));
    copier.finish();
    damaged += copier.damaged;
    if (label) bookmarks.push({ title: label, place: context.obj([refs[first], 'Fit']), open: parts.length < 12, children: own }); else bookmarks.push(...own);
    const names = pdf.context.lookup(pdf.root.get(name('Names')));
    if (names instanceof PDFDict && names.get(name('EmbeddedFiles'))) shared.notes.add('Files attached to a PDF are not in the new file.');
    if (number === 0 && pdf.root.get(name('Lang'))) root.set(name('Lang'), pdf.context.lookup(pdf.root.get(name('Lang'))));
    progress((number + 1) / parts.length);
  });
  shared.finish(root);
  writeBookmarks(context, root, bookmarks);
  if (bookmarks.length) root.set(name('PageMode'), name('UseOutlines'));
  context.assign(tree, context.obj({ Type: 'Pages', Kids: refs, Count: refs.length }));
  context.trailerInfo.Root = context.register(root);
  const info = context.obj({ Producer: PDFString.of('Exportly') });
  if (title) info.set(name('Title'), PDFHexString.fromText(title));
  const old = keepInfo ? parts[0].pdf.context.lookup(parts[0].pdf.context.trailerInfo.Info) : null;
  if (old instanceof PDFDict) for (const key of TITLE_KEYS) { const value = parts[0].pdf.context.lookup(old.get(name(key))); if (isText(value)) info.set(name(key), value); }
  context.trailerInfo.Info = context.register(info);
  if (damaged) shared.notes.add('A part of the original was damaged and had to be left out. Compare the new file with it.');
  return { bytes: await save(context), notes: [...shared.notes] };
}

/* "1-3, 5, 8-" -> [[0, 1, 2], [4], [7, 8, ...]] */
export function readPages(text, count) {
  const parts = text.replace(/\s*[-–]\s*/g, '-').split(/[,;\s]+/).filter(Boolean);
  if (!parts.length) throw new Error('Write the pages you want, for example 1-3, 5.');
  return parts.map((part) => {
    const found = /^(\d+)?(-)?(\d+)?$/.exec(part);
    if (!found || (!found[1] && !found[3])) throw new Error(`“${part.slice(0, 20)}” is not a page or a range. Write, for example, 1-3, 5, 8-.`);
    const from = Number(found[1] || 1);
    const to = found[2] ? Number(found[3] || count) : from;
    for (const page of [from, to]) if (page < 1 || page > count) throw new Error(`There is no page ${page}. The file has ${count} page${count === 1 ? '' : 's'}.`);
    return Array.from({ length: Math.abs(to - from) + 1 }, (_, i) => (to >= from ? from + i : from - i) - 1);
  });
}

/* ---- shrinking ---- */

/* Everything the document can reach from its start. The rest is left from earlier versions of the file. */
function reachable(context) {
  const seen = new Set();
  const stack = [context.trailerInfo.Root, context.trailerInfo.Info];
  while (stack.length) {
    const value = stack.pop();
    if (value instanceof PDFRef) { if (!seen.has(value)) { seen.add(value); stack.push(context.lookup(value)); } }
    else if (value instanceof PDFDict) stack.push(...value.values());
    else if (value instanceof PDFArray) for (const item of value.asArray()) stack.push(item);
    else if (value instanceof PDFStream) stack.push(value.dict);
  }
  return seen;
}

async function through(bytes, stream) { return new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer()); }
export const deflate = (bytes) => through(bytes, new CompressionStream('deflate'));
export const inflate = async (bytes) => { try { return await through(bytes, new DecompressionStream('deflate')); } catch (err) { return null; } };

/* Two streams with the same bytes and description become one: fonts and logos in joined files. */
function shareEqual(context) {
  const groups = new Map();
  const same = new Map();
  for (const [ref, object] of context.enumerateIndirectObjects()) {
    if (!(object instanceof PDFRawStream) || object.contents.length < 200 || object.dict.get(name('Type')) === name('Metadata')) continue;
    const { contents } = object;
    let hash = contents.length;
    for (let i = 0, step = Math.max(1, contents.length >> 12); i < contents.length; i += step) hash = (Math.imul(hash, 31) + contents[i]) | 0;
    const key = `${hash} ${contents.length} ${object.dict.toString()}`;
    const group = groups.get(key) || groups.set(key, []).get(key);
    const twin = group.find((other) => other.contents.every((byte, i) => byte === contents[i]));
    if (twin) same.set(ref, twin.ref); else group.push({ ref, contents });
  }
  if (!same.size) return;
  const swap = (value) => {
    if (value instanceof PDFDict) { for (const [key, entry] of value.entries()) if (same.has(entry)) value.set(key, same.get(entry)); else swap(entry); }
    else if (value instanceof PDFArray) value.asArray().forEach((entry, i) => { if (same.has(entry)) value.set(i, same.get(entry)); else swap(entry); });
    else if (value instanceof PDFStream) swap(value.dict);
  };
  for (const [, object] of context.enumerateIndirectObjects()) swap(object);
  for (const ref of same.keys()) context.delete(ref);
}

export const filtersOf = (context, dict) => {
  const value = context.lookup(dict.get(name('Filter')));
  return value instanceof PDFName ? [value.decodeText()] : value instanceof PDFArray ? value.asArray().map((entry) => context.lookup(entry).decodeText()) : [];
};

/* Old programs write streams as text (ASCII85) or without packing. Takes those outer layers off, so that a JPEG below
 * becomes a plain JPEG and the rest can be packed well. */
const OUTER = ['LZWDecode', 'ASCII85Decode', 'ASCIIHexDecode', 'RunLengthDecode'];
function unwrap(context) {
  for (const [ref, object] of context.enumerateIndirectObjects()) {
    if (!(object instanceof PDFRawStream)) continue;
    const filters = filtersOf(context, object.dict);
    const inner = filters.findIndex((filter) => !OUTER.includes(filter));
    const outer = filters.slice(0, inner < 0 ? undefined : inner);
    if (!outer.length) continue;
    const given = context.lookup(object.dict.get(name('DecodeParms')));
    const rules = given instanceof PDFArray ? given.asArray().map((entry) => context.lookup(entry)) : given === undefined ? [] : [given];
    if (rules.slice(0, outer.length).some((rule) => rule instanceof PDFDict)) continue; // it is read in a special way
    try {
      const contents = decodePDFRawStream(PDFRawStream.of(context.obj({ Filter: outer }), object.contents)).decode();
      if (!contents.length) continue;
      const dict = object.dict.clone(context);
      const rest = filters.slice(outer.length);
      dict.delete(name('Filter'));
      dict.delete(name('DecodeParms'));
      if (rest.length) dict.set(name('Filter'), context.obj(rest));
      if (rules.slice(outer.length).some((rule) => rule instanceof PDFDict)) dict.set(name('DecodeParms'), context.obj(rules.slice(outer.length).map((rule) => (rule instanceof PDFDict ? rule : null))));
      context.assign(ref, PDFRawStream.of(dict, contents));
    } catch (err) { /* it stays as it was */ }
  }
}
async function pack(context) {
  for (const [ref, object] of context.enumerateIndirectObjects()) {
    if (!(object instanceof PDFRawStream) || object.contents.length < 100 || object.dict.get(name('Type')) === name('Metadata') || filtersOf(context, object.dict).length) continue;
    const packed = await deflate(object.contents);
    if (packed.length >= object.contents.length) continue;
    const dict = object.dict.clone(context);
    dict.set(name('Filter'), name('FlateDecode'));
    context.assign(ref, PDFRawStream.of(dict, packed));
  }
}

/* Pictures, each with the longest side in inches of the largest page that shows it. */
function picturesOf({ context, pages }) {
  const found = new Map();
  for (const { dict, inherited } of pages) {
    const get = (key) => context.lookup(dict.get(name(key)) || inherited.get(name(key)));
    const box = get('CropBox') || get('MediaBox');
    const sides = box instanceof PDFArray && box.size() === 4 ? box.asArray().map((side) => { const value = context.lookup(side); return value instanceof PDFNumber ? value.asNumber() : 0; }) : [0, 0, 612, 792];
    const unit = get('UserUnit');
    const inches = (Math.max(Math.abs(sides[2] - sides[0]), Math.abs(sides[3] - sides[1])) / 72) * (unit instanceof PDFNumber ? unit.asNumber() : 1);
    const seen = new Set();
    const stack = [get('Resources')];
    while (stack.length) {
      const resources = stack.pop();
      if (!(resources instanceof PDFDict) || seen.has(resources)) continue;
      seen.add(resources);
      for (const kind of ['XObject', 'Pattern']) {
        const objects = context.lookup(resources.get(name(kind)));
        if (!(objects instanceof PDFDict)) continue;
        for (const ref of objects.values()) {
          const object = context.lookup(ref);
          if (!(object instanceof PDFRawStream)) continue;
          if (object.dict.get(name('Subtype')) === name('Image')) { if (ref instanceof PDFRef) found.set(ref, Math.max(found.get(ref) || 0, inches)); } else stack.push(context.lookup(object.dict.get(name('Resources'))));
        }
      }
    }
  }
  return found;
}

/* level: { dpi, quality } or null to change nothing that can be seen. redraw(picture) comes from pictures.js. */
export async function shrink(bytes, { level = null, redraw, progress = () => {} } = {}) {
  const pdf = await openPdf(bytes);
  const { context } = pdf;
  const notes = [];
  const root = context.lookup(context.trailerInfo.Root);
  const form = context.lookup(root.get(name('AcroForm')));
  const flags = form instanceof PDFDict ? context.lookup(form.get(name('SigFlags'))) : null;
  if (flags instanceof PDFNumber && flags.asNumber() & 1) notes.push('This PDF has a digital signature. It is only valid in the original, so keep that file.');
  if (level) for (const { dict } of pdf.pages) for (const key of ['PieceInfo', 'Thumb']) dict.delete(name(key));
  unwrap(context);
  let changed = 0;
  if (level) {
    const pictures = [...picturesOf(pdf)];
    for (const [i, [ref, inches]] of pictures.entries()) {
      const better = await redraw(context, context.lookup(ref), { most: Math.max(200, Math.round(inches * level.dpi)), quality: level.quality });
      if (better) { context.assign(ref, better); changed += 1; }
      progress((i + 1) / (pictures.length + 1));
    }
  }
  const used = reachable(context);
  for (const [ref] of context.enumerateIndirectObjects()) if (!used.has(ref)) context.delete(ref);
  await pack(context);
  shareEqual(context);
  const out = await save(context);
  const smaller = out.length < bytes.length * 0.99;
  return { bytes: smaller ? out : bytes, smaller, pictures: changed, pages: pdf.pages.length, notes };
}

export { PDFArray, PDFContext, PDFDict, PDFName, PDFNumber, PDFRawStream, PDFString };
