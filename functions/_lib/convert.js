import { parseInline, plainTokens, splitRow } from './inline.js';
import { ommlForLatex } from './omml.js';
import { layoutMath, emitBox, scaleBox } from './mathpdf.js';
import { Pen, isWide, measure, visible } from './pdfpen.js';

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

export function toMarkdown(doc) {
  const stamp = doc.exportedAt.toISOString().replace('T', ' ').slice(0, 16) + ' UTC';
  const out = [`# ${doc.title}`, '', `_Exported from ChatGPT on ${stamp} · ${doc.source}_`, ''];
  doc.turns.forEach((turn) => {
    if (turn.role === 'user') {
      out.push(quoteUser(turn.text));
    } else {
      out.push(turn.text.trim());
    }
    out.push('', '---', '');
  });
  return out.join('\n').trim() + '\n';
}

/* ------------------------------------------------------------------ *
 * Markdown -> blocks (used by the PDF and DOCX writers)
 * ------------------------------------------------------------------ */

function closesFence(line, fence) {
  const text = line.trim();
  return text.length >= fence.length && text === fence[0].repeat(text.length);
}

/* Blocks carry inline tokens (see inline.js), `indent` (list depth) and `quote`. */
function parseBlocks(markdown) {
  const lines = markdown.split('\n');
  const blocks = [];
  const lists = []; // indentation of each open list level
  let open = null; // the paragraph or list item that plain lines still belong to

  const close = () => {
    if (open) blocks.push({ ...open.block, tokens: parseInline(open.text) });
    open = null;
  };
  const append = (line) => {
    const hardBreak = /( {2,}|\\)$/.test(open.last);
    if (hardBreak) open.text = open.text.replace(/\s*\\?$/, '');
    open.text += (hardBreak ? '\n' : ' ') + line.trim();
    open.last = line;
  };

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const text = line.trim();
    if (!text) { close(); continue; }
    const spaces = line.replace(/\t/g, '    ').search(/\S/);
    const bullet = line.match(/^\s*[-*+]\s+(.*)$/);
    const numbered = line.match(/^\s*(\d+)[.)]\s+(.*)$/);
    const rule = /^(\*\s*){3,}$|^(-\s*){3,}$|^(_\s*){3,}$/.test(text);

    if ((bullet || numbered) && !rule) {
      close();
      while (lists.length && spaces < lists[lists.length - 1] + 2) lists.pop();
      const block = { type: 'li', indent: lists.length, marker: numbered ? numbered[1] + '.' : '•' };
      lists.push(spaces);
      const content = numbered ? numbered[2] : bullet[1];
      open = { block, text: content.trim(), last: content };
      continue;
    }
    if (spaces < 2 && !open) lists.length = 0;
    const indent = lists.length;

    const fence = text.match(/^(`{3,}(?=[^`]*$)|~{3,})(.*)$/);
    if (fence) {
      close();
      const code = [];
      for (i++; i < lines.length && !closesFence(lines[i], fence[1]); i++) {
        // the fence's own indentation is not part of the code
        code.push(lines[i].slice(Math.min(line.search(/\S/), Math.max(0, lines[i].search(/\S|$/)))));
      }
      blocks.push({ type: 'code', indent, text: code.join('\n') });
      continue;
    }
    const mathEnd = text.startsWith('\\[') ? '\\]' : text.startsWith('$$') ? '$$' : null;
    if (mathEnd && !text.slice(2).includes(mathEnd)) {
      const end = lines.slice(i + 1, i + 200).findIndex((next) => next.includes(mathEnd));
      if (end >= 0) {
        close();
        const body = lines.slice(i, i + end + 2).map((part) => part.trim()).join(' ');
        blocks.push({ type: 'p', indent, tokens: parseInline(body) });
        i += end + 1;
        continue;
      }
    }
    const heading = text.match(/^(#{1,6})\s+(.*?)(?:\s+#+)?$/);
    if (heading) {
      close();
      blocks.push({ type: 'h', level: heading[1].length, tokens: parseInline(heading[2]) });
      continue;
    }
    if (rule) {
      close();
      blocks.push({ type: 'hr' });
      continue;
    }
    if (text.startsWith('>')) {
      close();
      const inner = [];
      for (; i < lines.length && lines[i].trim().startsWith('>'); i++) inner.push(lines[i].replace(/^\s*>\s?/, ''));
      i--;
      for (const block of parseBlocks(inner.join('\n'))) blocks.push({ ...block, quote: true, indent: (block.indent || 0) + indent });
      continue;
    }
    if (/^\|.*\|$/.test(text) && /^\|[\s:|-]+\|$/.test((lines[i + 1] || '').trim())) {
      close();
      const rows = [splitRow(line)];
      for (i += 2; i < lines.length && /^\|.*\|$/.test(lines[i].trim()); i++) rows.push(splitRow(lines[i]));
      i--;
      blocks.push({ type: 'table', rows: rows.map((row) => row.map((cell) => parseInline(cell))) });
      continue;
    }
    if (open) append(line);
    else open = { block: { type: 'p', indent }, text, last: line };
  }
  close();
  return blocks;
}

/* What a person typed is shown as typed: only fenced code and maths are treated as markup. */
function userBlocks(text) {
  const blocks = [];
  let plain = [];
  const flush = () => {
    const body = plain.join('\n').replace(/^\n+|\s+$/g, '');
    if (body) blocks.push({ type: 'p', quote: true, tokens: parseInline(body, { literal: true }) });
    plain = [];
  };
  const lines = text.trim().split('\n');
  for (let i = 0; i < lines.length; i++) {
    const fence = lines[i].match(/^\s*(`{3,}(?=[^`]*$)|~{3,})/);
    if (!fence) { plain.push(lines[i]); continue; }
    flush();
    const code = [];
    for (i++; i < lines.length && !closesFence(lines[i], fence[1]); i++) code.push(lines[i]);
    blocks.push({ type: 'code', quote: true, text: code.join('\n') });
  }
  flush();
  const you = { text: 'You: ', bold: true };
  if (blocks[0] && blocks[0].type === 'p') blocks[0].tokens.unshift(you);
  else blocks.unshift({ type: 'p', quote: true, tokens: [you] });
  return blocks;
}

function docBlocks(doc) {
  return doc.turns.flatMap((turn) => (turn.role === 'user' ? userBlocks(turn.text) : parseBlocks(turn.text)));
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
    .replace(/[\u0000-\u0008\u000b-\u001f\ufffe\uffff]/g, '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function runXml(token, base = {}) {
  const props = [];
  if (token.code) props.push('<w:rFonts w:ascii="Consolas" w:hAnsi="Consolas"/>');
  if (token.bold || base.bold) props.push('<w:b/>');
  if (token.italic) props.push('<w:i/>');
  if (token.strike) props.push('<w:strike/>');
  if (token.code) props.push('<w:color w:val="B3121B"/>');
  const text = token.text.split('\n').map((line) => `<w:t xml:space="preserve">${xmlEscape(line)}</w:t>`).join('<w:br/>');
  return `<w:r>${props.length ? `<w:rPr>${props.join('')}</w:rPr>` : ''}${text}</w:r>`;
}

function tokensXml(tokens, base) {
  return tokens.map((token) => {
    if (token.math === undefined) return runXml(token, base);
    const body = `<m:oMath>${ommlForLatex(token.math)}</m:oMath>`;
    return token.display ? `<m:oMathPara>${body}</m:oMathPara>` : body;
  }).join('');
}

function paragraph(tokens, style, extra = '') {
  const pPr = `${style ? `<w:pStyle w:val="${style}"/>` : ''}${extra}`;
  return `<w:p>${pPr ? `<w:pPr>${pPr}</w:pPr>` : ''}${tokensXml(tokens)}</w:p>`;
}

export function toDocx(doc) {
  const body = [
    paragraph(plainTokens(doc.title), 'Heading1'),
    paragraph(plainTokens('Exported from ChatGPT · ' + doc.source), 'Quote')
  ];

  for (const block of docBlocks(doc)) {
    const left = (block.quote ? 567 : 0) + (block.indent || 0) * 360;
    const style = block.quote ? 'Quote' : null;
    if (block.type === 'h') {
      body.push(paragraph(block.tokens, `Heading${Math.min(block.level, 3)}`));
    } else if (block.type === 'p') {
      body.push(paragraph(block.tokens, style, left ? `<w:ind w:left="${left}"/>` : ''));
    } else if (block.type === 'li') {
      body.push(paragraph([{ text: block.marker + ' ' }, ...block.tokens], style, `<w:ind w:left="${left + 360}"/>`));
    } else if (block.type === 'hr') {
      body.push('<w:p><w:pPr><w:pBdr><w:bottom w:val="single" w:sz="6" w:space="1" w:color="D9D9E3"/></w:pBdr></w:pPr></w:p>');
    } else if (block.type === 'code') {
      for (const line of block.text.split('\n')) {
        body.push(`<w:p><w:pPr><w:shd w:val="clear" w:fill="F4F5F7"/>${left ? `<w:ind w:left="${left}"/>` : ''}</w:pPr>` +
          `<w:r><w:rPr><w:rFonts w:ascii="Consolas" w:hAnsi="Consolas"/><w:sz w:val="18"/></w:rPr>` +
          `<w:t xml:space="preserve">${xmlEscape(line.replace(/\t/g, '    ') || ' ')}</w:t></w:r></w:p>`);
      }
    } else if (block.type === 'table') {
      const cols = Math.max(...block.rows.map((row) => row.length));
      const width = Math.floor(9000 / cols);
      const cellXml = (tokens, header) => `<w:tc><w:tcPr><w:tcW w:w="${width}" w:type="dxa"/>` +
        `${header ? '<w:shd w:val="clear" w:fill="F3F4F6"/>' : ''}</w:tcPr><w:p>${tokensXml(tokens, { bold: header })}</w:p></w:tc>`;
      const rowXml = block.rows.map((row, index) => {
        const cells = [];
        for (let c = 0; c < cols; c++) cells.push(cellXml(row[c] || [], index === 0));
        return `<w:tr>${cells.join('')}</w:tr>`;
      }).join('');
      body.push(`<w:tbl><w:tblPr><w:tblBorders>` +
        ['top', 'left', 'bottom', 'right', 'insideH', 'insideV']
          .map((side) => `<w:${side} w:val="single" w:sz="4" w:color="D9D9E3"/>`).join('') +
        `</w:tblBorders></w:tblPr><w:tblGrid>${`<w:gridCol w:w="${width}"/>`.repeat(cols)}</w:tblGrid>${rowXml}</w:tbl><w:p/>`);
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

const INK = '0 0 0';
const QUOTE_INK = '0.3 0.33 0.38';
const CODE_INK = '0.12 0.16 0.22';

/* Breaks tokens into lines no wider than maxWidth. A line is
   { items: [{ x, width, text, font, italic, strike } | { x, width, box }], ascent, descent, display }. */
function layoutTokens(tokens, { font = 'F1', size, maxWidth }) {
  const lines = [];
  let line;
  let x;
  let word = []; // pieces with no break opportunity between them
  let gap = 0; // width of the space waiting before the word

  const newLine = () => {
    line = { items: [], ascent: size * 0.8, descent: size * 0.25 };
    lines.push(line);
    x = 0;
    gap = 0;
  };
  const place = (piece) => {
    line.items.push({ ...piece, x });
    x += piece.width;
    if (piece.box) {
      line.ascent = Math.max(line.ascent, piece.box.ascent);
      line.descent = Math.max(line.descent, piece.box.descent);
    }
  };
  const endWord = () => {
    if (!word.length) return;
    const width = word.reduce((sum, piece) => sum + piece.width, 0);
    if (x > 0 && x + gap + width > maxWidth) newLine();
    x += gap;
    gap = 0;
    for (const piece of word) {
      if (piece.box || x + piece.width <= maxWidth) { place(piece); continue; }
      // a word longer than the line: split it between characters
      let part = '';
      let partWidth = 0;
      for (const ch of piece.text) {
        const w = measure(ch, piece.font, size);
        if (x + partWidth + w > maxWidth && x + partWidth > 0) {
          if (part) place({ ...piece, text: part, width: partWidth });
          newLine();
          part = '';
          partWidth = 0;
        }
        part += ch;
        partWidth += w;
      }
      if (part) place({ ...piece, text: part, width: partWidth });
    }
    word = [];
  };
  const fit = (box) => (box.width > maxWidth ? scaleBox(box, maxWidth / box.width) : box);

  newLine();
  for (const token of tokens) {
    if (token.math !== undefined) {
      const box = fit(layoutMath(token.math, size));
      if (!token.display) { word.push({ box, width: box.width }); continue; }
      endWord();
      if (line.items.length) newLine();
      place({ box, width: box.width });
      line.display = true;
      newLine();
      continue;
    }
    const face = token.code ? 'F3' : token.bold ? 'F2' : font;
    for (const part of visible(token.text).split(/(\n|[^\S\n\u00a0]+)/)) {
      if (!part) continue;
      if (part === '\n') { endWord(); newLine(); continue; }
      if (!/[^\s]|\u00a0/.test(part)) {
        endWord();
        gap += measure(part.replace(/\t/g, '    '), face, size);
        continue;
      }
      const style = { font: face, italic: token.italic, strike: token.strike };
      // Chinese, Japanese and Korean text may break between characters, but not before closing punctuation
      let piece = '';
      let wasWide = false;
      const endPiece = () => {
        if (piece) word.push({ ...style, text: piece, width: measure(piece, face, size) });
        piece = '';
      };
      for (const ch of part) {
        const wide = isWide(ch);
        if ((wide || wasWide) && !/[、。，．：；！？）」』】》〉,.!?;:)]/.test(ch)) {
          endPiece();
          endWord();
        }
        piece += ch;
        wasWide = wide;
      }
      endPiece();
    }
  }
  endWord();
  if (lines.length > 1 && !line.items.length) lines.pop();
  return lines;
}

function drawLine(pen, line, x, y, size, colour) {
  for (const item of line.items) {
    if (item.box) { emitBox(item.box, x + item.x, y, pen, colour); continue; }
    pen.text(item.text, x + item.x, y, item.font, size, colour, item.italic);
    if (item.strike) pen.rect(x + item.x, y + size * 0.28, item.width, size * 0.06, colour);
  }
}

/* Code keeps its spaces and wraps only where a line runs out of room. */
function wrapCode(text, size, maxWidth) {
  const lines = [];
  for (const raw of visible(text.replace(/\t/g, '    ')).split('\n')) {
    let line = '';
    let width = 0;
    for (const ch of raw) {
      const w = measure(ch, 'F3', size);
      if (width + w > maxWidth) { lines.push(line); line = ''; width = 0; }
      line += ch;
      width += w;
    }
    lines.push(line);
  }
  return lines;
}

export function toPdf(doc) {
  const pen = new Pen(doc.title + doc.turns.map((turn) => turn.text).join('\n'));
  const pages = [];
  const usable = PAGE.width - PAGE.margin * 2;
  const top = PAGE.height - PAGE.margin;
  let y = top; // baseline of the next line

  const newPage = () => {
    pages.push(pen.takePage());
    y = top;
  };
  const need = (height) => {
    if (y - height < PAGE.margin) newPage();
  };

  const write = (tokens, { font, size, leading, indent = 0, colour = INK, marker }) => {
    const lines = layoutTokens(tokens, { font, size, maxWidth: usable - indent });
    lines.forEach((line, index) => {
      const pad = line.display ? 5 : 0;
      const above = Math.max(0, line.ascent - size * 0.95) + pad;
      const below = Math.max(0, line.descent - size * 0.3) + pad;
      need(above + leading + below);
      y -= above;
      const left = PAGE.margin + indent;
      const x = line.display ? left + Math.max(0, (usable - indent - line.items[0].width) / 2) : left;
      if (marker && index === 0) pen.text(marker, left - 5 - measure(marker, 'F1', size), y, 'F1', size, colour);
      drawLine(pen, line, x, y, size, colour);
      y -= leading + below;
    });
  };

  const writeCode = (text, indent) => {
    const size = 8.5;
    y -= 4;
    for (const line of wrapCode(text, size, usable - indent - 16)) {
      need(12);
      pen.rect(PAGE.margin + indent, y - 3, usable - indent, 12.2, '0.96 0.965 0.97');
      if (line) pen.text(line, PAGE.margin + indent + 8, y, 'F3', size, CODE_INK);
      y -= 12;
    }
    y -= 8;
  };

  const writeTable = (rows) => {
    const size = 8.5;
    const pad = 4;
    const cols = Math.max(...rows.map((row) => row.length));
    const colWidth = usable / cols;
    const border = '0.84 0.86 0.88';
    const spacing = (line) => Math.max(11, line.ascent + line.descent + 2);
    let edge = y + 9; // top of the next row
    rows.forEach((row, r) => {
      let cells = Array.from({ length: cols }, (_, c) =>
        layoutTokens(row[c] || [], { font: r === 0 ? 'F2' : 'F1', size, maxWidth: colWidth - pad * 2 }));
      const heightOf = (lines) => lines.reduce((sum, line) => sum + spacing(line), 0) + pad * 2 - 2;
      const full = Math.max(...cells.map(heightOf));
      if (edge - full < PAGE.margin && (full <= top - PAGE.margin || edge - 40 < PAGE.margin)) { newPage(); edge = top; }
      // a row taller than the page continues on the next one
      while (cells.some((lines) => lines.length)) {
        const room = edge - PAGE.margin;
        const now = cells.map((lines) => {
          let count = 0;
          while (count < lines.length && (count === 0 || heightOf(lines.slice(0, count + 1)) <= room)) count++;
          return lines.slice(0, count);
        });
        cells = cells.map((lines, c) => lines.slice(now[c].length));
        const height = Math.max(...now.map(heightOf));
        if (r === 0) pen.rect(PAGE.margin, edge - height, usable, height, '0.95 0.96 0.97');
        now.forEach((lines, c) => {
          let at = edge - pad;
          for (const line of lines) {
            const x = PAGE.margin + c * colWidth + pad;
            drawLine(pen, line, x, at - Math.max(line.ascent, size * 0.8), size, r === 0 ? '0.05 0.06 0.08' : CODE_INK);
            at -= spacing(line);
          }
        });
        const right = PAGE.margin + usable;
        pen.line(PAGE.margin, edge, right, edge, border);
        pen.line(PAGE.margin, edge - height, right, edge - height, border);
        for (let c = 0; c <= cols; c++) {
          const x = PAGE.margin + c * colWidth;
          pen.line(x, edge, x, edge - height, border);
        }
        edge -= height;
        if (cells.some((lines) => lines.length)) { newPage(); edge = top; }
      }
    });
    y = edge - 20;
  };

  write(plainTokens(doc.title), { font: 'F2', size: 20, leading: 25 });
  y -= 2;
  write(plainTokens(`Exported from ChatGPT · ${doc.source}`), { size: 9, leading: 13, colour: '0.42 0.45 0.5' });
  y -= 10;

  for (const block of docBlocks(doc)) {
    const indent = (block.quote ? 14 : 0) + (block.indent || 0) * 16;
    const colour = block.quote ? QUOTE_INK : INK;
    if (block.type === 'h') {
      const size = block.level === 1 ? 17 : block.level === 2 ? 14.5 : 12.5;
      y -= 8;
      need(size + 30); // keep a heading with the line after it
      write(block.tokens, { font: 'F2', size, leading: size + 6 });
      y -= 4;
    } else if (block.type === 'p') {
      write(block.tokens, { size: 10.5, leading: 15, indent, colour });
      y -= 5;
    } else if (block.type === 'li') {
      write(block.tokens, { size: 10.5, leading: 15, indent: indent + 22, colour, marker: block.marker });
      y -= 2;
    } else if (block.type === 'hr') {
      need(12);
      pen.line(PAGE.margin, y, PAGE.width - PAGE.margin, y, '0.85 0.87 0.9');
      y -= 16;
    } else if (block.type === 'code') {
      writeCode(block.text, indent);
    } else if (block.type === 'table') {
      writeTable(block.rows);
    }
  }
  newPage();

  return assemblePdf(pages, pen);
}

function assemblePdf(pages, pen) {
  const footers = pages.map((_, index) => {
    const label = `${index + 1} / ${pages.length}`;
    pen.text(label, PAGE.width - PAGE.margin - measure(label, 'F1', 8), 28, 'F1', 8, '0.6 0.62 0.66');
    return pen.takePage();
  });

  const parts = [];
  const offsets = [];
  let position = 0;
  const write = (data) => {
    // everything but the embedded fonts is ASCII
    const bytes = typeof data === 'string' ? new TextEncoder().encode(data) : data;
    parts.push(bytes);
    position += bytes.length;
  };
  const object = (id, dict, stream) => {
    offsets[id] = position;
    if (stream === undefined) write(`${id} 0 obj\n${dict}\nendobj\n`);
    else {
      write(`${id} 0 obj\n<< /Length ${stream.length} ${dict} >>\nstream\n`);
      write(stream);
      write('\nendstream\nendobj\n');
    }
    return id;
  };

  write('%PDF-1.5\n');
  write(new Uint8Array([0x25, 0xe2, 0xe3, 0xcf, 0xd3, 0x0a]));
  let next = 3; // 1 is the catalog, 2 the page tree
  const add = (dict, stream) => object(next++, dict, stream);
  const fonts = pen.writeFonts(add);
  const kids = pages.map((ops, index) => {
    const content = add('', [...ops, ...footers[index]].join('\n'));
    return add(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PAGE.width} ${PAGE.height}] ` +
      `/Resources << /Font << ${fonts} >> >> /Contents ${content} 0 R >>`);
  });
  const info = add('<< /Producer (Exportly) /Creator (Exportly web) >>');
  object(1, '<< /Type /Catalog /Pages 2 0 R >>');
  object(2, `<< /Type /Pages /Count ${kids.length} /Kids [${kids.map((id) => id + ' 0 R').join(' ')}] >>`);

  const xref = position;
  write(`xref\n0 ${next}\n0000000000 65535 f \n`);
  for (let id = 1; id < next; id++) write(String(offsets[id]).padStart(10, '0') + ' 00000 n \n');
  write(`trailer\n<< /Size ${next} /Root 1 0 R /Info ${info} 0 R >>\nstartxref\n${xref}\n%%EOF\n`);

  const out = new Uint8Array(position);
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

const oneLine = (value) => (typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : '');

/* Our own errors carry a status and a plain sentence; anything else is a bug and stays vague. */
export function errorResponse(err) {
  if (err instanceof HttpError) return jsonError(err.message, err.status);
  console.error(err);
  return jsonError('Something went wrong.', 500);
}

export async function buildDoc(body) {
  const given = body && (Array.isArray(body.turns) ? body.turns : (Array.isArray(body.messages) ? body.messages : null));
  if (given && given.length) {
    const turns = given
      .filter((turn) => turn && typeof turn.text === 'string' && turn.text.trim())
      .map((turn) => ({ role: turn.role === 'user' ? 'user' : 'assistant', text: turn.text.replace(/\r\n?/g, '\n') }));
    if (!turns.length) throw new HttpError(400, 'Those messages have no text.');
    return { title: oneLine(body.title) || 'ChatGPT conversation', source: oneLine(body.source) || 'pasted text', turns, exportedAt: new Date() };
  }
  if (body && typeof body.text === 'string' && body.text.trim()) {
    return { title: oneLine(body.title) || 'Pasted answer', source: 'pasted text', turns: [{ role: 'assistant', text: body.text.replace(/\r\n?/g, '\n') }], exportedAt: new Date() };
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
