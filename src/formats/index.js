/* Every format the page offers. A new one needs an entry here and a renderer of the model.
 * render(model, { laid, loadAsset, onProgress }) resolves to { blob, pages?, notes? };
 * `laid` is the document from pages.js. prepare({ model, laid }, loadAsset) fetches what render() will need, so that an
 * imported conversation can be exported without a connection. */
const pdf = () => import('./pdf.js');
const docx = () => import('./docx.js');
const markdown = () => import('./markdown.js');
const name = (ch) => (/[\p{C}\p{Z}]/u.test(ch) ? `U+${ch.codePointAt(0).toString(16).toUpperCase().padStart(4, '0')}` : ch);

export const FORMATS = [
  {
    id: 'pdf', name: 'PDF', use: 'Share or print', extension: 'pdf',
    prepare: async ({ laid }) => (await pdf()).loadFonts(laid),
    async render(model, { laid, onProgress }) {
      const { blob, pages, missing } = await (await pdf()).renderPdf(model, laid, onProgress);
      const notes = missing.length ? [`The document fonts have no letter shape for these characters, so they are left blank: ${missing.slice(0, 20).map(name).join(' ')}`] : [];
      return { blob, pages, notes };
    }
  },
  {
    id: 'docx', name: 'Word', use: 'Keep editing', extension: 'docx',
    prepare: async ({ model }, loadAsset) => Promise.all((await docx()).fontFiles(model.theme).map(loadAsset)),
    async render(model, { loadAsset, laid }) {
      return { blob: await (await docx()).renderDocx(model, loadAsset, laid ? laid.headings : []) };
    }
  },
  {
    id: 'md', name: 'Markdown', use: 'For notes', extension: 'md',
    prepare: markdown,
    async render(model) {
      return { blob: new Blob([(await markdown()).renderMarkdown(model)], { type: 'text/markdown;charset=utf-8' }) };
    }
  }
];
