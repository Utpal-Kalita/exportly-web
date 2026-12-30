/* A ChatGPT share link -> { title, source, messages: [{ role, text }], notices }.
 * Both endpoints are undocumented: if OpenAI changes them, this is the only file to update. */
import { HttpError } from './http.js';

const ALLOWED_HOSTS = new Set(['chatgpt.com', 'www.chatgpt.com', 'chat.openai.com']);

/* ------------------------------------------------------------------ *
 * Share link -> document
 * ------------------------------------------------------------------ */

/* What kind of link is this? A share id, a private /c/ link, the newer /s/t_ form,
   or something that is not a ChatGPT link at all. The page shows one sentence per case. */
export function classifyLink(raw) {
  const text = String(raw || '').trim();
  if (!text) return { kind: 'garbage' };
  let url;
  try {
    url = new URL(text);
  } catch (err) {
    const share = text.match(/share\/([A-Za-z0-9-]{8,})/);
    if (share) return { kind: 'share', id: share[1] };
    if (/\/c\/[A-Za-z0-9-]{8,}/.test(text)) return { kind: 'private' };
    const post = text.match(/\/s\/(t_[A-Za-z0-9]+)/);
    if (post) return { kind: 'postshare', id: post[1] };
    return { kind: 'garbage' };
  }
  if (!ALLOWED_HOSTS.has(url.hostname)) return { kind: 'garbage' };
  const share = url.pathname.match(/\/share\/([A-Za-z0-9-]{8,})/);
  if (share) return { kind: 'share', id: share[1] };
  if (/^\/c\/[A-Za-z0-9-]{8,}/.test(url.pathname)) return { kind: 'private' };
  const post = url.pathname.match(/^\/s\/(t_[A-Za-z0-9]+)/);
  if (post) return { kind: 'postshare', id: post[1] };
  return { kind: 'garbage' };
}

async function fetchJson(path) {
  let response;
  try {
    response = await fetch('https://chatgpt.com/backend-api/share/' + path, {
      headers: {
        'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
        accept: 'application/json'
      },
      signal: AbortSignal.timeout(20000)
    });
  } catch (err) {
    throw new HttpError(502, 'ChatGPT did not answer. Try again, or paste the text instead.');
  }
  if (response.status === 404) throw new HttpError(404, 'This share link no longer works. It may have been deleted. Create a new link in ChatGPT, or paste the text instead.');
  if (!response.ok) throw new HttpError(502, `ChatGPT refused that link (${response.status}). Try again later, or paste the text instead.`);
  try {
    return await response.json();
  } catch (err) {
    throw new HttpError(502, 'ChatGPT sent something unreadable for that link. Paste the text instead.');
  }
}

/* ChatGPT wraps citations and widgets in private-use characters:
   U+E200 kind U+E202 argument ... U+E201. Keep the words a reader would see, drop the ids. */
function stripMarkers(text) {
  return text
    .replace(/ ?\ue200([^\ue200\ue201]*)\ue201/g, (whole, body) => {
      const [kind, first = ''] = body.split('\ue202');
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

const NO_IMAGE = '[Image not included: the shared link does not give access to it.]';

/* The text of a message. Whatever has no text is named, so the reader knows it is missing. */
function messageText(message) {
  const content = (message && message.content) || {};
  if (Array.isArray(content.parts)) {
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
    const text = read.text && tidy(read.text).trim();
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
function stripWidgets(text) {
  const protectedLinks = [];
  const hasWidgets = /<(box|row|col|column|stack|badge|card|widget|section)\b/.test(text);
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
      .replace(/<\/?(box|row|col|column|stack|badge|text|title|card|widget|section)\b[^>]*>/g, '\n')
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

export async function importLink(raw) {
  const found = classifyLink(raw);
  if (found.kind === 'private') {
    throw new HttpError(400, "That's a private conversation link. In ChatGPT choose Share and copy that link, or paste the text instead.");
  }
  if (found.kind === 'garbage') {
    throw new HttpError(400, "That doesn't look like a ChatGPT share link. It should start with chatgpt.com/share/ or chatgpt.com/s/.");
  }
  const link = found.kind === 'share' ? `https://chatgpt.com/share/${found.id}` : `https://chatgpt.com/s/${found.id}`;
  const doc = found.kind === 'share' ? docFromShare(await fetchJson(found.id), link) : docFromPostShare(await fetchJson('post/' + found.id), link);
  if (!doc.messages.length) throw new HttpError(422, 'That conversation has no readable messages. Paste the text instead.');
  return doc;
}
