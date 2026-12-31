/* The PDF tools at work. Files are read here, so a large one does not freeze the page. */
import { zip } from '../formats/zip.js';
import { answer } from './answer.js';
import { assemble, openPdf, readPages, shrink } from './pdf.js';
import { picturesToPdf, redraw } from './pictures.js';

const open = async (file) => { try { return await openPdf(new Uint8Array(await file.arrayBuffer())); } catch (err) { throw new Error(`${file.name}: ${err.message}`); } };
const pdf = (bytes) => new Blob([bytes], { type: 'application/pdf' });
const base = (file) => file.name.replace(/\.pdf$/i, '');
const MOST_FILES = 1000;
export const LEVELS = { same: null, balanced: { dpi: 150, quality: 0.75 }, small: { dpi: 100, quality: 0.55 } };

answer({
  async inspect({ file }) {
    if (!file.size) throw new Error('This file is empty.');
    return { pages: (await openPdf(new Uint8Array(await file.arrayBuffer()))).pages.length };
  },
  async merge({ files, bookmarks }, progress) {
    const parts = [];
    for (const file of files) {
      const read = await open(file);
      parts.push({ pdf: read, pages: read.pages.map((_, i) => i), label: bookmarks ? base(file) : '' });
      progress((parts.length / files.length) * 0.6);
    }
    const { bytes, notes } = await assemble(parts, { title: base(files[0]), progress: (done) => progress(0.6 + done * 0.3) });
    return { blob: pdf(bytes), notes, pages: parts.reduce((sum, { pages }) => sum + pages.length, 0) };
  },
  async split({ file, mode, pages, every }, progress) {
    const read = await open(file);
    const count = read.pages.length;
    let groups;
    if (mode === 'every') groups = Array.from({ length: Math.ceil(count / every) }, (_, i) => Array.from({ length: Math.min(every, count - i * every) }, (__, k) => i * every + k));
    else { groups = readPages(pages, count); if (mode === 'one') groups = [groups.flat()]; }
    if (groups.length > MOST_FILES) throw new Error(`That would make ${groups.length} files. The limit is ${MOST_FILES}.`);
    const notes = new Set();
    const made = [];
    const taken = new Set();
    for (const group of groups) {
      const result = await assemble([{ pdf: read, pages: group }], { keepInfo: true });
      result.notes.forEach((note) => notes.add(note));
      const range = mode === 'one' ? 'pages' : `page-${group[0] + 1}${group.length > 1 ? `-${group.at(-1) + 1}` : ''}`;
      let name = `${base(file)}-${range}.pdf`;
      for (let i = 2; taken.has(name); i += 1) name = `${base(file)}-${range}-${i}.pdf`;
      taken.add(name);
      made.push({ name, data: result.bytes });
      progress((made.length / groups.length) * 0.95);
    }
    if (made.length === 1) return { blob: pdf(made[0].data), name: made[0].name, files: 1, pages: groups[0].length, notes: [...notes] };
    return { blob: new Blob([await zip(made)], { type: 'application/zip' }), name: `${base(file)}-split.zip`, files: made.length, pages: groups.flat().length, notes: [...notes] };
  },
  async compress({ file, level }, progress) {
    if (LEVELS[level] && typeof OffscreenCanvas === 'undefined') throw new Error('This browser is too old to change pictures. Update it, or choose “Without any change”.');
    const { bytes, ...rest } = await shrink(new Uint8Array(await file.arrayBuffer()), { level: LEVELS[level], redraw, progress: (done) => progress(done * 0.9) });
    return { ...rest, before: file.size, blob: pdf(bytes) };
  },
  async pictures({ files, paper, margin }, progress) {
    if (typeof OffscreenCanvas === 'undefined') throw new Error('This browser is too old for this tool. Update it and try again.');
    const { bytes, pages } = await picturesToPdf(files, { paper, margin }, (done) => progress(done * 0.95));
    return { blob: pdf(bytes), pages, notes: [] };
  }
});
