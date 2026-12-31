/* "Save" and "Copy link" on a tool's page, and the note that it was used. Kept in this browser only. */
import { load, save } from './store.js';

const RECENT = 6;
export const favourites = () => load('favourites', []).filter((path) => typeof path === 'string');
export const recent = () => load('recent', []).filter((path) => typeof path === 'string');
export function toggleFavourite(path) {
  const now = favourites();
  const saved = !now.includes(path);
  save('favourites', saved ? [...now, path] : now.filter((entry) => entry !== path));
  return saved;
}

export function mountActions() {
  const bar = document.querySelector('[data-actions]');
  if (!bar) return;
  const path = bar.dataset.actions;
  const [keep, share] = bar.querySelectorAll('button');
  const label = () => { const saved = favourites().includes(path); keep.setAttribute('aria-pressed', String(saved)); keep.textContent = saved ? 'Saved' : 'Save'; };
  keep.onclick = () => { toggleFavourite(path); label(); };
  label();
  share.onclick = async () => {
    const url = location.origin + path; // never with #link=, which may hold a private address
    if (matchMedia('(pointer:coarse)').matches && navigator.share) {
      try { await navigator.share({ title: document.title, url }); } catch (err) { /* closed again */ }
      return;
    }
    try { await navigator.clipboard.writeText(url); share.textContent = 'Link copied'; } catch (err) { share.textContent = 'Copy the address above'; }
    setTimeout(() => { share.textContent = 'Copy link'; }, 1800);
  };
  document.addEventListener('tool-used', () => save('recent', [path, ...recent().filter((entry) => entry !== path)].slice(0, RECENT)));
}
