/**
 * Exportly web — paste a ChatGPT share link, download the conversation as
 * Markdown, PDF or DOCX. One Cloudflare Worker serves the page and the API.
 * No dependencies, no storage, nothing kept after the request.
 */

const ALLOWED_HOSTS = new Set(['chatgpt.com', 'www.chatgpt.com', 'chat.openai.com']);

/* ------------------------------------------------------------------ *
 * Share link -> document
 * ------------------------------------------------------------------ */

export function extractShareId(raw) {
  if (!raw) return null;
  let url;
  try {
    url = new URL(String(raw).trim());
  } catch (err) {
    const match = String(raw).match(/share\/([A-Za-z0-9-]{8,})/);
    return match ? match[1] : null;
  }
  if (!ALLOWED_HOSTS.has(url.hostname)) return null;
  const match = url.pathname.match(/\/share\/([A-Za-z0-9-]{8,})/);
  return match ? match[1] : null;
}

async function fetchShare(id) {
  const response = await fetch(`https://chatgpt.com/backend-api/share/${id}`, {
    headers: {
      'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
      accept: 'application/json'
    }
  });
  if (response.status === 404) throw new HttpError(404, 'That share link is private, deleted or revoked.');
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

function paragraph(text, style, extra = '') {
  const pPr = `${style ? `<w:pStyle w:val="${style}"/>` : ''}${extra}`;
  return `<w:p>${pPr ? `<w:pPr>${pPr}</w:pPr>` : ''}${runsFrom(text)}</w:p>`;
}

export function toDocx(doc) {
  const blocks = parseBlocks(bodyMarkdown(doc));
  const body = [];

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
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${body.join('')}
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
    .replace(/[\u00b7\u2022]/g, '-').replace(/\u2192/g, '->').replace(/[\u2264]/g, '<=').replace(/[\u2265]/g, '>=').replace(/[^\x20-\x7e]/g, '?')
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
    ops.push(`BT ${colour || '0 0 0'} rg /${font} ${size} Tf 1 0 0 1 ${x.toFixed(2)} ${y.toFixed(2)} Tm (${pdfEscape(text)}) Tj ET`);
  };
  const writeLines = (lines, font, size, leading, indent = 0, colour) => {
    for (const line of lines) {
      need(leading);
      drawText(line, PAGE.margin + indent, font, size, colour);
      y -= leading;
    }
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
      writeLines(wrapText(block.text, 'F2', size, PAGE.width - PAGE.margin * 2), 'F2', size, size + 6);
      y -= 4;
    } else if (block.type === 'p') {
      writeLines(wrapText(block.text, 'F1', 10.5, PAGE.width - PAGE.margin * 2), 'F1', 10.5, 15);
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

  // assemble PDF
  const encoder = new TextEncoder();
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
  const fontObjects = { F1: 3, F2: 4, F3: 5 };
  const kids = pages.map((_, i) => (6 + i * 2) + ' 0 R').join(' ');
  startObject(2);
  write(`<< /Type /Pages /Count ${pages.length} /Kids [${kids}] >>\nendobj\n`);
  startObject(3);
  write('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>\nendobj\n');
  startObject(4);
  write('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>\nendobj\n');
  startObject(5);
  write('<< /Type /Font /Subtype /Type1 /BaseFont /Courier /Encoding /WinAnsiEncoding >>\nendobj\n');

  pages.forEach((pageOps, index) => {
    const pageNumber = 6 + index * 2;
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

  const infoNumber = 6 + pages.length * 2;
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

export function page() {
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Exportly — ChatGPT conversations as Markdown, PDF or Word</title>
<meta name="description" content="Paste a ChatGPT share link and download the whole conversation as clean Markdown, PDF or Word. Tables, code and LaTeX kept intact.">
<link rel="icon" href="data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'><rect width='100' height='100' rx='24' fill='%2310a37f'/><path d='M50 22v34m0 0-13-13m13 13 13-13M28 66h44' stroke='white' stroke-width='8' fill='none' stroke-linecap='round'/></svg>">
<style>
:root{--ink:#0d0d0d;--muted:#6b7280;--line:#e3e6ea;--bg:#fbfbfc;--accent:#10a37f;--card:#fff}
*{box-sizing:border-box}
body{margin:0;background:var(--bg);color:var(--ink);font:16px/1.6 -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Helvetica,Arial,sans-serif}
.wrap{max-width:760px;margin:0 auto;padding:48px 22px 72px}
header{display:flex;align-items:center;gap:12px;margin-bottom:28px}
.logo{width:40px;height:40px;border-radius:11px;background:var(--accent);display:grid;place-items:center;color:#fff;font-weight:700}
h1{font-size:30px;letter-spacing:-.02em;margin:0 0 6px}
.lede{color:var(--muted);margin:0 0 26px;font-size:16.5px}
.card{background:var(--card);border:1px solid var(--line);border-radius:14px;padding:18px}
label{display:block;font-size:12px;letter-spacing:.05em;text-transform:uppercase;color:var(--muted);font-weight:700;margin-bottom:7px}
input[type=url],textarea{width:100%;padding:12px 13px;border:1px solid var(--line);border-radius:10px;font:inherit;background:#fff;color:inherit}
textarea{min-height:130px;resize:vertical;font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:13px}
.row{display:flex;gap:10px;flex-wrap:wrap;margin-top:14px}
button{border:1px solid var(--line);background:#fff;color:var(--ink);padding:11px 16px;border-radius:10px;font:inherit;cursor:pointer}
button:hover{background:#f5f6f7}
button.primary{background:var(--accent);border-color:var(--accent);color:#fff;font-weight:600}
button.primary:hover{background:#0e8f70}
button:disabled{opacity:.5;cursor:default}
.tabs{display:flex;gap:6px;margin:26px 0 0}
.tab{padding:8px 13px;border-radius:9px;border:1px solid transparent;cursor:pointer;color:var(--muted);font-size:14px}
.tab[aria-selected=true]{background:#fff;border-color:var(--line);color:var(--ink)}
.status{margin-top:16px;font-size:14px;color:var(--muted);min-height:22px}
.status[data-kind=error]{color:#b42318}
.status[data-kind=ok]{color:#0a7a5f}
.preview{margin-top:18px;border:1px solid var(--line);border-radius:12px;background:#fff;max-height:420px;overflow:auto}
.preview pre{margin:0;padding:16px;font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:12.5px;white-space:pre-wrap}
.meta{margin-top:14px;font-size:13.5px;color:var(--muted)}
footer{margin-top:40px;padding-top:18px;border-top:1px solid var(--line);color:var(--muted);font-size:13px}
a{color:var(--accent)}
.hide{display:none}
</style></head>
<body><div class="wrap">
<header><div class="logo">E</div><div><strong style="font-size:17px">Exportly</strong><div style="font-size:12.5px;color:var(--muted)">ChatGPT conversations, as files you can use</div></div></header>
<h1>Paste a ChatGPT link. Get a clean document.</h1>
<p class="lede">Markdown, PDF or Word. Headings, tables, code blocks and LaTeX come through intact. Nothing is stored after the download.</p>

<div class="tabs" role="tablist">
  <div class="tab" role="tab" id="tab-link" aria-selected="true" tabindex="0">Share link</div>
  <div class="tab" role="tab" id="tab-text" aria-selected="false" tabindex="0">Paste text</div>
</div>

<div class="card" style="margin-top:12px">
  <div id="panel-link">
    <label for="url">ChatGPT share link</label>
    <input id="url" type="url" placeholder="https://chatgpt.com/share/…" autocomplete="off" spellcheck="false">
    <div class="row">
      <button class="primary" id="go">Convert link</button>
    </div>
  </div>
  <div id="panel-text" class="hide">
    <label for="text">Paste the conversation</label>
    <textarea id="text" placeholder="Paste the answer text here. Markdown formatting is kept as-is."></textarea>
    <div class="row">
      <button class="primary" id="go-text">Use this text</button>
    </div>
  </div>
</div>

<div class="status" id="status" role="status"></div>

<div id="result" class="hide">
  <div class="meta" id="result-meta"></div>
  <div class="row">
    <button id="dl-md">Download Markdown</button>
    <button id="dl-pdf">Download PDF</button>
    <button id="dl-docx">Download Word</button>
  </div>
  <div class="preview"><pre id="preview"></pre></div>
</div>

<footer>
  Exportly reads only the conversation you paste. Links must still be shared publicly; private or revoked ones can be pasted as text instead. Nothing is logged or kept. Not affiliated with OpenAI.
</footer>
</div>
<script>
const state={mode:'link',doc:null};
const $=id=>document.getElementById(id);
const statusEl=$('status');
function setStatus(text,kind){statusEl.textContent=text;if(kind)statusEl.dataset.kind=kind;else statusEl.removeAttribute('data-kind');}
function selectTab(which){
  state.mode=which;
  $('tab-link').setAttribute('aria-selected',String(which==='link'));
  $('tab-text').setAttribute('aria-selected',String(which==='text'));
  $('panel-link').classList.toggle('hide',which!=='link');
  $('panel-text').classList.toggle('hide',which!=='text');
}
$('tab-link').onclick=()=>selectTab('link');
$('tab-text').onclick=()=>selectTab('text');

async function convert(payload){
  setStatus('Reading the conversation…');
  $('result').classList.add('hide');
  try{
    const response=await fetch('/api/preview',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(payload)});
    const data=await response.json();
    if(!response.ok) throw new Error(data.error||'Could not read that conversation.');
    state.doc=data;
    $('result').classList.remove('hide');
    $('result-meta').textContent=data.title+' · '+data.turns+' messages · '+data.words.toLocaleString()+' words';
    $('preview').textContent=data.markdown.slice(0,4000);
    setStatus('Ready. Pick a format.','ok');
  }catch(err){ setStatus(err.message,'error'); }
}

$('go').onclick=()=>{
  const url=$('url').value.trim();
  if(!url){setStatus('Paste a share link first.','error');return;}
  convert({url});
};
$('go-text').onclick=()=>{
  const text=$('text').value.trim();
  if(!text){setStatus('Paste some text first.','error');return;}
  convert({text,title:'Pasted answer'});
};

async function download(format){
  if(!state.doc){return;}
  setStatus('Building the '+format.toUpperCase()+'…');
  try{
    const response=await fetch('/api/export',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({...state.doc,format})});
    if(!response.ok){const data=await response.json().catch(()=>({}));throw new Error(data.error||'Export failed.');}
    const blob=await response.blob();
    const name=(response.headers.get('x-filename')||('exportly.'+format));
    const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;document.body.appendChild(a);a.click();
    setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove();},4000);
    setStatus('Saved '+name,'ok');
  }catch(err){ setStatus(err.message,'error'); }
}
$('dl-md').onclick=()=>download('md');
$('dl-pdf').onclick=()=>download('pdf');
$('dl-docx').onclick=()=>download('docx');
</script>
</body></html>`;
}

/* ------------------------------------------------------------------ *
 * Router
 * ------------------------------------------------------------------ */

function slug(text) {
  return String(text || 'exportly').replace(/[^A-Za-z0-9 _-]/g, '').replace(/\s+/g, ' ').trim().slice(0, 80) || 'exportly';
}

function jsonResponse(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' }
  });
}

export async function handle(request) {
  const url = new URL(request.url);

  if (request.method === 'GET' && (url.pathname === '/' || url.pathname === '/index.html')) {
    return new Response(page(), {
      headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'public, max-age=300' }
    });
  }

  if (request.method === 'POST' && (url.pathname === '/api/preview' || url.pathname === '/api/export')) {
    let body;
    try {
      body = await request.json();
    } catch (err) {
      return jsonResponse({ error: 'Send JSON.' }, 400);
    }

    try {
      let doc;
      if (body && body.turns && Array.isArray(body.turns)) {
        doc = { title: body.title || 'ChatGPT conversation', source: body.source || 'pasted text', turns: body.turns, exportedAt: new Date() };
      } else if (body && typeof body.text === 'string' && body.text.trim()) {
        doc = { title: body.title || 'Pasted answer', source: 'pasted text', turns: [{ role: 'assistant', text: body.text }], exportedAt: new Date() };
      } else {
        const id = extractShareId(body && body.url);
        if (!id) return jsonResponse({ error: 'That does not look like a ChatGPT share link.' }, 400);
        doc = docFromShare(await fetchShare(id), body.url);
        if (!doc.turns.length) return jsonResponse({ error: 'That conversation has no readable messages.' }, 422);
      }

      if (url.pathname === '/api/preview') {
        const markdown = toMarkdown(doc);
        return jsonResponse({
          title: doc.title,
          source: doc.source,
          turns: doc.turns.length,
          words: markdown.split(/\s+/).filter(Boolean).length,
          markdown,
          messages: doc.turns
        });
      }

      const format = String(body.format || 'md').toLowerCase();
      const filename = slug(doc.title);
      if (format === 'md') {
        return new Response(toMarkdown(doc), {
          headers: {
            'content-type': 'text/markdown; charset=utf-8',
            'content-disposition': `attachment; filename="${filename}.md"`,
            'x-filename': `${filename}.md`,
            'cache-control': 'no-store'
          }
        });
      }
      if (format === 'pdf') {
        return new Response(toPdf(doc), {
          headers: {
            'content-type': 'application/pdf',
            'content-disposition': `attachment; filename="${filename}.pdf"`,
            'x-filename': `${filename}.pdf`,
            'cache-control': 'no-store'
          }
        });
      }
      if (format === 'docx') {
        return new Response(toDocx(doc), {
          headers: {
            'content-type': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
            'content-disposition': `attachment; filename="${filename}.docx"`,
            'x-filename': `${filename}.docx`,
            'cache-control': 'no-store'
          }
        });
      }
      return jsonResponse({ error: 'Unknown format. Use md, pdf or docx.' }, 400);
    } catch (err) {
      const status = err instanceof HttpError ? err.status : 500;
      return jsonResponse({ error: err.message || 'Something went wrong.' }, status);
    }
  }

  return new Response('Not found', { status: 404 });
}

export default {
  fetch(request) {
    return handle(request);
  }
};
