/* Editing on the page: changes to a draft, and typed text back into Markdown. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { find, insert, isolate, kindOf, moveTo, remove, replace, setKind, step } from '../src/document/edit.js';
import { draftMessages, originalDraft, readSections } from '../src/document/draft.js';
import { buildModel, visit } from '../src/document/model.js';
import { parseInline } from '../src/document/inline.js';
import { parseMarkdown } from '../src/document/markdown.js';
import { isTypable, pictureSource, sameTokens, writeBlock, writeCell, writeHeading, writeParagraph } from '../src/document/write.js';
import { renderMarkdown } from '../src/formats/markdown.js';
import { SAMPLE } from '../src/sample.js';
import { loadFixture } from './fixtures/load.mjs';

const text = (sections) => draftMessages({ sections }).map((message) => message.text).join('\n\n');
const idOf = (sections, start) => { for (const section of sections) { if (section.heading === start) return section.id; const block = section.blocks.find(({ source }) => source.startsWith(start)); if (block) return block.id; } throw new Error(start); };
const DOC = 'Intro.\n\n# A\n\na1\n\na2\n\n## A1\n\nx\n\n# B\n\nb';

test('what can be typed is written so that it reads the same', () => {
  for (const conversation of [loadFixture(), SAMPLE]) {
    for (const message of conversation.messages.filter(({ role }) => role === 'assistant')) {
      for (const block of parseMarkdown(message.text).filter((entry) => isTypable(entry) || ['heading', 'math'].includes(entry.type))) assert.deepEqual(parseMarkdown(writeBlock(block)), [block]);
    }
  }
});

test('typed characters are text, never markup', () => {
  for (const typed of ['* star', '- dash', '1. one', '2) two', '# hash', '> more', '**not bold**', 'a_b_c and _d_', '$x$ and $5', '[x](y)', '![x](y)', '[ ] open', '<b>tag</b>', '`tick`', '```', '---', '| a | b |', '\\(x\\)', '\\[x\\]', '~~no~~', 'C#', 'https://a.com/x_y_z.', 'a\\b', '\\begin{equation}', '2 * 3 * 4']) {
    const [block, ...more] = parseMarkdown(writeParagraph([{ text: typed }]));
    assert.equal(more.length, 0, typed);
    assert.equal(block.type, 'paragraph', typed);
    assert.equal(block.inline.map((token) => token.text).join(''), typed);
    assert.ok(block.inline.every((token) => !token.bold && !token.italic && !token.code), typed);
    assert.equal(parseMarkdown(`## ${writeHeading([{ text: typed }])}`)[0].inline.map((token) => token.text).join(''), typed);
  }
  assert.equal(writeParagraph([{ text: 'Costs $5 (about 2 * 3) for a_b.' }]), 'Costs $5 (about 2 * 3) for a_b.', 'no needless escapes');
  for (const tokens of [
    [{ text: 'a ' }, { text: 'bold ', bold: true }, { text: 'both', bold: true, italic: true }, { text: ' end' }],
    [{ text: 'in', bold: true }, { text: 'word' }], [{ text: 'l', href: 'https://a.com/(x)' }, { text: ' and ' }, { math: 'x|y', display: false }, { text: '5' }],
    [{ text: 'one\ntwo', italic: true }, { text: ' `', code: true }]
  ]) assert.ok(sameTokens(parseInline(writeCell(tokens)), tokens) || tokens.some(({ href }) => href), writeCell(tokens));
});

test('blocks move across sections, and a heading takes its text along', () => {
  const sections = readSections(DOC);
  const id = (start) => idOf(sections, start);
  assert.equal(text(step(sections, id('a1'), -1)), 'Intro.\n\na1\n\n# A\n\na2\n\n## A1\n\nx\n\n# B\n\nb');
  assert.equal(text(step(sections, id('x'), 1)), 'Intro.\n\n# A\n\na1\n\na2\n\n## A1\n\n# B\n\nx\n\nb');
  assert.equal(text(step(sections, id('Intro.'), 1)), '# A\n\nIntro.\n\na1\n\na2\n\n## A1\n\nx\n\n# B\n\nb');
  assert.equal(step(sections, id('Intro.'), -1), sections);
  assert.equal(step(sections, id('b'), 1), sections);
  assert.equal(text(step(sections, id('B'), -1)), 'Intro.\n\n# B\n\nb\n\n# A\n\na1\n\na2\n\n## A1\n\nx');
  assert.equal(text(step(sections, id('A'), 1)), 'Intro.\n\n# B\n\nb\n\n# A\n\na1\n\na2\n\n## A1\n\nx');
  assert.equal(text(step(sections, id('A'), -1)), '# A\n\na1\n\na2\n\n## A1\n\nx\n\nIntro.\n\n# B\n\nb');
  assert.equal(text(moveTo(sections, id('b'), id('Intro.'), false)), 'b\n\nIntro.\n\n# A\n\na1\n\na2\n\n## A1\n\nx\n\n# B');
  assert.equal(text(moveTo(sections, id('B'), id('a1'), true)), 'Intro.\n\n# A\n\na1\n\na2\n\n# B\n\nb\n\n## A1\n\nx');
  assert.equal(moveTo(sections, id('A'), id('x'), true), sections, 'not into itself');
  assert.equal(text(sections), DOC, 'the list itself is not changed');
});

test('things are added, replaced and removed, and nothing hides behind a section that is left out', () => {
  const sections = readSections(DOC);
  const id = (start) => idOf(sections, start);
  const added = insert(sections, id('a1'), [{ type: 'heading', level: 2, heading: 'New' }, { type: 'paragraph', source: 'n' }]);
  assert.equal(text(added.sections), 'Intro.\n\n# A\n\na1\n\n## New\n\nn\n\na2\n\n## A1\n\nx\n\n# B\n\nb');
  assert.equal(find(added.sections, added.id).section.heading, 'New');
  assert.equal(text(insert(sections, null, [{ type: 'rule', source: '---' }]).sections), `${DOC}\n\n---`);
  assert.equal(text(insert([], null, [{ type: 'paragraph', source: 'first' }]).sections), 'first');
  assert.equal(text(remove(sections, id('A'))), DOC.replace('# A\n\n', ''));
  const split = replace(sections, id('B'), [{ type: 'heading', level: 1, heading: 'B' }, { type: 'paragraph', source: 'c' }]);
  assert.equal(text(split), DOC.replace('# B\n\n', '# B\n\nc\n\n'));
  assert.equal(find(split, id('B')).section.heading, 'B');
  const hidden = sections.map((section) => (section.heading === 'A1' ? { ...section, included: false } : section));
  assert.match(text(remove(hidden, id('B'))), /b$/);
  assert.match(text(step(hidden, id('a2'), 1)), /# B\n\na2\n\nb$/);
});

test('a question stays a question, and text around it keeps who wrote it', () => {
  const { sections } = originalDraft({ title: 'T', messages: [{ role: 'user', text: 'Why?' }, { role: 'assistant', assistant: 'Claude', text: 'Because.\n\nReally.' }, { role: 'user', text: 'Sure?' }] });
  const roles = (list) => draftMessages({ sections: list }).map((message) => `${message.role[0]}:${message.text.replace(/\n+/g, '/')}`).join(' ');
  assert.equal(roles(step(sections, idOf(sections, 'Because.'), -1)), 'a:Because. u:Why? a:Really. u:Sure?');
  assert.equal(roles(step(sections, idOf(sections, 'Really.'), 1)), 'u:Why? a:Because. u:Sure? a:Really.');
  assert.equal(roles(step(sections, idOf(sections, 'Sure?'), -1)), 'u:Why? u:Sure? a:Because./Really.');
  assert.equal(roles(remove(sections, idOf(sections, 'Sure?'))), 'u:Why? a:Because./Really.');
  const { sections: more } = insert(sections, idOf(sections, 'Sure?'), [{ type: 'paragraph', source: 'Yes.' }]);
  assert.deepEqual(draftMessages({ sections: more }).at(-1), { role: 'assistant', text: 'Yes.', assistant: 'Claude' });
});

test('text becomes a heading, a list, a quote and back', () => {
  let sections = readSections('# T\n\none *two*\n\n- a\n- b\n\nlast');
  const kinds = (id, ...list) => { for (const kind of list) { sections = setKind(sections, id, kind); assert.equal(kindOf(find(sections, id)), kind); } };
  const id = idOf(sections, 'one');
  kinds(id, 'h2');
  assert.equal(text(sections), '# T\n\n## one *two*\n\n- a\n- b\n\nlast');
  kinds(id, 'h3', 'quote', 'numbers');
  assert.equal(text(sections), '# T\n\n1. one *two*\n\n- a\n- b\n\nlast');
  kinds(id, 'bullets'); // and joins the list below it
  assert.equal(text(sections), '# T\n\n- one *two*\n- a\n- b\n\nlast');
  kinds(id, 'tasks', 'paragraph');
  assert.equal(text(sections), '# T\n\none *two*\n\na\n\nb\n\nlast');
});

test('each block of the model knows its part of the draft', () => {
  const draft = originalDraft({ title: 'T', messages: [{ role: 'user', text: 'Q\n\nmore' }, { role: 'assistant', text: 'Before ![Cat](https://a.com/c.png) after\n\n# H\n\n- a\n\n  b\n\n```js\n\n1\n```\n\n| a | b |\n|---|---|\n| 1 | 2 |' }] });
  const { turns } = buildModel({ title: 'T', source: '', messages: draftMessages(draft, { marks: true }) });
  const ids = turns.flatMap(({ blocks }) => blocks.map(({ at, type }) => `${type}:${(() => { const { section, block } = find(draft.sections, at.id); return block ? block.type : section.heading; })()}:${at.part}/${at.parts}`));
  assert.deepEqual(ids, ['paragraph:typed:0/1', 'paragraph:typed:1/1', 'paragraph:paragraph:0/3', 'image:paragraph:1/3', 'paragraph:paragraph:2/3', 'heading:H:0/1', 'list:list:0/1', 'code:code:0/1', 'table:table:0/1']);
  const { sections, id } = isolate(draft.sections, turns[1].blocks[1].at.id, 1);
  assert.equal(find(sections, id).block.source, '![Cat](https://a.com/c.png)');
  assert.match(text(sections), /Before\n\n!\[Cat\]\(https:\/\/a\.com\/c\.png\)\n\nafter/);
});

test('a picture keeps its size and place, which Markdown files do not show', () => {
  const source = pictureSource({ src: 'https://a.com/c.png#photo', alt: 'A [cat]', width: 40, align: 'left' });
  assert.equal(source, '![A \\[cat\\]](https://a.com/c.png#photo){width=40% .left}');
  assert.deepEqual(parseMarkdown(source), [{ type: 'image', src: 'https://a.com/c.png#photo', alt: 'A [cat]', width: 40, align: 'left' }]);
  assert.deepEqual(parseInline('![x](https://a.com/c.png){not ours}')[1], { text: '{not ours}' });
  assert.deepEqual(parseMarkdown(pictureSource({ src: 'https://a.com/a b.png', alt: 'x' }))[0].src, 'https://a.com/a b.png');
  const images = new Map([['picture:1', { bytes: new Uint8Array([1, 2, 3]), type: 'image/png', width: 1, height: 1 }]]);
  const model = buildModel({ title: 'T', source: '', images, messages: [{ role: 'assistant', text: `${source}\n\n![Mine](picture:1){width=20%}\n\nend {width=20%}` }] });
  const out = renderMarkdown(model);
  assert.match(out, /photo\)\n\n!\[Mine\]\(data:image\/png;base64,AQID\)\n\nend \{width=20%\}/);
  const chart = '```chart {width=50%}\n{"chartType":"bar","xKey":"a","series":[{"dataKey":"b"}],"data":[{"a":"x","b":1}]}\n```';
  assert.equal(parseMarkdown(chart)[0].width, 50);
  assert.match(renderMarkdown(buildModel({ title: 'T', source: '', messages: [{ role: 'assistant', text: chart }] })), /\| x \| 1 \|/);
  visit(model, () => {});
});
