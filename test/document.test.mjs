import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { inflateRawSync } from 'node:zlib';
import { parseInline, safeHref, splitRow } from '../src/document/inline.js';
import { parseMarkdown } from '../src/document/markdown.js';
import { readMath } from '../src/document/math.js';
import { buildModel } from '../src/document/model.js';
import { toOmml } from '../src/document/omml.js';
import { FAMILIES, THEMES } from '../src/document/themes.js';
import { renderDocx } from '../src/formats/docx.js';
import { renderHtml } from '../src/formats/html.js';
import { renderMarkdown } from '../src/formats/markdown.js';
import { pathOps } from '../src/formats/pdf.js';
import { parsePasted } from '../src/import/pasted.js';
import { loadFixture } from './fixtures/load.mjs';

const answer = (text) => ({ title: 'Test', source: 'test', messages: [{ role: 'assistant', text }] });
const loadAsset = async (path) => new Uint8Array(readFileSync(new URL('../public/assets/doc/' + path, import.meta.url)));

function unzip(bytes) {
  const buffer = Buffer.from(bytes);
  const files = {};
  for (let at = 0; buffer.readUInt32LE(at) === 0x04034b50;) {
    const [method, packed, nameLength, extra] = [buffer.readUInt16LE(at + 8), buffer.readUInt32LE(at + 18), buffer.readUInt16LE(at + 26), buffer.readUInt16LE(at + 28)];
    const start = at + 30 + nameLength + extra;
    const data = buffer.subarray(start, start + packed);
    files[buffer.toString('utf8', at + 30, at + 30 + nameLength)] = method ? inflateRawSync(data) : data;
    at = start + packed;
  }
  return files;
}
async function docx(conversation, theme = 'minimal') {
  const blob = await renderDocx(buildModel({ ...conversation, theme: THEMES[theme] }), loadAsset);
  return unzip(await blob.arrayBuffer());
}
const body = async (text) => (await docx(answer(text)))['word/document.xml'].toString();
const textOf = (xml) => xml.replace(/<w:br\/>|<\/w:p>/g, '\n').replace(/<[^>]+>/g, '');

test('comparison signs and prices survive as text', async () => {
  const xml = await body('If a < b and c > d, use List<String>. Costs $5 today and $10 tomorrow, so $x^2$ wins.');
  assert.match(textOf(xml), /a &lt; b and c &gt; d, use List&lt;String&gt;\. Costs \$5 today and \$10 tomorrow/);
  assert.equal(xml.match(/<m:oMath>/g).length, 1);
});

test('nested lists keep their levels, order and start', () => {
  const [list] = parseMarkdown('3. a\n   - b\n     1. c\n4. d');
  assert.deepEqual([list.ordered, list.start, list.items.length], [true, 3, 2]);
  const inner = list.items[0].blocks[1];
  assert.equal(inner.ordered, false);
  assert.equal(inner.items[0].blocks[1].ordered, true);
});

test('code keeps its indentation inside a list', async () => {
  assert.match(textOf(await body('1. Step:\n   ```python\n   def f():\n       return 1\n   ```\n2. Next')), /def f\(\):\n {4}return 1\nNext/);
});

test("a person's message keeps its lines and code in Markdown", () => {
  const messages = [{ role: 'user', text: 'Fix __init__:\nsecond line\n```js\nif (a) {\n  b();\n}\n```' }, { role: 'assistant', text: 'Done.' }];
  assert.match(renderMarkdown(buildModel({ title: 'T', source: 's', messages })), /> \*\*You:\*\*\n>\n> Fix __init__: {2}\n> second line {2}\n> ```js\n> if \(a\) \{\n> {3}b\(\);\n> \}\n> ```/);
});

test('inline edge cases', () => {
  const flat = (text) => parseInline(text).map((t) => t.math ?? t.text).join('|');
  assert.equal(flat('***both*** and **a *b* c**'), 'both| and |a |b| c');
  assert.equal(parseInline('[docs](https://e.org/a_(b))')[0].href, 'https://e.org/a_(b)');
  assert.equal(flat('unclosed **bold and `tick'), 'unclosed **bold and `tick');
  assert.deepEqual(splitRow('| a \\| b | `x|y` | \\(|z|\\) |'), ['a | b', '`x|y`', '\\(|z|\\)']);
});

test('hostile input finishes quickly', () => {
  const start = Date.now();
  for (const piece of ['**a ', '`a``', '[a](', '\\(', '$a ', '*a _b ', '<a ']) parseInline(piece.repeat(20000));
  for (const piece of ['> ', '- ', '```\n', '| a ', '\\[\n']) parseMarkdown(piece.repeat(20000));
  assert.ok(Date.now() - start < 6000, `${Date.now() - start} ms`);
});

test('imported text cannot put markup or scripts into the page', () => {
  const html = renderHtml(buildModel(answer('<script>alert(1)</script> <img src=x onerror=alert(1)> [x](javascript:alert(1)) "><svg onload=alert(1)>\n\n```"><script>\nx</script>\n```\n\n$\\href{javascript:alert(1)}{x}$ $\\includegraphics{https://e.org/x}$')));
  const main = html.slice(html.indexOf('<main>'));
  assert.doesNotMatch(main, /<script|<svg onload|<img|href="javascript/i);
  assert.match(html, /Content-Security-Policy" content="default-src 'none'/);
  for (const url of ['javascript:x', 'data:text/html,x', 'file:///etc', 'vbscript:x', ' java\nscript:x']) assert.ok(!safeHref(url), url);
});

test('Word equations are native and complete', () => {
  const omml = (tex) => toOmml(readMath(tex, true).tree);
  assert.match(omml('\\frac{a}{b}'), /<m:f>.*<m:num>.*a.*<m:den>.*b/s);
  assert.match(omml('\\sum_{i=1}^{n} i'), /<m:nary>.*∑/s);
  assert.match(omml('\\begin{bmatrix}1&2\\\\3&4\\end{bmatrix}'), /<m:m>/);
  for (const tex of ['\\ce{^{14}_{6}C + H2O -> X}', '\\ce{SO4^2-}', 'x^{}_{} + \\sqrt[3]{y}']) assert.doesNotMatch(omml(tex), /undefined|<m:lim><\/m:lim>/, tex);
  assert.ok(readMath('\\undefinedthing', false).error);
});

test('the Word file is complete in every style', async () => {
  for (const [id, theme] of Object.entries(THEMES)) {
    const files = await docx(loadFixture(), id);
    const xml = files['word/document.xml'].toString();
    const styles = files['word/styles.xml'].toString();
    for (const [, style] of xml.matchAll(/<w:(?:pStyle|rStyle|tblStyle) w:val="(\w+)"/g)) assert.ok(styles.includes(`w:styleId="${style}"`), `${id}: ${style}`);
    const rels = files['word/_rels/document.xml.rels'].toString();
    for (const [, rel] of xml.matchAll(/r:(?:id|embed)="(\w+)"/g)) assert.ok(rels.includes(`Id="${rel}"`), rel);
    const ids = new Set([...files['word/numbering.xml'].toString().matchAll(/<w:num w:numId="(\d+)"/g)].map((m) => m[1]));
    for (const [, num] of xml.matchAll(/<w:numId w:val="(\d+)"/g)) assert.ok(ids.has(num));
    assert.equal((xml.match(/<w:tblHeader\/>/g) || []).length, 3);
    assert.ok((xml.match(/<m:oMath>/g) || []).length > 12);
    assert.match(xml, /<w:pStyle w:val="Heading1"\/>/);
    assert.ok(xml.includes(`w:w="${Math.round(theme.page.width * 20)}"`));
    assert.doesNotMatch(xml, /undefined(?!thing)|NaN|\[object/);
    assert.equal(Object.keys(files).filter((name) => name.endsWith('.odttf')).length, FAMILIES[theme.font.display]?.headings ? 7 : 6); // a heading font adds its bold
  }
});

test('Word gets the colour behind the title and quotes on a colour', async () => {
  const model = buildModel({ ...answer('> Quoted\n>\n> - point'), theme: THEMES.aesthetic });
  const zipped = await renderDocx(model, loadAsset, { band: 200 });
  const files = unzip(await zipped.arrayBuffer());
  assert.match(files['word/header2.xml'].toString(), /behindDoc="1".*cy="2540000"/);
  assert.match(files['word/_rels/header2.xml.rels'].toString(), /media\/band\.gif/);
  assert.equal(files['word/media/band.gif'].subarray(13, 16).toString('hex').toUpperCase(), THEMES.aesthetic.band);
  assert.match(files['word/document.xml'].toString(), new RegExp(`<w:tbl>.*w:fill="${THEMES.aesthetic.note}".*Quoted.*point.*</w:tbl>`));
});

test('nothing is dropped silently', () => {
  const model = buildModel(answer('![gone](https://e.org/a.png)\n\n$\\undefinedthing$'));
  assert.equal(model.notices.length, 2);
  const html = renderHtml(model);
  assert.match(html, /Image not included: gone\./);
  assert.match(html, /\\undefinedthing/);
});

test('empty and odd messages do not break a document', async () => {
  const xml = (await docx({ title: '', source: '', messages: [{ role: 'user', text: '' }, { role: 'assistant', text: '\u0000\ud800 ok\n\n```\n' }] }))['word/document.xml'].toString();
  assert.match(xml, /ok/);
  assert.doesNotMatch(xml, /\u0000|\ud800/);
});

test('a page copied whole is split into its speakers', () => {
  const { title, messages } = parsePasted('You said:\nHi there\nChatGPT said:\n# Hello\ntext\n\nYou said:\nThanks');
  assert.equal(title, 'Hello');
  assert.deepEqual(messages, [{ role: 'user', text: 'Hi there' }, { role: 'assistant', text: '# Hello\ntext' }, { role: 'user', text: 'Thanks' }]);
  assert.equal(parsePasted('just text').messages.length, 1);
});

test('KaTeX drawings convert to PDF paths', () => {
  assert.equal(pathOps('M1 2h3v4l-1-1z'), '1 2 m 4 2 l 4 6 l 3 5 l h');
  assert.match(pathOps('M0,0 Q3,3 6,0 T12 0'), /c .* c$/);
});
