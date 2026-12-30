/* Files, pasted text from any assistant, and several conversations in one document. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { deflateRawSync } from 'node:zlib';
import { draftMessages, moveSection, originalDraft, removeSection } from '../src/document/draft.js';
import { buildModel } from '../src/document/model.js';
import { PURPOSES, arrange } from '../src/document/purposes.js';
import { renderHtml } from '../src/formats/html.js';
import { linkProblem, parsePasted, readExport, readFile } from '../src/import/index.js';
import { combine, findSame } from '../src/merge.js';

const file = (name, data) => new File([typeof data === 'string' || Buffer.isBuffer(data) ? data : JSON.stringify(data)], name);
const chatgpt = (title, ...texts) => {
  const mapping = { root: { id: 'root', children: ['0'] } };
  texts.forEach((text, i) => { mapping[i] = { id: String(i), parent: i ? String(i - 1) : 'root', children: i < texts.length - 1 ? [String(i + 1)] : [], message: { author: { role: i % 2 ? 'assistant' : 'user' }, content: { content_type: 'text', parts: [text] } } }; });
  return { title, create_time: 1750000000, current_node: String(texts.length - 1), mapping };
};
const claude = (name, ...messages) => ({ uuid: 'c', name, created_at: '2026-01-02T10:00:00Z', chat_messages: messages });

/* A ZIP with deflated and stored entries, written by hand so that the reader is not tested against its own writer. */
function zip(entries, claimed) {
  const parts = [];
  const directory = [];
  let at = 0;
  for (const [name, text, method] of entries) {
    const data = method ? deflateRawSync(Buffer.from(text)) : Buffer.from(text);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0); local.writeUInt16LE(method, 8); local.writeUInt16LE(name.length, 26);
    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0); central.writeUInt16LE(method, 10); central.writeUInt32LE(data.length, 20);
    central.writeUInt32LE(claimed ?? text.length, 24); central.writeUInt16LE(name.length, 28); central.writeUInt32LE(at, 42);
    parts.push(local, Buffer.from(name), data);
    directory.push(central, Buffer.from(name));
    at += 30 + name.length + data.length;
  }
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt32LE(Buffer.concat(directory).length, 12); end.writeUInt32LE(at, 16);
  return Buffer.concat([...parts, ...directory, end]);
}

test('a ChatGPT export opens from its ZIP, also when it is split into several files', async () => {
  const found = await readFile(file('export.zip', zip([
    ['user.json', '{}', 0], ['conversations-000.json', JSON.stringify([chatgpt('One', 'Hi', '# Hello')]), 8], ['folder/conversations-001.json', JSON.stringify([chatgpt('Two', 'A', 'B')]), 0]
  ])));
  assert.deepEqual(found.map(({ title }) => title).sort(), ['One', 'Two']);
  const { messages, assistant } = found.find(({ title }) => title === 'One').read();
  assert.deepEqual([assistant, messages], ['ChatGPT', [{ role: 'user', text: 'Hi' }, { role: 'assistant', text: '# Hello' }]]);
});

test('a Claude export keeps text, files and written documents, on the last branch', () => {
  const [found] = readExport([claude('Plan',
    { uuid: '1', parent_message_uuid: '0', sender: 'human', text: 'old', content: [{ type: 'text', text: 'Write it' }], attachments: [{ file_name: 'notes.txt' }] },
    { uuid: '2', parent_message_uuid: '1', sender: 'assistant', content: [{ type: 'text', text: 'First try' }] },
    { uuid: '3', parent_message_uuid: '1', sender: 'assistant', content: [{ type: 'thinking', thinking: 'secret' }, { type: 'text', text: 'Here.' }, { type: 'tool_use', name: 'artifacts', input: { command: 'create', type: 'text/markdown', title: 'Doc', content: 'Body' } }, { type: 'tool_use', name: 'artifacts', input: { command: 'update', new_str: 'x' } }] })]);
  const { messages, assistant, notices } = found.read();
  assert.equal(assistant, 'Claude');
  assert.deepEqual(messages, [{ role: 'user', text: '[Attached file, not included: notes.txt]\n\nWrite it' }, { role: 'assistant', text: 'Here.\n\n## Doc\n\nBody' }]);
  assert.match(notices[0], /working steps/);
  assert.equal(readExport([claude('Old', { sender: 'assistant', text: 'Plain' })])[0].read().messages[0].text, 'Plain');
});

test('files that cannot be used are refused with a reason', async () => {
  for (const [bad, reason] of [[file('a.pdf', 'x'), /Choose a \.zip or \.json/], [file('a.zip', 'no zip here, just text'), /could not be read/], [file('a.zip', zip([['x.json', '{}', 0]])), /no conversations\.json/],
    [file('a.json', '{"a":'), /damaged/], [file('a.json', '{"a":1}'), /No conversations/], [file('a.json', '[null,3,{"mapping":7}]'), /No conversations/], [file('a.txt', ''), /empty/]]) await assert.rejects(() => readFile(bad), reason, bad.name);
});

test('text files and pasted chats of any assistant are split into their speakers', async () => {
  const [notes] = await readFile(file('My notes.md', 'Just text'));
  assert.equal(notes.title, 'My notes');
  const roles = (text) => { const { assistant, messages } = parsePasted(text); return [assistant, ...messages.map(({ role, text: said }) => `${role}: ${said}`)]; };
  assert.deepEqual(roles('You said:\nHi\nClaude said:\nHello'), ['Claude', 'user: Hi', 'assistant: Hello']);
  assert.deepEqual(roles('You said\nHi\nGemini said\nHello'), ['Gemini', 'user: Hi', 'assistant: Hello']);
  assert.deepEqual(roles('**User:**\nHi\n\n**Assistant:**\nHello'), ['Assistant', 'user: Hi', 'assistant: Hello']);
  assert.equal(roles('## User:\nThe person at the keyboard.').length, 2, 'a heading is not a speaker');
  assert.equal(roles('```\nYou said:\nChatGPT said:\n```').length, 2, 'code is left alone');
  assert.match(linkProblem('https://claude.ai/share/abc'), /Claude does not let/);
  assert.equal(linkProblem('https://chatgpt.com/share/abc'), null);
});

const long = 'An answer that is long enough to be recognised when it turns up again. '.repeat(5);
const a = { title: 'First', source: 'https://chatgpt.com/share/1', assistant: 'ChatGPT', notices: ['n'], messages: [{ role: 'user', text: 'Q1' }, { role: 'assistant', text: `# One\n\n${long}` }] };
const b = { title: 'Second', source: 'Claude data export', assistant: 'Claude', notices: ['n'], messages: [{ role: 'user', text: 'Q1' }, { role: 'assistant', text: `# One\n\n${long}` }, { role: 'user', text: 'Q2' }, { role: 'assistant', text: '# Two\n\nNew.' }] };

test('several conversations become one, in order, without repeated answers', () => {
  assert.equal(combine([a]), a);
  const both = combine([a, b]);
  assert.equal(both.title, 'First and Second');
  assert.deepEqual(both.messages.map(({ role, text }) => `${role} ${text.slice(0, 6)}`), ['part First', 'user Q1', 'assistant # One\n', 'part Second', 'user Q2', 'assistant # Two\n']);
  assert.deepEqual(both.notices, ['n', '1 answer in “Second” is left out, because “First” already has it.']);
  assert.equal(findSame([a], { ...a, title: 'Other name' }), a);
  assert.equal(findSame([a], b), undefined);
  assert.equal(combine([a, { ...a, title: 'Copy', source: '' }]).messages.length, 3, 'a full copy adds no empty heading');
});

test('merged conversations keep their speakers and move as a whole', () => {
  const both = combine([a, b]);
  const draft = originalDraft(both);
  assert.deepEqual(draft.sections.filter(({ level }) => level).map(({ level, heading }) => `${level} ${heading}`), ['1 First', '2 One', '1 Second', '2 Two']);
  const html = renderHtml(buildModel({ ...both, messages: draftMessages(draft) }));
  assert.deepEqual([...html.matchAll(/class="speaker">(.*?)</g)].map((m) => m[1]), ['You', 'ChatGPT', 'You', 'Claude']);
  assert.match(html, /<section class="part"><h2 class="h1"[^>]*>First</);
  assert.match(html, /Claude data export/);
  const names = (sections) => sections.filter(({ level }) => level).map(({ heading }) => heading).join(' ');
  const second = draft.sections.find(({ heading }) => heading === 'Second').id;
  assert.equal(names(moveSection(draft.sections, second, -1)), 'Second Two First One');
  assert.equal(names(moveSection(moveSection(draft.sections, second, -1), second, 1)), 'First One Second Two');
  assert.equal(names(removeSection(draft.sections, second)), 'First One');
});

test('document types arrange merged conversations as chapters', () => {
  const three = combine([a, { ...b, messages: [...b.messages.slice(2), { role: 'user', text: 'Q3' }, { role: 'assistant', text: 'Third.' }] }, { title: 'Open', source: '', notices: [], messages: [{ role: 'user', text: 'Never answered' }] }]);
  const draft = arrange(three, PURPOSES.ebook);
  assert.deepEqual(draft.sections.filter(({ level }) => level).map(({ level, heading }) => `${level} ${heading}`), ['1 First', '2 One', '1 Second', '2 Q2', '3 Two', '2 Q3', '1 Open']);
  assert.match(draftMessages(draft)[0].text, /> Never answered/);
});
