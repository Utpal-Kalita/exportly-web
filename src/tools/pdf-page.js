/* The pages of the PDF tools: which files, which choices, and what to say about the result. */
import { count } from '../count.js';
import { $, number, size } from './frame.js';
import { PDF, onStart, takeFiles, work } from './files.js';

const base = (name) => name.replace(/\.[^.]+$/, '');
const pages = async ({ file }) => { const { pages: found } = await work.run('inspect', { file }); return count(found, 'page'); };
const PDFS = { accepts: PDF, refuse: 'this tool takes PDF files only.' };

const TOOLS = {
  merge() {
    const { files } = takeFiles({ ...PDFS, many: true, least: 2, inspect: pages });
    onStart(async (progress) => {
      const all = files();
      const { blob, notes, pages: total } = await work.run('merge', { files: all, bookmarks: $('bookmarks').checked }, progress);
      return { blob, notes, name: `${base(all[0].name)}-merged.pdf`, facts: `${count(total, 'page')} from ${count(all.length, 'file')}, ${size(blob.size)}` };
    });
  },
  split() {
    const mode = () => document.querySelector('[name=mode]:checked').value;
    const { files } = takeFiles({ ...PDFS, inspect: pages });
    const show = () => { $('pages-field').hidden = mode() === 'every'; $('every-field').hidden = mode() !== 'every'; };
    for (const radio of document.querySelectorAll('[name=mode]')) radio.onchange = show;
    show();
    onStart(async (progress) => {
      const every = Number($('every').value);
      if (mode() === 'every' && !(Number.isInteger(every) && every > 0)) throw new Error('Write how many pages each file should have, for example 1.');
      const { blob, name, notes, files: made, pages: total } = await work.run('split', { file: files()[0], mode: mode(), pages: $('pages').value, every }, progress);
      return { blob, name, notes, facts: `${made > 1 ? `${number(made)} PDF files in a ZIP` : count(total, 'page')}, ${size(blob.size)}` };
    });
  },
  compress() {
    const { files } = takeFiles({ ...PDFS, inspect: pages });
    onStart(async (progress) => {
      const [file] = files();
      const level = document.querySelector('[name=level]:checked').value;
      const { blob, smaller, before, pictures, notes } = await work.run('compress', { file, level }, progress);
      if (!smaller) throw new Error(level === 'small' ? 'This PDF is already as small as this tool can make it.' : 'This setting does not make the PDF smaller. Try a stronger one, if it has photographs.');
      const less = Math.floor((1 - blob.size / before) * 100);
      return { blob, name: `${base(file.name)}-smaller.pdf`, notes, facts: `${size(blob.size)} instead of ${size(before)}: ${less}% smaller${pictures ? `, ${count(pictures, 'picture')} changed` : ''}` };
    });
  },
  pictures() {
    const { files } = takeFiles({
      accepts: (file) => /^image\/(?!svg)/.test(file.type) || /\.(jpe?g|png|webp|gif|avif|bmp|hei[cf])$/i.test(file.name), refuse: 'this tool takes pictures such as JPEG, PNG and WebP.', many: true, picture: true
    });
    onStart(async (progress) => {
      const all = files();
      const { blob, notes, pages: total } = await work.run('pictures', { files: all, paper: $('paper').value, margin: Number($('margin').value) }, progress);
      return { blob, notes, name: all.length === 1 ? `${base(all[0].name)}.pdf` : 'images.pdf', facts: `${count(total, 'page')}, ${size(blob.size)}` };
    });
  }
};
TOOLS[$('utility').dataset.tool.slice(4)]();
