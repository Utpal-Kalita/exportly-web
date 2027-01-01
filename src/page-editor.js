/* Editing on the pages themselves. Every part of the draft has an area on its page: a click on text
 * types in it, a click on a picture gives it handles. Content stays in the order of the document,
 * so that pages, Word and Markdown can all follow it. Loaded when somebody starts to edit. */
import { quote, unquote } from './document/draft.js';
import { TEXT_KINDS, find, insert, isolate, kindOf, moveTo, remove, replace, setKind, step } from './document/edit.js';
import { safeHref, writeLook } from './document/inline.js';
import { isTypable, pictureSource, writeHeading } from './document/write.js';
import { Typing } from './page-typing.js';

const make = (tag, properties = {}, ...children) => {
  const element = Object.assign(document.createElement(tag), properties);
  element.append(...children);
  return element;
};
const ICONS = {
  up: 'M8 13V3.5M3.8 7.5 8 3.3l4.2 4.2', down: 'M8 3v9.5M3.8 8.5 8 12.7l4.2-4.2', copy: 'M6 6h7v7H6zM10 6V3H3v7h3', remove: 'M3 4.5h10M6.5 4.5V3h3v1.5M4.5 4.5 5 13h6l.5-8.5',
  link: 'M6.8 9.2a2.6 2.6 0 0 0 3.7 0l2-2a2.6 2.6 0 0 0-3.7-3.7l-.8.8M9.2 6.8a2.6 2.6 0 0 0-3.7 0l-2 2a2.6 2.6 0 0 0 3.7 3.7l.8-.8',
  left: 'M3 3.5h10M3 12.5h10M3 6.5h5v3H3z', centre: 'M3 3.5h10M3 12.5h10M5.5 6.5h5v3h-5z', right: 'M3 3.5h10M3 12.5h10M8 6.5h5v3H8z', grip: 'M6 4v.01M10 4v.01M6 8v.01M10 8v.01M6 12v.01M10 12v.01'
};
const icon = (name) => `<svg viewBox="0 0 16 16" width="18" height="18" aria-hidden="true"><path d="${ICONS[name]}" fill="none" stroke="currentColor" stroke-width="${name === 'grip' ? 2 : 1.5}" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
const NAMES = { heading: 'Heading', paragraph: 'Text', list: 'List', quote: 'Quote', math: 'Equation', image: 'Picture', rule: 'Line', code: 'Code', table: 'Table' };
const NEW = {
  text: [{ type: 'paragraph', source: 'New text' }], heading: [{ type: 'heading', level: 2, heading: 'New heading' }], list: [{ type: 'list', source: '- New item' }],
  table: [{ type: 'table', source: '| Column 1 | Column 2 | Column 3 |\n| --- | --- | --- |\n|  |  |  |\n|  |  |  |' }], quote: [{ type: 'quote', source: '> New quote' }],
  code: [{ type: 'code', source: '```\nNew code\n```' }], equation: [{ type: 'math', source: '$$\nE = mc^2\n$$' }], line: [{ type: 'rule', source: '---' }]
};
export const ADD = { text: 'Text', heading: 'Heading', list: 'List', picture: 'Picture', table: 'Table', quote: 'Quote', code: 'Code', equation: 'Equation', line: 'Line' };
const SMALL = 0.7; // pages shown smaller than this are read, not typed on

/* draft: { sections(), apply(sections, { join }), discard(), title(), setTitle(text), ready(), engine(), addPicture(file) -> src, say(text) } */
export class PageEditor {
  constructor({ viewer, tools, draft }) {
    Object.assign(this, { viewer, tools, draft, selected: null, typing: null, wanted: null });
    this.file = make('input', { type: 'file', accept: 'image/*', hidden: true });
    this.panel = make('div', { className: 'typing-panel', hidden: true });
    this.panel.setAttribute('role', 'dialog');
    this.panel.setAttribute('aria-label', 'Edit text');
    document.body.append(this.panel);
    tools.after(this.file);
    const { element } = viewer;
    element.addEventListener('pointerdown', (event) => { if (this.on && this.typing && !event.target.closest('.typing,.grip,.handle')) this.close(); }, true);
    element.addEventListener('click', (event) => {
      if (!this.on || event.target.closest('.grip,.handle')) return;
      const area = event.target.closest('.area');
      if (!area) { this.select(null); return; }
      const again = this.isSelected(area);
      this.select(area);
      if (!this.small() || again) this.open({ point: event.detail ? { x: event.clientX, y: event.clientY } : null });
    });
    element.addEventListener('keydown', (event) => this.key(event));
    element.addEventListener('dragover', (event) => { if (this.on && event.dataTransfer.types.includes('Files')) event.preventDefault(); });
    element.addEventListener('drop', (event) => {
      const file = this.on && [...event.dataTransfer.files].find(({ type }) => type.startsWith('image/'));
      if (!file) return;
      const near = this.nearest(event.clientY);
      this.addPicture(file, near && near.area.dataset.id);
    });
    document.addEventListener('paste', (event) => {
      const file = this.on && !this.typing && !event.target.closest('input,textarea') && [...event.clipboardData.files].find(({ type }) => type.startsWith('image/'));
      if (file) { event.preventDefault(); this.addPicture(file, this.anchor()); }
    });
    new ResizeObserver(() => this.fit()).observe(element);
  }

  get element() { return this.viewer.element; }
  small() { const [sheet] = this.viewer.sheets; return Boolean(sheet) && sheet.clientWidth / (this.model.theme.page.width / 0.75) < SMALL; }

  start() { this.on = true; if (this.viewer.laid) this.place(this.viewer.model, this.viewer.laid); }
  stop() {
    this.close();
    this.on = false;
    this.select(null);
    this.hideForm();
    for (const layer of this.element.querySelectorAll('.layer')) layer.remove();
  }

  /* ---- areas ---- */

  /* The pages are new: put the areas on them, and go on where somebody was. */
  place(model, laid) {
    this.model = model;
    this.laid = laid;
    if (!this.on) return;
    this.blocks = new Map(model.turns.flatMap(({ role, blocks }) => blocks.filter(({ at }) => at).map((block) => [`${block.at.id}/${block.at.part}`, { role, block }])));
    this.blocks.set('title/0', { role: 'title', block: { type: 'title' } });
    const { width, height } = model.theme.page;
    this.viewer.sheets.forEach((sheet, index) => {
      const old = sheet.querySelector('.layer');
      if (old) old.remove();
      sheet.append(make('div', { className: 'layer' }, ...laid.areas[index].map((area) => {
        const found = this.blocks.get(`${area.id}/${area.part}`);
        const button = make('button', { type: 'button', className: 'area', tabIndex: -1 });
        Object.assign(button.dataset, { id: area.id, part: area.part, type: found ? found.block.type : '' });
        button.area = area;
        const room = 4; // points around the words
        button.style.cssText = `left:${((area.x - room) / width) * 100}%;top:${((area.top - room / 2) / height) * 100}%;width:${((area.width + room * 2) / width) * 100}%;height:${((area.bottom - area.top + room) / height) * 100}%`;
        const said = laid.doc.querySelector(`[data-block="${area.id}"][data-part="${area.part}"]`).cloneNode(true);
        said.querySelectorAll('.marker,td,th').forEach((part) => part.before(' '));
        said.querySelectorAll('.marker').forEach((part) => part.remove());
        const words = said.textContent.replace(/\s+/g, ' ').trim().slice(0, 60);
        button.setAttribute('aria-label', `${this.nameOf(found)}${words ? `: ${words}` : ''}`);
        return button;
      })));
    });
    const wanted = this.wanted;
    this.wanted = null;
    if (wanted) this.selected = { id: wanted.id, part: wanted.part || 0 };
    this.show(Boolean(wanted));
    if (wanted && wanted.open) this.open(wanted);
  }
  nameOf(found) { return !found ? 'Text' : found.role === 'title' ? 'Title' : found.role === 'user' ? 'Question' : NAMES[found.block.type] || 'Text'; }
  areas() { return [...this.element.querySelectorAll('.area')]; }
  isSelected(area) { return Boolean(this.selected) && area.dataset.id === this.selected.id && (Number(area.dataset.part) === this.selected.part || this.chosen()?.role === 'user'); }
  chosen() { return this.selected && this.blocks.get(`${this.selected.id}/${this.selected.part}`); }

  select(area) {
    this.selected = area ? { id: area.dataset.id, part: Number(area.dataset.part) } : null;
    this.show();
  }

  show(bring) {
    if (!this.on) { this.tools.replaceChildren(); return; }
    if (this.selected && !this.chosen()) this.selected = null;
    const areas = this.areas();
    let first = null;
    for (const area of areas) {
      const is = this.isSelected(area);
      area.toggleAttribute('data-selected', is);
      area.replaceChildren();
      area.parentElement.querySelectorAll('.grip,.handle').forEach((part) => part.remove());
      area.tabIndex = -1;
      if (is) first ||= area;
    }
    if (first || areas[0]) (first || areas[0]).tabIndex = 0;
    if (first) {
      if (this.chosen().role !== 'title') first.before(this.grip(first));
      if (this.chosen().block.type === 'image' && !this.missing()) first.after(this.handle(first));
      if (bring) { const [box, view] = [first.getBoundingClientRect(), this.element.getBoundingClientRect()]; if (box.top < view.top || box.bottom > view.bottom) first.scrollIntoView({ block: box.height > view.height ? 'start' : 'nearest' }); }
      if (document.activeElement === document.body) first.focus({ preventScroll: true });
    }
    this.showTools();
  }
  missing() { const found = this.chosen(); const image = this.model.images.get(found.block.src); return !image || Boolean(image.error); }

  /* ---- the tools for what is selected ---- */

  showTools(state = {}) {
    const { tools } = this;
    const found = this.chosen();
    const button = (label, content, onclick, { text, pressed, disabled } = {}) => {
      const out = make('button', { type: 'button', className: 'tool', title: label, onclick, disabled: Boolean(disabled) });
      if (text) out.textContent = content; else { out.innerHTML = content; out.setAttribute('aria-label', label); }
      if (pressed !== undefined) out.setAttribute('aria-pressed', String(pressed));
      out.onpointerdown = (event) => event.preventDefault(); // what is selected in the text stays selected
      return out;
    };
    tools.hidden = !found;
    if (!found) { tools.replaceChildren(); return; }
    const { role, block } = found;
    const { typing } = this;
    const out = [];
    const group = (...parts) => out.push(make('span', { className: 'group' }, ...parts));
    if (role !== 'title' && role !== 'user' && block.type !== 'image') {
      const kind = kindOf(this.entry());
      if (kind) {
        const pick = make('select', { onchange: () => this.change((sections, id) => setKind(sections, id, pick.value), { open: Boolean(typing) }) },
          ...Object.entries(TEXT_KINDS).map(([value, textContent]) => make('option', { value, textContent, selected: value === kind })));
        pick.setAttribute('aria-label', 'Kind of text');
        group(pick);
      }
    }
    if (typing && typing.can()) group(
      button('Bold', '<b>B</b>', () => typing.style('bold'), { pressed: Boolean(state.bold), disabled: state.noBold }), button('Italic', '<i>I</i>', () => typing.style('italic'), { pressed: Boolean(state.italic) }),
      button('Link', icon('link'), () => this.askLink(), { pressed: Boolean(state.link) }));
    if (typing && typing.kind === 'table') group(...[['add-row', '+ Row', 'Add a row'], ['add-column', '+ Column', 'Add a column'], ['delete-row', '− Row', 'Delete this row'], ['delete-column', '− Column', 'Delete this column']].map(([action, text, label]) => { const made = button(label, text, () => { typing.table(action); this.fit(); }, { text: true }); made.setAttribute('aria-label', label); return made; }));
    if (!typing && block.type !== 'image' && block.type !== 'rule') group(button('Edit', 'Edit', () => this.open({}), { text: true }));
    if (block.type === 'image') {
      const sizes = [['', 'Automatic size'], ...[25, 40, 50, 65, 75, 100].map((width) => [String(width), `${width}% wide`])];
      if (block.width && !sizes.some(([value]) => value === String(block.width))) sizes.push([String(block.width), `${block.width}% wide`]);
      if (!this.missing()) {
        const size = make('select', { onchange: () => this.look({ width: Number(size.value) || undefined }) }, ...sizes.map(([value, textContent]) => make('option', { value, textContent, selected: value === String(block.width || '') })));
        size.setAttribute('aria-label', 'Picture size');
        group(size);
        group(...[['left', 'Left'], ['centre', 'Centre'], ['right', 'Right']].map(([side, label]) => button(label, icon(side), () => this.look({ align: side === 'centre' ? undefined : side }), { pressed: (block.align || 'centre') === side })));
      }
      if (!block.src.startsWith('chart:')) group(button(this.missing() ? 'Choose a picture' : 'Replace', this.missing() ? 'Choose a picture' : 'Replace', () => this.pickPicture((src) => this.look({ src })), { text: true }), button('Caption', 'Caption', () => this.askCaption(), { text: true }));
    }
    if (role !== 'title' && role !== 'part') group(
      button('Move up', icon('up'), () => this.change((sections, id) => step(sections, id, -1))), button('Move down', icon('down'), () => this.change((sections, id) => step(sections, id, 1))),
      ...(role === 'user' || block.type === 'heading' ? [] : [button('Duplicate', icon('copy'), () => this.duplicate())]), button('Delete', icon('remove'), () => this.delete()));
    tools.replaceChildren(...out);
  }

  entry() { return find(this.draft.sections(), this.selected.id); }

  /* Changes the draft. `make(sections, id)` gives the new sections; a part of a mixed paragraph becomes a block first. */
  change(alter, { open = false, join = false } = {}) {
    this.close();
    if (!this.selected) return;
    const before = this.draft.sections();
    const own = this.chosen()?.block.at?.parts > 1 ? isolate(before, this.selected.id, this.selected.part) : { sections: before, id: this.selected.id };
    const after = alter(own.sections, own.id);
    if (after === own.sections) { this.show(); return; }
    this.wanted = { id: own.id, open };
    this.draft.apply(after, { join });
  }
  delete() {
    const areas = this.areas();
    const next = areas[areas.findLastIndex((area) => this.isSelected(area)) + 1] || areas[areas.findIndex((area) => this.isSelected(area)) - 1];
    this.change((sections, id) => remove(sections, id));
    if (next && this.wanted) this.wanted = { id: next.dataset.id, part: next.dataset.id === this.selected.id ? 0 : Number(next.dataset.part) };
  }
  duplicate() {
    let id = null;
    this.change((sections, from) => { const { block } = find(sections, from); const made = insert(sections, from, [{ type: block.type, source: block.source }]); id = made.id; return made.sections; });
    if (this.wanted && id) this.wanted = { id };
  }
  look(change) {
    const { block } = this.chosen();
    const next = { ...block, ...change };
    this.change((sections, id) => {
      const { block: { source } } = find(sections, id);
      if (block.src.startsWith('chart:')) return replace(sections, id, [{ type: 'code', source: source.replace(/^(\s*(?:`{3,}|~{3,})\s*chart).*/, `$1${writeLook(next) ? ` ${writeLook(next)}` : ''}`) }]);
      return replace(sections, id, [{ type: 'image', source: pictureSource(next) }]);
    });
  }

  /* ---- adding ---- */

  /* What new things come after: the selected part, or the last one that can be seen. */
  anchor() {
    if (this.selected && this.selected.id !== 'title') return this.selected.id;
    const view = this.element.getBoundingClientRect();
    if (this.selected) return null;
    const seen = this.areas().filter((area) => { const box = area.getBoundingClientRect(); return area.dataset.id !== 'title' && box.bottom > view.top && box.bottom < view.bottom; });
    return seen.length ? seen[seen.length - 1].dataset.id : null;
  }
  add(what) {
    this.close();
    if (what === 'picture') { const after = this.anchor(); this.pickPicture((src) => this.put([{ type: 'image', source: pictureSource({ src }) }], after)); return; }
    this.put(NEW[what], this.anchor(), what !== 'line');
  }
  put(items, after, open = false) {
    const sections = this.draft.sections();
    if (!after && this.selected && sections.length) { // behind the title: the very start
      const made = insert(sections, null, items);
      const [first] = sections;
      this.wanted = { id: made.id, open, fresh: open };
      this.draft.apply(moveTo(made.sections, made.id, first.level ? first.id : first.blocks[0].id, false));
      return;
    }
    const made = insert(sections, after, items);
    this.wanted = { id: made.id, open, fresh: open };
    this.draft.apply(made.sections);
  }
  pickPicture(use) {
    this.close();
    this.file.value = '';
    this.file.onchange = async () => { const [file] = this.file.files; if (file) this.withPicture(file, use); };
    this.file.click();
  }
  async withPicture(file, use) {
    try { use(await this.draft.addPicture(file)); this.draft.warn(''); } catch (err) { this.draft.warn(err.message); }
  }
  addPicture(file, after) { return this.withPicture(file, (src) => this.put([{ type: 'image', source: pictureSource({ src }) }], after)); }

  /* ---- typing ---- */

  async open({ point = null, fresh = false } = {}) {
    if (this.wanted) return; // the pages are being set again
    this.close();
    const found = this.chosen();
    if (!found) return;
    const { role, block } = found;
    const { id, part } = this.selected;
    const entry = id === 'title' ? null : this.entry();
    if (block.type === 'image' || block.type === 'rule' || (id !== 'title' && !entry)) return;
    if (block.type === 'math') { this.askEquation(fresh); return; }
    if ((block.type === 'list' || block.type === 'quote') && role !== 'user' && !isTypable(block)) { this.askMarkdown(entry.block); return; }
    const plain = id === 'title' || role === 'user' || role === 'part';
    const kind = plain ? 'plain' : block.type === 'table' || block.type === 'code' ? block.type : 'rich';
    const source = id === 'title' ? this.draft.title() : role === 'part' ? entry.section.heading : entry.block ? entry.block.source : '';
    const { renderHtml } = await this.draft.engine();
    const area = this.areas().find((other) => this.isSelected(other));
    const original = area && this.laid.doc.querySelector(`[data-block="${id}"][data-part="${part}"]`);
    if (!original || this.wanted || this.typing || !this.on) return;
    const { at, ...bare } = block;
    const { textAlign, textIndent } = this.laid.doc.defaultView.getComputedStyle(original);
    const html = renderHtml(this.model, { only: { role, block: { ...(id === 'title' ? { type: 'heading', level: 1, inline: [] } : bare), at: { id, part, parts: 1 } }, title: id === 'title', style: `text-align:${textAlign};text-indent:${textIndent}` } });
    const typing = this.typing = new Typing({
      kind, html, source, width: area.area.width / 0.75 + 12, label: `Edit ${this.nameOf(found).toLowerCase()}`,
      onDone: () => { this.close(); const now = this.areas().find((other) => this.isSelected(other)); if (now) now.focus({ preventScroll: true }); },
      onState: (state) => { if (this.typing === typing) { this.showState(state); this.draft.typing(); } }
    });
    Object.assign(typing, { fresh, id, part, role, area, level: entry && !entry.block ? entry.section.level : 0, single: id === 'title' || role === 'part', onLink: () => this.askLink() });
    if (this.small()) this.openPanel(typing);
    else {
      area.parentElement.append(typing.frame);
      area.parentElement.toggleAttribute('data-typing', true);
    }
    this.fit();
    this.showTools();
    await typing.ready;
    if (this.typing !== typing) return;
    this.fit();
    typing.frame.toggleAttribute('data-ready', true);
    const box = typing.frame.getBoundingClientRect();
    const zoom = box.width / typing.width;
    typing.caret(null, fresh, point && !this.small() ? { x: (point.x - box.left) / zoom, y: (point.y - box.top) / zoom } : null);
  }
  /* The buttons for bold and the like follow the caret; only they change, so nothing jumps. */
  showState(state) {
    for (const [label, key] of [['Bold', 'bold'], ['Italic', 'italic'], ['Link', 'link']]) {
      const button = this.tools.querySelector(`[aria-label="${label}"]`);
      if (!button) continue;
      button.setAttribute('aria-pressed', String(Boolean(state[key])));
      if (key === 'bold') button.disabled = Boolean(state.noBold);
    }
  }
  /* On a phone the page is too small to type on: the text comes up large, at the top, clear of the keyboard. */
  openPanel(typing) {
    this.home = make('span', { hidden: true });
    this.tools.before(this.home);
    this.panel.replaceChildren(make('div', { className: 'typing-head' }, this.tools, make('button', { type: 'button', className: 'primary', textContent: 'Done', onclick: () => typing.onDone() })), make('div', { className: 'typing-body' }, typing.frame));
    this.panel.hidden = false;
  }
  fit() {
    const { typing } = this;
    if (!typing) return;
    if (!this.panel.hidden) {
      const zoom = 1.2;
      const table = typing.kind === 'table' && typing.doc && typing.doc.querySelector('table');
      const columns = table && table.rows.length ? table.rows[0].cells.length : 1;
      typing.width = Math.max((this.panel.clientWidth - 32) / zoom, columns > 2 ? columns * 96 : 0); // a wide table scrolls sideways
      Object.assign(typing.frame.style, { width: `${typing.width}px`, zoom });
      if (typing.doc) typing.measure();
      return;
    }
    const sheet = typing.area.closest('.sheet');
    if (!sheet) return;
    const scale = sheet.clientWidth / (this.model.theme.page.width / 0.75);
    Object.assign(typing.frame.style, { transform: `scale(${scale})`, left: `${(typing.area.area.x / 0.75 - 6) * scale}px`, top: `${(typing.area.area.top / 0.75 - 6) * scale}px` });
  }

  /* What the draft would be if typing ended now: { title } or { sections }, or null if nothing changed. */
  pending(typing = this.typing) {
    if (!typing || !typing.before || !typing.changed()) return null;
    const items = typing.read();
    const { id, part, role } = typing;
    if (id === 'title') return { id, title: items };
    const sections = this.draft.sections();
    const own = this.blocks.get(`${id}/${part}`)?.block.at?.parts > 1 ? isolate(sections, id, part) : { sections, id };
    const next = role === 'part' ? sections.map((section) => (section.id === id ? { ...section, heading: writeHeading([{ text: items }]) || section.heading } : section))
      : role === 'user' ? (items.trim() ? replace(sections, id, [{ type: 'typed', source: items }]) : remove(sections, id)) : replace(own.sections, own.id, items);
    return { id: own.id, sections: next };
  }

  /* Ends typing. What changed goes to the draft; the frame stays until the new pages are there. */
  close() {
    const { typing } = this;
    if (!typing) return;
    this.typing = null;
    this.hideForm();
    if (!this.panel.hidden) { this.panel.hidden = true; this.home.replaceWith(this.tools); }
    const done = () => { typing.frame.remove(); for (const layer of this.element.querySelectorAll('[data-typing]')) layer.removeAttribute('data-typing'); this.showTools(); };
    if (!typing.before) { done(); return; } // not even open yet
    const words = ['rich', 'code'].includes(typing.kind);
    const made = this.pending(typing);
    if (!made) {
      done();
      if (typing.fresh && words) { this.selected = null; this.draft.discard(); }
      return;
    }
    this.wanted = { id: made.id };
    if (made.sections) this.draft.apply(made.sections, { join: typing.fresh });
    else this.draft.setTitle(made.title);
    this.showTools();
  }

  /* ---- small forms: a link, a caption, an equation ---- */

  ask({ label, value, rows = 1, action = 'Save', hint = '', use }) {
    this.hideForm();
    const field = make(rows > 1 ? 'textarea' : 'input', { value, ...(rows > 1 ? { rows } : { type: 'text' }) });
    const note = make('p', { textContent: hint, hidden: !hint });
    note.setAttribute('role', 'status');
    const leave = () => { this.hideForm(); if (this.typing) this.typing.focus(); };
    const form = this.form = make('form', { className: 'ask' }, make('label', {}, make('span', { textContent: label }), field), note,
      make('div', { className: 'ask-actions' }, make('button', { type: 'button', className: 'plain', textContent: 'Cancel', onclick: () => { leave(); if (form.cancelled) form.cancelled(); } }), make('button', { type: 'submit', className: 'primary', textContent: action })));
    form.onsubmit = (event) => {
      event.preventDefault();
      const problem = use(field.value);
      if (problem) { note.textContent = problem; note.hidden = false; field.focus(); } else if (this.form === form) this.hideForm();
    };
    form.onkeydown = (event) => { if (event.key === 'Escape') { event.stopPropagation(); form.querySelector('.plain').click(); } };
    (this.panel.hidden ? this.tools.closest('.bar') : this.panel).append(form);
    field.focus();
    field.select();
    return form;
  }
  hideForm() { if (this.form) this.form.remove(); this.form = null; }
  askLink() {
    const { typing } = this;
    if (!typing) return;
    const old = typing.linkAt();
    this.ask({ label: 'Web address', value: old, action: 'Set link', hint: old ? 'Empty the field to take the link away.' : '', use: (text) => {
      const wanted = text.trim();
      const href = wanted && safeHref(/^[a-z]+:/i.test(wanted) ? wanted : /^[^\s/@]+@[^\s/@]+$/.test(wanted) ? `mailto:${wanted}` : `https://${wanted}`);
      if (wanted && (!href || /\s/.test(wanted))) return 'That is not a web address.';
      this.hideForm();
      typing.link(href);
      return null;
    } });
  }
  askCaption() { this.ask({ label: 'Caption', value: this.chosen().block.alt, use: (text) => this.look({ alt: text.trim() }) }); }
  askEquation(fresh) {
    const form = this.ask({ label: 'Equation in LaTeX', value: this.chosen().block.tex, rows: 3, use: (text) => {
      const tex = text.replace(/\$\$/g, '').trim();
      if (tex) this.change((sections, id) => replace(sections, id, [{ type: 'math', source: `$$\n${tex}\n$$` }]), { join: fresh }); else this.delete();
    } });
    if (fresh) form.cancelled = () => { this.selected = null; this.draft.discard(); };
  }
  askMarkdown(block) {
    const quoted = block.type === 'quote';
    this.ask({ label: `${quoted ? 'Quote' : 'List'}, in Markdown`, value: quoted ? unquote(block.source) : block.source, rows: 8, use: (text) => {
      this.change((sections, id) => (text.trim() ? replace(sections, id, [{ type: block.type, source: quoted ? quote(text) : text }]) : remove(sections, id)));
    } });
  }

  /* ---- keyboard, dragging, resizing ---- */

  key(event) {
    const area = event.target.closest('.area');
    if (!this.on || !area) return;
    const areas = this.areas();
    const go = (by) => { const next = areas[areas.indexOf(area) + by]; if (next) { this.select(next); next.focus(); } };
    if (event.altKey && /^Arrow(Up|Down)$/.test(event.key)) { this.select(area); if (this.chosen().role !== 'title') this.change((sections, id) => step(sections, id, event.key === 'ArrowUp' ? -1 : 1)); }
    else if (event.key === 'ArrowDown') go(1);
    else if (event.key === 'ArrowUp') go(-1);
    else if (event.key === 'Enter') { this.select(area); this.open({}); }
    else if (event.key === 'Delete' || event.key === 'Backspace') { this.select(area); if (!['title', 'part'].includes(this.chosen().role)) this.delete(); }
    else if (event.key === 'Escape') this.select(null);
    else return;
    event.preventDefault();
  }

  nearest(y) {
    let best = null;
    for (const area of this.areas()) {
      const box = area.getBoundingClientRect();
      const far = y < box.top ? box.top - y : y > box.bottom ? y - box.bottom : 0;
      if (!best || far < best.far) best = { area, far, behind: y > (box.top + box.bottom) / 2 };
    }
    return best;
  }
  /* Follows a pointer from a press to its release. */
  follow(event, moved, ended) {
    event.preventDefault();
    event.stopPropagation();
    const { target } = event;
    target.setPointerCapture(event.pointerId);
    let last = event;
    const view = this.element.getBoundingClientRect();
    const roll = setInterval(() => { // near an edge the pages scroll along
      const by = last.clientY < view.top + 50 ? -14 : last.clientY > view.bottom - 50 ? 14 : 0;
      if (by) { this.element.scrollTop += by; moved(last); }
    }, 16);
    const move = (now) => { last = now; moved(now); };
    const end = (now) => {
      clearInterval(roll);
      target.removeEventListener('pointermove', move);
      for (const name of ['pointerup', 'pointercancel']) target.removeEventListener(name, end);
      ended(now.type === 'pointerup' ? now : null);
    };
    target.addEventListener('pointermove', move);
    for (const name of ['pointerup', 'pointercancel']) target.addEventListener(name, end);
  }
  grip(area) {
    const out = make('span', { className: 'grip', title: 'Drag to move' });
    out.innerHTML = icon('grip');
    out.setAttribute('aria-hidden', 'true'); // the keyboard has Move up and Move down
    out.style.cssText = `left:${area.style.left};top:${area.style.top}`;
    out.onpointerdown = (event) => {
      this.close();
      if (this.wanted) { event.preventDefault(); return; } // the text changed: the pages come first
      const line = make('div', { className: 'drop-line' });
      let target = null;
      this.follow(event, (now) => {
        target = this.nearest(now.clientY);
        if (!target) return;
        if (target.area.dataset.id === 'title') target.behind = true;
        Object.assign(line.style, { left: target.area.style.left, width: target.area.style.width, top: target.behind ? `${target.area.offsetTop + target.area.offsetHeight}px` : `${target.area.offsetTop}px` });
        target.area.parentElement.append(line);
      }, (now) => {
        line.remove();
        if (!now || !target) return;
        const { id } = target.area.dataset;
        const first = this.areas().find((other) => other.dataset.id !== 'title');
        this.change((sections, own) => (id === own ? sections : id === 'title' ? moveTo(sections, own, first.dataset.id, false) : moveTo(sections, own, id, target.behind)));
      });
    };
    return out;
  }
  handle(area) {
    const out = make('span', { className: 'handle', title: 'Drag to change the size' });
    out.setAttribute('aria-hidden', 'true'); // the keyboard has the list of sizes
    const { page } = this.model.theme;
    const sheet = area.closest('.sheet');
    const pt = sheet.clientWidth / page.width;
    const image = this.laid.doc.querySelector(`[data-block="${area.dataset.id}"][data-part="${area.dataset.part}"] img`).getBoundingClientRect();
    const { align } = this.chosen().block;
    const wide = image.width * 0.75;
    const side = align === 'right' ? 'left' : 'right';
    const x = area.area.x + (align === 'left' ? wide : align === 'right' ? area.area.width - wide : (area.area.width + wide) / 2);
    const tall = image.height * 0.75;
    const frame = make('div', { className: 'sizing', hidden: true });
    out.dataset.side = side;
    out.style.cssText = `left:${(x / page.width) * 100}%;top:${((area.area.top + tall) / page.height) * 100}%`;
    out.onpointerdown = (event) => {
      let width = null;
      sheet.querySelector('.layer').append(frame);
      this.follow(event, (now) => {
        const by = ((now.clientX - event.clientX) / pt) * (side === 'left' ? -1 : 1) * (align ? 1 : 2);
        const share = Math.min(100, Math.max(10, Math.round(((wide + by) / area.area.width) * 100)));
        width = share;
        const w = (area.area.width * share) / 100;
        const left = area.area.x + (align === 'left' ? 0 : align === 'right' ? area.area.width - w : (area.area.width - w) / 2);
        Object.assign(frame.style, { left: `${left * pt}px`, top: `${area.area.top * pt}px`, width: `${w * pt}px`, height: `${((w * tall) / wide) * pt}px` });
        frame.dataset.size = `${share}%`;
        frame.hidden = false;
      }, (now) => { frame.remove(); if (now && width) this.look({ width }); });
    };
    return out;
  }
}
