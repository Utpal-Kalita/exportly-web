/* The page: import a conversation, choose type, style and format, edit if wanted, export, download. */
import { count } from './count.js';
import { draftMessages, editedConversation, originalDraft, skipIds } from './document/draft.js';
import { PURPOSES, arrange } from './document/purposes.js';
import { DEFAULTS, FONTS, LASTING, MARGINS, PAPER, PICTURES, SIZES, applySettings, pageOptions, readSettings } from './document/settings.js';
import { THEMES } from './document/themes.js';
import { Editor } from './editor.js';
import { FORMATS } from './formats/index.js';
import { loadImages, readPicture } from './load-images.js';
import { isPro } from './plan.js';
import { offerTools } from './agent.js';
import { addressIn, assistantOf, isBlank, linkProblem, parsePasted, readFile } from './import/index.js';
import { combine, findSame } from './merge.js';
import { SAMPLE } from './sample.js';
import { mountActions } from './actions.js';
import { dropWork, keepWork, keptWork } from './keep.js';
import { load, save } from './store.js';
import { TEMPLATES, templateDraft } from './templates.js';
import { Viewer } from './viewer.js';

const $ = (id) => document.getElementById(id);
const MAX_TEXT = 3_000_000;
const make = (tag, properties = {}, ...children) => {
  const element = Object.assign(document.createElement(tag), properties);
  element.append(...children);
  return element;
};

let engine;
function loadEngine() {
  engine ||= import('./engine.js');
  engine.catch(() => { engine = null; }); // so that the next attempt asks again
  return engine;
}

const preset = document.body.dataset; // what this page is about, if it is about one thing
const state = {
  theme: THEMES[preset.style] || THEMES.aesthetic,
  format: FORMATS.find(({ id }) => id === preset.format) || FORMATS[0],
  attribution: true, // only Pro can turn it off
  purpose: null, // a document type; null keeps the conversation as it was
  settings: { ...DEFAULTS, ...(preset.details === 'none' && { source: false, date: false }), ...readSettings(load('settings', {})) },
  title: null, // the visitor's own title, if they changed it
  drafts: new Map(), // document type -> { draft, first, from, past, future }, so that switching types keeps edits
  sources: [], // the imported conversations, in order
  conversation: null, // all of them as one: { title, source, messages, notices, images, exportedAt }
  importing: 0, // only the latest import may show its result
  file: null
};

/* ---- documents on screen ---- */

/* Lays a conversation out in the current style and shows it; a newer request replaces an older one. */
class Preview {
  constructor(getDocument, viewers, shown = () => {}) {
    this.getDocument = getDocument;
    this.shown = shown;
    this.viewers = viewers;
    this.turn = 0;
  }

  refresh() {
    const turn = ++this.turn;
    this.viewers.forEach(({ element }) => element.toggleAttribute('data-busy', true));
    this.ready = (async () => {
      const { buildModel, layOut, paintPage } = await loadEngine();
      const model = buildModel(await this.getDocument());
      const laid = await layOut(model);
      if (turn !== this.turn) { laid.dispose(); return this.ready; }
      const old = this.current;
      this.current = { model, laid };
      this.viewers.forEach((viewer) => { viewer.show(model, laid, paintPage); viewer.element.removeAttribute('data-busy'); });
      if (old) old.laid.dispose();
      this.shown(model, laid);
      return this.current;
    })();
    return this.ready;
  }
}

/* The home page shows a picture of the sample first; its real pages follow when somebody reads on in it. */
const stage = $('sample-viewer');
const sample = stage && new Preview(() => ({ ...SAMPLE, exportedAt: new Date(), theme: state.theme }), [new Viewer(stage)]);
const work = new Preview(() => workDocument(), [new Viewer($('work-viewer')), new Viewer($('dialog-viewer'))], (model, laid) => {
  if (!state.conversation) return;
  describe(model, laid);
  if (pageEditor) pageEditor.place(model, laid);
});
let pageEditor = null; // page-editor.js, once somebody edits

/* The draft for the current document type, made when it is first needed. A type is arranged from the
 * original with its edits (`from`), and arranged again when those change, unless it has edits of its own. */
const typeKey = () => (state.purpose ? state.purpose.id : 'original');
function current() {
  const key = typeKey();
  const { conversation, drafts, purpose } = state;
  const original = drafts.get('original');
  const from = purpose && original && original.draft !== original.first ? original.draft : null;
  const entry = drafts.get(key);
  if (!entry || (purpose && entry.draft === entry.first && (entry.from || null) !== from)) {
    const draft = purpose ? arrange(from ? editedConversation(conversation, from) : conversation, purpose) : originalDraft(conversation);
    drafts.set(key, { draft, first: draft, from, past: [], future: [] });
  }
  return drafts.get(key);
}
/* The document type with the latest edits that this document does not have, if there is one. */
function editsElsewhere() {
  const { from } = current();
  const others = [...state.drafts].filter(([key, { draft, first }]) => key !== typeKey() && draft !== first && !(key === 'original' && draft === from));
  const latest = others.sort(([, a], [, b]) => (b.at || 0) - (a.at || 0))[0];
  return latest ? PURPOSES[latest[0]] || ORIGINAL : null;
}
const title = () => state.title || current().draft.title;

/* Everything buildModel needs for the visitor's document. `cut` shortens it for a thumbnail. */
async function workDocument({ theme = state.theme, cut = Infinity } = {}) {
  const { conversation, settings, purpose } = state;
  if (!conversation) throw new Error('There is no conversation.');
  const { draft, first } = current();
  const untouched = !purpose && !editing() && draft === first && settings.images && state.sources.length < 2; // then the messages are used as they came
  let messages = untouched ? conversation.messages : draftMessages(draft, { images: settings.images, marks: editing() });
  if (messages.reduce((sum, message) => sum + message.text.length, 0) > cut) {
    let left = cut;
    messages = messages.map((message) => {
      const text = message.text.length > left ? message.text.slice(0, message.text.lastIndexOf('\n\n', left)) : message.text;
      left = Math.max(0, left - message.text.length);
      return { ...message, text };
    }).filter((message) => message.text.trim());
  }
  const details = {
    ...conversation, title: title(), messages, kind: draft.kind, theme: applySettings(theme, settings, purpose),
    options: pageOptions(settings, purpose), attribution: state.attribution || !isPro()
  };
  const { buildModel, imageSources } = await loadEngine();
  const added = draft === first ? [] : imageSources(buildModel(details)).filter((src) => !conversation.images.has(src)); // typed in the editor
  if (added.length) for (const [src, image] of await loadImages(added)) conversation.images.set(src, image);
  return details;
}

let sampleLive = false;
const startSample = () => {
  if (sampleLive) return;
  sampleLive = true;
  sample.refresh().catch((err) => { console.warn(err); sampleLive = false; stage.removeAttribute('data-busy'); });
};
if (stage) for (const event of ['scroll', 'keydown']) stage.addEventListener(event, startSample, { once: true });

function showSample() {
  if (!stage || $('about').hidden) return;
  $('style-name').textContent = state.theme.name;
  $('style-use').textContent = state.theme.use;
  if (sampleLive) sample.refresh();
  else Object.assign(stage.querySelector('img'), { srcset: '', src: `/assets/site/styles/${state.theme.id}.webp` });
}

/* ---- style and format ---- */

for (const event of ['focusin', 'pointerdown', 'dragover']) document.querySelector('.import').addEventListener(event, loadEngine, { once: true }); // ready by the time the text is in

for (const box of document.querySelectorAll('[data-styles]')) {
  box.append(...Object.values(THEMES).map((theme) => {
    const input = make('input', { type: 'radio', name: `style-${box.dataset.styles}`, value: theme.id, onchange: () => setTheme(theme) });
    const page = make('span', { className: 'page' }, make('img', { src: `/assets/site/styles/${theme.id}-320.webp`, srcset: `/assets/site/styles/${theme.id}-320.webp 320w, /assets/site/styles/${theme.id}.webp 720w`, sizes: '170px', alt: '', loading: 'lazy', width: 720, height: Math.round((720 * theme.page.height) / theme.page.width) }));
    return make('label', { className: 'style' }, input, page, make('span', { className: 'name', textContent: theme.name }));
  }));
}

function setTheme(theme) {
  const changed = theme !== state.theme;
  state.theme = theme;
  for (const input of document.querySelectorAll('.style input')) {
    input.checked = input.value === theme.id;
    if (input.checked) reveal(input.parentElement);
  }
  if (!changed) return;
  outdated();
  showSample();
  if (state.conversation) { work.refresh(); prepare(); }
}

/* ---- document type ---- */

const ORIGINAL = { id: 'original', ...(preset.import === 'text' ? { name: 'As written', use: 'Your Markdown, in its own order' } : { name: 'Original conversation', use: 'Everything as it was, question by question' }) };
const pictureOf = (id) => (id === 'original' ? '/assets/site/styles/aesthetic.webp' : `/assets/site/templates/${TEMPLATES.find((template) => template.purpose === id).id}.webp`);
$('types').append(...[ORIGINAL, ...Object.values(PURPOSES)].map(({ id, name, use }) => make('label', { className: 'type' },
  make('input', { type: 'radio', name: 'type', value: id, onchange: () => setPurpose(PURPOSES[id] || null) }),
  make('span', { className: 'page' }, make('img', { src: pictureOf(id).replace('.webp', '-320.webp'), alt: '', loading: 'lazy', width: 720, height: 1018 })),
  make('span', { className: 'text' }, make('strong', { textContent: name }), make('span', { textContent: use })))));

function setPurpose(purpose) {
  const changed = purpose !== state.purpose;
  state.purpose = purpose;
  const { id, name } = purpose || ORIGINAL;
  for (const input of document.querySelectorAll('[name=type]')) input.checked = input.value === id;
  $('type-name').textContent = name;
  showSettings();
  if (changed && state.conversation) changeDocument();
}
$('type-open').onclick = () => $('type-dialog').showModal();
$('type-close').onclick = () => $('type-dialog').close();

/* After anything that makes another document of the same conversation. */
function changeDocument() {
  outdated();
  $('title').value = $('edit-title').value = title();
  if (inList()) editor.show(current().draft.sections);
  work.refresh().then(prepare);
  if (!editing()) drawThumbnails();
}

/* What the page says about the document: its title, size, and what the document type did. */
function describe(model, laid) {
  const { draft } = current();
  for (const id of ['title', 'edit-title']) if (document.activeElement !== $(id)) $(id).value = title();
  $('work-title').textContent = title();
  if (model) {
    const words = model.messages.reduce((sum, message) => sum + message.text.split(/\s+/).filter(Boolean).length, 0);
    $('work-meta').textContent = `${count(state.conversation.messages.length, 'message')}, ${words.toLocaleString('en')} ${words === 1 ? 'word' : 'words'}, ${count(laid.pages.length, 'page')}`;
  }
  const notices = [...(model ? model.notices : state.conversation.notices), ...draft.notices];
  if (draft.missing.length) notices.push(`Not found in the conversation, so not in the document: ${draft.missing.map((name) => name.toLowerCase()).join(', ')}.`);
  $('notices').replaceChildren(...notices.map((notice) => make('li', { textContent: notice })));
  $('notices').hidden = !notices.length;
  const other = editsElsewhere();
  $('type-note').hidden = !other;
  if (other) {
    $('type-note').firstElementChild.textContent = `Your edits in “${other.name}” are not in this version.`;
    Object.assign($('type-note').lastElementChild, { textContent: 'Go back to them', onclick: () => { setPurpose(other === ORIGINAL ? null : other); $('type-open').focus(); } });
  }
  showHistory();
}

function showHistory() {
  const { draft, first, past, future } = current();
  $('undo').disabled = !past.length;
  $('redo').disabled = !future.length;
  $('revert').disabled = draft === first && !state.title;
}

/* ---- settings ---- */

const waiting = {}; // fields somebody is typing in
const SELECTS = {
  paper: [['style', 'Set by the style'], ...Object.entries(PAPER).map(([id, [name]]) => [id, name])],
  font: [['style', 'Set by the style'], ...FONTS.map(({ id, name }) => [id, name])],
  size: Object.entries(SIZES).map(([id, [name]]) => [id, name]),
  margins: Object.entries(MARGINS).map(([id, [name]]) => [id, name]),
  pictures: Object.entries(PICTURES).map(([id, [name]]) => [id, name])
};
for (const [key, choices] of Object.entries(SELECTS)) {
  $(`set-${key}`).append(...choices.map(([value, textContent]) => make('option', { value, textContent })));
  $(`set-${key}`).onchange = (event) => setSetting(key, event.target.value);
}
for (const input of document.querySelectorAll('[data-setting]')) input.onchange = () => setSetting(input.dataset.setting, input.checked);
$('set-landscape').onchange = (event) => setSetting('landscape', event.target.value === 'landscape');
for (const key of ['author', 'header']) {
  $(`set-${key}`).oninput = (event) => {
    const { value } = event.target;
    outdated();
    clearTimeout(waiting[key]);
    waiting[key] = setTimeout(() => setSetting(key, value), 350);
  };
}
$('settings-reset').onclick = () => { Object.values(waiting).forEach(clearTimeout); state.settings = { ...DEFAULTS }; save('settings', {}); showSettings(); if (state.conversation) changeDocument(); };

function setSetting(key, value) {
  state.settings = { ...state.settings, [key]: value };
  save('settings', Object.fromEntries(LASTING.filter((name) => state.settings[name] !== DEFAULTS[name]).map((name) => [name, state.settings[name]])));
  showSettings();
  if (state.conversation) changeDocument();
}

function showSettings() {
  const { settings } = state;
  const options = { ...settings, ...pageOptions(settings, state.purpose) };
  for (const key of Object.keys(SELECTS)) $(`set-${key}`).value = settings[key];
  for (const key of ['author', 'header']) if (document.activeElement !== $(`set-${key}`)) $(`set-${key}`).value = settings[key];
  $('set-header').disabled = !settings.running;
  $('set-landscape').value = settings.landscape ? 'landscape' : 'portrait';
  for (const input of document.querySelectorAll('[data-setting]')) input.checked = options[input.dataset.setting];
  document.querySelector('[data-setting=pageNumbers]').disabled = !settings.running;
  $('settings-reset').hidden = Object.keys(DEFAULTS).every((key) => settings[key] === DEFAULTS[key]);
}

/* ---- the visitor's own first page in every style ---- */

let drawing = 0;
async function drawThumbnails() {
  const id = ++drawing;
  for (const theme of Object.values(THEMES)) {
    await new Promise((resolve) => { setTimeout(resolve, 120); }); // the main preview goes first
    if (id !== drawing || !state.conversation) return;
    try {
      const { buildModel, layOut, paintPage } = await loadEngine();
      const model = buildModel(await workDocument({ theme, cut: 12000 }));
      const laid = await layOut(model);
      const canvas = document.createElement('canvas');
      await paintPage(canvas, model, laid, 0, 320);
      laid.dispose();
      if (id !== drawing) return;
      const image = document.querySelector(`[data-styles=work] input[value=${theme.id}] ~ .page img`);
      image.removeAttribute('srcset');
      image.src = canvas.toDataURL('image/webp', 0.9);
    } catch (err) { console.warn(err); } // the sample's picture stays
  }
}

/* ---- editing ---- */

const step = () => ({ draft: current().draft, title: state.title });
/* Before a change: what there was goes on the way back. One `key` within two seconds is one step. */
function remember(key) {
  const entry = current();
  const now = Date.now();
  if (!key || key !== entry.key || now - entry.at > 2000) entry.past = [...entry.past.slice(-99), step()];
  Object.assign(entry, { key, at: now, future: [] });
}
const refreshSoon = () => {
  outdated();
  showHistory();
  clearTimeout(typing);
  typing = setTimeout(() => { typing = null; work.refresh(); }, 350);
};
const editor = new Editor($('editor'), (sections, key) => {
  remember(key);
  current().draft = { ...current().draft, sections };
  refreshSoon();
});
const workspace = document.querySelector('.workspace');
const editing = () => workspace.hasAttribute('data-editing');
const inList = () => workspace.dataset.editing === 'list';

const say = (text) => { $('edit-hint').textContent = text; };
/* What went wrong, in a line of its own: the hint is not always in view. */
const warn = (text) => { $('edit-alert').firstElementChild.textContent = text; $('edit-alert').hidden = !text; };
$('edit-alert').lastElementChild.onclick = () => { warn(''); $('add-menu').firstElementChild.focus(); };
const pagesDraft = {
  sections: () => current().draft.sections,
  title,
  apply(sections, { join = false } = {}) { // join: part of the step before, as when new text gets its words
    if (!join) remember(null);
    current().draft = { ...current().draft, sections };
    changeDocument();
  },
  discard() { const past = [...current().past]; const last = past.pop(); if (last) restore(last, past, current().future); },
  setTitle(text) { remember(null); state.title = text.trim() || 'Untitled document'; changeDocument(); },
  engine: loadEngine,
  async addPicture(file) {
    const image = await readPicture(file);
    const src = `picture:${++pictures}`;
    state.conversation.images.set(src, image);
    if (!state.settings.images) { state.settings = { ...state.settings, images: true }; showSettings(); }
    return src;
  },
  typing: () => { keepSoon(); },
  warn
};
let pictures = 0;

async function setEditing(on, how = 'page') {
  const was = editing();
  if (pageEditor && was) pageEditor.stop();
  if (on) workspace.dataset.editing = how; else delete workspace.dataset.editing;
  say('');
  warn('');
  if (on) {
    $('edit-as').textContent = how === 'page' ? 'Edit as a list' : 'Edit on the pages';
    if (how === 'list') { say('Uncheck a section to leave it out. Fields use Markdown: **bold**, *italic*.'); editor.show(current().draft.sections); $('editor').focus({ preventScroll: true }); if (!was) work.refresh(); return; }
    say('Click any part of the page to change it.');
    try {
      const { ADD, PageEditor } = await import('./page-editor.js');
      if (!pageEditor) {
        pageEditor = new PageEditor({ viewer: work.viewers[0], tools: $('part-tools'), draft: pagesDraft });
        $('add-items').append(...Object.entries(ADD).map(([what, textContent]) => make('button', { type: 'button', textContent, onclick: () => { closeMenus(); pageEditor.add(what); } })));
      }
      if (inList() || !editing()) return;
      await work.refresh();
      if (!inList() && editing()) { pageEditor.start(); const first = $('work-viewer').querySelector('.area'); if (first && document.activeElement === document.body) first.focus({ preventScroll: true }); }
    } catch (err) { console.warn(err); setEditing(true, 'list'); warn('Editing on the pages could not be loaded, so here is the list instead.'); }
  } else if (was && state.conversation) {
    work.refresh().then(prepare);
    drawThumbnails();
    $('edit').focus({ preventScroll: true });
  }
}
$('edit').onclick = () => setEditing(true);
$('edit-done').onclick = () => setEditing(false);
$('edit-as').onclick = () => { closeMenus(); setEditing(true, inList() ? 'page' : 'list'); };

const closeMenus = () => { for (const menu of document.querySelectorAll('.menu[open]')) menu.open = false; };
addEventListener('pointerdown', (event) => { for (const menu of document.querySelectorAll('.menu[open]')) if (!menu.contains(event.target)) menu.open = false; });
for (const menu of document.querySelectorAll('.menu')) {
  menu.onkeydown = (event) => { if (event.key === 'Escape') { menu.open = false; menu.firstElementChild.focus(); } };
  menu.addEventListener('focusout', (event) => { if (event.relatedTarget && !menu.contains(event.relatedTarget)) menu.open = false; });
}

const restore = (to, past, future) => {
  Object.assign(current(), { draft: to.draft, past, future, key: null });
  state.title = to.title;
  changeDocument();
  showHistory();
};
function goBack() {
  if (pageEditor) pageEditor.close();
  const { past, future } = current();
  if (past.length) restore(past[past.length - 1], past.slice(0, -1), [...future, step()]);
}
function goForward() {
  if (pageEditor) pageEditor.close();
  const { past, future } = current();
  if (future.length) restore(future[future.length - 1], [...past, step()], future.slice(0, -1));
}
$('undo').onclick = goBack;
$('redo').onclick = goForward;
$('revert').onclick = () => { closeMenus(); if (pageEditor) pageEditor.close(); const { first, past } = current(); restore({ draft: first, title: null }, [...past, step()], []); };
addEventListener('keydown', (event) => {
  if (!editing() || !(event.ctrlKey || event.metaKey) || event.altKey || event.target.closest('input,textarea') || !/^[zy]$/i.test(event.key)) return;
  event.preventDefault();
  if (event.key.toLowerCase() === 'y' || event.shiftKey) goForward(); else goBack();
});

/* ---- the edited document, kept on this device ---- */

let kept = null; // the last kept document, also if the browser does not store it
let mine = false; // it is the one on screen
let keeping = null; // a save that is about to happen
let saving = 0;
let stored = true; // the last save worked

const touched = () => Boolean(state.conversation) && (edited() || state.title !== null || Boolean(pageEditor && pageEditor.pending()));
const plainImages = (images) => new Map([...images].map(([src, { url, ...image }]) => [src, image])); // addresses end with the page

function snapshot() {
  const { sources, conversation, settings, purpose, theme, format } = state;
  const made = pageEditor && pageEditor.pending(); // what is being typed counts too
  const entry = current();
  return {
    at: Date.now(), name: made && made.title ? made.title : title(), title: made && made.title ? made.title : state.title,
    sources, conversation: { ...conversation, images: plainImages(conversation.images) }, settings, purpose: purpose && purpose.id, theme: theme.id, format: format.id,
    drafts: new Map([...state.drafts].map(([key, { draft, first, from, at }]) => [key, { draft: made && made.sections && key === typeKey() ? { ...entry.draft, sections: made.sections } : draft, first, from, at }]))
  };
}
/* Only a document somebody changed is kept: the rest can be imported again. */
async function keepNow() {
  clearTimeout(keeping);
  keeping = null;
  if (!state.conversation) return;
  if (!touched()) { if (mine) forgetWork(); return; }
  kept = snapshot();
  mine = true;
  saving++;
  try { await keepWork(kept); stored = true; } catch (err) { stored = false; console.warn(err); } finally { saving--; }
}
function keepSoon() {
  clearTimeout(keeping);
  keeping = state.conversation ? setTimeout(keepNow, 600) : null;
}
function forgetWork() {
  kept = null;
  mine = false;
  dropWork().catch((err) => console.warn(err));
}
document.addEventListener('visibilitychange', () => { if (document.hidden && keeping) keepNow(); }); // a phone may close the page next
addEventListener('beforeunload', (event) => {
  if (!(keeping || saving || !stored) || !touched()) return;
  event.preventDefault(); // it is not safely kept yet
  if (keeping) keepNow();
});

function showResume() {
  $('resume').hidden = !kept;
  if (!kept) return;
  $('resume-title').textContent = kept.name;
  const when = new Date(kept.at);
  const time = when.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
  const day = when.toDateString() === new Date().toDateString() ? 'today' : `on ${when.toLocaleDateString('en-GB', { day: 'numeric', month: 'long' })}`;
  $('resume-note').textContent = `You edited this ${day} at ${time}. ${stored ? 'It is kept only in this browser, for 7 days or until you edit another document.' : 'It is here until you close this page.'}`;
}
$('resume-drop').onclick = () => { forgetWork(); showResume(); setMode(mode, true); };
$('resume-open').onclick = async () => {
  const button = $('resume-open');
  const saved = kept;
  const id = ++state.importing;
  button.disabled = true;
  try {
    await loadEngine().catch(() => { throw new Error('A part of Exportly could not be loaded. Check your connection and try again.'); });
    const images = new Map([...saved.conversation.images].map(([src, image]) => [src, image.bytes ? { ...image, url: URL.createObjectURL(new Blob([image.bytes], { type: image.type })) } : image]));
    if (id !== state.importing) return;
    const entries = [...saved.drafts].map(([key, entry]) => [key, { ...entry, past: [], future: [] }]);
    skipIds(entries.flatMap(([, { draft, first }]) => [draft, first]));
    pictures = Math.max(pictures, ...[...images.keys()].map((src) => Number(/^picture:(\d+)$/.exec(src)?.[1]) || 0));
    setPurpose(PURPOSES[saved.purpose] || null);
    Object.assign(state, { sources: saved.sources, conversation: { ...saved.conversation, images }, title: saved.title, drafts: new Map(entries), settings: { ...DEFAULTS, ...saved.settings } });
    mine = true;
    if (THEMES[saved.theme]) setTheme(THEMES[saved.theme]);
    setFormat(FORMATS.find((format) => format.id === saved.format) || FORMATS[0]);
    showSettings();
    showSources();
    setStatus('Setting the pages…');
    await work.refresh();
    if (id !== state.importing) return;
    setStatus('');
    await goTo('configure');
    $('work-title').focus({ preventScroll: true });
    prepare();
    drawThumbnails();
  } catch (err) { console.warn(err); if (id === state.importing) { Object.assign(state, { conversation: null, sources: [], title: null, drafts: new Map() }); mine = false; setStatus(err instanceof TypeError ? 'That document could not be opened again.' : err.message, 'error'); } } finally { button.disabled = false; }
};
keptWork().then((found) => { if (!found || kept || state.conversation) return; kept = found; showResume(); }, (err) => { stored = false; console.warn(err); });



/* Scrolls a sideways row, not the page, to the selected style. */
function reveal(label) {
  const row = label.parentElement;
  row.scrollTo({ left: label.offsetLeft - row.offsetLeft - (row.clientWidth - label.clientWidth) / 2, behavior: 'smooth' });
}

$('formats').append(...FORMATS.map((format) => make('label', { className: 'format' },
  make('input', { type: 'radio', name: 'format', value: format.id, onchange: () => setFormat(format) }),
  make('strong', { textContent: format.name }))));

function setFormat(format) {
  state.format = format;
  for (const input of document.querySelectorAll('[name=format]')) input.checked = input.value === format.id;
  $('attribution-option').hidden = !isPro() || format.id !== 'pdf';
  $('export').textContent = `Export ${format.name}`;
  outdated();
}

$('attribution').onchange = (event) => {
  state.attribution = event.target.checked;
  outdated();
  if (state.conversation) work.refresh();
};

/* The exported file no longer matches the choices: offer the export again. */
function outdated() {
  if (state.file) setTimeout(URL.revokeObjectURL, 60000, state.file); // a slow device may still be saving it
  state.file = null;
  exporting++;
  showOutput('export');
  if (state.conversation) keepSoon();
}

/* ---- import ---- */

const MODES = [...document.querySelectorAll('.tabs [role=tab]')].map((tab) => tab.id.slice(4)); // 'link', 'text' and 'file', in the order of the page
const whole = preset.import === 'text'; // Markdown is one document, not a conversation
if (whole) $('add').textContent = 'Add another document';
let mode = MODES[0];
function setMode(which, focus) {
  mode = which;
  $('picker').hidden = true;
  for (const name of MODES) {
    $('tab-' + name).setAttribute('aria-selected', String(name === which));
    $('tab-' + name).tabIndex = name === which ? 0 : -1;
    $('panel-' + name).hidden = name !== which;
  }
  setStatus('');
  $('paste-instead').hidden = true;
  $('import').hidden = which === 'file';
  if (focus) $({ link: 'url', text: 'text', file: 'file' }[which]).focus();
}
for (const name of MODES) {
  $('tab-' + name).onclick = () => setMode(name);
  $('tab-' + name).onkeydown = (event) => {
    if (!['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
    setMode(MODES[(MODES.indexOf(name) + (event.key === 'ArrowRight' ? 1 : 2)) % 3]);
    $('tab-' + mode).focus();
  };
}

function setStatus(text, kind = '') {
  $('status').textContent = text;
  $('status').dataset.kind = kind;
}

/* A link goes in the field; anything longer is the conversation itself. */
function receive(text) {
  const clean = text.trim();
  if (isBlank(text)) { setStatus('The clipboard is empty.', 'error'); return; }
  const link = assistantOf(clean) ? addressIn(clean) : '';
  if (link && clean.length < link.length + 120) { setMode('link'); $('url').value = link; $('url').focus(); }
  else if (/\s/.test(clean) && clean.length > 60) { setMode('text', true); $('text').value = text; setStatus('That looks like a conversation, so it goes in as text.'); }
  else { setMode('link'); $('url').value = clean; $('url').focus(); }
}
$('paste').onclick = async () => {
  let text;
  try { text = await navigator.clipboard.readText(); } catch (err) {
    $('url').focus();
    setStatus('Your browser did not allow that. Paste into the field with the keyboard or a long press.', 'error');
    return;
  }
  receive(text);
};
$('url').addEventListener('paste', (event) => {
  const text = event.clipboardData.getData('text/plain');
  if (!/\s/.test(text.trim()) || text.length <= 60) return;
  event.preventDefault();
  receive(text);
});

async function readLink(url) {
  let response;
  let data = null;
  try {
    response = await fetch('/api/import', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ url }) });
    data = await response.json();
  } catch (err) { /* handled below */ }
  if (!data || !response.ok) throw new Error((data && data.error) || 'The link could not be read. Check your connection and try again, or paste the text instead.');
  return data;
}

/* ---- several conversations ---- */

const edited = () => [...state.drafts.values()].some(({ draft, first }) => draft !== first);
const mayRebuild = () => !edited() || confirm('This puts the document together again, and the changes you made in the editor will be lost. Continue?');

$('add').onclick = () => {
  if (!mayRebuild()) return;
  $('add-dialog').append(document.querySelector('.import')); // the same form, in another place
  setMode(MODES[0]);
  $('sample').hidden = true;
  $('add-dialog').showModal();
};
$('add-close').onclick = () => $('add-dialog').close();
$('add-dialog').onclose = () => {
  document.querySelector('.intro').after(document.querySelector('.import'));
  $('sample').hidden = false;
  for (const id of ['url', 'text', 'file']) $(id).value = '';
  setStatus('');
  $('picker').hidden = true;
};

function changeSources(sources) {
  if (!mayRebuild()) return;
  const { images, exportedAt } = state.conversation;
  Object.assign(state, { sources, conversation: { ...combine(sources), images, exportedAt }, drafts: new Map() });
  showSources();
  changeDocument();
}

function showSources() {
  const { sources } = state;
  $('sources').hidden = sources.length < 2;
  $('sources').replaceChildren(...sources.map((source, i) => {
    const button = (label, text, disabled, change) => {
      const out = make('button', { type: 'button', className: 'plain', textContent: text, disabled, onclick: () => {
        const list = [...sources];
        change(list);
        changeSources(list);
        const next = $('sources').children[Math.min(list.indexOf(source) < 0 ? i : list.indexOf(source), list.length - 1)];
        (next && !$('sources').hidden ? [...next.querySelectorAll('button')].find((other) => !other.disabled) : $('add')).focus();
      } });
      out.setAttribute('aria-label', `${label} “${source.title}”`);
      return out;
    };
    return make('li', {}, make('span', { textContent: source.title, title: source.title }),
      button('Move up', 'Up', i === 0, (list) => list.splice(i - 1, 2, list[i], list[i - 1])),
      button('Move down', 'Down', i === sources.length - 1, (list) => list.splice(i, 2, list[i + 1], list[i])),
      button('Remove', 'Remove', false, (list) => list.splice(i, 1)));
  }));
}

/* ---- files ---- */

async function openFile(file) {
  if (!file) return;
  setMode('file');
  setStatus('Reading the file…');
  try {
    const found = await readFile(file, { whole });
    setStatus('');
    if (found.length === 1) importFrom(async () => found[0].read());
    else pick(found);
  } catch (err) {
    console.warn(err);
    setStatus(err instanceof TypeError ? 'That file could not be read.' : err.message, 'error');
  } finally { $('file').value = ''; }
}
$('file').onchange = () => openFile($('file').files[0]);
addEventListener('dragover', (event) => { if (event.dataTransfer.types.includes('Files')) event.preventDefault(); });
addEventListener('drop', (event) => {
  if (!event.dataTransfer.files.length) return;
  event.preventDefault(); // or the browser would leave the page to show the file
  if (document.querySelector('.import').checkVisibility()) openFile(event.dataTransfer.files[0]);
});

/* An export holds every conversation: choose one or several. */
function pick(found) {
  const chosen = new Set();
  const list = $('picker-list');
  const show = () => {
    const words = $('picker-search').value.toLowerCase().split(/\s+/).filter(Boolean);
    const matches = found.filter(({ title }) => words.every((word) => title.toLowerCase().includes(word)));
    list.replaceChildren(...matches.slice(0, 100).map((entry) => make('label', { className: 'option' },
      make('input', { type: 'checkbox', checked: chosen.has(entry), onchange: (event) => { if (event.target.checked) chosen.add(entry); else chosen.delete(entry); update(); } }),
      make('span', { textContent: entry.title }), make('span', { className: 'date', textContent: entry.date ? entry.date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '' }))));
    $('picker-more').textContent = matches.length > 100 ? `${(matches.length - 100).toLocaleString('en')} more. Search to find them.` : matches.length ? '' : 'No conversation has these words in its title.';
  };
  const update = () => {
    $('picker-import').disabled = !chosen.size;
    $('picker-import').textContent = chosen.size > 1 ? `Import ${chosen.size} as one document` : 'Import';
  };
  $('picker-count').textContent = `${found.length.toLocaleString('en')} conversations. Choose one, or several for one document.`;
  $('picker-search').value = '';
  $('picker-search').oninput = show;
  $('picker-import').onclick = () => importFrom(async () => found.filter((entry) => chosen.has(entry)).map((entry) => entry.read()).filter(({ messages }) => messages.length));
  show();
  update();
  $('picker').hidden = false;
  $('picker-search').focus();
}

/* ---- templates ---- */

if ($('templates')) $('templates').append(...TEMPLATES.map((template) => make('article', {},
  make('img', { src: `/assets/site/templates/${template.id}-320.webp`, srcset: `/assets/site/templates/${template.id}-320.webp 320w, /assets/site/templates/${template.id}.webp 720w`, sizes: '(max-width: 720px) 232px, (max-width: 1020px) 45vw, 290px', alt: `A page of the template “${template.name}”`, loading: 'lazy', width: 720, height: 1018 }),
  make('div', {}, make('h3', { textContent: template.name }), make('p', { className: 'category', textContent: PURPOSES[template.purpose].name }), make('p', { textContent: template.use }),
    make('button', { type: 'button', className: 'quiet', textContent: 'Use template', onclick: (event) => useTemplate(template, event.target) }), make('p', { className: 'card-error', role: 'alert', hidden: true })))));

/* The import form is far away from here, so the card itself says what is going on. */
function useTemplate(template, button) {
  const error = button.nextElementSibling;
  const tell = (text, kind) => { if (kind !== 'error') return; error.textContent = text; error.hidden = false; };
  const busy = (on) => { button.disabled = on; button.textContent = on ? 'Opening…' : 'Use template'; if (on) error.hidden = true; };
  const conversation = { title: template.title, source: '', assistant: '', messages: [{ role: 'assistant', text: template.text }], notices: [] };
  importFrom(async () => conversation, { purpose: PURPOSES[template.purpose], theme: THEMES[template.theme], draft: templateDraft(template), edit: true, tell, busy });
}

/* `start` opens a document type and style along with the conversation, as templates do. */
async function importFrom(read, start = {}) {
  const id = ++state.importing;
  const adding = $('add-dialog').open;
  const tell = start.tell || setStatus;
  const busy = (on) => {
    if (start.busy) start.busy(on);
    document.body.setAttribute('aria-busy', String(on));
    $('import').disabled = on;
    $('sample').disabled = on;
  };
  busy(true);
  $('paste-instead').hidden = true;
  tell('Reading the conversation…');
  try {
    const [added, { buildModel, imageSources }] = await Promise.all([Promise.resolve().then(read).then((found) => [found].flat()), loadEngine().catch(() => { throw new Error('A part of Exportly could not be loaded. Check your connection and try again.'); })]);
    const sources = adding ? [...state.sources] : [];
    for (const entry of added) {
      if (!findSame(sources, entry)) sources.push(entry);
      else if (added.length === 1) throw new Error('That conversation is already in the document.');
    }
    const conversation = combine(sources);
    if (conversation.messages.reduce((sum, message) => sum + message.text.length, 0) > MAX_TEXT) {
      throw new Error('That conversation has more than 3 million characters. Import it in parts instead.');
    }
    const details = { ...conversation, exportedAt: new Date() };
    const pictures = imageSources(buildModel(details)).filter((src) => !adding || !state.conversation.images.has(src));
    if (pictures.length) tell(`Loading ${count(pictures.length, 'picture')}…`);
    const images = await loadImages(pictures);
    if (id !== state.importing) return;
    if (adding) for (const [src, image] of state.conversation.images) images.set(src, image);
    else releaseImages();
    Object.assign(state, { sources, conversation: { ...details, images }, title: adding ? state.title : null, drafts: new Map() });
    if (start.draft) state.drafts.set(start.purpose.id, { draft: start.draft, first: start.draft, past: [], future: [] });
    if (start.theme) setTheme(start.theme);
    if ('purpose' in start) setPurpose(start.purpose);
    if (!adding) mine = false;
    showSources();
    tell('Setting the pages…');
    await work.refresh();
    if (id !== state.importing) return;
    outdated();
    setStatus('');
    document.dispatchEvent(new Event('tool-used'));
    if (adding) $('add-dialog').close();
    else await goTo('configure');
    if (start.edit) setEditing(true);
    else $('work-title').focus({ preventScroll: true });
    prepare();
    drawThumbnails();
  } catch (err) {
    if (id !== state.importing) return;
    tell(err.message || 'Something went wrong.', 'error');
    $('paste-instead').hidden = Boolean(start.tell) || mode !== 'link';
  } finally {
    if (id === state.importing) busy(false);
    else if (start.busy) start.busy(false);
  }
}

function releaseImages() {
  if (state.conversation) for (const image of state.conversation.images.values()) if (image.url) URL.revokeObjectURL(image.url);
}

/* Moves the tool between its steps, on the same page. */
async function goTo(step) {
  const change = () => {
    $('tool').dataset.step = step;
    document.querySelector('.workspace').hidden = step !== 'configure';
    document.body.dataset.step = step;
    $('about').hidden = step === 'configure';
    document.querySelector('.private').href = step === 'configure' || !$('privacy') ? '/privacy' : '#privacy';
    for (const link of document.querySelectorAll('.private, .brand, footer [aria-label=About] a')) link.target = step === 'configure' ? '_blank' : ''; // leaving would lose the document
    showSample(); // the style may have changed meanwhile
    scrollTo({ top: 0, behavior: 'instant' });
  };
  if (document.startViewTransition && !matchMedia('(prefers-reduced-motion: reduce)').matches) await document.startViewTransition(change).updateCallbackDone;
  else change();
}

$('link-form').onsubmit = (event) => {
  event.preventDefault();
  if (mode === 'link') {
    const url = $('url').value.trim();
    if (!url) { setStatus('Paste a share link first.', 'error'); $('url').focus(); return; }
    const problem = linkProblem(url);
    if (problem) { setStatus(problem, 'error'); $('paste-instead').hidden = false; return; }
    return importFrom(() => readLink(url));
  } else {
    const text = $('text').value;
    if (isBlank(text)) { setStatus('Paste some text first.', 'error'); $('text').focus(); return; }
    return importFrom(async () => parsePasted(text, { whole }));
  }
};
$('sample').onclick = () => {
  if (!whole) return importFrom(async () => SAMPLE);
  setMode('text');
  const { text } = SAMPLE.messages.find(({ role }) => role === 'assistant');
  $('text').value = /^# /.test(text) ? text : `# ${SAMPLE.title}\n\n${text}`;
  return importFrom(async () => parsePasted($('text').value, { whole }));
};

$('paste-instead').onclick = () => setMode('text', true);
/* Nothing is lost: an edited document stays at hand in the line above the form. */
$('restart').onclick = async () => {
  const back = touched();
  keepNow();
  $('url').value = '';
  $('text').value = '';
  releaseImages();
  clearTimeout(typing);
  typing = null;
  setEditing(false);
  Object.assign(state, { sources: [], conversation: null, title: null, drafts: new Map() });
  mine = false;
  outdated();
  showResume();
  await goTo('import');
  setMode(MODES[0], !back);
  if (back) $('resume-open').focus({ preventScroll: true });
};

/* ---- title ---- */

let typing;
$('title').oninput = $('edit-title').oninput = (event) => {
  const { value } = event.target;
  remember('title');
  for (const id of ['title', 'edit-title']) if ($(id) !== event.target) $(id).value = value;
  state.title = value.trim() || 'Untitled document';
  $('work-title').textContent = state.title;
  refreshSoon();
};

/* ---- preview ---- */

for (const button of document.querySelectorAll('[data-preview]')) {
  button.onclick = () => {
    $('dialog-title').textContent = title();
    $('dialog').showModal();
    reveal(document.querySelector('[data-styles=dialog] :checked').parentElement);
  };
}
$('dialog-close').onclick = () => $('dialog').close();

/* ---- export ---- */

const assets = new Map();
function loadAsset(path) {
  if (!assets.has(path)) {
    const loading = fetch('/assets/doc/' + path).then(async (response) => {
      if (!response.ok) throw new Error('A document font could not be loaded. Check your connection and try again.');
      return new Uint8Array(await response.arrayBuffer());
    });
    loading.catch(() => assets.delete(path));
    assets.set(path, loading);
  }
  return assets.get(path);
}

/* Loads the exporters and their fonts ahead of time; a failure shows up on export instead. */
async function prepare() {
  const ready = await work.ready.catch(() => null);
  if (ready) for (const format of FORMATS) format.prepare(ready, loadAsset).catch((err) => console.warn(err));
}

const fileName = (title) => title.replace(/[\u0000-\u001f\\/:*?"<>|]/g, ' ').replace(/\s+/g, ' ').trim().replace(/^\.+/, '').slice(0, 80).trim() || 'exportly';
const fileSize = (bytes) => (bytes < 1e6 ? `${Math.max(1, Math.round(bytes / 1e3))} KB` : `${(bytes / 1e6).toFixed(1)} MB`);

function showOutput(which) {
  for (const id of ['export', 'progress', 'done']) $(id).hidden = id !== which;
  $('export-error').hidden = true;
}

let exporting = 0;
$('export').onclick = async () => {
  const id = ++exporting;
  const { format } = state;
  const bar = document.querySelector('progress');
  const label = document.querySelector('#progress span');
  bar.removeAttribute('value');
  label.textContent = `Building the ${format.name} file…`;
  showOutput('progress');
  try {
    if (typing) { clearTimeout(typing); typing = null; work.refresh(); }
    const { model, laid } = await work.ready;
    const result = await format.render(model, {
      laid, loadAsset,
      onProgress: (part) => { if (id === exporting) { bar.value = part; label.textContent = `Building the PDF: ${Math.round(part * 100)}%`; } }
    });
    if (id !== exporting) return; // the choices changed meanwhile
    const name = `${fileName(model.title)}.${format.extension}`;
    state.file = URL.createObjectURL(result.blob);
    Object.assign($('download'), { href: state.file, download: name });
    $('file-name').textContent = name;
    $('file-name').title = name;
    $('file-facts').textContent = `${result.pages ? `${count(result.pages, 'page')}, ` : ''}${fileSize(result.blob.size)}`;
    $('file-notes').replaceChildren(...(result.notes || []).map((note) => make('li', { textContent: note })));
    showOutput('done');
    $('download').focus({ preventScroll: true });
  } catch (err) {
    console.error(err);
    if (id !== exporting) return;
    showOutput('export');
    $('export-error').textContent = err instanceof TypeError ? 'The document could not be built. Try another format, or reload the page.' : err.message;
    $('export-error').hidden = false;
  }
};

/* ---- links and tools for assistants ---- */

/* /#link=<share link> opens the page with the link filled in. Nothing is fetched until the visitor says so. */
function fillFromAddress() {
  const link = new URLSearchParams(location.hash.slice(1)).get('link');
  if (!link) return;
  history.replaceState(null, '', location.pathname + location.search);
  if (!$('tool').matches('[data-step=import]')) return;
  setMode('link');
  const address = addressIn(link.slice(0, 2000));
  $('url').value = address;
  const problem = address ? linkProblem(address) : 'That was not a share link. Paste one here.';
  setStatus(problem || 'Check the link, then choose Import conversation.', problem ? 'error' : '');
  $('import').focus();
}
addEventListener('hashchange', fillFromAddress);

const opened = (messages) => {
  if (!state.conversation || !$('tool').matches('[data-step=configure]')) throw new Error($('status').textContent || 'The conversation could not be opened.');
  return `Opened “${$('work-title').textContent}” with ${count(messages(), 'message')}. Call export_document to make a file.`;
};
async function importForAgent(fill) {
  if ($('tool').matches('[data-step=configure]')) throw new Error('A document is already open. The visitor can close it with “Start over”.');
  fill();
  await $('link-form').onsubmit(new Event('submit'));
  return opened(() => state.conversation.messages.filter(({ role }) => role !== 'part').length);
}
offerTools({
  importLink: (link) => importForAgent(() => { setMode('link'); $('url').value = link; }),
  importText: (text) => importForAgent(() => { setMode('text'); $('text').value = text; }),
  async exportAs({ format, style, type }) {
    if (!$('tool').matches('[data-step=configure]')) throw new Error('Open a conversation with import_conversation first.');
    const wanted = FORMATS.find(({ id }) => id === format);
    if (!wanted || (style && !THEMES[style]) || (type && type !== 'original' && !PURPOSES[type])) throw new Error('That format, style or type does not exist.');
    if (type) setPurpose(PURPOSES[type] || null);
    if (style) setTheme(THEMES[style]);
    setFormat(wanted);
    await $('export').onclick();
    if (!state.file) throw new Error($('export-error').textContent || 'The document could not be built.');
    $('download').click();
    return `Saved ${$('file-name').textContent} (${$('file-facts').textContent}) to the visitor’s downloads.`;
  }
});

setTheme(state.theme);
setPurpose(PURPOSES[preset.purpose] || null);
setFormat(state.format);
mountActions();
fillFromAddress();
