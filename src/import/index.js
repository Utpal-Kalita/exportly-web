/* Every way into Exportly. Each assistant is one entry here; its readers return the same
 * conversation, { title, source, assistant, messages: [{ role, text }], notices }.
 *
 *   link       matches the assistant's own share links
 *   readable   whether those can be read: only if the service hands them out without a login
 *   export     a reader for one conversation of its data export, if its format is known */
import { chatgptExport } from './chatgpt.js';
import { claudeExport } from './claude.js';
import { addressIn } from './link.js';
import { isBlank, parsePasted } from './pasted.js';
import { readZip } from './zip.js';

export const ASSISTANTS = [
  { name: 'ChatGPT', link: /^https?:\/\/(?:www\.)?(?:chatgpt\.com|chat\.openai\.com)\/\S+/i, readable: true, export: chatgptExport },
  { name: 'Claude', link: /^https?:\/\/(?:www\.)?claude\.(?:ai|com)\/\S+/i, readable: false, export: claudeExport },
  { name: 'Gemini', link: /^https?:\/\/(?:gemini\.google\.com|share\.gemini\.google|g\.co\/gemini)\/\S+/i, readable: true }
];

export const assistantOf = (url) => ASSISTANTS.find(({ link }) => link.test(addressIn(url)));

/* Why a link cannot be read, or null. */
export function linkProblem(url) {
  const found = assistantOf(url);
  return found && !found.readable ? `${found.name} does not let other sites read its links. Copy the conversation and paste it as text${found.export ? `, or choose the file from ${found.name}\u2019s data export` : ''}.` : null;
}

const MAX_FILE = 250_000_000;
const parse = (text) => { try { return JSON.parse(text); } catch (err) { throw new Error('That JSON file is damaged or incomplete.'); } };

/* Exported JSON -> [{ title, date, assistant, read() }], newest first. */
export function readExport(data) {
  const all = Array.isArray(data) ? data : data && Array.isArray(data.conversations) ? data.conversations : [data];
  const found = all.flatMap((raw) => {
    const assistant = ASSISTANTS.find((entry) => entry.export && entry.export.detect(raw));
    if (!assistant) return [];
    const reader = assistant.export;
    const date = reader.date(raw);
    return [{
      title: String(reader.title(raw) || '').trim() || 'Untitled', date: date && !Number.isNaN(date.getTime()) ? date : null, assistant: assistant.name,
      read: () => ({ assistant: assistant.name, ...reader.read(raw) })
    }];
  });
  return found.sort((a, b) => (b.date || 0) - (a.date || 0));
}

/* A chosen file -> the conversations in it, as from readExport. */
export async function readFile(file, { whole = false } = {}) {
  if (file.size === 0) throw new Error('That file is empty.');
  const extension = (/\.([a-z0-9]+)$/i.exec(file.name) || ['', ''])[1].toLowerCase();
  let found;
  if (extension === 'zip') {
    const entries = (await readZip(file)).filter(({ name }) => /(?:^|\/)conversations(?:-\d+)?\.json$/.test(name));
    if (!entries.length) throw new Error('That ZIP file has no conversations.json. Choose the export you got from ChatGPT or Claude.');
    let left = MAX_FILE;
    found = [];
    for (const entry of entries) {
      const text = await entry.text(left);
      left -= text.length;
      found.push(...readExport(parse(text)));
    }
    found.sort((a, b) => (b.date || 0) - (a.date || 0));
  } else if (file.size > MAX_FILE) throw new Error('That file is too large to open in a browser.');
  else if (extension === 'json') found = readExport(parse(await file.text()));
  else if (['md', 'markdown', 'txt'].includes(extension)) {
    const conversation = parsePasted(await file.text(), { source: file.name, whole });
    if (['Conversation', 'Untitled document'].includes(conversation.title)) conversation.title = file.name.replace(/\.[^.]+$/, '');
    return [{ title: conversation.title, date: null, assistant: conversation.assistant, read: () => conversation }];
  } else throw new Error('Choose a .zip or .json data export from ChatGPT or Claude, or a .md or .txt file.');
  if (!found.length) throw new Error('No conversations were found in that file. Exportly reads data exports from ChatGPT and Claude.');
  return found;
}

export { addressIn, isBlank, parsePasted };
