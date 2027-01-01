/* Messages -> Markdown. ChatGPT already writes Markdown, so its text is kept as it is. */
import { closesFence } from '../document/markdown.js';
import { chartsAsTables } from '../document/chart.js';
import { visit, contentsOf, inlineText } from '../document/model.js';

/* A person's message as a Markdown quote, keeping its lines, indentation and code. */
function quoteUser(text) {
  const lines = text.trim().split('\n');
  if (lines.length === 1) return '> **You:** ' + lines[0];
  let fence = null;
  const quoted = lines.map((line, i) => {
    const marker = line.match(/^\s*(`{3,}|~{3,})/);
    const inCode = Boolean(fence || marker);
    if (fence) { if (closesFence(line, fence)) fence = null; }
    else if (marker) fence = marker[1];
    const breaks = !inCode && line.trim() && (lines[i + 1] || '').trim();
    return ('> ' + (inCode ? line : line.trimEnd()) + (breaks ? '  ' : '')).replace(/^> $/, '>');
  });
  return ['> **You:**', '>', ...quoted].join('\n');
}

/* A picture's size and place are ours, not Markdown's, and one from the visitor's device has no address: it goes in whole. */
function plainPictures(model) {
  const found = new Set();
  visit(model, ({ type, src, width, align }) => { if (type === 'image' && (width || align || src.startsWith('picture:'))) found.add(src); });
  if (!found.size) return model.messages;
  const base64 = (bytes) => { let out = ''; for (let i = 0; i < bytes.length; i += 32766) out += btoa(String.fromCharCode(...bytes.subarray(i, i + 32766))); return out; };
  const address = (src) => { const image = src.startsWith('picture:') && model.images.get(src); return image && image.bytes ? `data:${image.type};base64,${base64(image.bytes)}` : src; };
  return model.messages.map((message) => (message.role === 'user' ? message : { ...message, text: [...found].filter((src) => !src.startsWith('chart:'))
    .reduce((text, src) => text.split(`](${src})`).map((part, i) => (i ? part.replace(/^\{(?:width=\d+%|\.left|\.right| )+\}/, '') : part)).join(`](${address(src)})`), message.text) }));
}

export function renderMarkdown(model) {
  const { title, source, exportedAt, options, kind } = model;
  const messages = plainPictures(model);
  const names = [...new Set(model.turns.filter(({ role }) => role === 'assistant').map(({ name }) => name))].filter((name) => /^(?:ChatGPT|Claude|Gemini)$/.test(name));
  const stamp = exportedAt.toISOString().replace('T', ' ').slice(0, 16) + ' UTC';
  const out = [`# ${title}`, '', `_Exported ${kind || !names.length ? '' : `from ${names.join(', ')} `}on ${stamp}${options.source ? ` · ${source.replace(/\n/g, ', ')}` : ''}_`, ''];
  if (options.contents) {
    const entries = contentsOf(model);
    if (entries.length) out.push('**Contents**', '', ...entries.map(({ block, depth }) => `${'  '.repeat(depth)}- ${inlineText(block.inline)}`), '');
  }
  if (kind) return [...out, messages.map((message) => chartsAsTables(message.text.trim())).join('\n\n')].join('\n').trim() + '\n';
  messages.forEach((turn) => {
    if (turn.role === 'part') { out.push(turn.text.trim(), ''); return; }
    if (turn.role === 'user') {
      out.push(quoteUser(turn.text));
    } else {
      out.push(chartsAsTables(turn.text.trim()));
    }
    out.push('', '---', '');
  });
  return out.join('\n').trim() + '\n';
}
