/* The page: import a conversation, choose type, style and format, edit if wanted, export, download. */
import { draftMessages, originalDraft } from './document/draft.js';
import { buildModel, count, imageSources } from './document/model.js';
import { PURPOSES, arrange } from './document/purposes.js';
import { DEFAULTS, FONTS, PAPER, applySettings, pageOptions } from './document/settings.js';
import { THEMES } from './document/themes.js';
import { Editor } from './editor.js';
import { FORMATS } from './formats/index.js';
import { layOut, paintPage } from './formats/pages.js';
import { loadImages } from './load-images.js';
import { isPro } from './plan.js';
import { addressIn, assistantOf, isBlank, linkProblem, parsePasted, readFile } from './import/index.js';
import { combine, findSame } from './merge.js';
import { SAMPLE } from './sample.js';
import { TEMPLATES, templateDraft } from './templates.js';
import { Viewer } from './viewer.js';

const $ = (id) => document.getElementById(id);
const MAX_TEXT = 3_000_000;
const make = (tag, properties = {}, ...children) => {
  const element = Object.assign(document.createElement(tag), properties);
  element.append(...children);
  return element;
};

const state = {
  theme: THEMES.aesthetic,
  format: FORMATS[0],
  attribution: true, // only Pro can turn it off
  purpose: null, // a document type; null keeps the conversation as it was
  settings: { ...DEFAULTS },
  title: null, // the visitor's own title, if they changed it
  drafts: new Map(), // document type -> { draft, first, past }, so that switching types keeps edits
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
      const model = buildModel(await this.getDocument());
      const laid = await layOut(model);
      if (turn !== this.turn) { laid.dispose(); return this.ready; }
      const old = this.current;
      this.current = { model, laid };
      this.viewers.forEach((viewer) => { viewer.show(model, laid); viewer.element.removeAttribute('data-busy'); });
      if (old) old.laid.dispose();
      this.shown(model, laid);
      return this.current;
    })();
    return this.ready;
  }
}

const sample = new Preview(() => ({ ...SAMPLE, exportedAt: new Date(), theme: state.theme }), [new Viewer($('sample-viewer'))]);
const work = new Preview(() => workDocument(), [new Viewer($('work-viewer')), new Viewer($('dialog-viewer'))], (model, laid) => { if (state.conversation) describe(model, laid); });

/* The draft for the current document type, made when it is first needed. */
function current() {
  const key = state.purpose ? state.purpose.id : 'original';
  if (!state.drafts.has(key)) {
    const draft = state.purpose ? arrange(state.conversation, state.purpose) : originalDraft(state.conversation);
    state.drafts.set(key, { draft, first: draft, past: [] });
  }
  return state.drafts.get(key);
}
const title = () => state.title || current().draft.title;

/* Everything buildModel needs for the visitor's document. `cut` shortens it for a thumbnail. */
async function workDocument({ theme = state.theme, cut = Infinity } = {}) {
  const { conversation, settings, purpose } = state;
  if (!conversation) throw new Error('There is no conversation.');
  const { draft, first } = current();
  const untouched = !purpose && draft === first && settings.images && state.sources.length < 2; // then the messages are used as they came
  let messages = untouched ? conversation.messages : draftMessages(draft, settings);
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
  const added = draft === first ? [] : imageSources(buildModel(details)).filter((src) => !conversation.images.has(src)); // typed in the editor
  if (added.length) for (const [src, image] of await loadImages(added)) conversation.images.set(src, image);
  return details;
}

let sampleSeen = false;

new IntersectionObserver((entries, observer) => {
  if (!entries.some((entry) => entry.isIntersecting)) return;
  observer.disconnect();
  sampleSeen = true;
  sample.refresh();
}, { rootMargin: '600px' }).observe($('sample-viewer'));

/* ---- style and format ---- */

for (const box of document.querySelectorAll('[data-styles]')) {
  box.append(...Object.values(THEMES).map((theme) => {
    const input = make('input', { type: 'radio', name: `style-${box.dataset.styles}`, value: theme.id, onchange: () => setTheme(theme) });
    const page = make('span', { className: 'page' }, make('img', { src: `/assets/site/styles/${theme.id}.webp`, alt: '', loading: 'lazy', width: 720, height: Math.round((720 * theme.page.height) / theme.page.width) }));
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
  $('style-name').textContent = theme.name;
  $('style-use').textContent = theme.use;
  if (!changed) return;
  outdated();
  if (sampleSeen && !$('about').hidden) sample.refresh();
  if (state.conversation) { work.refresh(); prepare(); }
}

/* ---- document type ---- */

const ORIGINAL = { id: 'original', name: 'Original conversation', use: 'Everything as it was, question by question' };
const pictureOf = (id) => (id === 'original' ? '/assets/site/styles/aesthetic.webp' : `/assets/site/templates/${TEMPLATES.find((template) => template.purpose === id).id}.webp`);
$('types').append(...[ORIGINAL, ...Object.values(PURPOSES)].map(({ id, name, use }) => make('label', { className: 'type' },
  make('input', { type: 'radio', name: 'type', value: id, onchange: () => setPurpose(PURPOSES[id] || null) }),
  make('span', { className: 'page' }, make('img', { src: pictureOf(id), alt: '', loading: 'lazy', width: 720, height: 1018 })),
  make('span', { className: 'text' }, make('strong', { textContent: name }), make('span', { textContent: use })))));

function setPurpose(purpose) {
  const changed = purpose !== state.purpose;
  state.purpose = purpose;
  const { id, name, use } = purpose || ORIGINAL;
  for (const input of document.querySelectorAll('[name=type]')) input.checked = input.value === id;
  $('type-name').textContent = name;
  $('type-use').textContent = use;
  $('type-picture').src = pictureOf(id);
  showSettings();
  if (changed && state.conversation) changeDocument();
}
$('type-open').onclick = () => $('type-dialog').showModal();
$('type-close').onclick = () => $('type-dialog').close();

/* After anything that makes another document of the same conversation. */
function changeDocument() {
  outdated();
  $('title').value = $('edit-title').value = title();
  if (editing()) editor.show(current().draft.sections);
  work.refresh().then(prepare);
  drawThumbnails();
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
  showHistory();
}

function showHistory() {
  const { draft, first, past } = current();
  $('undo').disabled = !past.length;
  $('revert').disabled = draft === first;
}

/* ---- settings ---- */

const SELECTS = {
  paper: [['style', 'Set by the style'], ...Object.entries(PAPER).map(([id, [name]]) => [id, name])],
  font: [['style', 'Set by the style'], ...FONTS.map(({ id, name }) => [id, name])]
};
for (const [key, choices] of Object.entries(SELECTS)) {
  $(`set-${key}`).append(...choices.map(([value, textContent]) => make('option', { value, textContent })));
  $(`set-${key}`).onchange = (event) => setSetting(key, event.target.value);
}
for (const input of document.querySelectorAll('[data-setting]')) input.onchange = () => setSetting(input.dataset.setting, input.checked);
$('set-landscape').onchange = (event) => setSetting('landscape', event.target.value === 'landscape');
$('settings-reset').onclick = () => { state.settings = { ...DEFAULTS }; showSettings(); if (state.conversation) changeDocument(); };

function setSetting(key, value) {
  state.settings = { ...state.settings, [key]: value };
  showSettings();
  if (state.conversation) changeDocument();
}

function showSettings() {
  const { settings } = state;
  const options = { ...settings, ...pageOptions(settings, state.purpose) };
  for (const key of ['paper', 'font']) $(`set-${key}`).value = settings[key];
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
      const model = buildModel(await workDocument({ theme, cut: 12000 }));
      const laid = await layOut(model);
      const canvas = document.createElement('canvas');
      await paintPage(canvas, model, laid, 0, 320);
      laid.dispose();
      if (id !== drawing) return;
      const image = document.querySelector(`[data-styles=work] input[value=${theme.id}] ~ .page img`);
      image.src = canvas.toDataURL('image/webp', 0.9);
    } catch (err) { console.warn(err); } // the sample's picture stays
  }
}

/* ---- editing ---- */

const editor = new Editor($('editor'), (sections, key) => {
  const entry = current();
  const now = Date.now();
  if (!key || key !== entry.key || now - entry.at > 2000) entry.past = [...entry.past.slice(-99), entry.draft];
  Object.assign(entry, { key, at: now, draft: { ...entry.draft, sections } });
  outdated();
  showHistory();
  clearTimeout(typing);
  typing = setTimeout(() => { typing = null; work.refresh(); }, 350);
});
const editing = () => document.querySelector('.workspace').hasAttribute('data-editing');

function setEditing(on) {
  document.querySelector('.workspace').toggleAttribute('data-editing', on);
  $('edit').textContent = on ? 'Done editing' : 'Edit document';
  $('edit').classList.toggle('primary', on);
  $('edit').classList.toggle('quiet', !on);
  if (on) { editor.show(current().draft.sections); $('editor').focus({ preventScroll: true }); } else if (state.conversation) { prepare(); drawThumbnails(); }
}
$('edit').onclick = () => setEditing(!editing());
const restore = (draft, past) => {
  Object.assign(current(), { draft, past, key: null });
  showHistory();
  changeDocument();
};
$('undo').onclick = () => { const { past } = current(); restore(past[past.length - 1], past.slice(0, -1)); };
$('revert').onclick = () => { const { draft, first, past } = current(); restore(first, [...past, draft]); };
addEventListener('beforeunload', (event) => { if (edited()) event.preventDefault(); });


/* Scrolls a sideways row, not the page, to the selected style. */
function reveal(label) {
  const row = label.parentElement;
  row.scrollTo({ left: label.offsetLeft - row.offsetLeft - (row.clientWidth - label.clientWidth) / 2, behavior: 'smooth' });
}

$('formats').append(...FORMATS.map((format) => make('label', { className: 'format' },
  make('input', { type: 'radio', name: 'format', value: format.id, onchange: () => setFormat(format) }),
  make('strong', { textContent: format.name }), make('span', { textContent: format.use }))));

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
}

/* ---- menu, on phones ---- */

const openMenu = (on) => $('menu').setAttribute('aria-expanded', String(on));
$('menu').onclick = () => openMenu($('menu').getAttribute('aria-expanded') !== 'true');
document.addEventListener('click', (event) => { if (!event.target.closest('#menu')) openMenu(false); });
document.addEventListener('keydown', (event) => {
  if (event.key !== 'Escape' || $('menu').getAttribute('aria-expanded') !== 'true') return;
  openMenu(false);
  $('menu').focus();
});

/* ---- import ---- */

const MODES = ['link', 'text', 'file'];
let mode = 'link';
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
  setMode('link');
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
    const found = await readFile(file);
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

$('templates').append(...TEMPLATES.map((template) => make('article', {},
  make('img', { src: `/assets/site/templates/${template.id}.webp`, alt: `A page of the template “${template.name}”`, loading: 'lazy', width: 720, height: 1018 }),
  make('div', {}, make('h3', { textContent: template.name }), make('p', { className: 'category', textContent: PURPOSES[template.purpose].name }), make('p', { textContent: template.use }),
    make('button', { type: 'button', className: 'quiet', textContent: 'Use template', onclick: () => useTemplate(template) })))));

function useTemplate(template) {
  const conversation = { title: template.title, source: '', assistant: '', messages: [{ role: 'assistant', text: template.text }], notices: [] };
  importFrom(async () => conversation, { purpose: PURPOSES[template.purpose], theme: THEMES[template.theme], draft: templateDraft(template), edit: true });
}

/* `start` opens a document type and style along with the conversation, as templates do. */
async function importFrom(read, start = {}) {
  const id = ++state.importing;
  const adding = $('add-dialog').open;
  const busy = (on) => {
    document.body.setAttribute('aria-busy', String(on));
    $('import').disabled = on;
    $('sample').disabled = on;
  };
  busy(true);
  $('paste-instead').hidden = true;
  setStatus('Reading the conversation…');
  try {
    const added = [await read()].flat();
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
    if (pictures.length) setStatus(`Loading ${count(pictures.length, 'picture')}…`);
    const images = await loadImages(pictures);
    if (id !== state.importing) return;
    if (adding) for (const [src, image] of state.conversation.images) images.set(src, image);
    else releaseImages();
    Object.assign(state, { sources, conversation: { ...details, images }, title: adding ? state.title : null, drafts: new Map() });
    if (start.draft) state.drafts.set(start.purpose.id, { draft: start.draft, first: start.draft, past: [] });
    if (start.theme) setTheme(start.theme);
    if ('purpose' in start) setPurpose(start.purpose);
    showSources();
    setStatus('Setting the pages…');
    await work.refresh();
    if (id !== state.importing) return;
    outdated();
    setStatus('');
    if (adding) $('add-dialog').close();
    else await goTo('configure');
    if (start.edit) setEditing(true);
    else $('work-title').focus({ preventScroll: true });
    prepare();
    drawThumbnails();
  } catch (err) {
    if (id !== state.importing) return;
    setStatus(err.message || 'Something went wrong.', 'error');
    $('paste-instead').hidden = mode !== 'link';
  } finally {
    if (id === state.importing) busy(false);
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
    document.querySelector('.private').href = step === 'configure' ? '/privacy' : '#privacy';
    for (const link of document.querySelectorAll('.private, footer [aria-label=About] a')) link.target = step === 'configure' ? '_blank' : ''; // leaving would lose the document
    if (step === 'import' && sampleSeen) sample.refresh(); // the style may have changed meanwhile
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
    importFrom(() => readLink(url));
  } else {
    const text = $('text').value;
    if (isBlank(text)) { setStatus('Paste some text first.', 'error'); $('text').focus(); return; }
    importFrom(async () => parsePasted(text));
  }
};
$('sample').onclick = () => importFrom(async () => SAMPLE);

$('paste-instead').onclick = () => setMode('text', true);
$('restart').onclick = async () => {
  $('url').value = '';
  $('text').value = '';
  releaseImages();
  clearTimeout(typing);
  typing = null;
  setEditing(false);
  Object.assign(state, { sources: [], conversation: null, title: null, drafts: new Map() });
  outdated();
  await goTo('import');
  setMode('link', true);
};

/* ---- title ---- */

let typing;
$('title').oninput = $('edit-title').oninput = (event) => {
  const { value } = event.target;
  for (const id of ['title', 'edit-title']) if ($(id) !== event.target) $(id).value = value;
  state.title = value.trim() || 'Untitled document';
  $('work-title').textContent = state.title;
  outdated();
  clearTimeout(typing);
  typing = setTimeout(() => { typing = null; work.refresh(); }, 350);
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

setTheme(state.theme);
setPurpose(null);
setFormat(state.format);
