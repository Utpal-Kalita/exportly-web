/* The page: import a conversation, choose title, style and format, export, download. */
import { buildModel, count, imageSources } from './document/model.js';
import { THEMES } from './document/themes.js';
import { FORMATS } from './formats/index.js';
import { layOut } from './formats/pages.js';
import { loadImages } from './load-images.js';
import { isPro } from './plan.js';
import { parsePasted } from './pasted.js';
import { SAMPLE } from './sample.js';
import { Viewer } from './viewer.js';

const $ = (id) => document.getElementById(id);
const MAX_TEXT = 3_000_000;
const make = (tag, properties = {}, ...children) => {
  const element = Object.assign(document.createElement(tag), properties);
  element.append(...children);
  return element;
};

const state = {
  theme: THEMES.professional,
  format: FORMATS[0],
  attribution: true, // only Pro can turn it off
  conversation: null, // { title, source, messages, notices, images, exportedAt }
  importing: 0, // only the latest import may show its result
  file: null
};

/* ---- documents on screen ---- */

/* Lays a conversation out in the current style and shows it; a newer request replaces an older one. */
class Preview {
  constructor(getConversation, viewers) {
    this.getConversation = getConversation;
    this.viewers = viewers;
    this.turn = 0;
  }

  refresh() {
    const turn = ++this.turn;
    this.viewers.forEach(({ element }) => element.toggleAttribute('data-busy', true));
    this.ready = (async () => {
      const model = buildModel({ ...this.getConversation(), theme: state.theme });
      const laid = await layOut(model);
      if (turn !== this.turn) { laid.dispose(); return this.ready; }
      const old = this.current;
      this.current = { model, laid };
      this.viewers.forEach((viewer) => { viewer.show(model, laid); viewer.element.removeAttribute('data-busy'); });
      if (old) old.laid.dispose();
      return this.current;
    })();
    return this.ready;
  }
}

const sample = new Preview(() => ({ ...SAMPLE, exportedAt: new Date() }), [new Viewer($('sample-viewer'))]);
const work = new Preview(() => ({ ...state.conversation, attribution: state.attribution || !isPro() }), [new Viewer($('work-viewer')), new Viewer($('dialog-viewer'))]);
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
  if (sampleSeen) sample.refresh();
  if (state.conversation) { work.refresh(); prepare(); }
}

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
  if (state.file) URL.revokeObjectURL(state.file);
  state.file = null;
  exporting++;
  showOutput('export');
}

/* ---- import ---- */

let mode = 'link';
function setMode(which, focus) {
  mode = which;
  for (const name of ['link', 'text']) {
    $('tab-' + name).setAttribute('aria-selected', String(name === which));
    $('tab-' + name).tabIndex = name === which ? 0 : -1;
    $('panel-' + name).hidden = name !== which;
  }
  setStatus('');
  $('paste-instead').hidden = true;
  if (focus) $(which === 'link' ? 'url' : 'text').focus();
}
for (const name of ['link', 'text']) {
  $('tab-' + name).onclick = () => setMode(name);
  $('tab-' + name).onkeydown = (event) => {
    if (!['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
    setMode(name === 'link' ? 'text' : 'link');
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
  if (!clean) { setStatus('The clipboard is empty.', 'error'); return; }
  const link = /https?:\/\/(?:www\.)?(?:chatgpt\.com|chat\.openai\.com)\/\S+/.exec(clean);
  if (link && clean.length < link[0].length + 120) { setMode('link'); $('url').value = link[0]; $('url').focus(); }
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

async function importFrom(read) {
  const id = ++state.importing;
  const busy = (on) => {
    document.body.setAttribute('aria-busy', String(on));
    $('import').disabled = on;
    $('sample').disabled = on;
  };
  busy(true);
  $('paste-instead').hidden = true;
  setStatus('Reading the conversation…');
  try {
    const conversation = await read();
    if (conversation.messages.reduce((sum, message) => sum + message.text.length, 0) > MAX_TEXT) {
      throw new Error('That conversation has more than 3 million characters. Paste it in parts instead.');
    }
    const details = { ...conversation, exportedAt: new Date() };
    const sources = imageSources(buildModel(details));
    if (sources.length) setStatus(`Loading ${count(sources.length, 'picture')}…`);
    const images = await loadImages(sources);
    if (id !== state.importing) return;
    releaseImages();
    state.conversation = { ...details, images };
    setStatus('Setting the pages…');
    const { model, laid } = await work.refresh();
    if (id !== state.importing) return;
    const words = conversation.messages.reduce((sum, message) => sum + message.text.split(/\s+/).filter(Boolean).length, 0);
    $('title').value = conversation.title;
    $('work-title').textContent = conversation.title;
    $('work-meta').textContent = `${count(conversation.messages.length, 'message')}, ${words.toLocaleString('en')} words, ${count(laid.pages.length, 'page')}`;
    $('notices').replaceChildren(...model.notices.map((notice) => make('li', { textContent: notice })));
    $('notices').hidden = !model.notices.length;
    outdated();
    setStatus('');
    await goTo('configure');
    $('work-title').focus({ preventScroll: true });
    prepare();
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
    for (const button of document.querySelectorAll('[data-needs-import]')) button.hidden = !state.conversation;
    $('to-tool').hidden = Boolean(state.conversation);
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
    importFrom(() => readLink(url));
  } else {
    const text = $('text').value;
    if (!text.trim()) { setStatus('Paste some text first.', 'error'); $('text').focus(); return; }
    importFrom(async () => parsePasted(text));
  }
};
$('sample').onclick = () => importFrom(async () => SAMPLE);
$('paste-instead').onclick = () => setMode('text', true);
$('restart').onclick = async () => {
  $('url').value = '';
  $('text').value = '';
  releaseImages();
  state.conversation = null;
  outdated();
  await goTo('import');
  setMode('link', true);
};

/* ---- title ---- */

let typing;
$('title').oninput = () => {
  const title = $('title').value.trim() || 'Untitled conversation';
  state.conversation = { ...state.conversation, title };
  $('work-title').textContent = title;
  outdated();
  clearTimeout(typing);
  typing = setTimeout(() => { typing = null; work.refresh(); }, 350);
};

/* ---- preview ---- */

for (const button of document.querySelectorAll('[data-preview]')) {
  button.onclick = () => {
    $('dialog-title').textContent = state.conversation.title;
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
setFormat(state.format);
for (const button of document.querySelectorAll('[data-needs-import]')) button.hidden = true;
