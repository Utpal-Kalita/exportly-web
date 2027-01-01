/* Typing on a page: one block at a time, in a frame that has the document's own fonts and styles,
 * laid over its place on the page. What comes back is Markdown for the draft. */
import { safeHref } from './document/inline.js';
import { readCode, readTable, writeCode, writeTable } from './document/draft.js';
import { tidyTokens, writeBlock, writeCell, writeHeading } from './document/write.js';

const BLOCKS = /^(?:P|DIV|H[1-6]|UL|OL|LI|BLOCKQUOTE|TABLE|PRE|SECTION|MAIN)$/;

/* ---- the typed page -> the document model ---- */

function readInline(nodes, style = {}, out = []) {
  for (const node of nodes) {
    if (node.nodeType === 3) { if (node.data) out.push({ ...style, text: node.data.replace(/\u200b/g, '') }); continue; }
    if (node.nodeType !== 1) continue;
    if (node.dataset.math !== undefined) { out.push({ math: node.dataset.math, display: false }); continue; }
    if (node.dataset.image !== undefined) { out.push({ image: JSON.parse(node.dataset.image) }); continue; }
    const tag = node.tagName;
    if (tag === 'BR') { out.push({ ...style, code: undefined, text: '\n' }); continue; }
    const next = { ...style };
    const { fontWeight, fontStyle } = node.style;
    if (/^(?:B|STRONG)$/.test(tag) || fontWeight === 'bold' || Number(fontWeight) >= 600) next.bold = true;
    if (fontWeight === 'normal' || (fontWeight && Number(fontWeight) < 600)) delete next.bold;
    if (/^(?:I|EM)$/.test(tag) || fontStyle === 'italic') next.italic = true;
    if (/^(?:S|STRIKE|DEL)$/.test(tag)) next.strike = true;
    if (tag === 'CODE') next.code = true;
    if (tag === 'A') { const href = safeHref(node.getAttribute('href')); if (href) next.href = href; }
    readInline(node.childNodes, next, out);
  }
  return out;
}

const filled = (tokens) => tokens.some((token) => token.text === undefined || token.text.trim());
function trimEnd(tokens) { // a browser keeps an empty line open with a last <br>
  const out = [...tokens];
  while (out.length && out[out.length - 1].text !== undefined && !out[out.length - 1].text.trim()) out.pop();
  return out;
}

function readBlocks(parent) {
  const out = [];
  let loose = [];
  const flush = () => { const inline = trimEnd(readInline(loose)); if (filled(inline)) out.push({ type: 'paragraph', inline }); loose = []; };
  for (const node of parent.childNodes) {
    if (node.nodeType !== 1 || !BLOCKS.test(node.tagName)) { loose.push(node); continue; }
    flush();
    if (/^H\d$/.test(node.tagName)) { const inline = trimEnd(readInline([node])); if (filled(inline)) out.push({ type: 'heading', level: Number(node.dataset.level) || Number(node.tagName[1]) - 1, inline }); }
    else if (/^[UO]L$/.test(node.tagName)) out.push(readList(node));
    else if (node.tagName === 'BLOCKQUOTE') out.push({ type: 'quote', blocks: readBlocks(node) });
    else out.push(...readBlocks(node));
  }
  flush();
  return out.filter(({ items, blocks }) => (items || blocks || [1]).length);
}

function readList(list) {
  const items = [];
  for (const node of list.children) {
    if (/^[UO]L$/.test(node.tagName)) { // browsers indent a list by putting one straight into another
      const inner = readList(node);
      if (items.length) items[items.length - 1].blocks.push(inner); else items.push({ blocks: [inner] });
      continue;
    }
    const blocks = readBlocks(node);
    if (blocks.length) items.push({ blocks, ...(node.dataset.checked !== undefined && { checked: node.dataset.checked === 'true' }) });
  }
  return { type: 'list', ordered: list.tagName === 'OL', start: Number(list.dataset.start) || 1, tight: !list.classList.contains('loose'), items };
}

/* ---- the frame ---- */

/* kind: 'rich' (paragraph, heading, list, quote), 'table', 'code' or 'plain' (the title, a question).
 * `html` is the frame's page, `place(frame)` puts it on the page, `scale()` says how large it is there. */
export class Typing {
  constructor({ kind, html, source, width, label, onDone, onState, onHeight }) {
    Object.assign(this, { kind, source, width, onDone, onState, onHeight });
    this.frame = Object.assign(document.createElement('iframe'), { className: 'typing', title: label, srcdoc: html });
    this.frame.style.width = `${width}px`;
    this.ready = new Promise((resolve) => { this.frame.onload = resolve; }).then(() => this.start());
  }

  async start() {
    const doc = this.doc = this.frame.contentDocument;
    if (!doc) return;
    const block = doc.querySelector('main [data-block]') || doc.querySelector('main').firstElementChild;
    this.block = block;
    if (this.kind === 'table') for (const cell of doc.querySelectorAll('th,td')) this.openCell(cell);
    else if (this.kind === 'code') {
      const code = block.querySelector('pre code');
      code.textContent = readCode(this.source).text;
      this.root = code;
    } else if (this.kind === 'plain') {
      block.style.whiteSpace = 'pre-wrap';
      block.textContent = this.source;
      for (const other of [...block.parentElement.children]) if (other !== block) other.remove();
      this.root = block;
    } else {
      if (/^H\d$/.test(block.tagName)) block.dataset.level = this.level;
      this.root = doc.querySelector('main');
    }
    if (this.root) {
      this.root.contentEditable = this.kind === 'rich' ? 'true' : 'plaintext-only';
      if (this.root.contentEditable !== 'true' && this.root.contentEditable !== 'plaintext-only') this.root.contentEditable = 'true';
      this.root.spellcheck = this.kind !== 'code';
      this.root.setAttribute('role', 'textbox');
      this.root.setAttribute('aria-multiline', 'true');
      this.root.setAttribute('aria-label', this.frame.title);
    }
    for (const command of [['styleWithCSS', 'false'], ['defaultParagraphSeparator', 'p']]) try { doc.execCommand(command[0], false, command[1]); } catch (err) { /* only a preference */ }
    this.before = JSON.stringify(this.read());
    doc.addEventListener('keydown', (event) => this.key(event));
    doc.addEventListener('input', () => { this.measure(); this.tell(); });
    doc.addEventListener('selectionchange', () => this.tell());
    doc.addEventListener('paste', (event) => { // the words only: no foreign styles, no markup
      event.preventDefault();
      this.write(event.clipboardData.getData('text/plain'));
    });
    doc.addEventListener('drop', (event) => event.preventDefault());
    doc.addEventListener('click', (event) => {
      event.preventDefault(); // a link is being edited, not followed
      const item = event.target.closest && event.target.closest('li[data-checked]');
      if (item && event.clientX < item.getBoundingClientRect().left) { item.dataset.checked = item.dataset.checked !== 'true'; this.tell(); }
    });
    await doc.fonts.ready;
    await Promise.all([...doc.images].map((image) => image.decode().catch(() => {})));
    this.measure();
  }

  openCell(cell) {
    cell.contentEditable = 'true';
    cell.setAttribute('role', 'textbox');
    const row = cell.parentElement.rowIndex;
    cell.setAttribute('aria-label', row ? `Row ${row}, column ${cell.cellIndex + 1}` : `Column heading ${cell.cellIndex + 1}`);
    cell.onfocus = () => { this.cell = cell; };
  }

  write(text) {
    const clean = text.replace(/\r\n?/g, '\n').replace(/\u0000/g, '');
    this.doc.execCommand('insertText', false, this.kind === 'table' ? clean.replace(/\s*\n\s*/g, ' ') : clean.replace(/\n+$/, ''));
  }

  key(event) {
    const { doc, kind } = this;
    const command = event.ctrlKey || event.metaKey;
    if (event.key === 'Escape' || (command && event.key === 'Enter')) { event.preventDefault(); this.onDone(true); return; }
    if (event.isComposing) return;
    if (event.key === 'Enter' && (kind === 'table' || kind === 'plain' || kind === 'code')) {
      event.preventDefault();
      if (this.single) this.onDone(true);
      else if (kind === 'table') doc.execCommand('insertLineBreak');
      else doc.execCommand('insertText', false, '\n');
      return;
    }
    if (event.key === 'Tab' && kind === 'code') { event.preventDefault(); doc.execCommand('insertText', false, '    '); return; }
    if (event.key === 'Tab' && kind === 'table') {
      event.preventDefault();
      const cells = [...doc.querySelectorAll('th,td')];
      const next = cells[cells.indexOf(this.cell) + (event.shiftKey ? -1 : 1)];
      if (next) this.caret(next, true);
      return;
    }
    const at = this.element();
    if (event.key === 'Tab' && at && at.closest('li')) { event.preventDefault(); doc.execCommand(event.shiftKey ? 'outdent' : 'indent'); this.measure(); return; }
    if (command && kind !== 'rich' && kind !== 'table' && /^[biu]$/i.test(event.key)) event.preventDefault();
    if (command && /^u$/i.test(event.key)) event.preventDefault(); // Markdown has no underline
    if (command && /^k$/i.test(event.key)) { event.preventDefault(); if (this.onLink) this.onLink(); }
  }

  /* Where the caret or selection is, as an element. */
  element() {
    const { anchorNode: node } = this.doc.getSelection();
    return node && (node.nodeType === 1 ? node : node.parentElement);
  }
  can() { return this.kind === 'rich' || this.kind === 'table'; }
  tell() {
    if (!this.onState) return;
    const at = this.element();
    const heading = Boolean(at && at.closest('h2,h3,h4,h5,h6,th'));
    const is = (name) => { try { return this.doc.queryCommandState(name); } catch (err) { return false; } };
    this.onState({ bold: !heading && is('bold'), italic: is('italic'), link: Boolean(at && at.closest('a')), noBold: heading });
  }
  style(command) { this.focus(); this.doc.execCommand(command); this.tell(); this.measure(); }
  /* Back to the text, with what was selected in it. */
  focus() {
    const selection = this.doc.getSelection();
    const range = selection.rangeCount ? selection.getRangeAt(0).cloneRange() : null;
    this.frame.contentWindow.focus();
    (this.root || this.cell || this.doc.querySelector('th')).focus({ preventScroll: true });
    if (range) { selection.removeAllRanges(); selection.addRange(range); }
  }
  linkAt() { const at = this.element(); const link = at && at.closest('a'); return link ? link.getAttribute('href') : ''; }
  hasSelection() { return !this.doc.getSelection().isCollapsed; }
  link(href) {
    const { doc } = this;
    this.focus();
    const at = this.element();
    const old = at && at.closest('a');
    if (old && doc.getSelection().isCollapsed) doc.getSelection().selectAllChildren(old);
    if (!href) doc.execCommand('unlink');
    else if (!doc.getSelection().isCollapsed) doc.execCommand('createLink', false, href);
    else { const link = Object.assign(doc.createElement('a'), { href, textContent: href }); doc.execCommand('insertHTML', false, link.outerHTML); }
    this.measure();
  }

  /* Rows and columns, beside the cell last used. */
  table(action) {
    const { block, doc } = this;
    const cell = this.cell && this.cell.isConnected ? this.cell : block.querySelector('th');
    const column = cell.cellIndex;
    const { rowIndex } = cell.parentElement;
    const fresh = (old) => { const made = doc.createElement(old.tagName); made.className = old.className; return made; };
    let focus = cell;
    if (action === 'add-row') {
      const row = doc.createElement('tr');
      row.append(...[...block.rows[0].cells].map((head) => { const made = doc.createElement('td'); made.className = head.className; return made; }));
      if (rowIndex) cell.parentElement.after(row); else block.tBodies[0].prepend(row);
      [...row.cells].forEach((made) => this.openCell(made));
      focus = row.cells[column];
    } else if (action === 'delete-row') {
      if (!rowIndex) return;
      const near = block.rows[rowIndex + 1] || block.rows[rowIndex - 1];
      cell.parentElement.remove();
      focus = near.cells[column];
    } else {
      this.columns ||= readTable(this.source).rule;
      if (action === 'add-column') {
        for (const row of [...block.rows]) { row.cells[column].after(fresh(row.cells[column])); this.openCell(row.cells[column + 1]); }
        this.columns.splice(column + 1, 0, this.columns[column] || '---');
        focus = cell.parentElement.cells[column + 1];
      } else {
        if (block.rows[0].cells.length < 2) return;
        for (const row of [...block.rows]) row.cells[column].remove();
        this.columns.splice(column, 1);
        focus = block.rows[rowIndex].cells[Math.max(0, column - 1)];
      }
      const group = block.querySelector('colgroup'); // the widths are worked out again with the pages
      if (group) group.remove();
    }
    this.measure();
    this.caret(focus, true);
  }

  measure() {
    const height = Math.ceil(this.doc.querySelector('main').getBoundingClientRect().height) + 12;
    this.frame.style.height = `${height}px`;
    if (this.onHeight) this.onHeight(height);
  }

  /* Puts the caret where the page was clicked, at the end, or around everything. */
  caret(element, all, point) {
    const { doc, frame } = this;
    if (!doc) return;
    frame.contentWindow.focus();
    (element || this.root || doc.querySelector('th')).focus({ preventScroll: true });
    const selection = doc.getSelection();
    if (point) {
      const found = doc.caretPositionFromPoint ? doc.caretPositionFromPoint(point.x, point.y) : doc.caretRangeFromPoint && doc.caretRangeFromPoint(point.x, point.y);
      const node = found && (found.offsetNode || found.startContainer);
      const cell = node && (node.nodeType === 1 ? node : node.parentElement).closest('[contenteditable]:not([contenteditable=false])');
      if (cell) { cell.focus({ preventScroll: true }); selection.collapse(node, found.offset ?? found.startOffset); this.tell(); return; }
    }
    const target = element || this.root || doc.querySelector('th');
    selection.selectAllChildren(target);
    if (!all) selection.collapseToEnd();
    this.tell();
  }

  /* -> the items to put in the draft, as edit.js takes them; plain text for the title. */
  read() {
    const { block, doc, kind, source } = this;
    if (kind === 'plain') return this.root.innerText.replace(/\u200b/g, '').replace(/\n$/, '');
    if (kind === 'code') return [{ type: 'code', source: writeCode({ info: readCode(source).info, text: this.root.innerText.replace(/\n$/, '') }) }];
    if (kind === 'table') {
      const rows = [...block.rows].map((row) => [...row.cells].map((cell) => writeCell(trimEnd(readInline(cell.childNodes)))));
      return [{ type: 'table', source: writeTable({ rule: this.columns || readTable(source).rule, rows }) }];
    }
    return readBlocks(doc.querySelector('main')).map((made) => (made.type === 'heading' ? { type: 'heading', level: made.level, heading: writeHeading(tidyTokens(made.inline).map(({ bold, ...token }) => token)) } : { type: made.type, source: writeBlock(made) }));
  }
  changed() { return JSON.stringify(this.read()) !== this.before; }
}

