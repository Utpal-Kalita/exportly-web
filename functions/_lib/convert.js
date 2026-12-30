import { FONT } from './fontdata.js';
import { ommlForLatex, splitMath } from './omml.js';
import { layoutMath, emitBox } from './mathpdf.js';

/**
 * Exportly web — paste a ChatGPT share link, download the conversation as
 * Markdown, PDF or DOCX. One Cloudflare Worker serves the page and the API.
 * No dependencies, no storage, nothing kept after the request.
 */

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

export function extractShareId(raw) {
  const found = classifyLink(raw);
  return found.kind === 'share' ? found.id : null;
}

export async function fetchShare(id) {
  const response = await fetch(`https://chatgpt.com/backend-api/share/${id}`, {
    headers: {
      'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
      accept: 'application/json'
    }
  });
  if (response.status === 404) throw new HttpError(404, 'This share link no longer works, it may have been deleted; create a new share link in ChatGPT and try again.');
  if (!response.ok) throw new HttpError(502, `ChatGPT returned ${response.status} for that link.`);
  return response.json();
}

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function cleanText(text) {
  return String(text || '')
    .replace(/\\_/g, '_')
    .replace(/\\\*/g, '*')
    .replace(/\r\n/g, '\n');
}

function messageText(message) {
  const content = message && message.content;
  if (!content) return '';
  if (Array.isArray(content.parts)) {
    return content.parts.filter((part) => typeof part === 'string').join('\n\n');
  }
  if (typeof content.text === 'string') return content.text;
  return '';
}

/* ChatGPT's shared-post answers carry widget markup: <box gap={3}>, <row ...>,
   <badge ...>, <AsyncImage ... />. Drop the tags, keep the text inside them, and
   leave fenced code blocks untouched. */
function stripWidgets(text) {
  const protectedLinks = [];
  let working = String(text).replace(/<(https?:\/\/[^>\s]+)>/g, (whole, href) => {
    protectedLinks.push(href);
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
    return line
      .replace(/<Link\b[^>]*title="([^"]*)"[^>]*\/>/g, '$1')
      .replace(/<(AsyncImage|divider|br)\b[^>]*\/?>/g, '\n')
      .replace(/<\/?(box|row|col|column|stack|badge|text|title|card|widget|section)\b[^>]*>/g, '\n')
      .replace(/<[A-Za-z][A-Za-z0-9]*(\s[^<>]*)?\/>/g, '')
      .replace(/<\/?[A-Za-z][A-Za-z0-9]*(\s[^<>]*)?>/g, '')
      .split('\n').map((piece) => piece.replace(/[ \t]{2,}/g, ' ').trim()).join('\n');
  }).join('\n');

  working = out.replace(/\n{3,}/g, '\n\n');
  return working.replace(/\u0000LINK(\d+)\u0000/g, (whole, index) => protectedLinks[Number(index)]);
}

export async function fetchPostShare(id) {
  const response = await fetch(`https://chatgpt.com/backend-api/share/post/${encodeURIComponent(id)}`, {
    headers: {
      'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
      accept: 'application/json'
    }
  });
  if (response.status === 404) throw new HttpError(404, 'This share link no longer works, it may have been deleted; create a new share link in ChatGPT and try again.');
  if (!response.ok) throw new HttpError(502, `ChatGPT returned ${response.status} for that link.`);
  return response.json();
}

/* A shared post is one answer, or a slice of a conversation: post.attachments[].messages[]. */
export function docFromPostShare(json, sourceUrl) {
  const post = (json && json.post) || {};
  const turns = [];
  for (const attachment of post.attachments || []) {
    for (const message of attachment.messages || []) {
      const role = message && message.author && message.author.role === 'user' ? 'user' : 'assistant';
      const text = stripWidgets(cleanText(messageText(message))).trim();
      if (!text) continue;
      if (turns.length && turns[turns.length - 1].role === role) {
        turns[turns.length - 1].text += '\n\n' + text;
      } else {
        turns.push({ role, text });
      }
    }
  }
  const title = cleanText(post.text || post.og_title || 'Shared ChatGPT answer').trim() || 'Shared ChatGPT answer';
  return { title, source: sourceUrl || `https://chatgpt.com/s/${post.id || ''}`, turns, exportedAt: new Date() };
}

export function docFromShare(json, sourceUrl) {
  const mapping = json.mapping || {};
  const order = [];
  const seen = new Set();

  const walk = (nodeId) => {
    const node = mapping[nodeId];
    if (!node || seen.has(nodeId)) return;
    seen.add(nodeId);
    order.push(node);
    (node.children || []).forEach(walk);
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
    if (!order.length) Object.keys(mapping).forEach(walk);
  }

  const turns = [];
  for (const node of order) {
    const message = node.message;
    if (!message || !message.author) continue;
    const role = message.author.role;
    if (role !== 'user' && role !== 'assistant') continue;
    if (message.metadata && message.metadata.is_visually_hidden_from_conversation) continue;
    const text = cleanText(messageText(message)).trim();
    if (!text) continue;
    if (turns.length && turns[turns.length - 1].role === role) {
      turns[turns.length - 1].text += '\n\n' + text;
    } else {
      turns.push({ role, text });
    }
  }

  const title = cleanText(json.title || 'ChatGPT conversation').trim() || 'ChatGPT conversation';
  return { title, source: sourceUrl, turns, exportedAt: new Date() };
}

/* ------------------------------------------------------------------ *
 * Document -> Markdown
 * ------------------------------------------------------------------ */

export function bodyMarkdown(doc) {
  const out = [];
  doc.turns.forEach((turn) => {
    if (turn.role === 'user') out.push('> **You:** ' + turn.text.replace(/\n+/g, ' ').trim());
    else out.push(turn.text.trim());
    out.push('');
  });
  return out.join('\n').trim() + '\n';
}

export function toMarkdown(doc) {
  const stamp = doc.exportedAt.toISOString().replace('T', ' ').slice(0, 16) + ' UTC';
  const out = [`# ${doc.title}`, '', `_Exported from ChatGPT on ${stamp} · ${doc.source}_`, ''];
  doc.turns.forEach((turn) => {
    if (turn.role === 'user') {
      out.push('> **You:** ' + turn.text.replace(/\n+/g, ' ').trim());
    } else {
      out.push(turn.text.trim());
    }
    out.push('', '---', '');
  });
  return out.join('\n').replace(/\n{3,}/g, '\n\n').trim() + '\n';
}

/* ------------------------------------------------------------------ *
 * Markdown -> blocks (used by the PDF and DOCX writers)
 * ------------------------------------------------------------------ */

function parseBlocks(markdown) {
  const lines = markdown.split('\n');
  const blocks = [];
  let paragraph = [];
  let code = null;

  const flushParagraph = () => {
    if (paragraph.length) {
      blocks.push({ type: 'p', text: stripInline(paragraph.join(' ').trim()) });
      paragraph = [];
    }
  };

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const fence = line.match(/^(`{3,}|~{3,})(.*)$/);
    if (code) {
      if (fence && line.trim().startsWith(code.fence)) {
        blocks.push({ type: 'code', lang: code.lang, text: code.lines.join('\n') });
        code = null;
      } else {
        code.lines.push(line);
      }
      continue;
    }
    if (fence) {
      flushParagraph();
      code = { fence: fence[1], lang: (fence[2] || '').trim(), lines: [] };
      continue;
    }
    if (!line.trim()) { flushParagraph(); continue; }
    const heading = line.match(/^(#{1,6})\s+(.*)$/);
    if (heading) {
      flushParagraph();
      blocks.push({ type: 'h', level: heading[1].length, text: stripInline(heading[2]) });
      continue;
    }
    if (/^(\*\s*){3,}$|^(-\s*){3,}$|^(_\s*){3,}$/.test(line.trim())) {
      flushParagraph();
      blocks.push({ type: 'hr' });
      continue;
    }
    if (/^>\s?/.test(line)) {
      flushParagraph();
      blocks.push({ type: 'quote', text: stripInline(line.replace(/^>\s?/, '')) });
      continue;
    }
    const bullet = line.match(/^(\s*)[-*+]\s+(.*)$/);
    if (bullet) {
      flushParagraph();
      blocks.push({ type: 'li', ordered: false, depth: Math.floor(bullet[1].length / 2), text: stripInline(bullet[2]) });
      continue;
    }
    const numbered = line.match(/^(\s*)(\d+)[.)]\s+(.*)$/);
    if (numbered) {
      flushParagraph();
      blocks.push({ type: 'li', ordered: true, marker: numbered[2], depth: Math.floor(numbered[1].length / 2), text: stripInline(numbered[3]) });
      continue;
    }
    if (/^\|.*\|$/.test(line.trim()) && /^\|[\s:|-]+\|$/.test((lines[i + 1] || '').trim())) {
      flushParagraph();
      const rows = [];
      const header = splitRow(line);
      i += 2;
      while (i < lines.length && /^\|.*\|$/.test(lines[i].trim())) {
        rows.push(splitRow(lines[i]));
        i++;
      }
      i--;
      blocks.push({ type: 'table', header, rows });
      continue;
    }
    paragraph.push(line.trim());
  }
  if (code) blocks.push({ type: 'code', lang: code.lang, text: code.lines.join('\n') });
  flushParagraph();
  return blocks;
}

function splitRow(line) {
  return line.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map((cell) => stripInline(cell.trim()));
}

function stripInline(text) {
  return String(text)
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/\*([^*]+)\*/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g, '$1 ($2)')
    .replace(/~~([^~]+)~~/g, '$1')
    .replace(/<[^>]+>/g, '')
    .trim();
}


/* ------------------------------------------------------------------ *
 * LaTeX -> readable text, for the PDF and DOCX writers only.
 * Markdown keeps the original LaTeX: that is the correct form there.
 * ------------------------------------------------------------------ */

const SUP = { '0':'⁰','1':'¹','2':'²','3':'³','4':'⁴','5':'⁵','6':'⁶','7':'⁷','8':'⁸','9':'⁹','+':'⁺','-':'⁻','=':'⁼','(':'⁽',')':'⁾','n':'ⁿ','i':'ⁱ','x':'ˣ','a':'ᵃ','b':'ᵇ','c':'ᶜ','d':'ᵈ','e':'ᵉ','f':'ᶠ','g':'ᵍ','h':'ʰ','j':'ʲ','k':'ᵏ','l':'ˡ','m':'ᵐ','o':'ᵒ','p':'ᵖ','r':'ʳ','s':'ˢ','t':'ᵗ','u':'ᵘ','v':'ᵛ','w':'ʷ','y':'ʸ','z':'ᶻ' };
const SUB = { '0':'₀','1':'₁','2':'₂','3':'₃','4':'₄','5':'₅','6':'₆','7':'₇','8':'₈','9':'₉','+':'₊','-':'₋','=':'₌','(':'₍',')':'₎','a':'ₐ','e':'ₑ','h':'ₕ','i':'ᵢ','j':'ⱼ','k':'ₖ','l':'ₗ','m':'ₘ','n':'ₙ','o':'ₒ','p':'ₚ','r':'ᵣ','s':'ₛ','t':'ₜ','u':'ᵤ','v':'ᵥ','x':'ₓ' };

const SYMBOLS_UNICODE = {
  approx: '≈', circ: '°', degree: '°', times: '×', cdot: '·', pm: '±', mp: '∓',
  le: '≤', leq: '≤', ge: '≥', geq: '≥', ne: '≠', neq: '≠', infty: '∞', to: '→',
  rightarrow: '→', leftarrow: '←', Rightarrow: '⇒', leftrightarrow: '↔',
  partial: '∂', nabla: '∇', sqrt: '√', int: '∫', oint: '∮', sum: '∑', prod: '∏',
  sim: '∼', simeq: '≃', propto: '∝', equiv: '≡', ll: '≪', gg: '≫', in: '∈', notin: '∉',
  subset: '⊂', supset: '⊃', cup: '∪', cap: '∩', forall: '∀', exists: '∃', angle: '∠',
  perp: '⊥', parallel: '∥', prime: '′', dots: '…', ldots: '…', cdots: '⋯',
  alpha: 'α', beta: 'β', gamma: 'γ', delta: 'δ', epsilon: 'ε', varepsilon: 'ε', zeta: 'ζ',
  eta: 'η', theta: 'θ', iota: 'ι', kappa: 'κ', lambda: 'λ', mu: 'μ', nu: 'ν', xi: 'ξ',
  pi: 'π', rho: 'ρ', sigma: 'σ', tau: 'τ', upsilon: 'υ', phi: 'φ', varphi: 'φ', chi: 'χ',
  psi: 'ψ', omega: 'ω', Gamma: 'Γ', Delta: 'Δ', Theta: 'Θ', Lambda: 'Λ', Xi: 'Ξ', Pi: 'Π',
  Sigma: 'Σ', Phi: 'Φ', Psi: 'Ψ', Omega: 'Ω', hbar: 'ℏ', ell: 'ℓ', percent: '%', degree_C: '°C'
};

const SYMBOLS_ASCII = {
  approx: '~', circ: '°', degree: '°', times: 'x', cdot: '*', pm: '+/-', mp: '-/+',
  le: '<=', leq: '<=', ge: '>=', geq: '>=', ne: '!=', neq: '!=', infty: 'inf', to: '->',
  rightarrow: '->', leftarrow: '<-', Rightarrow: '=>', leftrightarrow: '<->',
  partial: 'd', nabla: 'grad', sqrt: 'sqrt', int: 'integral', oint: 'contour integral',
  sum: 'sum', prod: 'product', sim: '~', simeq: '~=', propto: 'proportional to', equiv: '==',
  ll: '<<', gg: '>>', in: 'in', notin: 'not in', subset: 'subset', supset: 'supset',
  cup: 'union', cap: 'intersect', forall: 'for all', exists: 'exists', angle: 'angle',
  perp: 'perp', parallel: '||', prime: "'", dots: '...', ldots: '...', cdots: '...',
  alpha: 'alpha', beta: 'beta', gamma: 'gamma', delta: 'delta', epsilon: 'epsilon',
  varepsilon: 'epsilon', zeta: 'zeta', eta: 'eta', theta: 'theta', iota: 'iota', kappa: 'kappa',
  lambda: 'lambda', mu: 'mu', nu: 'nu', xi: 'xi', pi: 'pi', rho: 'rho', sigma: 'sigma',
  tau: 'tau', upsilon: 'upsilon', phi: 'phi', varphi: 'phi', chi: 'chi', psi: 'psi',
  omega: 'omega', Gamma: 'Gamma', Delta: 'Delta', Theta: 'Theta', Lambda: 'Lambda', Xi: 'Xi',
  Pi: 'Pi', Sigma: 'Sigma', Phi: 'Phi', Psi: 'Psi', Omega: 'Omega', hbar: 'h-bar', ell: 'l',
  percent: '%'
};

function readGroup(text, start) {
  // text[start] is '{' ; returns [content, nextIndex]
  if (text[start] !== '{') return [text[start] || '', start + 1];
  let depth = 0;
  for (let i = start; i < text.length; i++) {
    if (text[i] === '{') depth++;
    else if (text[i] === '}') {
      depth--;
      if (depth === 0) return [text.slice(start + 1, i), i + 1];
    }
  }
  return [text.slice(start + 1), text.length];
}

function isCompound(value) {
  return /[+\-=/ ]/.test(value.trim()) && value.trim().length > 1;
}

function toScript(content, table, marker, convert) {
  const plain = convert(content).trim();
  if (plain.length === 1 && !/[A-Za-z0-9]/.test(plain)) return plain;
  let out = '';
  for (const ch of plain) {
    if (table[ch]) out += table[ch];
    else return marker + '(' + plain + ')';
  }
  return out || marker + '( )';
}

/* core conversion; symbols is either the Unicode or the ASCII table */
function convertMath(input, symbols, supTable, subTable) {
  let out = '';
  let i = 0;
  const src = String(input);
  const readArg = () => {
    while (src[i] === ' ') i++;
    if (src[i] === '{') {
      const [content, next] = readGroup(src, i);
      i = next;
      return content;
    }
    if (src[i] === '\\') {
      const m = /^\\[A-Za-z]+/.exec(src.slice(i));
      if (m) { i += m[0].length; return m[0]; }
    }
    const ch = src[i] || '';
    i++;
    return ch;
  };

  while (i < src.length) {
    const ch = src[i];
    if (ch === '\\') {
      const name = /^\\[A-Za-z]+/.exec(src.slice(i));
      if (name) {
        const word = name[0].slice(1);
        i += name[0].length;
        if (word === 'frac') {
          const a = convertMath(readArg(), symbols, supTable, subTable).trim();
          const b = convertMath(readArg(), symbols, supTable, subTable).trim();
          out += (isCompound(a) ? '(' + a + ')' : a) + '/' + (isCompound(b) ? '(' + b + ')' : b);
          continue;
        }
        if (word === 'sqrt') {
          const a = convertMath(readArg(), symbols, supTable, subTable).trim();
          out += (symbols.sqrt === '√' ? '√' : 'sqrt ') + (isCompound(a) ? '(' + a + ')' : a);
          continue;
        }
        if (word === 'text' || word === 'mathrm' || word === 'mathbf' || word === 'operatorname' || word === 'textrm') {
          const a = readArg();
          out += a.replace(/[{}]/g, '');
          continue;
        }
        if (word === 'left' || word === 'right') continue;
        if (word === 'quad' || word === 'qquad') { out += '  '; continue; }
        if (word === 'frac' || word === 'cdot' || word === 'ldots') { /* handled above */ }
        if (symbols[word] !== undefined) {
          out += symbols[word];
          if ((word === 'int' || word === 'sum' || word === 'prod' || word === 'oint')) {
            // attach limits that follow immediately
            let limits = '';
            while (src[i] === '_' || src[i] === '^') {
              const kind = src[i];
              i++;
              const arg = convertMath(readArg(), symbols, supTable, subTable).trim();
              limits += kind === '_' ? toScript(arg, subTable, '_', (x) => convertMath(x, symbols, supTable, subTable))
                                     : toScript(arg, supTable, '^', (x) => convertMath(x, symbols, supTable, subTable));
            }
            out += limits;
          }
          continue;
        }
        // spacing commands and unknown commands
        if (/^(,|;|:|!| )$/.test(word)) { out += ' '; continue; }
        out += word;
        continue;
      }
      const next = src[i + 1] || '';
      i += 2;
      if (next === ',' || next === ';' || next === ':' || next === '!') { out += ' '; continue; }
      if (next === '\\') { out += ' '; continue; }
      if ('{}%$#&_'.includes(next)) { out += next; continue; }
      out += next;
      continue;
    }
    if (ch === '^' || ch === '_') {
      i++;
      const arg = convertMath(readArg(), symbols, supTable, subTable).trim();
      const piece = ch === '^' ? toScript(arg, supTable, '^', (x) => convertMath(x, symbols, supTable, subTable))
                               : toScript(arg, subTable, '_', (x) => convertMath(x, symbols, supTable, subTable));
      out += piece;
      if (piece === '°' || piece === '′') while (src[i] === ' ') i++;
      continue;
    }
    if (ch === '{' || ch === '}') { i++; continue; }
    out += ch;
    i++;
  }
  return out;
}

function replaceMathSegments(text, transform) {
  return String(text)
    .replace(/\\\[([\s\S]*?)\\\]/g, (m, body) => transform(body))
    .replace(/\\\(([\s\S]*?)\\\)/g, (m, body) => transform(body))
    .replace(/\$\$([\s\S]*?)\$\$/g, (m, body) => transform(body))
    .replace(/\$([^$\n]+)\$/g, (m, body) => transform(body))
    .replace(/[ \t]{2,}/g, ' ');
}


function blocksWithMath(blocks, transform) {
  return blocks.map((block) => {
    if (block.type === 'code') return block;
    const copy = Object.assign({}, block);
    if (typeof copy.text === 'string') copy.text = transform(copy.text);
    if (Array.isArray(copy.header)) copy.header = copy.header.map(transform);
    if (Array.isArray(copy.rows)) copy.rows = copy.rows.map((row) => row.map(transform));
    return copy;
  });
}

export function mathToUnicode(text) {
  return replaceMathSegments(text, (body) => convertMath(body, SYMBOLS_UNICODE, SUP, SUB));
}

export function mathToAscii(text) {
  return replaceMathSegments(text, (body) => convertMath(body, SYMBOLS_ASCII, {}, {}));
}

/* ------------------------------------------------------------------ *
 * Minimal ZIP (stored) + CRC32, for DOCX
 * ------------------------------------------------------------------ */

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[i] = c >>> 0;
  }
  return table;
})();

function crc32(bytes) {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function zipStore(files) {
  const encoder = new TextEncoder();
  const chunks = [];
  const central = [];
  let offset = 0;
  const now = new Date();
  const dosTime = ((now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1)) & 0xffff;
  const dosDate = (((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate()) & 0xffff;

  for (const file of files) {
    const nameBytes = encoder.encode(file.name);
    const dataBytes = typeof file.data === 'string' ? encoder.encode(file.data) : file.data;
    const crc = crc32(dataBytes);

    const local = new Uint8Array(30 + nameBytes.length);
    const lv = new DataView(local.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true);
    lv.setUint16(6, 0, true);
    lv.setUint16(8, 0, true);
    lv.setUint16(10, dosTime, true);
    lv.setUint16(12, dosDate, true);
    lv.setUint32(14, crc, true);
    lv.setUint32(18, dataBytes.length, true);
    lv.setUint32(22, dataBytes.length, true);
    lv.setUint16(26, nameBytes.length, true);
    lv.setUint16(28, 0, true);
    local.set(nameBytes, 30);

    chunks.push(local, dataBytes);

    const entry = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(entry.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(8, 0, true);
    cv.setUint16(10, 0, true);
    cv.setUint16(12, dosTime, true);
    cv.setUint16(14, dosDate, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, dataBytes.length, true);
    cv.setUint32(24, dataBytes.length, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint16(30, 0, true);
    cv.setUint16(32, 0, true);
    cv.setUint16(34, 0, true);
    cv.setUint16(36, 0, true);
    cv.setUint32(38, 0, true);
    cv.setUint32(42, offset, true);
    entry.set(nameBytes, 46);
    central.push(entry);

    offset += local.length + dataBytes.length;
  }

  const centralSize = central.reduce((sum, entry) => sum + entry.length, 0);
  const end = new Uint8Array(22);
  const ev = new DataView(end.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(8, files.length, true);
  ev.setUint16(10, files.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, offset, true);

  const all = [...chunks, ...central, end];
  const total = all.reduce((sum, part) => sum + part.length, 0);
  const out = new Uint8Array(total);
  let at = 0;
  for (const part of all) { out.set(part, at); at += part.length; }
  return out;
}

/* ------------------------------------------------------------------ *
 * Document -> DOCX
 * ------------------------------------------------------------------ */

function xmlEscape(text) {
  return String(text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function runsFrom(text, options = {}) {
  const pieces = String(text).split(/(\*\*[^*]+\*\*|`[^`]+`)/g).filter(Boolean);
  return pieces.map((piece) => {
    const bold = /^\*\*[^*]+\*\*$/.test(piece);
    const code = /^`[^`]+`$/.test(piece);
    const body = bold ? piece.slice(2, -2) : code ? piece.slice(1, -1) : piece;
    const props = [];
    if (bold) props.push('<w:b/>');
    if (code || options.mono) {
      props.push('<w:rFonts w:ascii="Consolas" w:hAnsi="Consolas"/>');
      props.push('<w:color w:val="B3121B"/>');
    }
    return `<w:r>${props.length ? `<w:rPr>${props.join('')}</w:rPr>` : ''}<w:t xml:space="preserve">${xmlEscape(body)}</w:t></w:r>`;
  }).join('');
}

function runsWithMath(text) {
  const parts = splitMath(String(text));
  let xml = '';
  for (const part of parts) {
    if (part.plain !== undefined) {
      if (part.plain) xml += runsFrom(part.plain);
    } else {
      const body = `<m:oMath>${ommlForLatex(part.math)}</m:oMath>`;
      xml += part.display ? `<m:oMathPara>${body}</m:oMathPara>` : body;
    }
  }
  return xml;
}

function paragraph(text, style, extra = '') {
  const pPr = `${style ? `<w:pStyle w:val="${style}"/>` : ''}${extra}`;
  return `<w:p>${pPr ? `<w:pPr>${pPr}</w:pPr>` : ''}${runsWithMath(text)}</w:p>`;
}

export function toDocx(doc) {
  const blocks = parseBlocks(bodyMarkdown(doc));
  const body = [paragraph(doc.title, 'Heading1'), paragraph('Exported from ChatGPT · ' + doc.source, 'Quote')];

  for (const block of blocks) {
    if (block.type === 'h') {
      body.push(paragraph(block.text, `Heading${Math.min(block.level, 3)}`));
    } else if (block.type === 'p') {
      body.push(paragraph(block.text));
    } else if (block.type === 'quote') {
      body.push(paragraph(block.text, 'Quote'));
    } else if (block.type === 'li') {
      body.push(paragraph((block.ordered ? (block.marker || '1') + '. ' : '• ') + block.text, null,
        `<w:ind w:left="${360 + block.depth * 360}"/>`));
    } else if (block.type === 'hr') {
      body.push('<w:p><w:pPr><w:pBdr><w:bottom w:val="single" w:sz="6" w:space="1" w:color="D9D9E3"/></w:pBdr></w:pPr></w:p>');
    } else if (block.type === 'code') {
      for (const line of block.text.split('\n')) {
        body.push(`<w:p><w:pPr><w:shd w:val="clear" w:fill="F4F5F7"/></w:pPr>` +
          `<w:r><w:rPr><w:rFonts w:ascii="Consolas" w:hAnsi="Consolas"/><w:sz w:val="18"/></w:rPr>` +
          `<w:t xml:space="preserve">${xmlEscape(line || ' ')}</w:t></w:r></w:p>`);
      }
    } else if (block.type === 'table') {
      const rows = [block.header, ...block.rows];
      const cols = Math.max(...rows.map((row) => row.length));
      const cellXml = (text, header) => `<w:tc><w:tcPr><w:tcW w:w="${Math.floor(9000 / cols)}" w:type="dxa"/>` +
        `${header ? '<w:shd w:val="clear" w:fill="F3F4F6"/>' : ''}</w:tcPr>` +
        `<w:p><w:pPr>${header ? '<w:rPr><w:b/></w:rPr>' : ''}</w:pPr><w:r>${header ? '<w:rPr><w:b/></w:rPr>' : ''}` +
        `<w:t xml:space="preserve">${xmlEscape(text || '')}</w:t></w:r></w:p></w:tc>`;
      const rowXml = rows.map((row, index) => {
        const cells = [];
        for (let c = 0; c < cols; c++) cells.push(cellXml(row[c] || '', index === 0));
        return `<w:tr>${cells.join('')}</w:tr>`;
      }).join('');
      body.push(`<w:tbl><w:tblPr><w:tblBorders>` +
        ['top', 'left', 'bottom', 'right', 'insideH', 'insideV']
          .map((side) => `<w:${side} w:val="single" w:sz="4" w:color="D9D9E3"/>`).join('') +
        `</w:tblBorders></w:tblPr>${rowXml}</w:tbl><w:p/>`);
    }
  }

  const documentXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:m="http://schemas.openxmlformats.org/officeDocument/2006/math"><w:body>${body.join('')}
<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1134"/></w:sectPr>
</w:body></w:document>`;

  const stylesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
<w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri"/><w:sz w:val="22"/></w:rPr></w:rPrDefault></w:docDefaults>
<w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/><w:rPr><w:b/><w:sz w:val="40"/></w:rPr></w:style>
<w:style w:type="paragraph" w:styleId="Heading2"><w:name w:val="heading 2"/><w:rPr><w:b/><w:sz w:val="32"/></w:rPr></w:style>
<w:style w:type="paragraph" w:styleId="Heading3"><w:name w:val="heading 3"/><w:rPr><w:b/><w:sz w:val="26"/></w:rPr></w:style>
<w:style w:type="paragraph" w:styleId="Quote"><w:name w:val="Quote"/><w:pPr><w:ind w:left="567"/></w:pPr><w:rPr><w:i/><w:color w:val="4B5563"/></w:rPr></w:style>
</w:styles>`;

  return zipStore([
    { name: '[Content_Types].xml', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
<Default Extension="xml" ContentType="application/xml"/>
<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
<Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>
</Types>` },
    { name: '_rels/.rels', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>` },
    { name: 'word/_rels/document.xml.rels', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>` },
    { name: 'word/document.xml', data: documentXml },
    { name: 'word/styles.xml', data: stylesXml }
  ]);
}

/* ------------------------------------------------------------------ *
 * Document -> PDF (text, selectable, no dependencies)
 * ------------------------------------------------------------------ */

const PAGE = { width: 595.28, height: 841.89, margin: 54 };

function pdfEscape(text) {
  return String(text)
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201c\u201d]/g, '"')
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/\u2026/g, '...')
    .replace(/[\u00b7\u2022]/g, '-').replace(/\u2192/g, '->').replace(/[\u2264]/g, '<=').replace(/[\u2265]/g, '>=').replace(/[^\x20-\x7e\xa0-\xff]/g, '?')
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)');
}

const WIDTH_FACTOR = { F1: 0.5, F2: 0.53, F3: 0.6 };

function wrapText(text, font, size, maxWidth) {
  const factor = WIDTH_FACTOR[font] || 0.5;
  const maxChars = Math.max(8, Math.floor(maxWidth / (size * factor)));
  const words = String(text).split(/\s+/).filter(Boolean);
  const lines = [];
  let line = '';
  for (const word of words) {
    if (!line.length) {
      line = word;
    } else if ((line + ' ' + word).length <= maxChars) {
      line += ' ' + word;
    } else {
      lines.push(line);
      line = word;
    }
    while (line.length > maxChars) {
      lines.push(line.slice(0, maxChars));
      line = line.slice(maxChars);
    }
  }
  if (line) lines.push(line);
  return lines.length ? lines : [''];
}

const PDF_FONTS = { F1: FONT.regular, F2: FONT.bold, F3: FONT.mono };

function glyphHex(text, fontKey) {
  const font = PDF_FONTS[fontKey] || FONT.regular;
  const fallback = font.glyphs['63'] ? font.glyphs['63'][0] : 3;
  let hex = '';
  for (const ch of String(text)) {
    const entry = font.glyphs[String(ch.codePointAt(0))];
    const gid = entry ? entry[0] : fallback;
    hex += gid.toString(16).padStart(4, '0');
  }
  return hex;
}

function fontWidths(font) {
  const pairs = Object.values(font.glyphs)
    .sort((a, b) => a[0] - b[0])
    .map(([gid, width]) => `${gid} [${Math.round((width * 1000) / font.upm)}]`);
  return '[' + pairs.join(' ') + ']';
}

function toUnicodeCMap(font) {
  const entries = Object.entries(font.glyphs)
    .map(([cp, [gid]]) => `<${gid.toString(16).padStart(4, '0')}> <${Number(cp).toString(16).padStart(4, '0')}>`)
    .join('\n');
  return `/CIDInit /ProcSet findresource begin
12 dict begin
begincmap
/CIDSystemInfo << /Registry (Adobe) /Ordering (UCS) /Supplement 0 >> def
/CMapName /Adobe-Identity-UCS def
/CMapType 2 def
1 begincodespacerange
<0000> <ffff>
endcodespacerange
${Object.keys(font.glyphs).length} beginbfchar
${entries}
endbfchar
endcmap
CMapName currentdict /CMap defineresource pop
end
end`;
}

export function toPdf(doc) {
  const blocks = parseBlocks(bodyMarkdown(doc));
  const pages = [];
  let ops = [];
  let y = PAGE.height - PAGE.margin;

  const newPage = () => {
    pages.push(ops);
    ops = [];
    y = PAGE.height - PAGE.margin;
  };
  const need = (height) => {
    if (y - height < PAGE.margin) newPage();
  };
  const drawText = (text, x, font, size, colour) => {
    ops.push(`BT ${colour || '0 0 0'} rg /${font} ${size} Tf 1 0 0 1 ${x.toFixed(2)} ${y.toFixed(2)} Tm <${glyphHex(text, font)}> Tj ET`);
  };
  const writeLines = (lines, font, size, leading, indent = 0, colour) => {
    for (const line of lines) {
      need(leading);
      drawText(line, PAGE.margin + indent, font, size, colour);
      y -= leading;
    }
  };

  const measure = (text, fontKey, size) => {
    const font = PDF_FONTS[fontKey] || FONT.regular;
    let width = 0;
    for (const ch of String(text)) {
      const entry = font.glyphs[String(ch.codePointAt(0))];
      width += (entry ? entry[1] : 600) * (size / font.upm);
    }
    return width;
  };

  /* Plain text and maths on the same flow: maths is laid out as a box and
     placed inline, or on its own centred line when it is display maths. */
  const drawRich = (text, fontKey, size, leading, indent, colour, centre) => {
    const parts = splitMath(String(text));
    let x = PAGE.margin + (indent || 0);
    const right = PAGE.width - PAGE.margin;
    const startLine = () => { need(leading); };

    startLine();
    for (const part of parts) {
      if (part.plain !== undefined) {
        const words = part.plain.split(/(\s+)/).filter((w) => w !== '');
        for (const word of words) {
          const w = measure(word, fontKey, size);
          if (x + w > right && word.trim()) { y -= leading; need(leading); x = PAGE.margin + (indent || 0); }
          if (word.trim()) drawText(word, x, fontKey, size, colour);
          x += w;
        }
        continue;
      }
      const box = layoutMath(part.math, size);
      if (part.display) {
        need(box.ascent + box.descent + 14);
        const baselineY = y - box.ascent;
        const bx = centre === false ? PAGE.margin + (indent || 0) : Math.max(PAGE.margin, (PAGE.width - box.width) / 2);
        emitBox(box, bx, baselineY, ops, colour);
        y = baselineY - box.descent - 14;
        x = PAGE.margin + (indent || 0);
        continue;
      }
      if (x + box.width > right) { y -= leading; need(leading); x = PAGE.margin + (indent || 0); }
      emitBox(box, x, y, ops, colour);
      x += box.width + 2;
    }
    y -= leading;
  };

  // title
  writeLines(wrapText(doc.title, 'F2', 20, PAGE.width - PAGE.margin * 2), 'F2', 20, 25);
  y -= 2;
  writeLines(wrapText(`Exported from ChatGPT · ${doc.source}`, 'F1', 9, PAGE.width - PAGE.margin * 2), 'F1', 9, 13, 0, '0.42 0.45 0.5');
  y -= 10;

  for (const block of blocks) {
    if (block.type === 'h') {
      const size = block.level === 1 ? 17 : block.level === 2 ? 14.5 : 12.5;
      y -= 8;
      need(size + 10);
      drawRich(block.text, 'F2', size, size + 6, 0, null);
      y -= 4;
    } else if (block.type === 'p') {
      drawRich(block.text, 'F1', 10.5, 15, 0, null);
      y -= 5;
    } else if (block.type === 'quote') {
      writeLines(wrapText(block.text, 'F1', 10.5, PAGE.width - PAGE.margin * 2 - 14), 'F1', 10.5, 15, 14, '0.3 0.33 0.38');
      y -= 5;
    } else if (block.type === 'li') {
      const indent = 14 + block.depth * 14;
      const marker = block.ordered ? (block.marker || '1') + '.' : '-';
      need(15);
      drawText(marker, PAGE.margin + indent - 10, 'F1', 10.5);
      writeLines(wrapText(block.text, 'F1', 10.5, PAGE.width - PAGE.margin * 2 - indent), 'F1', 10.5, 15, indent);
      y -= 2;
    } else if (block.type === 'hr') {
      need(12);
      ops.push(`0.85 0.87 0.9 RG 0.7 w ${PAGE.margin} ${y.toFixed(2)} m ${(PAGE.width - PAGE.margin).toFixed(2)} ${y.toFixed(2)} l S`);
      y -= 12;
    } else if (block.type === 'code') {
      const lines = [];
      for (const raw of block.text.split('\n')) {
        for (const piece of wrapText(raw || ' ', 'F3', 8.5, PAGE.width - PAGE.margin * 2 - 16)) lines.push(piece);
      }
      y -= 4;
      for (const line of lines) {
        need(12);
        ops.push(`0.96 0.965 0.97 rg ${PAGE.margin} ${(y - 3).toFixed(2)} ${(PAGE.width - PAGE.margin * 2).toFixed(2)} 11.5 re f`);
        drawText(line, PAGE.margin + 8, 'F3', 8.5, '0.12 0.16 0.22');
        y -= 12;
      }
      y -= 8;
    } else if (block.type === 'table') {
      const rows = [block.header, ...block.rows];
      const cols = Math.max(...rows.map((row) => row.length));
      const usable = PAGE.width - PAGE.margin * 2;
      const colWidth = usable / cols;
      const size = 8.5;
      const leading = 11;
      for (let r = 0; r < rows.length; r++) {
        const cellLines = [];
        let height = leading;
        for (let c = 0; c < cols; c++) {
          const lines = wrapText(rows[r][c] || '', r === 0 ? 'F2' : 'F1', size, colWidth - 8);
          cellLines.push(lines);
          height = Math.max(height, lines.length * leading + 4);
        }
        need(height + 2);
        const top = y;
        if (r === 0) {
          ops.push(`0.95 0.96 0.97 rg ${PAGE.margin} ${(top - height + 11).toFixed(2)} ${usable.toFixed(2)} ${(height - 3).toFixed(2)} re f`);
        }
        for (let c = 0; c < cols; c++) {
          let cy = top;
          for (const line of cellLines[c]) {
            ops.push(`BT ${r === 0 ? '0.05 0.06 0.08' : '0.12 0.16 0.22'} rg /${r === 0 ? 'F2' : 'F1'} ${size} Tf 1 0 0 1 ${(PAGE.margin + c * colWidth + 4).toFixed(2)} ${cy.toFixed(2)} Tm (${pdfEscape(line)}) Tj ET`);
            cy -= leading;
          }
        }
        ops.push(`0.84 0.86 0.88 RG 0.6 w ${PAGE.margin} ${(top - height).toFixed(2)} ${usable.toFixed(2)} ${height.toFixed(2)} re S`);
        for (let c = 1; c < cols; c++) {
          ops.push(`0.84 0.86 0.88 RG 0.6 w ${(PAGE.margin + c * colWidth).toFixed(2)} ${(top - height).toFixed(2)} m ${(PAGE.margin + c * colWidth).toFixed(2)} ${top.toFixed(2)} l S`);
        }
        y = top - height - 1;
      }
      y -= 8;
    }
  }
  pages.push(ops);

  // assemble PDF. Text is written as Latin-1 bytes so WinAnsi glyphs
  // such as the degree sign, middle dot, multiplication sign and superscripts
  // survive; anything outside Latin-1 is replaced with '?' by pdfEscape.
  const encoder = {
    encode(text) {
      const out = new Uint8Array(text.length);
      for (let i = 0; i < text.length; i++) out[i] = text.charCodeAt(i) & 0xff;
      return out;
    }
  };
  const parts = [];
  const offsets = [];
  let position = 0;
  const write = (data) => {
    const bytes = typeof data === 'string' ? encoder.encode(data) : data;
    parts.push(bytes);
    position += bytes.length;
  };
  const startObject = (number) => {
    offsets[number - 1] = position;
    write(number + ' 0 obj\n');
  };

  write('%PDF-1.4\n%\u00e2\u00e3\u00cf\u00d3\n');
  startObject(1);
  write('<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');
  // Type0 / Identity-H fonts carrying the subsetted DejaVu faces.
  const fontKeys = ['F1', 'F2', 'F3'];
  const fontBase = 3;
  const perFont = 5; // Type0, CIDFont, descriptor, FontFile2, ToUnicode
  const fontObjects = {};
  fontKeys.forEach((key, index) => { fontObjects[key] = fontBase + index * perFont; });
  const firstPageObject = fontBase + fontKeys.length * perFont;
  const kids = pages.map((_, i) => (firstPageObject + i * 2) + ' 0 R').join(' ');
  startObject(2);
  write(`<< /Type /Pages /Count ${pages.length} /Kids [${kids}] >>\nendobj\n`);

  const fontFiles = { F1: 'DejaVuSans', F2: 'DejaVuSans-Bold', F3: 'DejaVuSansMono' };
  fontKeys.forEach((key) => {
    const font = PDF_FONTS[key];
    const base = fontObjects[key];
    const cid = base + 1;
    const descriptor = base + 2;
    const file = base + 3;
    const toUni = base + 4;
    const bytes = Buffer.from(font.base64, 'base64');
    startObject(base);
    write(`<< /Type /Font /Subtype /Type0 /BaseFont /${fontFiles[key]} /Encoding /Identity-H ` +
      `/DescendantFonts [${cid} 0 R] /ToUnicode ${toUni} 0 R >>\nendobj\n`);
    startObject(cid);
    write(`<< /Type /Font /Subtype /CIDFontType2 /BaseFont /${fontFiles[key]} ` +
      `/CIDSystemInfo << /Registry (Adobe) /Ordering (Identity) /Supplement 0 >> ` +
      `/FontDescriptor ${descriptor} 0 R /DW 1000 /W ${fontWidths(font)} /CIDToGIDMap /Identity >>\nendobj\n`);
    startObject(descriptor);
    write(`<< /Type /FontDescriptor /FontName /${fontFiles[key]} /Flags 4 ` +
      `/FontBBox [-1021 -463 1793 1232] /ItalicAngle 0 /Ascent 928 /Descent -236 /CapHeight 700 /StemV 80 ` +
      `/FontFile2 ${file} 0 R >>\nendobj\n`);
    startObject(file);
    write(`<< /Length ${bytes.length} /Length1 ${bytes.length} >>\nstream\n`);
    write(bytes);
    write('\nendstream\nendobj\n');
    const cmap = toUnicodeCMap(font);
    startObject(toUni);
    write(`<< /Length ${Buffer.byteLength(cmap, 'latin1')} >>\nstream\n${cmap}\nendstream\nendobj\n`);
  });

  pages.forEach((pageOps, index) => {
    const pageNumber = firstPageObject + index * 2;
    const contentNumber = pageNumber + 1;
    const footer = `BT 0.6 0.62 0.66 rg /F1 8 Tf 1 0 0 1 ${(PAGE.width - PAGE.margin - 40).toFixed(2)} 28 Tm (${index + 1} / ${pages.length}) Tj ET`;
    const content = pageOps.join('\n') + '\n' + footer + '\n';
    startObject(pageNumber);
    write(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PAGE.width} ${PAGE.height}] ` +
      `/Resources << /Font << /F1 ${fontObjects.F1} 0 R /F2 ${fontObjects.F2} 0 R /F3 ${fontObjects.F3} 0 R >> >> ` +
      `/Contents ${contentNumber} 0 R >>\nendobj\n`);
    startObject(contentNumber);
    write(`<< /Length ${encoder.encode(content).length} >>\nstream\n${content}endstream\nendobj\n`);
  });

  const infoNumber = firstPageObject + pages.length * 2;
  startObject(infoNumber);
  write('<< /Producer (Exportly) /Creator (Exportly web) >>\nendobj\n');

  const xrefPosition = position;
  const total = infoNumber + 1;
  let xref = `xref\n0 ${total}\n0000000000 65535 f \n`;
  for (let i = 0; i < infoNumber; i++) xref += String(offsets[i] || 0).padStart(10, '0') + ' 00000 n \n';
  write(xref);
  write(`trailer\n<< /Size ${total} /Root 1 0 R /Info ${infoNumber} 0 R >>\nstartxref\n${xrefPosition}\n%%EOF\n`);

  const size = parts.reduce((sum, part) => sum + part.length, 0);
  const out = new Uint8Array(size);
  let at = 0;
  for (const part of parts) { out.set(part, at); at += part.length; }
  return out;
}

/* ------------------------------------------------------------------ *
 * Page
 * ------------------------------------------------------------------ */

/* ------------------------------------------------------------------ *
 * Router
 * ------------------------------------------------------------------ */

export function jsonError(message, status) {
  return new Response(JSON.stringify({ error: message }), {
    status: status || 400,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' }
  });
}

export async function buildDoc(body) {
  const given = body && (Array.isArray(body.turns) ? body.turns : (Array.isArray(body.messages) ? body.messages : null));
  if (given && given.length) {
    return { title: body.title || 'ChatGPT conversation', source: body.source || 'pasted text', turns: given, exportedAt: new Date() };
  }
  if (body && typeof body.text === 'string' && body.text.trim()) {
    return { title: body.title || 'Pasted answer', source: 'pasted text', turns: [{ role: 'assistant', text: body.text }], exportedAt: new Date() };
  }
  const found = classifyLink(body && body.url);
  if (found.kind === 'private') {
    throw new HttpError(400, "That's a private conversation link, in ChatGPT tap Share, copy the share link, and paste that here.");
  }
  if (found.kind === 'postshare') {
    const doc = docFromPostShare(await fetchPostShare(found.id), body.url);
    if (!doc.turns.length) throw new HttpError(422, 'That conversation has no readable messages.');
    return doc;
  }
  if (found.kind !== 'share') {
    throw new HttpError(400, "That doesn't look like a ChatGPT share link, paste a link starting with chatgpt.com/share/.");
  }
  const id = found.id;
  const doc = docFromShare(await fetchShare(id), body.url);
  if (!doc.turns.length) throw new HttpError(422, 'That conversation has no readable messages.');
  return doc;
}

export function slugName(text) {
  return String(text || 'exportly').replace(/[^A-Za-z0-9 _-]/g, '').replace(/\s+/g, ' ').trim().slice(0, 80) || 'exportly';
}
