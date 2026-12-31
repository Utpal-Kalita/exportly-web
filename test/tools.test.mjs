/* The small tools and the list of tools. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { CATEGORIES, TOOLS } from '../site/tools.mjs';
import { DEFAULTS, applySettings, readSettings } from '../src/document/settings.js';
import { THEMES } from '../src/document/themes.js';
import { parsePasted } from '../src/import/pasted.js';
import { runJson } from '../src/tools/json.js';
import { countCharacters, countWords, postLength, sms } from '../src/tools/text.js';
import { pages } from '../tools/build-site.mjs';

const json = (text, options = {}) => runJson({ text, indent: '  ', ...options });

test('JSON keeps long numbers, escapes and repeated names, and only the layout changes', () => {
  const text = '{"id":12345678901234567890,"n":1.0,"e":"\\u00e9","a":[],"o":{},"id":2}';
  assert.equal(json(text, { indent: '' }).output, text);
  assert.equal(json('{"b":[1,{"c":null}],"a":true}').output, '{\n  "b": [\n    1,\n    {\n      "c": null\n    }\n  ],\n  "a": true\n}');
  assert.equal(json('{"b":1,"a":{"d":1,"c":2}}', { indent: '', sort: true }).output, '{"a":{"c":2,"d":1},"b":1}');
  assert.deepEqual(json(text).warnings.map(({ line, column }) => [line, column]), [[1, 63]]);
  assert.equal(json('\ufeff[1]', { indent: '' }).output, '[1]');
});

test('JSON errors name the place and what to do', () => {
  for (const [text, line, column, message] of [
    ['{\n  "a": 1,\n}', 2, 9, /Remove this comma/], ["{'a': 1}", 1, 2, /double quotes/], ['{a: 1}', 1, 2, /needs double quotes/], ['[True]', 1, 2, /Write true/],
    ['[1, 2', 1, 1, /not closed/], ['{"a": "x\ny"}', 1, 7, /does not end on its line/], ['{"a" 1}', 1, 6, /colon/], ['[1 2]', 1, 4, /comma is missing/],
    ['[01]', 1, 2, /start with 0/], ['["\\x"]', 1, 3, /backslash/], ['{} {}', 1, 4, /already complete/], ['[“a”]', 1, 2, /curly/], ['[1, // one\n2]', 1, 5, /comments/]
  ]) {
    const result = json(text);
    assert.deepEqual([result.valid, result.line, result.column], [false, line, column], text);
    assert.match(result.message, message);
    assert.equal(result.excerpt[result.caret], text[result.index], 'the mark is under the place');
  }
  assert.match(json('['.repeat(1e5)).message, /levels deep/);
});

test('JSON is accepted and refused exactly as the browser does', () => {
  const base = '{"a":[1,-2.5e3,true,null,"x\\n\\u00e9"],"b":{"c":{},"d":[]},"e":0}';
  const signs = '{}[],:"\\0123.eE+-tfn \nax';
  let seed = 7;
  const random = (n) => { seed = (seed * 48271) % 2147483647; return seed % n; };
  for (let i = 0; i < 20000; i += 1) {
    let text = base;
    for (let k = 0; k <= i % 3; k += 1) { const at = random(text.length); text = text.slice(0, at) + (random(3) ? signs[random(signs.length)] : '') + text.slice(at + random(2)); }
    let data;
    try { data = JSON.parse(text); } catch (err) { data = undefined; }
    const result = json(text);
    assert.equal(result.valid, data !== undefined, text);
    if (result.valid) assert.deepEqual(JSON.parse(result.output), data, text);
  }
});

test('words are counted as word processors do', () => {
  const { words, sentences, paragraphs, characters, top } = countWords("Don't stop. Well-known facts — 3.5 kg!\r\n\r\nFacts, facts.");
  assert.deepEqual({ words, sentences, paragraphs, characters, top }, { words: 8, sentences: 3, paragraphs: 2, characters: 51, top: [['facts', 3]] });
  assert.ok(countWords('我喜欢学习').words > 1, 'a script without spaces');
  assert.equal(countWords(' \n — ').words, 0);
  assert.equal(countWords('word '.repeat(238)).reading, 60);
});

test('characters are counted as people see them, and as X and phones do', () => {
  const counts = countCharacters('Hé👩‍👩‍👧 a1!\r\nb');
  assert.deepEqual([counts.characters, counts.visible, counts.lines, counts.spaces, counts.letters, counts.digits], [8, 7, 2, 1, 4, 1]);
  assert.equal(postLength(`See https://example.com/${'a'.repeat(90)} 🙂`), 4 + 23 + 1 + 2);
  assert.equal(postLength('日本'), 4);
  assert.deepEqual(sms('a'.repeat(160)).parts, 1);
  assert.deepEqual(sms('a'.repeat(161)).parts, 2);
  assert.deepEqual(sms('€'), { length: 2, parts: 1, one: 160 });
  assert.deepEqual(sms(`${'a'.repeat(70)}“`), { length: 71, parts: 2, one: 70 });
  assert.deepEqual(sms('').parts, 0);
});

test('Markdown is read as one document, with its settings block left out', () => {
  const front = parsePasted('---\ntitle: "My plan"\ntags: [a]\n---\n# Goals\n\nYou said:\n\nText', { whole: true });
  assert.equal(front.title, 'My plan');
  assert.equal(front.messages.length, 1);
  assert.equal(front.messages[0].text, '# Goals\n\nYou said:\n\nText');
  const plain = parsePasted('# My *plan*\n\nText\n\n# More', { whole: true });
  assert.deepEqual([plain.title, plain.messages[0].text], ['My plan', 'Text\n\n# More'], 'the title is not repeated');
  assert.equal(parsePasted('# Only', { whole: true }).messages[0].text, '# Only');
  assert.match(parsePasted('---\n\nA note between rulers\n\n---\n\nText', { whole: true }).messages[0].text, /between rulers/);
  assert.equal(parsePasted('Text only', { whole: true }).title, 'Untitled document');
});

test('text size and margins change the pages, and stored settings are checked', () => {
  const theme = THEMES.professional;
  const large = applySettings(theme, { ...DEFAULTS, size: 'large', margins: 'narrow' });
  assert.ok(large.size.body > theme.size.body && large.page.side < theme.page.side && large.page.top >= 56);
  assert.deepEqual(applySettings(theme, DEFAULTS).size, theme.size);
  assert.deepEqual(readSettings({ paper: 'letter', size: 'huge', font: 'constructor', margins: 'toString', author: 5, landscape: 'yes', cover: true, pictures: 'giant' }), { paper: 'letter' });
  assert.equal(readSettings({ pictures: 'small' }).pictures, 'small');
  assert.equal(applySettings(theme, { ...DEFAULTS, pictures: 'small' }).pictures, 0.4);
});

test('every listed tool has a page, a category and working related links', () => {
  const all = pages();
  assert.equal(new Set(TOOLS.map(({ path }) => path)).size, TOOLS.length);
  for (const { path, category, use, words } of TOOLS) {
    assert.ok(CATEGORIES[category] && use && words, path);
    assert.ok(all[`${path.slice(1)}.html`].includes(`data-actions="${path}"`), path);
    for (const page of ['index.html', 'tools.html']) assert.ok(all[page].includes(`data-star="${path}"`), `${page}: ${path}`);
  }
  for (const id of Object.keys(CATEGORIES)) assert.ok(TOOLS.some(({ category }) => category === id), `${id} is empty`);
});
