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

export function parsePasted(text, { title, source = 'Pasted text' } = {}) {
  if (isBlank(text)) throw new Error('There is no text in that.');
  const clean = text.replace(/^\ufeff/, '').replace(/\r\n?/g, '\n');
  const lines = clean.split('\n');
  let marks = speakers(lines, SAID);
  if (!marks.length) { // plain labels are ordinary words too: only trust them when both sides are there
    marks = speakers(lines, LABEL);
    if (!marks.length || !isPerson(marks[0].name) || marks.every(({ name }) => isPerson(name))) marks = [];
  }
  const messages = [];
  const add = (role, part) => { if (!isBlank(part)) messages.push({ role, text: part.replace(/^\n+|\s+$/g, '') }); };
  add('assistant', lines.slice(0, marks.length ? marks[0].index : undefined).join('\n'));
  marks.forEach(({ index, name }, i) => add(isPerson(name) ? 'user' : 'assistant', lines.slice(index + 1, marks[i + 1]?.index).join('\n')));
  const named = marks.map(({ name }) => name).find((name) => !isPerson(name));
  const heading = /^#{1,3}\s+(.+?)\s*#*$/m.exec(messages.filter(({ role }) => role === 'assistant').map((message) => message.text).join('\n'));
  return { title: title || (heading ? heading[1].replace(/[*_`]/g, '') : 'Conversation'), source, assistant: named || 'Answer', messages, notices: [] };
}
