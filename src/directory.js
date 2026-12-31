/* The lists of tools: search, categories, saved and recently used ones. The lists themselves are in the page. */
import { favourites, recent, toggleFavourite } from './actions.js';

const plain = (text) => text.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '');
const matcher = (query) => {
  const words = plain(query).split(/\s+/).filter(Boolean);
  return (item) => words.every((word) => plain(`${item.textContent} ${item.dataset.words}`).includes(word));
};
const found = (count) => (count ? `${count} tool${count === 1 ? '' : 's'}` : 'No tool matches that');

/* The start page: a short list that becomes the results. */
const quick = document.getElementById('quick');
if (quick) {
  const input = quick.querySelector('input');
  const items = [...quick.querySelectorAll('li')];
  const first = new Set(items.filter((item) => !item.hidden));
  const heading = document.getElementById('quick-heading');
  const usual = heading.textContent;
  input.oninput = () => {
    const query = input.value.trim();
    const matches = matcher(query);
    let count = 0;
    for (const item of items) { item.hidden = query ? !matches(item) : !first.has(item); if (!item.hidden) count += 1; }
    heading.textContent = query ? found(count) : usual;
    document.getElementById('quick-none').hidden = count > 0;
  };
  quick.onsubmit = (event) => {
    event.preventDefault();
    const item = input.value.trim() && items.find((entry) => !entry.hidden);
    if (item) item.querySelector('a').click();
  };
  if (input.value) input.oninput();
}

/* The directory. */
const directory = document.getElementById('directory');
const groups = [...directory.querySelectorAll('[data-group]')];
const all = groups.flatMap((group) => [...group.querySelectorAll('li')]);
const buttons = [...directory.querySelectorAll('[data-category]')];
const search = document.getElementById('directory-search');
let category = '';

function show() {
  const matches = matcher(search ? search.value : '');
  let count = 0;
  for (const group of groups) {
    let here = 0;
    for (const item of group.querySelectorAll('li')) { item.hidden = !matches(item) || Boolean(category && group.dataset.group !== category); if (!item.hidden) here += 1; }
    group.hidden = !here;
    count += here;
  }
  for (const button of buttons) button.setAttribute('aria-pressed', String(button.dataset.category === category));
  if (search) {
    document.getElementById('directory-count').textContent = found(count);
    document.getElementById('directory-none').hidden = count > 0;
  }
}
for (const button of buttons) button.onclick = () => { category = button.dataset.category; show(); };
if (search) search.oninput = show;

function showStars() {
  const saved = favourites();
  for (const star of directory.querySelectorAll('[data-star]')) star.setAttribute('aria-pressed', String(saved.includes(star.dataset.star)));
}
/* "Your tools": saved ones first, then those used lately. */
function showYours() {
  const saved = favourites();
  const paths = [...new Set([...saved, ...recent()])];
  const items = paths.map((path) => all.find((item) => item.querySelector('a').getAttribute('href') === path)).filter(Boolean);
  const yours = document.getElementById('yours');
  yours.hidden = !items.length;
  yours.querySelector('ul').replaceChildren(...items.map((item) => { const copy = item.cloneNode(true); copy.hidden = false; return copy; }));
  showStars();
}
directory.addEventListener('click', (event) => {
  const star = event.target.closest('[data-star]');
  if (!star) return;
  const path = star.dataset.star;
  const inYours = Boolean(star.closest('#yours'));
  toggleFavourite(path);
  showYours();
  if (inYours) (directory.querySelector(`#yours [data-star="${path}"]`) || directory.querySelector(`[data-group] [data-star="${path}"]`)).focus();
});
document.getElementById('forget').onclick = () => {
  for (const key of ['favourites', 'recent']) localStorage.removeItem(`exportly:${key}`);
  showYours();
  buttons[0]?.focus();
};
window.addEventListener('pageshow', showYours); // also when the visitor comes back with the back button
if (search && search.value) show();
