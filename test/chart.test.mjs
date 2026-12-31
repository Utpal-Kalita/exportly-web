/* Charts: ChatGPT's data becomes a block of the document, a picture, or a table. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { docFromPostShare } from '../src/import/chatgpt.js';
import { chartSource, readChart } from '../src/document/chart.js';
import { buildModel, imageSources } from '../src/document/model.js';
import { draftMessages, originalDraft } from '../src/document/draft.js';
import { renderMarkdown } from '../src/formats/markdown.js';
import { ticks } from '../src/draw-chart.js';

const content = { chartType: 'bar', meta: { description: 'Weight > 0, by animal' }, xKey: 'animal', series: [{ dataKey: 'kg', label: 'Weight', valueSuffix: ' kg' }], data: [{ animal: 'Tiger | cat', kg: 180 }, { animal: 'Elephant', kg: 4350 }, { animal: 'Axolotl', kg: 0.3 }] };
const answer = (chart, type = 'charts_widget_v2') => {
  const tag = `<Chart content={${typeof chart === 'string' ? chart : JSON.stringify(chart)}}/>`;
  const text = `## Weights\n\n<grid columns={2} gap={3}>\n  <grid-item>\n    **1. Tiger**\n    <text size="xs">Carnivore</text>\n  </grid-item>\n</grid>\n\n${tag}\n\nDone.`;
  const start = text.indexOf(tag);
  return docFromPostShare({ post: { text: 'T', attachments: [{ messages: [{ author: { role: 'assistant' }, content: { content_type: 'text', parts: [text] }, metadata: { genui_components: [{ type, start_index: start, end_index: start + tag.length }] } }] }] } }).messages;
};

test('a chart keeps its data through import, editing and Markdown export', () => {
  const messages = answer(content);
  assert.equal(messages[0].text, `## Weights\n\n**1. Tiger**\n\nCarnivore\n\n\`\`\`chart\n${JSON.stringify(content)}\n\`\`\`\n\nDone.`);
  const again = draftMessages(originalDraft({ title: 'T', messages }), { images: false });
  const model = buildModel({ title: 'T', source: '', messages: again });
  const [source] = imageSources(model);
  assert.deepEqual(JSON.parse(source.replace(/^chart:/, '')), content);
  const image = model.turns[0].blocks.find(({ type }) => type === 'image');
  assert.equal(image.alt, 'Weight > 0, by animal');
  assert.match(renderMarkdown(model), /\*Weight > 0, by animal\*\n\n\|  \| Weight \|\n\| --- \| ---: \|\n\| Tiger \\\| cat \| 180 kg \|\n\| Elephant \| 4,350 kg \|\n\| Axolotl \| 0\.3 kg \|\n\nDone\./);
});

test('a chart we cannot draw becomes a table, and one without data is named', () => {
  assert.match(answer({ ...content, chartType: 'radar' })[0].text, /\| Elephant \| 4,350 kg \|/);
  assert.match(answer('{"chartType":"bar"}')[0].text, /\[Chart not included: ChatGPT did not hand over its data\.\]/);
  assert.equal(chartSource('{broken'), null);
  assert.equal(readChart({ ...content, data: [{ animal: 'x', kg: '5' }] }), null);
  assert.equal(readChart({ ...content, chartType: 'pie', data: [{ animal: 'x', kg: -5 }] }).drawn, false);
});

test('a code block that is only called chart stays code', () => {
  const { turns } = buildModel({ title: 'T', source: '', messages: [{ role: 'assistant', text: '```chart\nA -> B\n```' }] });
  assert.equal(turns[0].blocks[0].type, 'code');
});

test('axes have round steps around the values', () => {
  assert.deepEqual(ticks(0.3, 4350), [0, 1000, 2000, 3000, 4000, 5000]);
  assert.deepEqual(ticks(-5, 5), [-6, -4, -2, 0, 2, 4, 6]);
  assert.deepEqual(ticks(0, 0), [0, 0.2, 0.4, 0.6, 0.8, 1]);
  const close = ticks(100, 103, false);
  assert.ok(close[0] <= 100 && close.at(-1) >= 103 && close[0] > 90);
});
