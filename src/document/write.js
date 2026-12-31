/* Blocks of the document model -> Markdown: the way back from typing on the page.
 *
 * What is written is read again, and only used if it says the same. Text that looks like markup
 * is escaped, but only where it has to be, so that ordinary sentences stay ordinary. */
import { parseInline, safeHref, writeLook } from './inline.js';
import { parseMarkdown } from './markdown.js';

const STYLES = ['bold', 'italic', 'strike', 'code', 'href'];
const alike = (a, b) => STYLES.every((key) => (a[key] || '') === (b[key] || ''));
const isText = (token) => token.text !== undefined;

/* Neighbours of one style are one token, spaces are not emphasised, and nothing is empty. */
export function tidyTokens(tokens) {
  const parts = tokens.flatMap((token) => {
    if (!isText(token) || token.code || token.href || !(token.bold || token.italic || token.strike)) return [token];
    const [, before, middle, after] = /^(\s*)([^]*?)(\s*)$/.exec(token.text);
    return [{ text: before }, { ...token, text: middle }, { text: after }];
  });
  const out = [];
  for (const token of parts) {
    if (token.text === '') continue;
    const last = out[out.length - 1];
    if (last && isText(last) && isText(token) && alike(last, token)) out[out.length - 1] = { ...last, text: last.text + token.text };
    else out.push(token);
  }
  // a space between two bold words may as well be bold: it says the same and reads better as Markdown
  for (let i = 1; i < out.length - 1; i++) {
    const [before, space, after] = [out[i - 1], out[i], out[i + 1]];
    if (!isText(space) || !isText(before) || !isText(after) || space.text.trim() || space.code || space.href) continue;
    const shared = Object.fromEntries(['bold', 'italic', 'strike'].filter((key) => before[key] && after[key]).map((key) => [key, true]));
    out[i] = { text: space.text, ...shared };
  }
  return out.reduce((all, token) => {
    const last = all[all.length - 1];
    if (last && isText(last) && isText(token) && alike(last, token)) all[all.length - 1] = { ...last, text: last.text + token.text };
    else all.push(token);
    return all;
  }, []);
}

/* What a reader sees of tokens: characters with their style. An address links itself, and that is fine. */
const seen = (tokens) => {
  const out = [];
  for (const token of tokens) {
    if (token.math !== undefined) out.push(`\u0001${token.math}`);
    else if (token.image) out.push(`\u0002${JSON.stringify(token.image)}`);
    else {
      const link = token.href && token.href !== safeHref(token.text) ? token.href : '';
      for (const ch of token.text) out.push(/\s/.test(ch) ? (ch === '\n' ? '\n' : ' ') : `${ch}${token.bold ? 'b' : ''}${token.italic ? 'i' : ''}${token.strike ? 's' : ''}${token.code ? 'c' : ''}${link}`);
    }
  }
  return out.join('\u0000');
};
export const sameTokens = (a, b) => seen(a) === seen(b);

const SPECIAL = /[\\`*_~$\]<]/g; // not [ itself: \[ begins an equation
const URL = /https?:\/\/[^\s<>"`|\\^{}]+/gi;
const escape = (text) => {
  let out = '';
  let at = 0;
  for (const { index, 0: url } of text.matchAll(URL)) { out += text.slice(at, index).replace(SPECIAL, '\\$&') + url; at = index + url.length; }
  return out + text.slice(at).replace(SPECIAL, '\\$&');
};
const codeSpan = (text) => {
  const clean = text.replace(/\n/g, ' ');
  const ticks = '`'.repeat(Math.max(0, ...(clean.match(/`+/g) || []).map((run) => run.length)) + 1);
  const pad = /^`|`$|^ .*[^ ].* $/.test(clean) ? ' ' : '';
  return `${ticks}${pad}${clean}${pad}${ticks}`;
};
export const pictureSource = ({ src, alt = '', width, align }) => {
  const name = alt.replace(/\s+/g, ' ').trim();
  const look = writeLook({ width, align });
  const plain = `![${name.replace(/[[\]\\]/g, '\\$&')}](${src})${look}`;
  const [read, ...more] = parseInline(plain);
  return read && read.image && read.image.src === src && !more.length ? plain : `<img src="${src.replace(/"/g, '%22')}" alt="${name.replace(/"/g, '\u201d')}">${look}`;
};

/* One way to write the tokens: `safe` escapes, `slant` is the mark for italics, `tex` the one for maths. */
function inlineWith(tokens, { safe, slant, tex, apart }) {
  const leaf = (token) => {
    if (token.math !== undefined) return tex === '$' ? `$${token.math}$` : `\\(${token.math}\\)`;
    if (token.image) return pictureSource(token.image);
    return token.code ? codeSpan(token.text) : safe ? escape(token.text) : token.text;
  };
  const marks = { bold: '**', strike: '~~', italic: slant };
  const wrap = (list, keys) => {
    if (!keys.length) {
      let out = '';
      for (let i = 0; i < list.length;) {
        const { href } = list[i];
        let end = i + 1;
        while (!apart && href && end < list.length && list[end].href === href) end++;
        const text = list.slice(i, end).map(leaf).join('');
        const itself = href && end === i + 1 && !list[i].code && /^https?:/.test(list[i].text) && href === safeHref(list[i].text);
        out += href ? (itself ? list[i].text : `[${text}](${href.replace(/[()]/g, (ch) => (ch === '(' ? '%28' : '%29'))})`) : text;
        i = end;
      }
      return out;
    }
    const [key, ...rest] = keys;
    let out = '';
    for (let i = 0; i < list.length;) {
      let end = i + 1;
      while (end < list.length && Boolean(list[end][key]) === Boolean(list[i][key]) && !(apart && list[i][key])) end++;
      const inside = wrap(list.slice(i, end), rest);
      out += list[i][key] ? marks[key] + inside + marks[key] : inside;
      i = end;
    }
    return out;
  };
  return wrap(tokens, ['bold', 'strike', 'italic']);
}

const WAYS = [];
for (const safe of [false, true]) for (const apart of [false, true]) for (const slant of ['*', '_']) for (const tex of ['$', '(']) WAYS.push({ safe, slant, tex, apart });

/* Tokens -> Markdown that `reads` accepts, or else the nearest to it. */
function write(tokens, reads) {
  const clean = tidyTokens(tokens);
  for (const way of WAYS) { const text = inlineWith(clean, way); if (reads(text, clean)) return text; }
  // styles that touch in a way Markdown cannot write: keep every word, and as much style as possible
  let plainer = clean;
  for (const dropped of ['italic', 'strike', 'bold']) {
    plainer = tidyTokens(plainer.map((token) => ({ ...token, [dropped]: undefined })));
    for (const way of WAYS) { const text = inlineWith(plainer, way); if (reads(text, plainer)) return text; }
  }
  return inlineWith(plainer.map(({ href, ...token }) => token), WAYS.findLast(({ apart }) => !apart));
}

/* One line, as in a heading or a table's cell. */
export const writeLine = (tokens) => {
  const flat = (list) => list.map((token) => (isText(token) ? { ...token, text: token.text.replace(/\s*\n\s*/g, ' ') } : token));
  return write(flat(tokens), (text, clean) => sameTokens(parseInline(text), clean)).trim();
};
export const writeCell = (tokens) => write(tokens, (text, clean) => sameTokens(parseInline(text), clean)).trim().replace(/\n/g, '<br>');
export const writeHeading = (tokens) => {
  const text = writeLine(tokens);
  const reads = (heading) => { const [block, ...more] = parseMarkdown(`# ${heading}`); return block && block.type === 'heading' && !more.length && sameTokens(block.inline, parseInline(text)); };
  return !text || reads(text) ? text : text.replace(/#+$/, (run) => run.replace(/#/g, '\\#'));
};

/* A paragraph of its own: also its first characters must not look like a list or a heading. */
export function writeParagraph(tokens) {
  const trimmed = tidyTokens(tokens);
  while (trimmed.length && isText(trimmed[0]) && !trimmed[0].text.trim()) trimmed.shift();
  while (trimmed.length && isText(trimmed[trimmed.length - 1]) && !trimmed[trimmed.length - 1].text.trim()) trimmed.pop();
  if (!trimmed.length) return '';
  if (isText(trimmed[0])) trimmed[0] = { ...trimmed[0], text: trimmed[0].text.trimStart() };
  const end = trimmed.length - 1;
  if (isText(trimmed[end])) trimmed[end] = { ...trimmed[end], text: trimmed[end].text.trimEnd() };
  const start = (text) => (/^\s*\d+[.)]/.test(text) ? text.replace(/[.)]/, '\\$&') : `\\${text}`);
  const shapes = [(text) => text.replace(/ *\n */g, '  \n'), (text) => text.replace(/ *\n */g, '<br>'), (text) => start(text.replace(/ *\n */g, '<br>'))];
  const reads = (text, clean) => { const [block, ...more] = parseMarkdown(text); return block && block.type === 'paragraph' && !more.length && sameTokens(tidyTokens(block.inline), clean); };
  let last = '';
  for (const shape of shapes) {
    let good = false;
    last = write(trimmed, (text, clean) => { good = reads(shape(text), clean); return good; });
    if (good) return shape(last);
  }
  return shapes[1](last);
}

const indent = (text, by) => text.split('\n').map((line, i) => (i && line ? ' '.repeat(by) + line : line)).join('\n');

export function writeList({ ordered, start = 1, tight, items }) {
  return items.map(({ checked, blocks }, n) => {
    const marker = ordered ? `${start + n}. ` : '- ';
    const close = tight && blocks.every(({ type }, i) => !i || type === 'list');
    let body = blocks.map(writeBlock).join(close ? '\n' : '\n\n');
    if (checked === undefined && /^\[[ xX]\]\s/.test(body)) body = body.replace(']', '\\]');
    return `${marker}${checked === undefined ? '' : `[${checked ? 'x' : ' '}] `}${indent(body, marker.length)}`.trimEnd();
  }).join(tight ? '\n' : '\n\n');
}

/* The Markdown of a block, for the kinds that can be typed on the page and the parts of a mixed paragraph. */
export function writeBlock(block) {
  switch (block.type) {
    case 'paragraph': return writeParagraph(block.inline);
    case 'heading': return `${'#'.repeat(block.level)} ${writeHeading(block.inline)}`;
    case 'list': return writeList(block);
    case 'quote': return block.blocks.map(writeBlock).join('\n\n').split('\n').map((line) => (line ? `> ${line}` : '>')).join('\n');
    case 'image': return pictureSource(block);
    case 'math': return `$$\n${block.tex}\n$$`;
    case 'rule': return '---';
    default: throw new Error(`No Markdown for ${block.type}`);
  }
}

/* Whether a block has only parts that can be typed on the page. */
export const isTypable = ({ type, blocks, items }) => type === 'paragraph'
  || (type === 'quote' && blocks.every(isTypable)) || (type === 'list' && items.every((item) => item.blocks.every(isTypable)));
