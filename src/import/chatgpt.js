/* ChatGPT's own data -> { title, source, messages: [{ role, text }], notices }. Shared links and
 * the data export use the same tree of messages. Runs on the server for links, in the browser for files. */
import { chartSource } from '../document/chart.js';

/* ChatGPT wraps citations and widgets in private-use characters:
   U+E200 kind U+E202 argument ... U+E201. Keep the words a reader would see, drop the ids. */
function stripMarkers(text) {
  return text
    .replace(/ ?\ue200([^\ue200\ue201]*)\ue201/g, (whole, body) => {
      const [kind, first = ''] = body.split('\ue202');
      if (kind === 'image_group') return `\n\n${NO_PICTURES}\n\n`;
      let label = kind === 'url' ? first : '';
      if (kind === 'entity') {
        try { label = String(JSON.parse(first)[1] || ''); } catch (err) { label = ''; }
      }
      return label && (whole[0] === ' ' ? ' ' : '') + label;
    })
    .replace(/[\ue200-\ue202]/g, '');
}

function cleanText(text) {
  return stripMarkers(String(text || ''))
    .replace(/\r\n/g, '\n');
}

const NO_CHART = '[Chart not included: ChatGPT did not hand over its data.]';
const NO_IMAGE = '[Image not included: ChatGPT does not hand it over with the conversation.]';

const NO_PICTURES = '[Pictures from the web not included: ChatGPT does not hand over their addresses.]';
const hostOf = (url) => { try { return new URL(url).hostname.replace(/^www\./, ''); } catch (err) { return ''; } };

/* Pictures from the web that ChatGPT found -> Markdown. The smaller copy is sharp enough for a page; the words are
 * what was searched for and the site it is from, as ChatGPT names no other description. */
function picture(found, words) {
  const { thumbnail_url: small, content_url: full, url, image_search_query: query, title } = (found && found.image_result) || found || {};
  const address = [small, full].find((entry) => /^https:\/\/[^\s"<>()]+$/.test(entry));
  if (!address) return null;
  const site = hostOf(url);
  const plain = String(words || query || (found && found.image_search_query) || title || '').replace(/[[\]<>"\\*_`\s]+/g, ' ').trim();
  return `![${[plain, site && `(${site})`].filter(Boolean).join(' ')}](${address}${address.includes('#') ? '' : '#photo'})`; // #photo: html.js and docx.js keep it to a modest size
}

/* In an answer such a picture is a tag that only says what to look for. What was found is in the message's data, with
 * the place of the tag counted in characters (an emoji is one). */
function placePictures(text, metadata) {
  const results = metadata.model_dil_v2?.appData?.opGenui?.componentResults || {};
  const signs = Array.from(text);
  const tags = (Array.isArray(metadata.genui_components) ? metadata.genui_components : [])
    .filter((entry) => entry && Number.isInteger(entry.start_index)).sort((a, b) => b.start_index - a.start_index);
  for (const { start_index: from, end_index: to, component_resolution_id: id, safe_urls: safe } of tags) { // from the end, so that places stay right
    const tag = signs.slice(from, to).join('');
    if (!/^<[A-Z]\w*\b[\s\S]*>$/.test(tag)) continue; // a picture, or another block that shows pictures
    if (/^<Chart\b/.test(tag)) {
      const source = chartSource((/\bcontent=\{(\{[\s\S]*\})\}/.exec(tag) || [])[1]);
      signs.splice(from, to - from, `\n\n${source || NO_CHART}\n\n`);
      continue;
    }
    const query = (/\bquery="([^"]*)"/.exec(tag) || [])[1];
    const addresses = (Array.isArray(safe) ? safe : []).map((entry) => entry && entry.url).filter((url) => typeof url === 'string');
    const copies = addresses.filter((url) => hostOf(url) === 'images.openai.com');
    const shown = results[id]?.state?.images;
    const found = (Array.isArray(shown) ? shown : []).map((entry) => picture(entry, query)).filter(Boolean);
    if (!found.length) found.push(picture({ thumbnail_url: copies[copies.length - 1], url: addresses.find((url) => !copies.includes(url)) }, query));
    if (found[0]) signs.splice(from, to - from, `\n${found.join('\n\n')}\n`);
  }
  let out = signs.join('');
  for (const entry of Array.isArray(metadata.content_references) ? metadata.content_references : []) { // a row of pictures
    if (!entry || entry.type !== 'image_group' || !entry.matched_text) continue;
    const found = (Array.isArray(entry.images) ? entry.images : []).map((image) => picture(image)).filter(Boolean);
    if (found.length) out = out.replace(entry.matched_text, () => `\n\n${found.join('\n\n')}\n\n`);
  }
  return out;
}

/* The text of a message. Whatever has no text is named, so the reader knows it is missing. */
function messageText(message) {
  const content = (message && message.content) || {};
  if (Array.isArray(content.parts)) {
    if (content.parts.length === 1 && typeof content.parts[0] === 'string') return placePictures(content.parts[0], message.metadata || {});
    return content.parts.map((part) => {
      if (typeof part === 'string') return part;
      if (!part || typeof part !== 'object') return '';
      if (part.content_type === 'image_asset_pointer') return NO_IMAGE;
      if (typeof part.text === 'string') return part.text; // e.g. an audio transcription
      return `[Content not included: ${String(part.content_type || 'unknown type').replace(/_/g, ' ')}.]`;
    }).filter(Boolean).join('\n\n');
  }
  return typeof content.text === 'string' ? content.text : '';
}

/* One message -> { role, text }, or { skipped } for the steps between question and answer. */
function readMessage(message) {
  const role = message && message.author && message.author.role;
  const metadata = (message && message.metadata) || {};
  if (!role || role === 'system' || metadata.is_visually_hidden_from_conversation) return {};
  const type = message.content && message.content.content_type;
  if (role === 'tool') {
    const parts = (message.content && message.content.parts) || [];
    const images = parts.filter((part) => part && part.content_type === 'image_asset_pointer').length;
    return images ? { role: 'assistant', text: Array(images).fill(NO_IMAGE).join('\n\n') } : { skipped: true };
  }
  if (type === 'thoughts' || type === 'reasoning_recap') return { skipped: true };
  if (role === 'assistant' && message.recipient && message.recipient !== 'all') {
    const canvas = /^canmore\.create/.test(message.recipient) && readCanvas(messageText(message));
    return canvas ? { role, text: canvas } : { skipped: true };
  }
  const files = role === 'user' ? (metadata.attachments || []).map((file) => file && file.name).filter((name) => typeof name === 'string') : [];
  const text = [...files.map((name) => `[Attached file, not included: ${name}]`), cleanText(messageText(message)).trim()].filter(Boolean).join('\n\n');
  return { role: role === 'user' ? 'user' : 'assistant', text };
}

/* A canvas document arrives as JSON: { name, type, content }. */
function readCanvas(text) {
  try {
    const { name, type, content } = JSON.parse(text);
    if (typeof content !== 'string') return null;
    const code = /^code\/([\w+#-]+)/.exec(type || '');
    const fence = '`'.repeat(Math.max(3, ...(content.match(/`+/g) || []).map((run) => run.length + 1)));
    return `## ${name || 'Canvas'}\n\n${code ? `${fence}${code[1]}\n${content}\n${fence}` : content}`;
  } catch (err) {
    return null;
  }
}

/* Consecutive messages of one role are one turn. */
function collect(messages, tidy = (text) => text) {
  const turns = [];
  let skipped = 0;
  for (const message of messages) {
    const read = readMessage(message);
    if (read.skipped) skipped++;
    const widgets = message?.metadata?.genui_components?.length;
    const text = read.text && (widgets ? stripWidgets : tidy)(read.text).trim();
    if (!text) continue;
    const last = turns[turns.length - 1];
    if (last && last.role === read.role) last.text += '\n\n' + text;
    else turns.push({ role: read.role, text });
  }
  const notices = skipped ? ['ChatGPT\u2019s working steps (searches, code runs, reasoning) are not part of the document.'] : [];
  return { turns, notices };
}

/* ChatGPT's shared-post answers carry widget markup: <box gap={3}>, <row ...>,
   <badge ...>, <AsyncImage ... />. Drop the tags, keep the text inside them, and
   leave fenced code blocks untouched. */
const SILENT = /^(?:Icon|Spacer|Button|Divider|Link)$/; // nothing to read in these
function stripWidgets(text) {
  const protectedLinks = [];
  const hasWidgets = /<(box|row|col|column|stack|badge|card|widget|section|grid|text)\b/.test(text);
  let working = String(text).replace(/<(https?:\/\/[^>\s]+)>|(?<!`)`[^`\n]+`(?!`)/g, (whole) => {
    protectedLinks.push(whole);
    return '\u0000LINK' + (protectedLinks.length - 1) + '\u0000';
  });

  const lines = working.split('\n');
  let fence = null;
  const out = lines.map((line) => {
    const marker = line.match(/^\s*(`{3,}|~{3,})/);
    if (fence) {
      if (marker && line.trim().indexOf(fence) === 0) fence = null;
      return line;
    }
    if (marker) {
      fence = marker[1];
      return line;
    }
    if (!hasWidgets && !line.includes('<')) return line;
    return line
      .replace(/<Link\b[^>]*title="([^"]*)"[^>]*\/>/g, '$1')
      .replace(/<AsyncImage\b[^>]*>/g, (tag) => {
        const read = (name) => (new RegExp(`\\b${name}="([^"]*)"`).exec(tag) || ['', ''])[1];
        return read('src') ? `\n![${read('alt')}](${read('src')})\n` : `\n${NO_IMAGE}\n`;
      })
      .replace(/<(divider|br)\b[^>]*\/?>/g, '\n')
      .replace(/<\/?(box|row|col|column|stack|badge|text|title|card|widget|section|grid)\b[^>]*>/g, '\n')
      .replace(/<([A-Z]\w*)(?:\s[^<>]*)?\/>/g, (tag, kind) => (SILENT.test(kind) ? '' : `\n${/chart|graph|plot/i.test(kind) ? NO_CHART : '[Part of this answer not included: ChatGPT draws it on its own page.]'}\n`))
      .replace(/<[A-Za-z][A-Za-z0-9]*(\s[^<>]*)?\/>/g, '')
      .replace(/<\/?[A-Za-z][A-Za-z0-9]*(\s[^<>]*)?>/g, '')
      .split('\n').map((piece) => piece.replace(/[ \t]{2,}/g, ' ').trim()).join('\n');
  }).join('\n');

  working = out.replace(/\n{3,}/g, '\n\n');
  return working.replace(/\u0000LINK(\d+)\u0000/g, (whole, index) => protectedLinks[Number(index)]);
}

/* A shared post is one answer, or a slice of a conversation: post.attachments[].messages[]. */
export function docFromPostShare(json, sourceUrl) {
  const post = (json && json.post) || {};
  const { turns, notices } = collect((post.attachments || []).flatMap((attachment) => (attachment && attachment.messages) || []), stripWidgets);
  const title = cleanText(post.text || post.og_title || 'Shared ChatGPT answer').trim() || 'Shared ChatGPT answer';
  return { title: betterTitle(title, turns), source: sourceUrl || `https://chatgpt.com/s/${post.id || ''}`, messages: turns, notices };
}

/* ChatGPT names many links "Check out this chat". The first heading says more. */
function betterTitle(title, turns) {
  if (!/^(?:check out this chat|shared chatgpt answer|chatgpt( conversation)?|new chat)[.!]?$/i.test(title)) return title;
  const heading = turns.filter((turn) => turn.role === 'assistant').map((turn) => /^#{1,3}\s+(.{3,120}?)\s*#*$/m.exec(turn.text)).find(Boolean);
  return heading && !/[$\\]/.test(heading[1]) ? heading[1].replace(/[*_`]/g, '') : title;
}

export function docFromShare(json, sourceUrl) {
  const mapping = (json && json.mapping) || {};
  const order = [];
  const seen = new Set();

  const walk = (nodeId) => {
    const node = mapping[nodeId];
    if (!node || seen.has(nodeId)) return;
    seen.add(nodeId);
    order.push(node);
    (node.children || []).slice(-1).forEach(walk); // the branch last shown, not every retry
  };
  if (json.current_node && mapping[json.current_node]) {
    // rebuild the path from root to current node
    const chain = [];
    let cursor = json.current_node;
    while (cursor && mapping[cursor] && !seen.has(cursor)) {
      chain.unshift(mapping[cursor]);
      seen.add(cursor);
      cursor = mapping[cursor].parent;
    }
    chain.forEach((node) => order.push(node));
  } else {
    walk('client-created-root');
    if (!order.length) Object.keys(mapping).filter((id) => !mapping[mapping[id].parent]).forEach(walk);
  }

  const { turns, notices } = collect(order.map((node) => node.message));

  const title = cleanText(json.title || 'ChatGPT conversation').trim() || 'ChatGPT conversation';
  return { title: betterTitle(title, turns), source: sourceUrl, messages: turns, notices };
}

/* One conversation of the data export (Settings, Data controls, Export data). */
export const chatgptExport = {
  detect: (raw) => Boolean(raw && raw.mapping && typeof raw.mapping === 'object'),
  title: (raw) => raw.title,
  date: (raw) => (raw.create_time ? new Date(raw.create_time * 1000) : null),
  read: (raw) => docFromShare(raw, 'ChatGPT data export')
};
