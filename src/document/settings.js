/* Export settings, applied to a theme and the document model so that every format follows them. */
import { FAMILIES } from './themes.js';

export const PAPER = { a4: ['A4', 595.28, 841.89], letter: ['Letter', 612, 792], legal: ['Legal', 612, 1008] };
export const FONTS = Object.entries(FAMILIES).filter(([, font]) => font.family !== 'modern' && !font.headings).map(([id, font]) => ({ id, name: font.name }));

export const SIZES = { small: ['Small', 0.9], normal: ['Normal', 1], large: ['Large', 1.15] };
export const MARGINS = { narrow: ['Narrow', 0.68], normal: ['Normal', 1], wide: ['Wide', 1.28] };

/* How much of the text's width a picture may take. auto: web pictures ChatGPT added stay modest, others may fill it.
 * No picture is enlarged beyond its own size. Charts keep enough width for their words. */
export const PICTURES = { auto: ['Automatic', null], small: ['Small', 0.4], medium: ['Medium', 0.65], large: ['Full width', 1] };
/* A picture with a width of its own (inline.js) keeps it: it may also be enlarged. */
export const pictureShare = (theme, src) => (theme.pictures ? Math.max(theme.pictures, src.startsWith('chart:') ? 0.65 : 0) : 1);

/* paper and font: 'style' keeps what the style has. cover, contents and breaks: null follows the document type.
 * header: the visitor's own running header; empty means the document's title. */
export const DEFAULTS = {
  paper: 'style', landscape: false, font: 'style', size: 'normal', margins: 'normal', pictures: 'auto', cover: null, contents: null, breaks: null,
  running: true, pageNumbers: true, source: true, date: true, images: true, author: '', header: ''
};

/* What is worth remembering for the next document. The rest belongs to one document. */
export const LASTING = ['paper', 'landscape', 'font', 'size', 'margins', 'pictures', 'author'];

/* Settings from the browser's storage: only known keys with values that make sense. */
export function readSettings(saved) {
  const known = {
    paper: (v) => v === 'style' || Object.hasOwn(PAPER, v), font: (v) => v === 'style' || FONTS.some(({ id }) => id === v),
    size: (v) => Object.hasOwn(SIZES, v), margins: (v) => Object.hasOwn(MARGINS, v), pictures: (v) => Object.hasOwn(PICTURES, v),
    landscape: (v) => typeof v === 'boolean', author: (v) => typeof v === 'string' && v.length <= 120
  };
  return Object.fromEntries(LASTING.filter((key) => key in saved && known[key](saved[key])).map((key) => [key, saved[key]]));
}

export function applySettings(theme, settings, purpose) {
  const page = { ...theme.page };
  if (PAPER[settings.paper]) [, page.width, page.height] = PAPER[settings.paper];
  if (settings.landscape) [page.width, page.height] = [page.height, page.width];
  const out = { ...theme, page, pictures: (PICTURES[settings.pictures] || PICTURES.auto)[1] };
  if (settings.font !== 'style' && FAMILIES[settings.font]) out.font = { ...theme.font, text: settings.font, display: undefined };
  const [, zoom] = SIZES[settings.size] || SIZES.normal;
  if (zoom !== 1) out.size = Object.fromEntries(Object.entries(theme.size).map(([key, size]) => [key, Math.round(size * zoom * 100) / 100]));
  const [, air] = MARGINS[settings.margins] || MARGINS.normal;
  if (air !== 1) {
    page.side = Math.max(36, page.side * air);
    for (const edge of ['top', 'bottom']) page[edge] = Math.max(56, page[edge] * air); // the header and footer need their place
  }
  if (purpose && purpose.compact) { // more on a page, still readable
    page.side *= 0.72;
    page.top *= 0.86;
    out.size = Object.fromEntries(Object.entries(out.size).map(([key, size]) => [key, Math.max(key === 'code' ? 7.5 : 7.75, size * (key === 'title' ? 0.72 : 0.86))]));
    out.leading = { ...theme.leading, body: theme.leading.body - 0.12 };
    out.titleSpace = 0;
    out.titleGap = Math.min(18, theme.titleGap);
    out.dense = true;
  }
  page.content = page.width - 2 * page.side;
  return out;
}

/* What the renderers need to know, with the document type's defaults filled in. */
export const pageOptions = (settings, purpose) => ({
  cover: settings.cover ?? Boolean(purpose && purpose.cover), contents: settings.contents ?? Boolean(purpose && purpose.contents),
  breaks: settings.breaks ?? Boolean(purpose && purpose.breaks), author: settings.author.trim(), date: settings.date, headerText: settings.header.trim(), header: settings.running, pageNumbers: settings.running && settings.pageNumbers, source: settings.source
});
