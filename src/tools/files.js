/* What the file tools share: choosing files, their list and order, progress, and the finished file. */
import { $, download, make, setStatus, size, used } from './frame.js';
import { runner } from './run.js';
import { count } from '../count.js';

export const work = runner('/assets/app/pdf-worker.js');
work.start(); // now, so that the tool also works when the connection is gone
const LARGEST = 300e6;
const ICONS = { up: 'M10 16V4m-5 5 5-5 5 5', down: 'M10 4v12m-5-5 5 5 5-5', remove: 'm5 5 10 10M15 5 5 15' };
function icon(kind, label, onclick) {
  const button = make('button', { type: 'button', onclick });
  button.setAttribute('aria-label', label);
  button.innerHTML = `<svg viewBox="0 0 20 20" width="20" height="20" aria-hidden="true"><path d="${ICONS[kind]}" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
  return button;
}
export const PDF = (file) => /\.pdf$/i.test(file.name) || file.type === 'application/pdf';

/* many: several files in an order. inspect(entry) reads a file ahead and returns what to say about it.
 * least: how many files the tool needs. picture: show what is in the file. Returns { files, entries, changed }. */
export function takeFiles({ accepts, refuse, many = false, least = 1, inspect = null, picture = false, changed = () => {} }) {
  let entries = [];
  const total = () => entries.reduce((sum, { file }) => sum + file.size, 0);
  const ready = () => entries.length >= least && entries.every(({ state }) => state === 'good');
  function update() {
    hideResult();
    $('start').disabled = !ready();
    $('options').hidden = !entries.length;
    $('chosen').hidden = !entries.length;
    $('drop').hidden = !many && entries.length > 0;
    if (many) {
      $('drop').classList.toggle('more', entries.length > 0);
      $('chosen-facts').textContent = entries.length ? `${count(entries.length, 'file')}, ${size(total())}` : '';
      $('sort').hidden = entries.length < 2;
    }
    const bad = entries.some(({ state }) => state === 'bad');
    if (bad) setStatus(many ? 'Remove the file that cannot be used to go on.' : '', 'error');
    else setStatus(entries.length && entries.length < least ? 'Add at least one more file.' : '');
    changed(entries);
  }
  function draw() {
    $('files').replaceChildren(...entries.map((entry, i) => {
      const { file } = entry;
      const move = (by) => () => {
        entries.splice(i, 1);
        entries.splice(i + by, 0, entry);
        draw();
        update();
        const buttons = $('files').children[i + by].querySelectorAll('button');
        const same = buttons[by < 0 ? 0 : 1];
        (same.disabled ? buttons[by < 0 ? 1 : 0] : same).focus();
      };
      const buttons = make('div', { className: 'file-buttons' });
      if (many) {
        const up = icon('up', `Move ${file.name} up`, move(-1));
        const down = icon('down', `Move ${file.name} down`, move(1));
        up.disabled = i === 0;
        down.disabled = i === entries.length - 1;
        buttons.append(up, down);
      }
      buttons.append(icon('remove', `Remove ${file.name}`, () => {
        if (entry.url) URL.revokeObjectURL(entry.url);
        entries.splice(i, 1);
        draw();
        update();
        const next = $('files').children[Math.min(i, entries.length - 1)];
        (next ? next.querySelector('.file-buttons button:last-child') : $('open')).focus();
      }));
      const item = make('li', { className: entry.state === 'bad' ? 'bad' : '' });
      if (picture) item.append(make('img', { src: entry.url, alt: '', onerror: ({ target }) => { target.style.visibility = 'hidden'; } }));
      item.append(make('div', { className: 'file-name' }, make('strong', { textContent: file.name }), make('span', { textContent: entry.note || size(file.size) })), buttons);
      return item;
    }));
  }
  async function look(entry) {
    try {
      const note = await inspect(entry);
      entry.state = 'good';
      entry.note = `${note}, ${size(entry.file.size)}`;
    } catch (err) { entry.state = 'bad'; entry.note = err.message; }
    if (!entries.includes(entry)) return;
    draw();
    update();
  }
  function add(list) {
    const files = [...list];
    if (!files.length || !$('progress').hidden) return;
    const wrong = files.filter((file) => !accepts(file));
    const good = files.filter(accepts);
    if (!many && good.length > 1) { setStatus('Choose one file. This tool works on one at a time.', 'error'); return; }
    if ((many ? total() : 0) + good.reduce((sum, file) => sum + file.size, 0) > LARGEST) { setStatus(`Together the files can have up to ${size(LARGEST)}.`, 'error'); return; }
    const fresh = good.map((file) => ({ file, state: inspect ? 'reading' : 'good', note: inspect ? 'Reading...' : '', url: picture ? URL.createObjectURL(file) : null }));
    entries = many ? [...entries, ...fresh] : fresh.length ? fresh : entries;
    if (fresh.length) { draw(); update(); }
    if (wrong.length) setStatus(`${wrong.map(({ name }) => name).slice(0, 3).join(', ')}${wrong.length > 3 ? ` and ${wrong.length - 3} more` : ''}: ${refuse}`, 'error');
    if (inspect) for (const entry of fresh) look(entry);
  }
  $('open').onchange = ({ target }) => { const files = [...target.files]; target.value = ''; add(files); };
  if (many) $('sort').onclick = () => { entries.sort((a, b) => a.file.name.localeCompare(b.file.name, undefined, { numeric: true })); draw(); update(); };
  const area = $('utility');
  const carries = (event) => [...event.dataTransfer.types].includes('Files');
  let inside = 0;
  area.addEventListener('dragenter', (event) => { if (carries(event)) { inside += 1; area.dataset.drop = ''; } });
  area.addEventListener('dragleave', (event) => { if (carries(event)) { inside -= 1; if (!inside) delete area.dataset.drop; } });
  addEventListener('dragover', (event) => { if (carries(event)) event.preventDefault(); });
  addEventListener('drop', (event) => { // anywhere on the page: a miss would open the file and lose the list
    if (!carries(event)) return;
    event.preventDefault();
    inside = 0;
    delete area.dataset.drop;
    add(event.dataTransfer.files);
  });
  for (const field of $('options').querySelectorAll('input,select')) field.addEventListener('input', hideResult);
  update();
  return { files: () => entries.map(({ file }) => file) };
}

/* ---- the work and its result ---- */

function hideResult() { $('ready').hidden = true; }
function busy(on) {
  $('progress').hidden = $('cancel').hidden = !on;
  $('start').hidden = on;
  $('files').inert = $('options').inert = $('drop').inert = on;
  if ($('sort')) $('sort').disabled = on;
}

/* go() returns { blob, name, facts, notes }; it gets a function that reports progress from 0 to 1. */
export function onStart(go) {
  let stopped = false;
  $('start').onclick = async () => {
    hideResult();
    setStatus('');
    busy(true);
    stopped = false;
    $('progress').value = 0;
    $('cancel').focus();
    try {
      const { blob, name, facts, notes = [] } = await go((done) => { $('progress').value = done; });
      $('ready-name').textContent = name;
      $('ready-facts').textContent = facts;
      $('ready-notes').replaceChildren(...notes.map((textContent) => make('li', { textContent })));
      $('download').onclick = () => download(blob, name, blob.type);
      busy(false);
      $('ready').hidden = false;
      $('download').focus();
      used();
    } catch (err) {
      busy(false);
      if (stopped) setStatus('Stopped.'); else setStatus(err.message, 'error');
      $('start').focus();
    }
  };
  $('cancel').onclick = () => { stopped = true; work.stop('Stopped.'); };
}
