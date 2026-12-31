/* Joining, splitting and shrinking PDF files. The files are made here with pdf-lib and read back by hand. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { PDFArray, PDFDict, PDFDocument, PDFHexString, PDFName, PDFRawStream, PDFRef } from 'pdf-lib';
import { assemble, openPdf, readPages, shrink } from '../src/tools/pdf.js';
import { layOut, readJpeg, unpredict } from '../src/tools/pictures.js';

const name = (text) => PDFName.of(text);

/* Pages with a text, a link to the next page by name, a bookmark, a form field and a layer that is off. */
async function sample(label, count) {
  const pdf = await PDFDocument.create();
  const { context } = pdf;
  pdf.setTitle(`${label} title`);
  const pages = Array.from({ length: count }, () => pdf.addPage([300, 400]));
  pages.forEach((page, i) => {
    page.drawText(`${label} ${i + 1}`, { x: 20, y: 350 });
    const link = context.register(context.obj({ Type: 'Annot', Subtype: 'Link', Rect: [0, 0, 50, 50], Dest: PDFHexString.fromText(`p${(i + 1) % count}`) }));
    page.node.set(name('Annots'), context.obj([link]));
    const field = pdf.getForm().createTextField(`field${i}`);
    field.setText(`secret ${label}${i}`);
    field.addToPage(page, { x: 20, y: 200, width: 100, height: 20 });
  });
  pdf.catalog.set(name('Names'), context.obj({ Dests: { Names: pages.flatMap((page, i) => [PDFHexString.fromText(`p${i}`), context.obj({ D: [page.ref, 'Fit'] })]) } }));
  const outline = context.nextRef();
  const items = pages.map(() => context.nextRef());
  pages.forEach((page, i) => context.assign(items[i], context.obj({ Title: PDFHexString.fromText(`${label} part ${i + 1}`), Parent: outline, Dest: [page.ref, 'Fit'], ...(i && { Prev: items[i - 1] }), ...(i < count - 1 && { Next: items[i + 1] }) })));
  context.assign(outline, context.obj({ First: items[0], Last: items.at(-1), Count: count }));
  pdf.catalog.set(name('Outlines'), outline);
  const layer = context.register(context.obj({ Type: 'OCG', Name: PDFHexString.fromText(label) }));
  pdf.catalog.set(name('OCProperties'), context.obj({ OCGs: [layer], D: { OFF: [layer] } }));
  return pdf.save();
}

/* What a reader finds in a file. */
async function look(bytes) {
  const pdf = await PDFDocument.load(bytes, { updateMetadata: false });
  const { context, catalog } = pdf;
  const at = (ref) => pdf.getPages().findIndex((page) => page.ref === ref);
  const links = pdf.getPages().map((page) => page.node.Annots().asArray().map((ref) => context.lookup(ref)).filter((annot) => annot.get(name('Subtype')) === name('Link')).map((annot) => { const place = annot.get(name('Dest')); return place instanceof PDFArray ? at(place.get(0)) : null; })[0]);
  const read = (ref) => { const list = []; for (let next = ref; next;) { const node = context.lookup(next); list.push([node.lookup(name('Title')).decodeText(), node.get(name('Dest')) ? at(node.get(name('Dest')).get(0)) : null, ...(node.get(name('First')) ? [read(node.get(name('First')))] : [])]); next = node.get(name('Next')); } return list; };
  const outlines = catalog.lookup(name('Outlines'));
  const fields = Object.fromEntries(pdf.getForm().getFields().map((field) => [field.getName(), field.getText()]));
  const layers = catalog.lookup(name('OCProperties'));
  return { pages: pdf.getPageCount(), links, bookmarks: outlines ? read(outlines.get(name('First'))) : [], fields, off: layers ? layers.lookup(name('D')).lookup(name('OFF')).size() : 0, title: pdf.getTitle(), pdf };
}
const all = (pdf) => pdf.pages.map((_, i) => i);
/* Every object and stream as text, to look for something that should be gone. */
async function everything(bytes) {
  const { context } = await PDFDocument.load(bytes, { updateMetadata: false });
  return context.enumerateIndirectObjects().map(([, object]) => (object instanceof PDFDict ? object.toString() : '')).join('\n');
}

test('joined files keep links, bookmarks, form entries and hidden layers', async () => {
  const [a, b] = [await openPdf(await sample('A', 3)), await openPdf(await sample('B', 2))];
  const { bytes, notes } = await assemble([{ pdf: a, pages: all(a), label: 'first' }, { pdf: b, pages: all(b), label: 'second' }], { title: 'Both' });
  const found = await look(bytes);
  assert.deepEqual([found.pages, found.links, found.off, found.title, notes], [5, [1, 2, 0, 4, 3], 2, 'Both', []]);
  assert.deepEqual(found.bookmarks, [['first', 0, [['A part 1', 0], ['A part 2', 1], ['A part 3', 2]]], ['second', 3, [['B part 1', 3], ['B part 2', 4]]]]);
  assert.deepEqual(found.fields, { field0: 'secret A0', field1: 'secret A1', field2: 'secret A2', field0_2: 'secret B0', field1_2: 'secret B1' }, 'equal names stay apart');
});

test('pages taken out carry nothing of the others, in the order that was asked for', async () => {
  const pdf = await openPdf(await sample('A', 4));
  const { bytes } = await assemble([{ pdf, pages: [3, 1, 1] }], { keepInfo: true });
  const found = await look(bytes);
  assert.deepEqual([found.pages, found.title, Object.values(found.fields).sort()], [3, 'A title', ['secret A1', 'secret A3']]);
  assert.deepEqual(found.bookmarks, [['A part 2', 1], ['A part 4', 0]]);
  const text = await everything(bytes);
  const hex = (value) => PDFHexString.fromText(value).toString();
  assert.ok(text.includes(hex('secret A1')) && !text.includes(hex('secret A0')) && !text.includes(hex('secret A2')), 'no form entry of another page is left');
});

test('a stream is read to its last byte when its length is in another object', async () => {
  const data = 'ab endstream cd\n'; // a guess would stop at the word, or drop the line break
  const file = `%PDF-1.4\n1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 9 9] /Contents 4 0 R >>\nendobj\n4 0 obj\n<< /Length 5 0 R >>\nstream\n${data}\nendstream\nendobj\n5 0 obj\n${data.length}\nendobj\ntrailer\n<< /Root 1 0 R >>\n%%EOF`;
  const pdf = await openPdf(new TextEncoder().encode(file));
  assert.equal(new TextDecoder().decode(pdf.context.lookup(PDFRef.of(4)).contents), data);
});

test('what is not a usable PDF is refused with a reason', async () => {
  await assert.rejects(openPdf(new TextEncoder().encode('hello')), /not a PDF/);
  await assert.rejects(openPdf(new TextEncoder().encode('%PDF-1.4\nhello')), /damaged|No pages/);
  const locked = new TextDecoder('latin1').decode(await (await PDFDocument.create()).save({ useObjectStreams: false, addDefaultPage: true })).replace('/Root', '/Encrypt << /Filter /Standard >> /Root');
  await assert.rejects(openPdf(Uint8Array.from(locked, (sign) => sign.charCodeAt(0))), /protected/);
});

test('page numbers are read as people write them', () => {
  assert.deepEqual(readPages('1-3, 5, 8-', 9), [[0, 1, 2], [4], [7, 8]]);
  assert.deepEqual(readPages(' 1 – 2 ; 4  -2 ', 9), [[0, 1], [3, 2, 1]]);
  assert.deepEqual(readPages('3-1,-2', 9), [[2, 1, 0], [0, 1]]);
  for (const [text, message] of [['', /Write the pages/], ['0', /no page 0/], ['2-12', /no page 12.*9 pages/], ['two', /not a page/], ['1-2-3', /not a page/], ['-', /not a page/]]) assert.throws(() => readPages(text, 9), message, text);
});

test('shrinking without change removes leftovers and doubles, and never makes a file larger', async () => {
  const pdf = await PDFDocument.create();
  const { context } = pdf;
  const noise = Uint8Array.from({ length: 40000 }, (_, i) => (i * 7919) % 251);
  const stream = () => context.register(PDFRawStream.of(context.obj({ Mark: 1 }), noise.slice()));
  for (let i = 0; i < 3; i += 1) pdf.addPage().node.set(name('Extra'), stream());
  stream(); // nothing points to this one
  const before = await pdf.save();
  const { bytes, smaller, pages } = await shrink(before);
  assert.ok(smaller && bytes.length < before.length / 4 && pages === 3);
  const after = await PDFDocument.load(bytes);
  const refs = after.getPages().map((page) => page.node.get(name('Extra')));
  assert.ok(refs[0] instanceof PDFRef && refs.every((ref) => ref === refs[0]), 'equal streams are stored once');
  const again = await shrink(bytes);
  assert.equal(again.smaller, false);
  assert.equal(again.bytes, bytes, 'the original comes back');
});

test('pictures: rows are decoded, turns are read and pages are laid out', () => {
  assert.deepEqual([...unpredict(Uint8Array.of(1, 5, 1, 2, 1, 1), 15, 1, 2, 2)], [5, 6, 6, 7]);
  assert.deepEqual([...unpredict(Uint8Array.of(4, 3, 1, 4, 1, 1), 12, 1, 2, 2)], [3, 4, 4, 5]);
  assert.equal(unpredict(new Uint8Array(3), 15, 1, 2, 2), null);
  const exif = [0xff, 0xe1, 0, 34, ...Buffer.from('Exif\0\0II*\0\x08\0\0\0\x01\0\x12\x01\x03\0\x01\0\0\0\x06\0\0\0\0\0\0\0', 'latin1')];
  const jpeg = Uint8Array.from([0xff, 0xd8, ...exif, 0xff, 0xc0, 0, 17, 8, 0, 20, 0, 30, 3, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0xff, 0xda, 0, 2]);
  const { width, height, components, turn } = readJpeg(jpeg);
  assert.deepEqual([width, height, components, turn], [30, 20, 3, 6]);
  assert.equal(readJpeg(Uint8Array.of(1, 2, 3, 4)), null);
  const { page, x, w, h } = layOut(400, 200, { paper: 'a4', margin: 28 });
  assert.ok(page[0] > page[1] && Math.abs(x - 28) < 0.01 && Math.abs(w / h - 2) < 0.001);
});
