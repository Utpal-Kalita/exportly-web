/* Pasted text -> a conversation. A page copied whole from ChatGPT names each speaker on its own line. */
const SPEAKER = /^\s*(?:#{1,6}\s*)?(You|ChatGPT) said:\s*$/gm;

export function parsePasted(text) {
  const clean = text.replace(/\r\n?/g, '\n');
  const marks = [...clean.matchAll(SPEAKER)];
  const messages = [];
  const add = (role, part) => { if (part.trim()) messages.push({ role, text: part.replace(/^\n+|\s+$/g, '') }); };
  if (marks.length) {
    add('assistant', clean.slice(0, marks[0].index));
    marks.forEach((mark, i) => add(mark[1] === 'You' ? 'user' : 'assistant', clean.slice(mark.index + mark[0].length, marks[i + 1]?.index)));
  } else add('assistant', clean);
  const heading = /^#{1,3}\s+(.+?)\s*#*$/m.exec(clean);
  return { title: heading ? heading[1].replace(/[*_`]/g, '') : 'ChatGPT conversation', source: 'Pasted text', messages, notices: [] };
}
