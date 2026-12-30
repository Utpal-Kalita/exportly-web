/* The document editor: every section and block of a draft as a field, beside the live pages.
 * It never changes a draft in place; each change hands a new list of sections to `onChange`. */
import { includeSection, moveSection, newBlock, newSection, quote, readCode, readTable, removeSection, unquote, writeCode, writeTable } from './document/draft.js';

const make = (tag, properties = {}, ...children) => {
  const element = Object.assign(document.createElement(tag), properties);
  element.append(...children);
  return element;
};
const ICONS = { up: 'M8 13V3.5M3.8 7.5 8 3.3l4.2 4.2', down: 'M8 3v9.5M3.8 8.5 8 12.7l4.2-4.2', remove: 'M4 4l8 8M12 4l-8 8' };
const icon = (name, label, onclick) => {
  const button = make('button', { type: 'button', className: 'icon', title: label, onclick });
  button.setAttribute('aria-label', label);
  button.innerHTML = `<svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path d="${ICONS[name]}" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
  return button;
};
const textButton = (textContent, onclick) => make('button', { type: 'button', className: 'plain', textContent, onclick });
const LABELS = { typed: 'Question', paragraph: 'Paragraph', list: 'List', quote: 'Quote', math: 'Equation (LaTeX)', image: 'Picture', rule: 'Line', code: 'Code', table: 'Table' };
const fits = CSS.supports('field-sizing', 'content');

export class Editor {
  constructor(element, onChange) {
    this.element = element;
    this.onChange = onChange;
    this.sections = [];
  }

  show(sections) {
    this.sections = sections;
    const position = this.element.scrollTop;
    this.element.replaceChildren(...sections.map((section, i) => this.section(section, i)),
      ...(sections.length ? [] : [make('p', { className: 'empty', textContent: 'This document is empty.' }), textButton('Add section', () => this.addSection(null))]));
    this.element.scrollTop = position;
  }

  /* Redraws after a change of structure; `focus` is a selector for where the keyboard goes next. */
  restructure(sections, focus) {
    if (sections === this.sections) return;
    this.show(sections);
    this.onChange(sections, null);
    const target = focus && this.element.querySelector(focus);
    if (target) { target.focus({ preventScroll: true }); target.scrollIntoView({ block: 'nearest' }); }
    else this.element.focus({ preventScroll: true });
  }

  /* Typing: the fields already show it. `key` groups one field's keystrokes into one undo step. */
  edit(sectionId, change, key) {
    this.sections = this.sections.map((section) => (section.id === sectionId ? change(section) : section));
    this.onChange(this.sections, key);
  }

  editBlock(sectionId, blockId, source) {
    this.edit(sectionId, (section) => ({ ...section, blocks: section.blocks.map((block) => (block.id === blockId ? { ...block, source } : block)) }), blockId);
  }

  changeBlocks(sectionId, change, focus) {
    this.restructure(this.sections.map((section) => (section.id === sectionId ? { ...section, blocks: change(section.blocks) } : section)), focus);
  }

  addSection(after) {
    const from = after ? this.sections.find(({ id }) => id === after) : null;
    const added = newSection({ level: Math.max(1, from ? from.level : 1), blocks: [newBlock()] });
    const at = after ? this.sections.indexOf(from) + 1 : 0;
    this.restructure([...this.sections.slice(0, at), added, ...this.sections.slice(at)], `[data-id="${added.id}"] .heading`);
  }

  section(section, index) {
    const name = section.heading || (section.role === 'user' ? 'Your question' : 'Text without a heading');
    const at = `[data-id="${section.id}"]`;
    const keep = make('input', { type: 'checkbox', checked: section.included, title: 'Include in the document', onchange: () => this.restructure(includeSection(this.sections, section.id, keep.checked), `${at} [type=checkbox]`) });
    keep.setAttribute('aria-label', `Include “${name}” in the document`);
    const heading = section.level
      ? make('input', { type: 'text', className: 'heading', value: section.heading, placeholder: 'Heading', oninput: () => this.edit(section.id, (old) => ({ ...old, heading: heading.value }), section.id) })
      : make('p', { className: 'heading', textContent: name });
    if (section.level) heading.setAttribute('aria-label', 'Heading');
    const move = (step, side) => () => this.restructure(moveSection(this.sections, section.id, step), `${at} .${side}`);
    const tools = make('div', { className: 'tools' }, icon('up', 'Move up', move(-1, 'up')), icon('down', 'Move down', move(1, 'down')),
      icon('remove', 'Delete section', () => this.restructure(removeSection(this.sections, section.id), null)));
    tools.children[0].classList.add('up');
    tools.children[1].classList.add('down');
    tools.children[0].disabled = index === 0;
    const out = make('section', { className: 'part' }, make('div', { className: 'part-head' }, keep, heading, tools),
      ...section.blocks.map((block) => this.block(section, block)),
      make('div', { className: 'part-add' }, textButton('Add text', () => {
        const added = newBlock();
        this.changeBlocks(section.id, (blocks) => [...blocks, added], `[data-block="${added.id}"] textarea`);
      }), textButton('Add section', () => this.addSection(section.id))));
    out.dataset.id = section.id;
    out.dataset.level = Math.min(section.level, 4);
    out.toggleAttribute('data-left-out', !section.included);
    return out;
  }

  block(section, block) {
    const label = LABELS[block.type] || 'Text';
    const content = block.type === 'table' ? this.table(section, block) : block.type === 'code' ? this.code(section, block)
      : block.type === 'quote' ? this.area(unquote(block.source), label, (value) => this.editBlock(section.id, block.id, quote(value)))
      : this.area(block.source, label, (value) => this.editBlock(section.id, block.id, value));
    const out = make('div', { className: 'block' }, content,
      icon('remove', `Delete ${label.toLowerCase().replace(' (latex)', '')}`, () => this.changeBlocks(section.id, (blocks) => blocks.filter(({ id }) => id !== block.id), `[data-id="${section.id}"] .part-add button`)));
    out.dataset.block = block.id;
    out.dataset.type = block.type;
    return out;
  }

  area(value, label, onEdit) {
    const area = make('textarea', { value, rows: 1, spellcheck: label !== 'Code' && !label.startsWith('Equation') });
    area.setAttribute('aria-label', label);
    if (label === 'Paragraph') area.placeholder = 'Write something';
    const grow = () => { if (!fits && area.isConnected) { area.style.height = 'auto'; area.style.height = `${area.scrollHeight}px`; } };
    if (!fits) requestAnimationFrame(grow);
    area.oninput = () => { grow(); onEdit(area.value); };
    return area;
  }

  code(section, block) {
    const { info, text } = readCode(block.source);
    return this.area(text, 'Code', (value) => this.editBlock(section.id, block.id, writeCode({ info, text: value })));
  }

  table(section, block) {
    const table = readTable(block.source);
    let focused = [0, 0];
    const save = () => this.editBlock(section.id, block.id, writeTable(table));
    const redraw = (change) => () => {
      change();
      this.changeBlocks(section.id, (blocks) => blocks.map((old) => (old.id === block.id ? { ...old, source: writeTable(table) } : old)), `[data-block="${block.id}"] input`);
    };
    const [head] = table.rows;
    const grid = make('table', {}, make('tbody', {}, ...table.rows.map((row, r) => make('tr', {}, ...row.map((value, c) => {
      const input = make('input', { type: 'text', value, onfocus: () => { focused = [r, c]; }, oninput: () => { row[c] = input.value; save(); } });
      input.setAttribute('aria-label', r ? `Row ${r}, column ${c + 1}` : `Column heading ${c + 1}`);
      return make(r ? 'td' : 'th', {}, input);
    })))));
    const buttons = make('div', { className: 'table-tools' },
      textButton('Add row', redraw(() => table.rows.splice(focused[0] + 1, 0, head.map(() => '')))),
      textButton('Add column', redraw(() => { table.rows.forEach((row) => row.splice(focused[1] + 1, 0, '')); table.rule.splice(focused[1] + 1, 0, '---'); })),
      textButton('Delete row', redraw(() => { if (focused[0]) table.rows.splice(focused[0], 1); })),
      textButton('Delete column', redraw(() => { if (head.length > 1) { table.rows.forEach((row) => row.splice(focused[1], 1)); table.rule.splice(focused[1], 1); } })));
    // the tools act on the cell last used, so using them must not lose it
    buttons.onmousedown = (event) => event.preventDefault();
    return make('div', { className: 'grid' }, make('div', { className: 'grid-scroll' }, grid), buttons);
  }
}
