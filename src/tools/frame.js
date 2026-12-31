/* What every tool page shares: text or a file coming in, work in the background, and a result to copy or download. */
import { mountActions } from '../actions.js';

export const $ = (id) => document.getElementById(id);
export const make = (tag, properties = {}, ...children) => {
  const node = Object.assign(document.createElement(tag), properties);
  node.append(...children);
  return node;
};
export const number = (value) => value.toLocaleString('en');
export const size = (bytes) => (bytes < 1e6 ? `${Math.max(1, Math.round(bytes / 1e3))} KB` : `${(bytes / 1e6).toFixed(1)} MB`);

export function setStatus(text, kind = '') {
  $('status').textContent = text;
  $('status').dataset.kind = kind;
}
const used = () => document.dispatchEvent(new Event('tool-used'));

/* ---- background work ---- */

let worker;
const pending = new Map();
let last = 0;
const settle = (problem) => { for (const { reject } of pending.values()) reject(new Error(problem)); pending.clear(); };
export function run(job, input) {
  if (!worker) {
    worker = new Worker('/assets/app/worker.js', { type: 'module' });
    worker.onmessage = ({ data: { id, result, error } }) => {
      const waiting = pending.get(id);
      pending.delete(id);
      if (error) waiting.reject(new Error(error)); else waiting.resolve(result);
    };
    worker.onerror = () => { worker.terminate(); worker = null; settle('This could not be finished. Reload the page and try again, or use a smaller file.'); };
  }
  last += 1;
  const id = last;
  worker.postMessage({ id, job, input });
  return new Promise((resolve, reject) => pending.set(id, { resolve, reject }));
}

/* ---- text coming in ---- */

const LARGEST = 20e6;
const SHOWN = 200e3; // a text field with more than this makes the page slow

/* Calls `work(text)` shortly after every change. work returns a promise; only the newest one counts. */
export function takeText({ work, empty, sample }) {
  const field = $('input');
  let whole = null; // the text of a file that is too long to show
  let timer;
  let turn = 0;
  const text = () => (whole === null ? field.value : whole);
  async function start() {
    clearTimeout(timer);
    turn += 1;
    const mine = turn;
    const current = text();
    $('clear').disabled = !current;
    if (!current.trim()) { setStatus(''); empty(); return; }
    const slow = setTimeout(() => { if (mine === turn) setStatus('Working...'); }, 300);
    try {
      const show = await work(current);
      if (mine === turn) { show(); if (whole === null) setStatus(''); else setStatus(note); used(); }
    } catch (err) {
      if (mine === turn) { empty(); setStatus(err.message, 'error'); }
    } finally { clearTimeout(slow); }
  }
  let note = '';
  const replace = (value, message = '') => {
    whole = value.length > SHOWN ? value : null;
    field.value = whole === null ? value : value.slice(0, SHOWN);
    field.readOnly = whole !== null;
    note = message;
    start();
  };
  async function open(file) {
    if (file.size > LARGEST) { setStatus(`${file.name} has ${size(file.size)}. The limit is ${size(LARGEST)}.`, 'error'); return; }
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      const utf16 = bytes[0] === 0xff && bytes[1] === 0xfe ? 'utf-16le' : bytes[0] === 0xfe && bytes[1] === 0xff ? 'utf-16be' : null;
      const value = new TextDecoder(utf16 || 'utf-8', { fatal: true }).decode(bytes);
      if (value.includes('\u0000')) throw new Error('not text');
      if (!value.trim()) { setStatus(`${file.name} is empty.`, 'error'); return; }
      replace(value, `Showing the start of ${file.name} (${size(file.size)}). The whole file is used.`);
    } catch (err) { setStatus(`${file.name} is not a plain text file, so it cannot be read here.`, 'error'); }
  }
  field.oninput = () => { clearTimeout(timer); timer = setTimeout(start, 200); };
  $('open').onchange = (event) => { const [file] = event.target.files; event.target.value = ''; if (file) open(file); };
  $('clear').onclick = () => { replace(''); field.focus(); };
  $('sample').onclick = () => replace(sample);
  const area = $('utility');
  let inside = 0;
  const files = (event) => [...event.dataTransfer.types].includes('Files');
  area.addEventListener('dragenter', (event) => { if (files(event)) { inside += 1; area.dataset.drop = ''; } });
  area.addEventListener('dragleave', (event) => { if (files(event)) { inside -= 1; if (!inside) delete area.dataset.drop; } });
  area.addEventListener('dragover', (event) => { if (files(event)) event.preventDefault(); });
  area.addEventListener('drop', (event) => {
    if (!files(event)) return;
    event.preventDefault();
    inside = 0;
    delete area.dataset.drop;
    if (event.dataTransfer.files.length > 1) setStatus('Drop one file at a time.', 'error');
    else if (event.dataTransfer.files[0]) open(event.dataTransfer.files[0]);
  });
  start();
  return {
    again: start,
    /* Puts the cursor at a place in the text, if that part is shown. */
    goTo(index) { if (index > field.value.length) return; field.focus(); field.setSelectionRange(index, index + 1); }
  };
}

/* ---- results going out ---- */

export async function copy(button, text) {
  const label = button.dataset.label || button.textContent;
  button.dataset.label = label;
  try { await navigator.clipboard.writeText(text); button.textContent = 'Copied'; } catch (err) { setStatus('Your browser did not allow copying. Select the text and copy it with the keyboard.', 'error'); return; }
  setTimeout(() => { button.textContent = label; }, 1600);
}
export function download(text, name, type) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  make('a', { href: url, download: name }).click();
  setTimeout(() => URL.revokeObjectURL(url), 30e3);
}

mountActions();
