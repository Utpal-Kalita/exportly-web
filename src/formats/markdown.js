/* Messages -> Markdown. ChatGPT already writes Markdown, so its text is kept as it is. */
import { closesFence } from '../document/markdown.js';
import { chartsAsTables } from '../document/chart.js';
import { contentsOf, inlineText } from '../document/model.js';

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

export function renderMarkdown(model) {
  const { title, source, messages, exportedAt, options, kind } = model;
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
