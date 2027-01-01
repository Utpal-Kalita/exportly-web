/* Markdown -> blocks, the body of the document model.
 *
 *   { type: 'heading', level, inline }        { type: 'code', lang, text }
 *   { type: 'paragraph', inline }             { type: 'math', tex }
 *   { type: 'list', ordered, start, tight, items: [{ checked?, blocks }] }
 *   { type: 'quote', blocks }                 { type: 'image', src, alt }
 *   { type: 'table', align, head, rows }      { type: 'rule' }
 *
 * `inline`, `head[n]` and `rows[n][m]` are token arrays, see inline.js. */
import { chartName, readChart } from './chart.js';
import { lookOf, parseInline, splitRow } from './inline.js';

const MAX_DEPTH = 12;
const FENCE = /^\s*(`{3,}(?=[^`]*$)|~{3,})\s*(.*)$/;
const ITEM = /^(\s*)([-*+]|\d{1,9}[.)])(?:(\s+)(.*)|)$/;
const RULE = /^\s*(?:(?:\*\s*){3,}|(?:-\s*){3,}|(?:_\s*){3,})$/;
const HEADING = /^\s*(#{1,6})\s+(.*?)(?:\s+#+)?\s*$/;
const DELIMITER = /^\s*\|?\s*:?-+:?\s*(?:\|\s*:?-+:?\s*)*\|?\s*$/;
const ENVIRONMENT = /^\s*\\begin\{(equation|align|aligned|gather|gathered|multline|cases|[bpvBV]?matrix|array)(\*?)\}/;

const indentOf = (line) => line.search(/\S|$/);
const untab = (line) => line.replace(/^[ \t]+/, (space) => space.replace(/\t/g, '    '));

export function closesFence(line, fence) {
  const text = line.trim();
  return text.length >= fence.length && text === fence[0].repeat(text.length);
}

function fenceEnd(lines, start) {
  const open = FENCE.exec(lines[start]);
  for (let i = start + 1; i < lines.length; i++) if (closesFence(lines[i], open[1])) return i;
  return -1;
}

function readFence(lines, start) {
  const [, , info] = FENCE.exec(lines[start]);
  const found = fenceEnd(lines, start);
  const end = found < 0 ? lines.length : found;
  const indent = indentOf(lines[start]); // the fence's own indentation is not part of the code
  const text = lines.slice(start + 1, end).map((line) => line.slice(Math.min(indent, indentOf(line)))).join('\n');
  return { block: { type: 'code', lang: info.trim().split(/[\s{]/)[0].toLowerCase(), text }, info, next: end + 1 };
}

/* \[ … \], $$ … $$ or a bare environment, on one line or several. */
function readMath(lines, start) {
  const first = lines[start].trim();
  const environment = ENVIRONMENT.exec(first);
  const [open, close] = first.startsWith('\\[') ? ['\\[', '\\]'] : first.startsWith('$$') ? ['$$', '$$']
    : environment ? ['', `\\end{${environment[1]}${environment[2]}}`] : [];
  if (close === undefined) return null;
  let body = first.slice(open.length);
  for (let i = start; i < lines.length && i < start + 400; i++) {
    if (i > start) body += '\n' + lines[i].trim();
    const end = body.lastIndexOf(close);
    if (end < 0) continue;
    const rest = body.slice(end + close.length).trim();
    if (rest && !/^[.,;:]$/.test(rest)) return null; // more text on the line: an ordinary paragraph
    const tex = (environment ? body.slice(0, end + close.length) : body.slice(0, end)).trim();
    return tex ? { block: { type: 'math', tex: tex + rest }, next: i + 1 } : null;
  }
  return null;
}

function isTable(lines, i) {
  const next = lines[i + 1];
  return next !== undefined && lines[i].includes('|') && next.includes('|') && next.includes('-') && DELIMITER.test(next)
    && splitRow(lines[i]).length === splitRow(next).length;
}

function readTable(lines, start) {
  const align = splitRow(lines[start + 1]).map((cell) =>
    (/^:.*:$/.test(cell) ? 'center' : /:$/.test(cell) ? 'right' : /^:/.test(cell) ? 'left' : null));
  const rows = [splitRow(lines[start])];
  let i = start + 2;
  for (; i < lines.length && lines[i].trim() && lines[i].includes('|'); i++) rows.push(splitRow(lines[i]));
  const columns = Math.max(...rows.map((row) => row.length)); // extra cells are kept, not cut to the header
  const [head, ...body] = rows.map((row) => Array.from({ length: columns }, (_, c) => parseInline(row[c] || '')));
  return { block: { type: 'table', align: Array.from({ length: columns }, (_, c) => align[c] || null), head, rows: body }, next: i };
}

function readList(lines, start, depth) {
  const [, space, marker] = ITEM.exec(lines[start]);
  const ordered = /\d/.test(marker);
  const base = space.length;
  const list = { type: 'list', ordered, start: ordered ? parseInt(marker, 10) : 1, tight: true, items: [] };
  let i = start;
  while (i < lines.length) {
    const item = ITEM.exec(lines[i]);
    if (!item || RULE.test(lines[i]) || Math.abs(item[1].length - base) > 1 || /\d/.test(item[2]) !== ordered) break;
    const gap = (item[3] || ' ').length;
    const offset = item[1].length + item[2].length + (gap > 4 ? 1 : gap);
    const task = /^\[([ xX])\]\s+(.*)$/.exec(item[4] || '');
    const body = [' '.repeat(gap > 4 ? gap - 1 : 0) + (task ? task[2] : item[4] || '')];
    i++;
    let blanks = 0;
    while (i < lines.length) {
      const line = lines[i];
      if (!line.trim()) { blanks++; i++; continue; }
      const nested = indentOf(line) >= base + 2;
      const lazy = !blanks && !startsBlock(lines, i) && !FENCE.test(body[body.length - 1]);
      if (!nested && !lazy) break;
      if (blanks) list.tight = false;
      while (blanks) { body.push(''); blanks--; }
      const end = nested && FENCE.test(line) ? fenceEnd(lines, i) : -1; // code may be indented less than its fence
      for (const last = Math.max(i, end); i <= last; i++) body.push(lines[i].slice(Math.min(offset, indentOf(lines[i]))));
    }
    const entry = { blocks: parseBlocks(body, depth + 1) };
    if (task) entry.checked = task[1] !== ' ';
    list.items.push(entry);
    if (blanks) {
      const next = i < lines.length && ITEM.exec(lines[i]);
      if (next && Math.abs(next[1].length - base) <= 1 && /\d/.test(next[2]) === ordered && !RULE.test(lines[i])) list.tight = false;
    }
  }
  return { block: list, next: i };
}

function startsBlock(lines, i) {
  const line = lines[i];
  return FENCE.test(line) || HEADING.test(line) || RULE.test(line) || /^\s*>/.test(line) || ITEM.test(line)
    || /^\s*(?:\\\[|\$\$)/.test(line) || ENVIRONMENT.test(line) || isTable(lines, i);
}

/* Display maths and images are blocks of their own, wherever they were written. */
export function paragraphs(tokens) {
  const blocks = [];
  let inline = [];
  const flush = () => {
    if (inline.length) {
      const trimmed = inline.map((token) => ({ ...token }));
      if (trimmed[0].text) trimmed[0].text = trimmed[0].text.replace(/^\n+/, '');
      const last = trimmed[trimmed.length - 1];
      if (last.text) last.text = last.text.replace(/\s+$/, '');
      const kept = trimmed.filter((token) => token.text !== '');
      if (kept.some((token) => token.text === undefined || token.text.trim())) blocks.push({ type: 'paragraph', inline: kept });
    }
    inline = [];
  };
  for (const token of tokens) {
    if (token.math !== undefined && token.display) { flush(); blocks.push({ type: 'math', tex: token.math }); }
    else if (token.image) { flush(); blocks.push({ type: 'image', ...token.image }); }
    else inline.push(token);
  }
  flush();
  return blocks;
}

/* A chart is a picture that is made from its data. */
function chartOf(block, info) {
  const chart = block.lang === 'chart' ? readChart(block.text) : null;
  return chart && chart.drawn ? { type: 'image', src: `chart:${block.text}`, alt: chartName(chart), ...lookOf(info.trim().slice(5).trim()) } : block;
}

/* onRead(from, to, block, all), if given, hears which lines each top-level block came from. A paragraph
 * with pictures in it is several blocks: then `block` is the paragraph and `all` has its parts. */
function parseBlocks(lines, depth, onRead) {
  const blocks = [];
  let i = 0;
  let from = 0;
  const heard = () => { if (onRead && blocks.length) onRead(from, i, blocks[blocks.length - 1], blocks.slice(-1)); };
  while (i < lines.length) {
    const line = lines[i];
    from = i;
    if (!line.trim()) { i++; continue; }
    if (depth < MAX_DEPTH) {
      const heading = HEADING.exec(line);
      const read = FENCE.test(line) ? readFence(lines, i) : isTable(lines, i) ? readTable(lines, i)
        : !RULE.test(line) && ITEM.test(line) ? readList(lines, i, depth) : readMath(lines, i);
      if (read) { blocks.push(read.block.type === 'code' ? chartOf(read.block, read.info) : read.block); i = read.next; heard(); continue; }
      if (heading) { blocks.push({ type: 'heading', level: heading[1].length, inline: parseInline(heading[2]) }); i++; heard(); continue; }
      if (RULE.test(line)) { blocks.push({ type: 'rule' }); i++; heard(); continue; }
      if (/^\s*>/.test(line)) {
        const inner = [];
        for (; i < lines.length && /^\s*>/.test(lines[i]); i++) inner.push(lines[i].replace(/^\s*>\s?/, ''));
        blocks.push({ type: 'quote', blocks: parseBlocks(inner, depth + 1) });
        heard();
        continue;
      }
    }
    let text = line.trim();
    let hard = / {2,}$|\\$/.test(line);
    for (i++; i < lines.length && lines[i].trim() && !(depth < MAX_DEPTH && startsBlock(lines, i)); i++) {
      text = (hard ? text.replace(/\\$/, '') + '\n' : text + ' ') + lines[i].trim();
      hard = / {2,}$|\\$/.test(lines[i]);
    }
    const read = paragraphs(parseInline(text));
    blocks.push(...read);
    if (onRead && read.length) onRead(from, i, read.length > 1 ? { type: 'paragraph' } : read[0], read);
  }
  return blocks;
}

/* -> [{ type, source }], or { type: 'heading', level, heading }: the Markdown of each block. */
export function splitMarkdown(text) {
  const lines = String(text).replace(/\r\n?/g, '\n').split('\n').map(untab);
  const out = [];
  parseBlocks(lines, 0, (from, to, { type, level }) => {
    let source = lines.slice(from, to).join('\n').replace(/\s+$/, '');
    if (type === 'heading') { out.push({ type, level, heading: HEADING.exec(source)[2] }); return; }
    const fence = FENCE.exec(lines[from]);
    if (fence && fenceEnd(lines, from) < 0) source += `\n${fence[1]}`; // or it would swallow what comes after
    out.push({ type, source });
  });
  return out;
}

export function parseMarkdown(text, onRead) {
  return parseBlocks(String(text).replace(/\r\n?/g, '\n').split('\n').map(untab), 0, onRead);
}

/* What a person typed is shown as typed: line breaks and spaces stay,
   and only code, maths and links are treated as markup. */
export function parseTyped(text) {
  // ChatGPT stores a pasted link as [address](address); the person saw it once.
  const source = String(text).replace(/\[(https?:\/\/[^\]\s]+)\]\(\1\)/g, '$1');
  const lines = source.replace(/\r\n?/g, '\n').trim().split('\n');
  const blocks = [];
  let plain = [];
  const flush = () => {
    for (const part of plain.join('\n').split(/\n\s*\n/)) {
      if (part.trim()) blocks.push(...paragraphs(parseInline(part.replace(/^\n+|\s+$/g, ''), { literal: true })));
    }
    plain = [];
  };
  for (let i = 0; i < lines.length;) {
    if (!FENCE.test(lines[i])) { plain.push(lines[i++]); continue; }
    flush();
    const { block, next } = readFence(lines, i);
    blocks.push(block);
    i = next;
  }
  flush();
  return blocks;
}
