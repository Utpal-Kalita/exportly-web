/* Pasted text -> a conversation. A chat copied whole names each speaker on a line of its own. */
import { closesFence } from '../document/markdown.js';

const PEOPLE = 'You|User|Human|Me';
const ASSISTANTS = 'ChatGPT|Claude|Gemini|Assistant';
const SAID = new RegExp(`^\\s*(?:#{1,6}\\s*)?(You|ChatGPT|Claude|Gemini) said:?\\s*$`);
const LABEL = new RegExp(`^\\s*(?:#{1,6}\\s*)?(\\*\\*)?(${PEOPLE}|${ASSISTANTS})(?::\\1|\\1:)\\s*$`);
const isPerson = (name) => new RegExp(`^(?:${PEOPLE})$`).test(name);

/* Lines outside code blocks that name a speaker. */
function speakers(lines, pattern) {
  const marks = [];
  let fence = null;
  lines.forEach((line, index) => {
    if (fence) { if (closesFence(line, fence)) fence = null; return; }
    const open = /^\s*(`{3,}|~{3,})/.exec(line);
    if (open) { [, fence] = open; return; }
    const mark = pattern.exec(line);
    if (mark) marks.push({ index, name: mark[mark.length - 1] });
  });
  return marks;
}

/* Nothing to see: spaces, line breaks and invisible characters. */
export const isBlank = (text) => !/[^\s\u00ad\u200b-\u200f\u2060-\u2064]/.test(text);

/* The settings some Markdown files start with, between two lines of ---. */
const FRONT = /^---[ \t]*\n((?:[^\n]*\n)*?)(?:---|\.\.\.)[ \t]*(?:\n|$)/;

/* whole: the text is one document, so nobody speaks in it. */
export function parsePasted(text, { title, source = 'Pasted text', whole = false } = {}) {
  if (isBlank(text)) throw new Error('There is no text in that.');
  const clean = text.replace(/^\ufeff/, '').replace(/\r\n?/g, '\n');
  const front = whole ? FRONT.exec(clean) : null;
  const settings = front && /^[\w-]+\s*:/m.test(front[1]) ? front : null; // two rulers with text between them are not settings
  if (settings) {
    const named = /^title\s*:\s*(.+?)\s*$/m.exec(settings[1]);
    if (named) title = named[1].replace(/^(["'])(.*)\1$/, '$2');
  }
  let content = settings ? clean.slice(settings[0].length) : clean;
  const first = whole && /^\s*# +(.+?)[ \t]*#*[ \t]*(?:\n|$)/.exec(content);
  if (first) { // the title is printed above the text, so it is not repeated in it
    const named = first[1].replace(/[*_`]/g, '');
    if (!title) title = named;
    if (title === named && !isBlank(content.slice(first[0].length))) content = content.slice(first[0].length);
  }
  const lines = content.split('\n');
  let marks = whole ? [] : speakers(lines, SAID);
  if (!marks.length && !whole) { // plain labels are ordinary words too: only trust them when both sides are there
    marks = speakers(lines, LABEL);
    if (!marks.length || !isPerson(marks[0].name) || marks.every(({ name }) => isPerson(name))) marks = [];
  }
  const messages = [];
  const add = (role, part) => { if (!isBlank(part)) messages.push({ role, text: part.replace(/^\n+|\s+$/g, '') }); };
  add('assistant', lines.slice(0, marks.length ? marks[0].index : undefined).join('\n'));
  marks.forEach(({ index, name }, i) => add(isPerson(name) ? 'user' : 'assistant', lines.slice(index + 1, marks[i + 1]?.index).join('\n')));
  const named = marks.map(({ name }) => name).find((name) => !isPerson(name));
  const heading = /^#{1,3}\s+(.+?)\s*#*$/m.exec(messages.filter(({ role }) => role === 'assistant').map((message) => message.text).join('\n'));
  return { title: title || (heading ? heading[1].replace(/[*_`]/g, '') : whole ? 'Untitled document' : 'Conversation'), source, assistant: named || 'Answer', messages, notices: [] };
}
