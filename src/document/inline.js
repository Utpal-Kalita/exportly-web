/* Inline Markdown -> tokens, the leaves of the document model.
 * A token is { text, bold, italic, strike, code, href }, { math, display } or { image: { src, alt } }.
 * Anything that is not clearly markup stays in the text: nothing is dropped. */

const HTML_TAG = /^<\/?(?:a|b|i|u|s|em|strong|del|ins|sub|sup|span|mark|small|kbd|code|p|div|font|center)(?:\s[^<>]*)?>/i;
const IMG_TAG = /^<img\s[^<>]*>/i;
const BARE_URL = /^https?:\/\/[^\s<>"`|\\^{}]+/i;
/* How large a picture is and where it stands, after it: ![A cat](cat.png){width=40% .left} */
const LOOK = /^\{\s*(?:width=(\d{1,3})%)?\s*(?:\.(left|right))?\s*\}/;
const LINK = /^!?\[((?:[^\[\]\\]|\\.|\[[^\[\]]*\])*)\]\(\s*<?((?:[^()\s<>]|\([^()\s]*\))*)>?(?:\s+"[^"]*")?\s*\)/;

/* Only web and mail links become clickable: javascript:, data: and file: never do. */
export function safeHref(raw) {
  try {
    const url = new URL(String(raw).trim());
    return ['http:', 'https:', 'mailto:'].includes(url.protocol) ? url.href : null;
  } catch (err) {
    return null;
  }
}

/* options.literal: only code, maths and bare links are markup (what a person typed, shown as typed). */
export function parseInline(text, options = {}) {
  const out = [];
  scan(String(text), {}, out, Boolean(options.literal));
  return out;
}

function readLook(text) {
  const found = LOOK.exec(text);
  if (!found || !(found[1] || found[2])) return null;
  const width = found[1] && Math.min(100, Math.max(5, Number(found[1])));
  return { length: found[0].length, look: { ...(width && { width }), ...(found[2] && { align: found[2] }) } };
}
export const lookOf = (text) => (readLook(text) || { look: {} }).look;
export const writeLook = ({ width, align }) => (width || align ? `{${[width && `width=${width}%`, align && `.${align}`].filter(Boolean).join(' ')}}` : '');

export function plainTokens(text) {
  return [{ text: String(text) }];
}

function scan(src, style, out, literal) {
  let plain = '';
  let i = 0;
  const dead = new Set(); // markers known to have no closer in the rest of src
  const flush = () => {
    if (plain) out.push({ ...style, text: plain });
    plain = '';
  };
  const find = (marker, from) => {
    if (dead.has(marker)) return -1;
    const at = src.indexOf(marker, from);
    if (at < 0) dead.add(marker);
    return at;
  };
  const math = (body, display, next) => {
    flush();
    out.push({ math: body.trim(), display });
    i = next;
  };

  while (i < src.length) {
    const ch = src[i];
    const two = src.slice(i, i + 2);

    if (two === '\\(' || two === '\\[') {
      const end = find(two === '\\(' ? '\\)' : '\\]', i + 2);
      if (end >= 0) { math(src.slice(i + 2, end), two === '\\[', end + 2); continue; }
    }
    if (ch === '\\' && !literal && /[!-/:-@[-`{-~]/.test(src[i + 1] || '')) {
      plain += src[i + 1];
      i += 2;
      continue;
    }
    if (two === '$$') {
      const end = find('$$', i + 2);
      if (end > i + 2) { math(src.slice(i + 2, end), true, end + 2); continue; }
      plain += '$$';
      i += 2;
      continue;
    }
    if (ch === '$') {
      const end = closingDollar(src, i);
      if (end > 0) { math(src.slice(i + 1, end), false, end + 1); continue; }
    }
    if (ch === '`') {
      const run = /^`+/.exec(src.slice(i))[0];
      const end = closingTicks(src, run, i + run.length, dead);
      if (end >= 0) {
        flush();
        let body = src.slice(i + run.length, end);
        if (/^ .*[^ ].* $/.test(body)) body = body.slice(1, -1);
        out.push({ ...style, text: body, code: true });
        i = end + run.length;
      } else {
        plain += run;
        i += run.length;
      }
      continue;
    }
    if ((ch === 'h' || ch === 'H') && !style.href && !/[\p{L}\p{N}]/u.test(src[i - 1] || ' ')) {
      const found = BARE_URL.exec(src.slice(i, i + 4096));
      if (found) {
        let url = found[0].replace(/[.,;:!?'*_~]+$/, '');
        while (url.endsWith(')') && url.split(')').length > url.split('(').length) url = url.slice(0, -1).replace(/[.,;:!?'*_~]+$/, '');
        const href = safeHref(url);
        if (href) {
          flush();
          out.push({ ...style, text: url, href });
          i += url.length;
          continue;
        }
      }
    }
    if (!literal) {
      if (ch === '<') {
        const rest = src.slice(i, i + 2048);
        const auto = /^<((?:https?:\/\/|mailto:)[^<>\s]+)>/.exec(rest);
        const br = /^<br\s*\/?>/i.exec(rest);
        const img = IMG_TAG.exec(rest);
        const tag = auto || br || img || HTML_TAG.exec(rest);
        if (tag) {
          if (auto) { flush(); out.push({ ...style, text: auto[1].replace(/^mailto:/, ''), href: safeHref(auto[1]) || undefined }); }
          else if (br) plain += '\n';
          else if (img) {
            const attribute = (name) => (new RegExp(`\\s${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`, 'i').exec(img[0]) || []).slice(1).find(Boolean) || '';
            flush();
            const after = readLook(src.slice(i + img[0].length, i + img[0].length + 40));
            out.push({ image: { src: attribute('src'), alt: attribute('alt'), ...(after && after.look) } });
            i += after ? after.length : 0;
          }
          i += tag[0].length;
          continue;
        }
      }
      if (ch === '[' || two === '![') {
        const link = LINK.exec(src.slice(i, i + 4096));
        if (link) {
          flush();
          const href = safeHref(link[2]);
          if (ch === '!') {
            const after = readLook(src.slice(i + link[0].length, i + link[0].length + 40));
            out.push({ image: { src: link[2], alt: link[1].replace(/\\([[\]\\])/g, '$1'), ...(after && after.look) } });
            i += after ? after.length : 0;
          } else {
            scan(link[1] || link[2], href ? { ...style, href } : style, out, literal);
            if (!href && link[2]) plain += ` (${link[2]})`; // not clickable, but not hidden either
          }
          i += link[0].length;
          continue;
        }
      }
      if (ch === '*' || ch === '_' || two === '~~') {
        const run = src.slice(i).match(ch === '~' ? /^~+/ : ch === '*' ? /^\*+/ : /^_+/)[0];
        const size = ch === '~' ? 2 : Math.min(run.length, 3);
        const marker = ch.repeat(size);
        const after = src[i + run.length] || ' ';
        const opens = run.length === size && !/\s/.test(after) && !(ch === '_' && /[\p{L}\p{N}]/u.test(src[i - 1] || ' '));
        const end = opens ? closingEmphasis(src, marker, i + size, dead) : -1;
        if (end >= 0) {
          flush();
          const inner = { ...style };
          if (ch === '~') inner.strike = true;
          else {
            if (size >= 2) inner.bold = true;
            if (size !== 2) inner.italic = true;
          }
          scan(src.slice(i + size, end), inner, out, literal);
          i = end + size;
        } else {
          plain += run;
          i += run.length;
        }
        continue;
      }
    }
    plain += ch;
    i++;
  }
  flush();
}

/* `$5 today and $10` is money, `$x^2$` is maths: the opening dollar touches what follows,
   the closing one touches what comes before and is not followed by a digit. */
function closingDollar(src, start) {
  if (/[\s$]/.test(src[start + 1] || ' ')) return -1;
  for (let i = start + 1; i < src.length && src[i] !== '\n'; i++) {
    if (src[i] === '\\') { i++; continue; }
    if (src[i] === '$') return !/\s/.test(src[i - 1]) && !/[0-9]/.test(src[i + 1] || '') ? i : -1;
  }
  return -1;
}

function closingTicks(src, run, from, dead) {
  if (dead.has(run)) return -1;
  for (const match of src.slice(from).matchAll(/`+/g)) {
    if (match[0].length === run.length) return from + match.index;
  }
  dead.add(run);
  return -1;
}

/* The next run of the same marker that can close it, skipping code and maths. */
function closingEmphasis(src, marker, from, dead) {
  if (dead.has(marker)) return -1;
  const ch = marker[0];
  for (let i = from; i < src.length; i++) {
    if (src[i] === '`') {
      const run = /^`+/.exec(src.slice(i))[0];
      const end = closingTicks(src, run, i + run.length, dead);
      i = (end >= 0 ? end : i) + run.length - 1;
    } else if (src[i] === '\\') {
      const close = src[i + 1] === '(' ? '\\)' : src[i + 1] === '[' ? '\\]' : null;
      const end = close ? src.indexOf(close, i + 2) : -1;
      i = end >= 0 ? end + 1 : i + 1;
    } else if (src[i] === '$') {
      const end = closingDollar(src, i);
      if (end > 0) i = end;
    } else if (src[i] === ch) {
      let length = 1;
      while (src[i + length] === ch) length++;
      const closes = !/\s/.test(src[i - 1]) && !(ch === '_' && /[\p{L}\p{N}]/u.test(src[i + length] || ' '));
      // `**bold *both***`: a longer run closes the outer marker with its last characters
      if (closes && i > from && (length === marker.length || length === 3)) return i + length - marker.length;
      i += length - 1;
    }
  }
  dead.add(marker);
  return -1;
}

/* Splits a table row on its pipes, leaving `\|`, code spans and \( … \) alone. */
export function splitRow(line) {
  const src = line.trim().replace(/^\|/, '').replace(/\|$/, '');
  const cells = [''];
  for (let i = 0; i < src.length; i++) {
    const whole = /^(?:\\\((?:(?!\\\)).)*\\\)|(`+)(?!`).*?[^`]\1(?!`))/.exec(src.slice(i));
    if (whole) {
      cells[cells.length - 1] += whole[0].replace(/\\\|/g, '|');
      i += whole[0].length - 1;
    } else if (src[i] === '\\' && src[i + 1] === '|') {
      cells[cells.length - 1] += '|';
      i++;
    } else if (src[i] === '|') cells.push('');
    else cells[cells.length - 1] += src[i];
  }
  return cells.map((cell) => cell.trim());
}
