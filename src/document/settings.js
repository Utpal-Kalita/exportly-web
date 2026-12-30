/* Export settings, applied to a theme and the document model so that every format follows them. */
import { FAMILIES } from './themes.js';

export const PAPER = { a4: ['A4', 595.28, 841.89], letter: ['Letter', 612, 792], legal: ['Legal', 612, 1008] };
export const FONTS = Object.entries(FAMILIES).filter(([, font]) => font.family !== 'modern' && !font.headings).map(([id, font]) => ({ id, name: font.name }));

/* paper and font: 'style' keeps what the style has. cover and contents: null follows the document type. */
export const DEFAULTS = {
  paper: 'style', landscape: false, font: 'style', cover: null, contents: null,
  running: true, pageNumbers: true, source: true, images: true
};

export function applySettings(theme, settings, purpose) {
  const page = { ...theme.page };
  if (PAPER[settings.paper]) [, page.width, page.height] = PAPER[settings.paper];
  if (settings.landscape) [page.width, page.height] = [page.height, page.width];
  const out = { ...theme, page };
  if (settings.font !== 'style' && FAMILIES[settings.font]) out.font = { ...theme.font, text: settings.font, display: undefined };
  if (purpose && purpose.compact) { // more on a page, still readable
    page.side *= 0.72;
    page.top *= 0.86;
    out.size = Object.fromEntries(Object.entries(theme.size).map(([key, size]) => [key, Math.max(key === 'code' ? 7.5 : 7.75, size * (key === 'title' ? 0.72 : 0.86))]));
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
  breaks: Boolean(purpose && purpose.breaks), header: settings.running, pageNumbers: settings.running && settings.pageNumbers, source: settings.source
});
