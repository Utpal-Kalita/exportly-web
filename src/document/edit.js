/* Changes to a draft as somebody makes them on its pages. A draft is sections with blocks; on the
 * page it is one row of things: headings and blocks. So a change takes the row, changes it, and
 * builds the sections again. Every function returns a new list and leaves the old one alone. */
import { newBlock, newId, newSection, subtree } from './draft.js';
import { parseInline } from './inline.js';
import { parseMarkdown } from './markdown.js';
import { writeBlock, writeHeading } from './write.js';

const flatten = (sections) => sections.flatMap((section) => [{ id: section.id, section }, ...section.blocks.map((block) => ({ id: block.id, block, home: section }))]);

/* A block that lands behind a question, a part's heading or in a section that is left out gets a section of its own. */
function build(row) {
  const out = [];
  const plain = (section) => section && section.role !== 'user' && section.role !== 'part';
  for (const { section, block, home } of row) {
    const last = out[out.length - 1];
    if (section) {
      const goesOn = !section.level && plain(section) && plain(last) && last.included === section.included && last.assistant === section.assistant;
      if (!goesOn) out.push({ ...section, blocks: [] });
      continue;
    }
    const typed = block.type === 'typed';
    const fits = last && (typed ? last.role === 'user' : plain(last)) && last.included === home.included;
    if (!fits) {
      const voice = plain(home) ? home : row.map((entry) => entry.section).find(plain) || {};
      out.push(newSection({ level: 0, role: typed ? 'user' : 'assistant', included: home.included, ...(voice.assistant && !typed ? { assistant: voice.assistant } : {}) }));
    }
    out[out.length - 1].blocks.push(block);
  }
  return out.filter(({ level, blocks }) => level || blocks.length).map((section) => ({ ...section, blocks: joinLists(section.blocks) }));
}

/* Two lists of one kind in a row are one list to Markdown, so they are one here too. */
function joinLists(blocks) {
  return blocks.reduce((out, block) => {
    const last = out[out.length - 1];
    if (last && last.type === 'list' && block.type === 'list' && parseMarkdown(`${last.source}\n\n${block.source}`).length === 1) {
      const [a, b] = [last, block].map(({ source }) => parseMarkdown(source)[0]);
      out[out.length - 1] = { ...last, source: `${last.source}${a.tight && b.tight ? '\n' : '\n\n'}${block.source}` };
    } else out.push(block);
    return out;
  }, []);
}

const entryOf = (item, home) => (item.type === 'heading'
  ? { id: item.id, section: newSection({ ...(home && home.role !== 'user' && home.assistant ? { assistant: home.assistant } : {}), included: home ? home.included : true, id: item.id || newId(), level: item.level, heading: item.heading }) }
  : { id: item.id, block: { ...newBlock(item.source, item.type), ...(item.id && { id: item.id }) }, home: home || newSection() });

export function find(sections, id) {
  for (const section of sections) {
    if (section.id === id) return { section, block: null };
    const block = section.blocks.find((entry) => entry.id === id);
    if (block) return { section, block };
  }
  return null;
}

/* items: { type: 'heading', level, heading } or { type, source }. The first keeps the id of what it replaces. */
export function replace(sections, id, items) {
  const row = flatten(sections);
  const at = row.findIndex((entry) => entry.id === id);
  if (at < 0) return sections;
  const old = row[at];
  const home = old.section || old.home;
  const fresh = items.map((item, i) => {
    const entry = entryOf(i ? item : { ...item, id }, home);
    return old.section && entry.section && !i ? { id, section: { ...old.section, level: item.level, heading: item.heading } } : entry;
  });
  return build([...row.slice(0, at), ...fresh, ...row.slice(at + 1)]);
}
export const remove = (sections, id) => replace(sections, id, []);

/* Puts something new behind `id`, or at the end. -> { sections, id } with the id of the first new thing. */
export function insert(sections, id, items) {
  const row = flatten(sections);
  const at = row.findIndex((entry) => entry.id === id);
  const near = row[at < 0 ? row.length - 1 : at];
  const to = at < 0 ? row.length : at + 1;
  const place = near && (near.section || near.home);
  const voice = [...row.slice(0, to).reverse(), ...row.slice(to)].map((entry) => entry.section).find((section) => section && section.role === 'assistant') || newSection();
  const home = { ...voice, included: place ? place.included : true };
  const fresh = items.map((item) => entryOf({ ...item, id: newId() }, home));
  return { sections: build([...row.slice(0, to), ...fresh, ...row.slice(to)]), id: fresh[0].id };
}

const rangeOf = (sections, row, id) => { // a heading goes with everything under it
  const from = row.findIndex((entry) => entry.id === id);
  if (from < 0) return null;
  if (row[from].block && row[from].block.type !== 'typed') return [from, from + 1];
  const index = sections.findIndex((section) => section.id === id || section.blocks.some((block) => block.id === id));
  const after = sections[subtree(sections, index)];
  return [row.findIndex((entry) => entry.id === sections[index].id), after ? row.findIndex((entry) => entry.id === after.id) : row.length];
};

/* Moves `id` before or behind `target`. A heading takes its text along, and lands between sections only. */
export function moveTo(sections, id, target, behind) {
  const row = flatten(sections);
  const range = rangeOf(sections, row, id);
  let to = row.findIndex((entry) => entry.id === target);
  if (!range || to < 0) return sections;
  if (behind) to++;
  const single = range[1] - range[0] === 1 && row[range[0]].block;
  if (single) { if (to && row[to - 1].section && !row[to - 1].section.level && !behind) to--; } // before the first text of a section without a heading: before that section
  else {
    while (to < row.length && !row[to].section) to++;
    if (row[range[0]].section.role !== 'part') while (to && to < row.length && row[to].section.role === 'part' && !row[to - 1]) to++;
  }
  if (to >= range[0] && to <= range[1]) return sections;
  const moving = row.slice(...range);
  const rest = [...row.slice(0, range[0]), ...row.slice(range[1])];
  const at = to > range[0] ? to - moving.length : to;
  return build([...rest.slice(0, at), ...moving, ...rest.slice(at)]);
}

/* One step up or down among what is on the pages. */
export function step(sections, id, by) {
  const row = flatten(sections);
  const range = rangeOf(sections, row, id);
  if (!range) return sections;
  const shown = (entry) => (entry.section ? entry.section.included && entry.section.level : entry.home.included);
  const single = range[1] - range[0] === 1 && row[range[0]].block;
  if (single) {
    for (let i = by < 0 ? range[0] - 1 : range[1]; i >= 0 && i < row.length; i += by) if (shown(row[i])) return moveTo(sections, id, row[i].id, by > 0);
    return sections;
  }
  const [from, end] = range;
  const { section } = row[from];
  if (by < 0) {
    for (let i = from - 1; i >= 0; i--) {
      if (!row[i].section || !row[i].section.included || (row[i].section.level > section.level && section.level && row[i].section.role === section.role)) continue;
      return build([...row.slice(0, i), ...row.slice(from, end), ...row.slice(i, from), ...row.slice(end)]);
    }
    return sections;
  }
  if (end >= row.length) return sections;
  const [, next] = rangeOf(sections, row, row[end].id);
  return build([...row.slice(0, from), ...row.slice(end, next), ...row.slice(from, end), ...row.slice(next)]);
}

/* A paragraph with pictures or equations in it is one block in the draft and several on the page.
 * Before one of them is changed, it becomes blocks. -> { sections, id } of the part. */
export function isolate(sections, id, part) {
  const found = find(sections, id);
  if (!found || !found.block) return { sections, id };
  const parts = parseMarkdown(found.block.source);
  if (parts.length < 2 || !parts[part]) return { sections, id };
  const items = parts.map((block) => ({ type: block.type, source: writeBlock(block), id: newId() }));
  const row = flatten(sections);
  const at = row.findIndex((entry) => entry.id === id);
  const fresh = items.map((item) => entryOf(item, found.section));
  return { sections: build([...row.slice(0, at), ...fresh, ...row.slice(at + 1)]), id: items[part].id };
}

/* ---- another kind of text ---- */

export const TEXT_KINDS = { paragraph: 'Text', h1: 'Heading 1', h2: 'Heading 2', h3: 'Heading 3', h4: 'Heading 4', bullets: 'Bulleted list', numbers: 'Numbered list', tasks: 'Checklist', quote: 'Quote' };

export function kindOf({ section, block }) {
  if (!block) return section.role === 'part' ? null : `h${Math.min(4, section.level)}`;
  if (block.type === 'paragraph' || block.type === 'quote') return block.type;
  if (block.type !== 'list') return null;
  const [list] = parseMarkdown(block.source);
  return list.ordered ? 'numbers' : list.items.some(({ checked }) => checked !== undefined) ? 'tasks' : 'bullets';
}

const linesOf = (block) => { // the paragraphs in a block, each as tokens
  if (block.inline) return [block.inline];
  if (block.items) return block.items.flatMap((item) => item.blocks.flatMap(linesOf));
  return (block.blocks || []).flatMap(linesOf);
};
const splitLines = (tokens) => tokens.reduce((lines, token) => {
  if (!token.text) { lines[lines.length - 1].push(token); return lines; }
  token.text.split('\n').forEach((text, i) => { if (i) lines.push([]); if (text) lines[lines.length - 1].push({ ...token, text }); });
  return lines;
}, [[]]);
const unbold = (tokens) => tokens.map(({ bold, ...token }) => token);

export function setKind(sections, id, kind) {
  const found = find(sections, id);
  if (!found || kindOf(found) === kind || !kindOf(found)) return sections;
  const { section, block } = found;
  if (!block && /^h\d$/.test(kind)) return sections.map((entry) => (entry === section ? { ...entry, level: Number(kind[1]) } : entry));
  const read = block ? parseMarkdown(block.source)[0] : null;
  const lines = block ? linesOf(read) : [parseInline(section.heading)];
  const paragraph = (inline) => ({ type: 'paragraph', inline });
  const say = (made) => ({ type: made.type, source: writeBlock(made) });
  if (kind === 'paragraph') return replace(sections, id, lines.map((line) => say(paragraph(line))));
  if (kind === 'quote') return replace(sections, id, [say({ type: 'quote', blocks: lines.map(paragraph) })]);
  if (kind[0] === 'h') {
    const [first, ...rest] = lines.flatMap(splitLines);
    return replace(sections, id, [{ type: 'heading', level: Number(kind[1]), heading: writeHeading(unbold(first)) }, ...(rest.length ? [read.type === 'list' ? say({ ...read, items: rest.map((line) => ({ blocks: [paragraph(line)] })) }) : say(paragraph(rest.flatMap((line, i) => (i ? [{ text: '\n' }, ...line] : line))))] : [])]);
  }
  const task = kind === 'tasks';
  const relist = (list) => ({ ...list, ordered: kind === 'numbers', start: 1, items: list.items.map(({ checked, blocks }) => ({ blocks, ...(task && { checked: Boolean(checked) }) })) });
  const list = read && read.type === 'list' ? relist(read)
    : { type: 'list', ordered: kind === 'numbers', start: 1, tight: true, items: lines.flatMap(splitLines).map((line) => ({ blocks: [paragraph(line)], ...(task && { checked: false }) })) };
  return replace(sections, id, [say(list)]);
}
