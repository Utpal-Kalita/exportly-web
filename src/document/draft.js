/* The editable document between an imported conversation and the document model.
 *
 *   draft    { title, kind, structured, notices, missing, sections }
 *   section  { id, level, heading, role, included, blocks }   level 0 has no heading
 *   block    { id, type, source }                             source is Markdown
 *
 * A section with the role `part` is the heading of one of several conversations, and what follows
 * up to the next one belongs to it.
 *
 * Every edit works on Markdown sources, so what is not touched stays exactly as imported. */
import { parseTyped, splitMarkdown } from './markdown.js';
import { splitRow } from './inline.js';

let last = 0;
export const newId = () => `d${++last}`;
/* After a document comes back from storage: new names must not repeat the ones in it. */
export const skipIds = (drafts) => { for (const { sections } of drafts) for (const { id, blocks } of sections) for (const name of [id, ...blocks.map((block) => block.id)]) last = Math.max(last, Number(String(name).slice(1)) || 0); };
export const newBlock = (source = '', type = 'paragraph') => ({ id: newId(), type, source });
export const newSection = (fields = {}) => ({ id: newId(), level: 1, heading: '', role: 'assistant', included: true, blocks: [], ...fields });

/* Markdown -> sections, one per heading, with the text before the first heading on its own. */
export function readSections(text, role = 'assistant') {
  const sections = [];
  let current = null;
  for (const { type, level, heading, source } of splitMarkdown(text)) {
    if (type === 'heading') { current = newSection({ level, heading, role }); sections.push(current); continue; }
    if (!current) { current = newSection({ level: 0, role }); sections.push(current); }
    current.blocks.push(newBlock(source, type));
  }
  return sections;
}

/* The conversation as it was, message by message. */
export function originalDraft({ title, messages }) {
  return {
    title, kind: null, structured: false, notices: [], missing: [],
    sections: messages.flatMap(({ role, text, assistant }) => {
      if (role === 'part') return [newSection({ heading: text, role })];
      if (role === 'user') return [newSection({ level: 0, role, blocks: [newBlock(text, 'typed')] })];
      const parts = messages[0].role === 'part' ? 1 : 0; // headings go below the one of their conversation
      return readSections(text, role).map((section) => ({ ...section, assistant, level: section.level && Math.min(6, section.level + parts) }));
    })
  };
}

/* The other way round: an edited original as a conversation again, for the document types to arrange. */
export function editedConversation(conversation, draft) {
  const parts = draft.sections.some(({ role }) => role === 'part') ? 1 : 0;
  const sections = draft.sections.map((section) => (section.role === 'part' || !section.level ? section : { ...section, level: Math.max(1, section.level - parts) }));
  const messages = draftMessages({ sections }).map((message) => (message.role === 'part' ? { ...message, text: message.text.replace(/^#+ /, '') } : message));
  return messages.length ? { ...conversation, title: draft.title, messages } : conversation;
}

const sectionParts = (section) => [
  ...(section.level && section.heading.trim() ? [{ id: section.id, source: `${'#'.repeat(section.level)} ${section.heading.trim()}` }] : []),
  ...section.blocks.filter(({ source }) => source.trim())
];
const lineCount = (text) => text.split(/\r\n?|\n/).length;

/* Pictures are taken out of the text, but not out of code that mentions them. */
const withoutImages = (block) => (block.type === 'code' ? block
  : { ...block, source: block.source.replace(/!\[[^\]\n]*\]\((?:[^()\n]|\([^()\n]*\))*\)(?:\{(?:width=\d+%|\.left|\.right| )+\})?|<img\s[^<>]*>(?:\{(?:width=\d+%|\.left|\.right| )+\})?/gi, '').replace(/^[ \t]*$/gm, '') });

/* -> messages for the document model. Neighbouring sections of one speaker are one message.
 * With `marks`, each message also says which line begins which block: [{ line, id }]. */
export function draftMessages(draft, { images = true, marks = false } = {}) {
  const messages = [];
  for (const section of draft.sections) {
    if (!section.included) continue;
    const parts = sectionParts(images ? section : { ...section, blocks: section.blocks.map(withoutImages) });
    const text = parts.map(({ source }) => source).join('\n\n');
    if (!text.trim()) continue;
    let message = messages[messages.length - 1];
    let line = 0;
    if (message && message.role === section.role && section.role === 'assistant' && message.assistant === section.assistant) {
      if (marks) line = lineCount(message.text) + 1;
      message.text += '\n\n' + text;
    } else messages.push(message = { role: section.role, text, ...(section.assistant ? { assistant: section.assistant } : {}), ...(marks && { marks: [] }) });
    if (marks) for (const { id, source } of parts) { message.marks.push({ line, id }); line += lineCount(source) + 1; }
  }
  return messages;
}

/* ---- editing: each returns a new list of sections ---- */

/* A section and the deeper ones under it move, and are removed, together. */
export function subtree(sections, index) {
  const { level, role } = sections[index];
  let end = index + 1;
  if (role === 'part') {
    while (end < sections.length && sections[end].role !== 'part') end++;
    return end;
  }
  if (level) while (end < sections.length && sections[end].level > level && sections[end].role === sections[index].role) end++;
  return end;
}

export function moveSection(sections, id, step) {
  const from = sections.findIndex((section) => section.id === id);
  if (from < 0) return sections;
  const end = subtree(sections, from);
  const moving = sections.slice(from, end);
  const rest = [...sections.slice(0, from), ...sections.slice(end)];
  let to;
  if (step < 0) {
    if (!from) return sections;
    to = from - 1; // before the previous section of the same standing, or its parent
    const part = moving[0].role === 'part';
    while (to > 0 && (part ? rest[to].role !== 'part' : rest[to].level > moving[0].level && rest[to].role !== 'part')) to--;
  } else {
    if (end >= sections.length) return sections;
    to = rest[from].role === 'part' && moving[0].role !== 'part' ? from + 1 : subtree(rest, from);
  }
  return [...rest.slice(0, to), ...moving, ...rest.slice(to)];
}

export function removeSection(sections, id) {
  const from = sections.findIndex((section) => section.id === id);
  return from < 0 ? sections : [...sections.slice(0, from), ...sections.slice(subtree(sections, from))];
}

export function includeSection(sections, id, included) {
  const from = sections.findIndex((section) => section.id === id);
  const end = from < 0 ? 0 : subtree(sections, from);
  return sections.map((section, i) => (i >= from && i < end ? { ...section, included } : section));
}

/* ---- tables and code, edited by their parts ---- */

export function readTable(source) {
  const lines = source.split('\n').filter((line) => line.trim());
  const rows = lines.filter((_, i) => i !== 1).map(splitRow);
  const width = Math.max(...rows.map((row) => row.length));
  return { rule: splitRow(lines[1]), rows: rows.map((row) => Array.from({ length: width }, (_, c) => row[c] || '')) };
}

export function writeTable({ rule, rows }) {
  const cell = (text) => {
    const clean = text.replace(/\s*\n\s*/g, ' ').trim();
    return splitRow(`| ${clean} |`).length === 1 ? clean : clean.replace(/\\?\|/g, '\\|');
  };
  const line = (cells) => `| ${cells.join(' | ')} |`;
  return [line(rows[0].map(cell)), line(rows[0].map((_, c) => rule[c] || '---')), ...rows.slice(1).map((row) => line(row.map(cell)))].join('\n');
}

/* Text as a quote: its line breaks stay, and so does its code. */
export const quote = (text) => {
  let fenced = false;
  return text.trim().split('\n').map((line) => {
    const fence = /^\s*(?:`{3,}|~{3,})/.test(line);
    if (fence) fenced = !fenced;
    return `> ${line}${fence || fenced || !line.trim() ? '' : '  '}`;
  }).join('\n');
};
export const unquote = (source) => source.split('\n').map((line) => line.replace(/^\s*> ?/, '').replace(/ {2,}$/, '')).join('\n');

export function readCode(source) {
  const lines = source.split('\n');
  const [, info] = /^\s*(?:`{3,}|~{3,})\s*(.*)$/.exec(lines[0]) || ['', ''];
  const block = parseTyped(source).find((entry) => entry.type === 'code');
  return { info, text: block ? block.text : '' };
}

export function writeCode({ info, text }) {
  const fence = '`'.repeat(Math.max(3, ...(text.match(/`+/g) || []).map((run) => run.length + 1)));
  return `${fence}${info}\n${text}\n${fence}`;
}
