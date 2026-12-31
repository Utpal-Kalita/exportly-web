/* The document model every format renders from.
 *
 *   { title, source, exportedAt, language, rtl, theme, attribution, options, kind, assistant, messages, turns: [{ role, name, blocks }], images, notices }
 *
 * `options` are from settings.js, `kind` names the document type, `assistant` who answered.
 * A turn with the role `part` is the heading of one of several conversations; it has no speaker.
 * `source` may be several lines, one for each conversation.
 * Blocks and inline tokens are described in markdown.js and inline.js.
 * `images` maps an image's src to { bytes, type, width, height } or { error }. */
import { count } from '../count.js';
import { parseMarkdown, parseTyped } from './markdown.js';
import { mathWidth, readMath } from './math.js';
import { THEMES } from './themes.js';

const PLAIN = { cover: false, contents: false, breaks: false, header: true, pageNumbers: true, source: true };

export function buildModel({ title, source, messages, exportedAt = new Date(), images = new Map(), notices = [], theme = THEMES.minimal, attribution = true, options = PLAIN, kind = null, assistant = 'ChatGPT' }) {
  const turns = messages.map((message) => ({ role: message.role, name: message.role === 'user' ? 'You' : message.assistant || assistant, blocks: readBlocks(message) }))
    .filter((turn) => turn.blocks.length);
  const model = { title, source, exportedAt, messages, turns, images, theme, attribution, options: { ...options, source: options.source && Boolean(source) }, kind, assistant, notices: [...notices] };
  const text = title + messages.map((message) => message.text).join('\n');
  model.language = detectLanguage(text);
  model.rtl = isRtl(text.replace(/[^\p{L}]/gu, '').slice(0, 400));

  let broken = 0;
  visit(model, (node) => {
    if (node.type === 'math' && readMath(node.tex, true).error) broken++;
    if (node.math !== undefined && readMath(node.math, false).error) broken++;
  });
  if (broken) model.notices.push(`${count(broken, 'equation')} could not be typeset and ${broken === 1 ? 'is' : 'are'} shown as LaTeX source.`);
  const missing = imageSources(model).filter((src) => !images.get(src) || images.get(src).error);
  if (missing.length) model.notices.push(`${count(missing.length, 'image')} could not be loaded. The document names ${missing.length === 1 ? 'it' : 'them'} and says why.`);
  return model;
}

export { count };

/* A message's blocks. Where the message has marks (draft.js), each block knows what it was made
 * from: `at` is { id, part, parts }, as one paragraph with a picture in it is several blocks. */
function readBlocks({ role, text, marks }) {
  const known = new Map();
  const mark = (id, blocks) => { known.set(id, [...(known.get(id) || []), ...blocks]); };
  const typed = role === 'user';
  const blocks = typed ? parseTyped(text) : parseMarkdown(text, marks && ((from, to, block, all) => {
    const found = marks.findLast(({ line }) => line <= from);
    if (found) mark(found.id, all);
  }));
  if (typed && marks && marks.length) mark(marks[0].id, blocks);
  for (const [id, all] of known) all.forEach((block, part) => { block.at = { id, part, parts: typed ? 1 : all.length }; });
  return blocks;
}

/* Calls fn for every block and every inline token. */
export function visit(model, fn) {
  const tokens = (list) => list.forEach(fn);
  const blocks = (list) => list.forEach((block) => {
    fn(block);
    if (block.inline) tokens(block.inline);
    if (block.blocks) blocks(block.blocks);
    if (block.items) block.items.forEach((item) => blocks(item.blocks));
    if (block.head) [block.head, ...block.rows].forEach((row) => row.forEach(tokens));
  });
  model.turns.forEach((turn) => blocks(turn.blocks));
}

/* The headings a table of contents lists: two levels, or one if that is long enough. */
export function contentsOf(model) {
  const headings = model.turns.flatMap((turn) => turn.blocks).filter((block) => block.type === 'heading' && inlineText(block.inline).trim());
  const top = Math.min(...headings.map((block) => block.level));
  const two = headings.filter((block) => block.level <= top + 1);
  return (two.length > 45 ? two.filter((block) => block.level === top) : two).map((block) => ({ block, depth: block.level - top }));
}

export function imageSources(model) {
  const found = new Set();
  visit(model, (node) => {
    if (node.type === 'image') found.add(node.src);
    if (node.image) found.add(node.image.src);
  });
  return [...found];
}

/* Only Chinese, Japanese and Korean matter here: they share characters but not letterforms. */
function detectLanguage(text) {
  if (/[\u3040-\u30ff]/.test(text)) return 'ja';
  if (/[\uac00-\ud7af]/.test(text)) return 'ko';
  if ((text.match(/\p{Script=Han}/gu) || []).length > 10) return 'zh-Hans';
  return null;
}

export const isRtl = (text) => (text.match(/[\u0590-\u08ff\ufb1d-\ufdff\ufe70-\ufeff]/g) || []).length > text.length / 2 && text.length > 0;
export const inlineText = (tokens) => tokens.map((token) => token.text ?? token.math ?? token.image?.alt ?? '').join('');

/* A line that is all bold is a heading in all but name: it stays with what follows. */
export const isLabel = ({ type, inline }) => type === 'paragraph' && inlineText(inline).length <= 120 && inline.every((token) => token.bold || (token.text !== undefined && /^[\s:]*$/.test(token.text)));

export const blockIsRtl = (tokens) => {
  const first = /\p{L}/u.exec(inlineText(tokens));
  return Boolean(first && isRtl(first[0]));
};

/* Generous widths in em: a column a little too wide is better than a broken word. */
const charWidth = (ch) => (/[ilj.,:;'|!()[\]]/.test(ch) ? 0.36 : /[mwMW@%]/.test(ch) ? 0.95 : /[A-Z0-9+=<>]/.test(ch) ? 0.68 : /[\u2e80-\u9fff\uac00-\ud7af\uff00-\uff60]/.test(ch) ? 1 : 0.59);
const textWidth = (text) => [...text].reduce((sum, ch) => sum + charWidth(ch), 0);

/* Column shares (summing to 1), cell padding and a type scale, so that a table always fits the
   page: short columns keep their words whole, long ones take the space left. */
export function tableLayout(table, theme, available = theme.page.content) {
  const size = theme.size.table;
  const rows = [table.head, ...table.rows];
  const columns = table.head.map((_, c) => {
    let word = 1;
    let full = 1;
    for (const row of rows) {
      const weight = row === table.head ? 1.08 : 1;
      let line = 0;
      for (const token of row[c]) {
        if (token.math !== undefined) { const w = mathWidth(token.math) * 1.15; word = Math.max(word, w); line += w; continue; }
        if (token.image) { word = Math.max(word, 8); line += 12; continue; }
        const measure = (text) => (token.code ? [...text].length * 0.56 + 0.6 : textWidth(text) * (token.bold ? 1.08 : weight));
        for (const part of token.text.split(/\s+|(?<=\w)[/-]/)) {
          const cjk = (part.match(/[\u2e80-\u9fff\uac00-\ud7af]/g) || []).length;
          word = Math.max(word, cjk ? 3 : Math.min(measure(part), 15));
        }
        line += measure(token.text);
      }
      full = Math.max(full, line);
    }
    return { word, full: Math.max(word, Math.min(full, 60)) };
  });
  let side = 6.5; // cell padding, given up before the type size
  let padding = side * 2 + 1.5;
  const need = (key, scale) => columns.reduce((sum, column) => sum + column[key] * size * scale + padding, 0);
  let scale = 1;
  if (need('word', 1) > available) { side = 3.5; padding = side * 2 + 1.5; }
  while (scale > 0.7 && need('word', scale) > available) scale -= 0.04;
  const least = columns.map((column) => column.word * size * scale + padding);
  const spare = available - least.reduce((a, b) => a + b, 0);
  let widths;
  if (spare < 0) widths = least.map((w) => Math.min(w, (available / columns.length) * 1.6)); // too many columns: words will break
  else {
    const wants = columns.map((column) => (column.full - column.word) * size * scale);
    const total = wants.reduce((a, b) => a + b, 0);
    widths = least.map((w, c) => w + spare * (total > spare ? wants[c] / total : 0));
    if (total <= spare) { // everything fits on one line: share the rest in proportion
      const natural = least.map((w, c) => w + wants[c]);
      const sum = natural.reduce((a, b) => a + b, 0);
      widths = natural.map((w) => (w * available) / sum);
    }
  }
  const sum = widths.reduce((a, b) => a + b, 0);
  return { shares: widths.map((w) => w / sum), scale, side };
}

export function formatDate(date) {
  return new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }).format(date);
}

export const missingImageText = (block, image) =>
  `Image not included${block.alt ? `: ${block.alt}` : ''}. ${(image && image.error) || 'It could not be loaded.'}`;
