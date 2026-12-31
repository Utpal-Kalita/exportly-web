/* The start of every small tool page. Each tool's own code is loaded only on its page. */
const PAGES = {
  words: () => import('./tools/words-page.js'),
  characters: () => import('./tools/characters-page.js'),
  ...Object.fromEntries(['pdf-merge', 'pdf-split', 'pdf-compress', 'pdf-pictures'].map((name) => [name, () => import('./tools/pdf-page.js')])),
  json: () => import('./tools/json-page.js')
};
PAGES[document.getElementById('utility').dataset.tool]();
