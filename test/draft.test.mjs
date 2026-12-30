/* Drafts, document types and settings: what happens between the import and the document model. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { draftMessages, includeSection, moveSection, originalDraft, quote, readCode, readSections, readTable, removeSection, unquote, writeCode, writeTable } from '../src/document/draft.js';
import { parseMarkdown } from '../src/document/markdown.js';
import { PURPOSES, arrange, firstSentence } from '../src/document/purposes.js';
import { DEFAULTS, applySettings, pageOptions } from '../src/document/settings.js';
import { THEMES } from '../src/document/themes.js';
import { SAMPLE } from '../src/sample.js';
import { TEMPLATES, templateDraft } from '../src/templates.js';
import { loadFixture } from './fixtures/load.mjs';

const chat = (...texts) => ({ title: 'Chat', source: 'test', notices: [], messages: texts.map((text, i) => ({ role: texts.length > 1 && i % 2 === 0 ? 'user' : 'assistant', text })) });
const outline = (draft) => draft.sections.map((section) => `${'#'.repeat(section.level)} ${section.heading}`.trim());
const words = (text) => text.toLowerCase().match(/[\p{L}\p{N}]+/gu) || [];
const textOf = (draft) => draftMessages(draft).map((message) => message.text).join('\n');

test('an untouched draft is the conversation, block for block', () => {
  for (const conversation of [loadFixture(), SAMPLE, ...TEMPLATES.map(({ title, text }) => ({ ...chat(text), title }))]) {
    const messages = draftMessages(originalDraft(conversation));
    assert.equal(messages.length, conversation.messages.length);
    messages.forEach((message, i) => {
      if (message.role === 'user') assert.equal(message.text, conversation.messages[i].text);
      else assert.deepEqual(parseMarkdown(message.text), parseMarkdown(conversation.messages[i].text));
    });
  }
});

test('an unclosed code block does not swallow what follows it', () => {
  const [section] = readSections('```js\nlet a = 1;');
  section.blocks.push({ id: 'x', type: 'paragraph', source: 'after' });
  assert.deepEqual(parseMarkdown(draftMessages({ sections: [section] })[0].text).map((block) => block.type), ['code', 'paragraph']);
});

test('sections move, leave and go together with their subsections', () => {
  const sections = readSections('# A\n\na\n\n## A1\n\nx\n\n# B\n\nb\n\n# C\n\nc');
  const names = (list) => list.map((section) => section.heading).join(' ');
  const [a, a1, b, c] = sections.map((section) => section.id);
  assert.equal(names(moveSection(sections, a, 1)), 'B A A1 C');
  assert.equal(names(moveSection(sections, b, -1)), 'B A A1 C');
  assert.equal(names(moveSection(sections, c, -1)), 'A A1 C B');
  assert.equal(names(moveSection(sections, a, -1)), 'A A1 B C');
  assert.equal(names(moveSection(sections, c, 1)), 'A A1 B C');
  assert.equal(names(removeSection(sections, a)), 'B C');
  assert.equal(draftMessages({ sections: includeSection(sections, a, false) })[0].text, '# B\n\nb\n\n# C\n\nc');
  assert.equal(names(sections), 'A A1 B C', 'the list itself is not changed');
  assert.ok(a1);
});

test('tables, code and quotes survive being taken apart and put back', () => {
  const source = '| A | B |\n|:--|--:|\n| `a \\| b` | $1 |\n| short |';
  assert.deepEqual(parseMarkdown(writeTable(readTable(source))), parseMarkdown(source));
  const table = readTable(source);
  table.rows[1][1] = 'x | y\nz';
  const [block] = parseMarkdown(writeTable(table));
  assert.equal(block.rows[0].length, 2);
  assert.equal(block.rows[0][1].map((token) => token.text).join(''), 'x | y z');
  const code = writeCode({ info: 'md', text: '```js\nx\n```' });
  assert.deepEqual(readCode(code), { info: 'md', text: '```js\nx\n```' });
  assert.equal(unquote(quote('one\ntwo\n\nthree')), 'one\ntwo\n\nthree');
});

test('no document type invents text or drops it silently', () => {
  for (const conversation of [loadFixture(), SAMPLE, ...TEMPLATES.map(({ title, text }) => ({ ...chat(text), title }))]) {
    const known = new Set(words(conversation.messages.map((message) => message.text).join('\n') + ` ${conversation.title}`));
    for (const purpose of Object.values(PURPOSES)) {
      const draft = arrange(conversation, purpose);
      const own = new Set(words(purpose.parts.map((part) => part.title || '').join(' ') + ' Key terms Revision summary Formulas Topic Formula References Question Part'));
      const written = textOf(draft);
      const strange = words(written).filter((word) => !known.has(word) && !own.has(word) && !/^\d+$/.test(word));
      assert.deepEqual(strange, [], `${purpose.id}: ${conversation.title}`);
      if (purpose.condense) continue; // says how many paragraphs it cut
      const kept = new Set(words(`${written} ${draft.title}`));
      const lost = conversation.messages.filter((message) => message.role === 'assistant').flatMap((message) => words(message.text)).filter((word) => !kept.has(word));
      // a heading may be replaced by the type's own word for the same thing
      assert.deepEqual(lost.filter((word) => !/^(overview|background|introduction|summary|executive|conclusion|abstract|tl|dr)$/.test(word)), [], `${purpose.id}: ${conversation.title}`);
    }
  }
});

test('parts are found by their headings, ordered, and reported when missing', () => {
  const draft = arrange(chat('Write it', '## Conclusion\n\nEnd.\n\n## TL;DR\n\nShort.\n\n## Prices\n\nHigh.\n\n## Next steps\n\n- Buy'), PURPOSES.business);
  assert.deepEqual(outline(draft), ['# Executive summary', '# Prices', '# Next steps', '# Conclusion']);
  assert.deepEqual(draft.missing, ['Background', 'Findings', 'Analysis']);
  assert.ok(draft.notices.some((notice) => /question itself is left out/.test(notice)));
  const paper = arrange(chat('# Sources to avoid\n\nBlogs.\n\n# Method\n\nWe asked [a panel](https://example.com/a).'), PURPOSES.research);
  assert.deepEqual(outline(paper), ['# Method', '# Sources to avoid', '# References']);
  assert.match(textOf(paper), /1\. a panel\. https:\/\/example\.com\/a/);
  assert.deepEqual(outline(arrange(chat('# Method\n\nNo links here.'), PURPOSES.research)), ['# Method'], 'no references without sources');
});

test('questions become chapters, long ones stay as quotes', () => {
  const draft = arrange(chat('What is a cat?', 'A cat is an animal.', `Tell me more. ${'And more. '.repeat(20)}`, '## Food\n\nFish.'), PURPOSES.ebook);
  assert.deepEqual(outline(draft), ['# What is a cat?', '# Tell me more', '## Food']);
  assert.match(textOf(draft), /> Tell me more\. And more\./);
});

test('meeting notes collect decisions and actions from the text', () => {
  const draft = arrange(chat('We talked.\n\n- Decision: cut the menu\n- The menu is long\n- Action: Ana tests it\n\nDecision: launch in May'), PURPOSES.meeting);
  const part = (name) => draft.sections.find((section) => section.heading === name).blocks.map((block) => block.source).join('\n');
  assert.equal(part('Decisions'), '- Decision: cut the menu\n- Decision: launch in May');
  assert.equal(part('Action items'), '- Action: Ana tests it');
  assert.ok(!arrange(chat('# Plans\n\nNothing was agreed.'), PURPOSES.meeting).sections.some((section) => section.heading === 'Decisions'));
});

test('first sentences are whole sentences', () => {
  assert.equal(firstSentence('It costs $1.50, e.g. in May. Then more.'), 'It costs $1.50, e.g. in May.');
  assert.equal(firstSentence('Dr. Lee wrote $a. B$ here. Next.'), 'Dr. Lee wrote $a. B$ here.');
  assert.equal(firstSentence('The balance is'), null);
  assert.equal(firstSentence('Consider this:'), null);
});

test('settings change the page and leave the style as it was', () => {
  const before = JSON.stringify(THEMES.academic);
  const theme = applySettings(THEMES.academic, { ...DEFAULTS, paper: 'legal', landscape: true, font: 'figtree' });
  assert.deepEqual([theme.page.width, theme.page.height, theme.font.text], [1008, 612, 'figtree']);
  assert.equal(theme.page.content, 1008 - 2 * theme.page.side);
  assert.equal(JSON.stringify(THEMES.academic), before);
  assert.equal(pageOptions(DEFAULTS, PURPOSES.ebook).cover, true);
  assert.equal(pageOptions({ ...DEFAULTS, cover: false }, PURPOSES.ebook).cover, false);
  assert.equal(pageOptions({ ...DEFAULTS, running: false }).pageNumbers, false);
});

test('there is a complete template for every document type', () => {
  for (const id of Object.keys(PURPOSES)) assert.ok(TEMPLATES.some((template) => template.purpose === id && THEMES[template.theme]), id);
  for (const template of TEMPLATES) {
    const missing = arrange({ ...chat(template.text), title: template.title }, PURPOSES[template.purpose]).missing;
    assert.deepEqual(missing, [], template.id);
    assert.ok(templateDraft(template).sections.length > 2);
  }
});
