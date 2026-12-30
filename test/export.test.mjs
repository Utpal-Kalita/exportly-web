import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../public/_worker.js';
import { parseInline, splitRow } from '../functions/_lib/inline.js';
import { docFromPostShare, docFromShare } from '../functions/_lib/convert.js';

/* Everything goes through the built worker, the file that is deployed. */
async function post(path, body) {
  return worker.fetch(new Request('https://x' + path, { method: 'POST', body: JSON.stringify(body) }), {});
}
const answer = (text) => [{ role: 'assistant', text }];

async function exported(format, messages) {
  const response = await post('/api/export', { title: 'Test', messages, format });
  assert.equal(response.status, 200);
  return Buffer.from(await response.arrayBuffer());
}

/* Drawn text, one string per Tj, decoded through each font's ToUnicode map as a reader would. */
async function pdfText(messages) {
  const pdf = (await exported('pdf', messages)).toString('latin1');
  const object = (id) => pdf.slice(pdf.indexOf(`\n${id} 0 obj\n`)).split('\nendobj\n')[0];
  const utf16 = (hex) => String.fromCharCode(...hex.match(/.{4}/g).map((unit) => parseInt(unit, 16)));
  const fonts = {};
  for (const [, key, id] of pdf.match(/\/Font << (.*?) >>/)[1].matchAll(/\/(F\d) (\d+) 0 R/g)) {
    const map = object(id).match(/\/ToUnicode (\d+)/);
    fonts[key] = map && new Map([...object(map[1]).matchAll(/^<(.{4})> <(.+)>$/gm)].map((m) => [m[1], utf16(m[2])]));
  }
  assert.ok(!/\) Tj/.test(pdf), 'every string is hex, as Identity-H fonts need');
  return [...pdf.matchAll(/\/(F\d) [\d.]+ Tf .*? Tm <([0-9a-f]+)> Tj/g)].map(([, key, hex]) =>
    (fonts[key] ? hex.match(/.{4}/g).map((gid) => fonts[key].get(gid)).join('') : utf16(hex)));
}

async function docxXml(messages) {
  return (await exported('docx', messages)).toString('utf8').match(/<w:document.*<\/w:document>/s)[0];
}
const docxText = async (messages) => (await docxXml(messages)).replace(/<\/w:p>/g, '\n').replace(/<[^>]+>/g, '');

test('PDF: table text and page numbers are readable', async () => {
  const text = await pdfText(answer('| Name | Value |\n|---|---|\n| Alpha | 12 |'));
  for (const word of ['Name', 'Value', 'Alpha', '12', '1 / 1']) assert.ok(text.includes(word), word);
});

test('comparison signs are not eaten as HTML', async () => {
  const messages = answer('If a < b and c > d, use List<String>.');
  assert.match((await pdfText(messages)).join(' '), /a < b and c > d, use List<String>\./);
  assert.match(await docxText(messages), /a &lt; b and c &gt; d, use List&lt;String&gt;\./);
});

test('prices keep their dollar signs, maths is still maths', async () => {
  const messages = answer('Costs $5 today and $10 tomorrow, so $x^2$ wins.');
  assert.match((await pdfText(messages)).join(' '), /Costs \$5 today and \$10 tomorrow/);
  const xml = await docxXml(messages);
  assert.match(xml, /Costs \$5 today and \$10 tomorrow/);
  assert.equal(xml.match(/<m:oMath>/g).length, 1);
});

test('code keeps its indentation, also inside a list', async () => {
  const messages = answer('1. Step:\n   ```python\n   def f():\n       return 1\n   ```\n2. Next');
  const pdf = await pdfText(messages);
  assert.ok(pdf.includes('def f():') && pdf.includes('    return 1'));
  assert.match(await docxText(messages), /def f\(\):\n {4}return 1\n2\. Next/);
});

test("a person's message keeps its lines and code", async () => {
  const messages = [{ role: 'user', text: 'Fix __init__:\nsecond line\n```js\nif (a) {\n  b();\n}\n```' }, ...answer('Done.')];
  const markdown = (await exported('md', messages)).toString();
  assert.match(markdown, /> \*\*You:\*\*\n>\n> Fix __init__: {2}\n> second line {2}\n> ```js\n> if \(a\) \{\n> {3}b\(\);\n> \}\n> ```/);
  const pdf = await pdfText(messages);
  assert.ok(pdf.includes('__init__:') && pdf.includes('  b();'));
  assert.match(await docxText(messages), /You: Fix __init__:second line\nif \(a\) \{\n {2}b\(\);\n\}/);
});

test('PDF: other scripts, typographic marks and emoji are not replaced by ?', async () => {
  const text = (await pdfText(answer('Привет “мир” — ok • Ελλάδα Việt 日本語 中文 한국어 ✅ 🚀 😀'))).join('');
  for (const part of ['Привет', '“мир”', '—', '•', 'Ελλάδα', 'Việt', '日', '中', '한', '✅', '🚀', '😀']) assert.ok(text.includes(part), part);
  assert.ok(!text.includes('?'));
});

test('maths is laid out in lists and tables', async () => {
  const messages = answer('- item \\(\\frac{a}{b}\\)\n\n| Eq |\n|---|\n| \\(x^2\\) |');
  assert.ok(!(await pdfText(messages)).join('').includes('\\'));
  const xml = await docxXml(messages);
  assert.match(xml, /<m:f>/);
  assert.match(xml, /<w:tc>.*<m:sSup>.*<\/w:tc>/);
});

test('Word equations keep every term in order', async () => {
  const text = await docxText(answer('\\(2\\sqrt{x} + y\\int_0^1 z + (a+b)^2\\)'));
  assert.match(text, /2x \+ y01 z \+ \(a\+b\)2/);
});

test('bold, italic and inline code are styled', async () => {
  const xml = await docxXml(answer('**bold** *it* `co*de*` ~~old~~ 2 * 3 * 4 snake_case_name'));
  assert.match(xml, /<w:b\/><\/w:rPr><w:t xml:space="preserve">bold</);
  assert.match(xml, /<w:i\/><\/w:rPr><w:t xml:space="preserve">it</);
  assert.match(xml, /Consolas[^>]*>.{0,40}<\/w:rPr><w:t xml:space="preserve">co\*de\*</);
  assert.match(xml, /<w:strike\/>/);
  assert.match(xml, /2 \* 3 \* 4 snake_case_name/);
});

test('messages without text get a plain 400, not a crash', async () => {
  for (const messages of [[{ role: 'user' }], [null], [{ role: 'user', text: 5 }]]) {
    const response = await post('/api/export', { messages, format: 'pdf' });
    assert.equal(response.status, 400);
    assert.equal((await response.json()).error, 'Those messages have no text.');
  }
});

test('the worker does not need Node compatibility', async () => {
  const { readFile } = await import('node:fs/promises');
  assert.doesNotMatch(await readFile(new URL('../public/_worker.js', import.meta.url), 'utf8'), /\bBuffer\b|\bprocess\./);
});

test('a long document paginates, including a table row taller than a page', async () => {
  const cell = Array.from({ length: 3000 }, (_, i) => 'w' + i).join(' ');
  const text = await pdfText(answer(`| A | B |\n|---|---|\n| ${cell} | x |\n\nend`));
  for (const word of ['w0', 'w1500', 'w2999', 'end']) assert.ok(text.includes(word), word);
});

test('shared posts keep inline code, comparisons and list nesting', () => {
  const doc = docFromPostShare({ post: { text: 'T', attachments: [{ messages: [
    { author: { role: 'assistant' }, content: { parts: ['Use `<div>` here\n- a\n  - b'] } }
  ] }] } });
  assert.equal(doc.turns[0].text, 'Use `<div>` here\n- a\n  - b');
});

test('citation markers are removed, named entities keep their name', () => {
  const text = 'Whales sing. \ue200cite\ue202turn0search4\ue202turn0news2\ue201 See \ue200entity\ue202["company","SAGE","publisher"]\ue201 now.';
  const doc = docFromShare({ mapping: { a: { message: { author: { role: 'assistant' }, content: { parts: [text] } } } } }, 'x');
  assert.equal(doc.turns[0].text, 'Whales sing. See SAGE now.');
});

test('inline edge cases', () => {
  const flat = (text) => parseInline(text).map((t) => t.math ?? t.text).join('|');
  assert.equal(flat('***both*** and **a *b* c**'), 'both| and |a |b| c');
  assert.equal(flat('[docs](https://e.org/a_(b)) <br>x'), 'docs| (https://e.org/a_(b)) \nx');
  assert.equal(flat('unclosed **bold and `tick and \\(x'), 'unclosed **bold and `tick and (x');
  assert.deepEqual(splitRow('| a \\| b | `x|y` | \\(|z|\\) |'), ['a | b', '`x|y`', '\\(|z|\\)']);
});

test('hostile input finishes quickly', () => {
  const start = Date.now();
  for (const piece of ['**a ', '`a``', '[a](', '\\(', '$a ', '*a _b ', '<a ']) parseInline(piece.repeat(20000));
  assert.ok(Date.now() - start < 4000, `${Date.now() - start} ms`);
});
