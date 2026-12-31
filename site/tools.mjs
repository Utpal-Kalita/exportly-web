/* Every tool of Exportly, in one list. The tools directory, the search, the start page, the footer, the sitemap and
 * llms.txt are made from it. A tool is listed only when it works: add its page and its code first, then its entry here.
 *
 *   category   a key of CATEGORIES
 *   words      what people may search for that the name and the description do not say
 *   pick       shown on the start page before anybody searches
 *   fresh      marked as new; remove it from older tools when you add one
 *
 * The tools with an `ui` are small pages of their own (src/tools/). The others are the document exporter, set up for
 * one use (landing.mjs). */
import { LANDING } from './landing.mjs';

export const CATEGORIES = {
  documents: ['Documents', 'Turn conversations and Markdown into files you can share, print or edit.'],
  study: ['AI and study', 'Put the answers you collected in an order you can learn from or build on.'],
  data: ['Text and data', 'Count, check and tidy up text and JSON.']
};

const LISTED = {
  '/chatgpt-to-pdf': { category: 'documents', pick: true, words: 'export save download chat conversation gpt openai print' },
  '/chatgpt-to-word': { category: 'documents', pick: true, words: 'docx microsoft google docs export chat conversation gpt edit' },
  '/ai-to-pdf': { category: 'documents', words: 'claude gemini chatgpt copilot conversation export' },
  '/markdown-to-pdf': { category: 'documents', pick: true, fresh: true, words: 'md readme convert docx word export' },
  '/ai-to-ebook': { category: 'documents', words: 'book chapters cover several conversations' },
  '/ai-document-generator': { category: 'study', pick: true, words: 'report proposal research paper meeting notes template cheat sheet guide' },
  '/ai-study-notes': { category: 'study', words: 'learn exam revision summary student school university' }
};

const field = (label, accept) => `
  <div class="field-head">
    <label for="input">${label}</label>
    <div><label class="open">Open a file<input type="file" id="open" accept="${accept}"></label><button type="button" class="plain" id="sample">Example</button><button type="button" class="plain" id="clear" disabled>Clear</button></div>
  </div>
  <textarea id="input" spellcheck="false" autocomplete="off" autocapitalize="off" aria-describedby="status"></textarea>
  <p id="status" role="status"></p>`;
const TEXT_FILES = '.txt,.md,.markdown,.csv,.html,.json,.srt,.tex,text/*';
const counts = (items) => `
  <dl class="counts">${items.map(([id, label]) => `
    <div><dt>${label}</dt><dd id="count-${id}">0</dd></div>`).join('')}
  </dl>`;
const limit = (name, most, count = 'characters') => `
      <li data-limit="${most}" data-count="${count}"><span id="limit-${name.toLowerCase().replace(/\W+/g, '-')}">${name}</span><meter min="0" max="1" value="0" aria-labelledby="limit-${name.toLowerCase().replace(/\W+/g, '-')}"></meter><span class="left">${most.toLocaleString('en')} left</span></li>`;

const SMALL = [
  {
    path: '/word-counter', name: 'Word counter', use: 'Words, sentences and reading time', category: 'data', pick: true, fresh: true,
    words: 'count essay length characters paragraphs speech minutes',
    title: 'Word counter with reading time and top words | Exportly',
    description: 'Count the words, sentences and paragraphs of a text or file, see how long it takes to read or say aloud, and find the words you repeat most.',
    heading: 'Word counter',
    lede: 'Paste a text or open a file. The counts change as you type. Free, with no account.',
    ui: 'words',
    page: `
<div class="panes counter">
  <div>${field('Text', TEXT_FILES)}
  </div>
  <div class="result">${counts([['words', 'Words'], ['characters', 'Characters'], ['sentences', 'Sentences'], ['paragraphs', 'Paragraphs'], ['reading', 'To read'], ['aloud', 'To say aloud']])}
    <div id="top" hidden><h2>Words you repeat</h2><ol id="top-words"></ol></div>
  </div>
</div>`,
    steps: ['How to count the words of a text', [
      ['Add the text', 'Type, paste, or open a .txt or .md file. You can also drop the file on the page.'],
      ['Read the counts', 'They change while you type, so you can shorten a text until it fits.'],
      ['Check your habits', 'The list of repeated words shows what you may want to say in another way.']]],
    body: `
<section class="split text wrap">
  <h2>How the words are counted</h2>
  <div>
    <p>A word is anything between two spaces that has a letter or a digit in it. “Well-known” and “don't” are one word each. Word and Google Docs count in the same way, so the numbers should be the same or very close.</p>
    <p>Chinese, Japanese and Thai do not put spaces between words. There, your browser's own word list decides where a word ends, so treat the number as an estimate.</p>
    <p>The times use average speeds of adults who read English: 238 words a minute in silence and 183 aloud. They come from <a href="https://doi.org/10.1016/j.jml.2019.104047">a review of 190 studies by Marc Brysbaert</a>. For a talk with pauses, plan more time.</p>
  </div>
</section>`,
    faq: [
      ['Is my text uploaded?', 'No. The counting happens in your browser. The text is not sent anywhere and is gone when you close the page.'],
      ['Can I count the words of a PDF or Word file?', 'Not here. This page reads plain text files such as .txt and .md. Copy the text out of the PDF or Word file and paste it.'],
      ['Which words are in the list of repeated words?', 'Words of four letters or more that appear at least twice, at most ten of them. Short words such as “the” would otherwise always be at the top.'],
      ['How long can a text be?', 'A file can have up to 20 MB, which is far more than a long book.']],
    related: ['/character-counter', '/markdown-to-pdf', '/ai-study-notes']
  },
  {
    path: '/character-counter', name: 'Character counter', use: 'Characters, bytes and what still fits in a post', category: 'data', fresh: true,
    words: 'count letters length twitter tweet x sms instagram linkedin youtube limit bytes utf-8',
    title: 'Character counter for posts, SMS and forms | Exportly',
    description: 'Count characters with and without spaces, and see how much still fits in an X post, a text message, a LinkedIn post or a YouTube title.',
    heading: 'Character counter',
    lede: 'See how long a text is and where it still fits. Free, with no account.',
    ui: 'characters',
    page: `
<div class="panes counter">
  <div>${field('Text', TEXT_FILES)}
  </div>
  <div class="result">${counts([['characters', 'Characters'], ['visible', 'Without spaces'], ['letters', 'Letters'], ['digits', 'Digits'], ['punctuation', 'Punctuation'], ['spaces', 'Spaces'], ['lines', 'Lines'], ['bytes', 'Bytes in UTF-8'], ['units', 'JavaScript length']])}
    <h2>What still fits</h2>
    <ul class="limits">${limit('Post on X', 280, 'post')}${limit('Text message', 160, 'sms')}${limit('YouTube title', 100)}${limit('Instagram caption', 2200)}${limit('LinkedIn post', 3000)}
    </ul>
  </div>
</div>`,
    steps: ['How to use it', [
      ['Add the text', 'Type or paste it, or open a plain text file.'],
      ['Look at the limits', 'Each line shows how many characters are left, or how many are too many.'],
      ['Shorten the text here', 'Edit it in the field until it fits, then copy it to where it belongs.']]],
    body: `
<section class="split text wrap">
  <h2>Why two counters can disagree</h2>
  <div>
    <p>One emoji can be made of several parts. This page counts it as one character, because you see one. Programs often count the parts, which is why a form may refuse a text that looks short enough. The JavaScript length and the bytes show those numbers.</p>
    <p>X has its own rule. Every web address counts as 23 characters, however long it is. An emoji and a Chinese, Japanese or Korean character count as two.</p>
    <p>A text message holds 160 characters of a small basic alphabet. A single character outside it, such as an emoji or a curly quote, makes the limit 70 for the whole message. Longer messages are cut into parts of 153 or 67 characters, and your provider may charge for each part.</p>
  </div>
</section>`,
    faq: [
      ['Do line breaks count?', 'Not in “Characters”. They do count in the JavaScript length and in the bytes, and in posts and messages.'],
      ['Are the limits up to date?', 'They are the limits for normal accounts that we know of. Services change them, and paid accounts often have higher ones, so the service itself has the last word.'],
      ['Is my text uploaded?', 'No. It stays in your browser and is not kept when you close the page.']],
    related: ['/word-counter', '/json-formatter', '/markdown-to-pdf']
  },
  {
    path: '/json-formatter', name: 'JSON formatter', use: 'Indent, sort or shorten JSON', category: 'data', pick: true, fresh: true,
    words: 'beautify pretty print minify indent developer api code',
    title: 'JSON formatter that keeps every number exact | Exportly',
    description: 'Format JSON with two spaces, four spaces or tabs, sort its keys, or put it on one line. Long numbers stay exact, and nothing leaves your browser.',
    heading: 'JSON formatter',
    lede: 'Paste JSON to make it readable, or put it on one line. Free, with no account.',
    ui: 'json', wide: true,
    page: `
<div class="panes">
  <div>${field('JSON', '.json,.geojson,.webmanifest,.map,.txt,application/json')}
  </div>
  <div class="result">
    <div class="field-head"><p id="verdict" role="status"></p><div><button type="button" class="plain" id="copy" disabled>Copy</button><button type="button" class="plain" id="download" disabled>Download</button></div></div>
    <textarea id="output" readonly spellcheck="false" aria-label="Formatted JSON"></textarea>
    <p id="cut" hidden>This is the start of the result. Copy and Download give you all of it.</p>
    <div id="details"></div>
    <div class="choices"><label>Layout <select id="indent"><option value="2">2 spaces</option><option value="4">4 spaces</option><option value="tab">Tabs</option><option value="none">One line</option></select></label><label class="option"><input type="checkbox" id="sort"><span>Sort names A to Z</span></label></div>
  </div>
</div>`,
    steps: ['How to format JSON', [
      ['Paste it or open a file', 'The result appears at once. If something is wrong, you see the place and the reason.'],
      ['Choose the layout', 'Two spaces, four spaces, tabs, or everything on one line to save room.'],
      ['Copy or download', 'You get the same data in a new layout, as text or as a .json file.']]],
    body: `
<section class="split text wrap">
  <h2>Only the layout changes</h2>
  <div>
    <p>Many formatters read the data into memory and write it out again. That can change it: 12345678901234567890 becomes 12345678901234567000, 1.0 becomes 1, and a repeated name disappears.</p>
    <p>This one works on the text itself. Numbers, escapes such as \\u00e9 and repeated names stay as you wrote them. Only the spaces and line breaks between them are new, and the order of the names if you choose to sort.</p>
  </div>
</section>`,
    faq: [
      ['How large can a file be?', 'Up to 20 MB. A long result is shown in part, but Copy and Download give you all of it.'],
      ['Does it repair broken JSON?', 'No. It shows where the first problem is and what to change. Repairs would be guesses about your data.'],
      ['Does it accept comments or a comma at the end?', 'No. JSON does not allow them, even though some programs do. The message tells you where they are.'],
      ['Is my data uploaded?', 'No. It is read in your browser and never sent, so you can use it for data from work. It is gone when you close the page.']],
    related: ['/json-validator', '/character-counter', '/markdown-to-pdf']
  },
  {
    path: '/json-validator', name: 'JSON validator', use: 'Find the exact place of an error', category: 'data', fresh: true,
    words: 'check lint syntax error parse invalid developer api',
    title: 'JSON validator: find and understand the error | Exportly',
    description: 'Check JSON and see the line, the column and the reason for an error in plain words. It also warns about names that are in an object twice.',
    heading: 'JSON validator',
    lede: 'Find out whether JSON is valid, and if not, what to change and where. Free, with no account.',
    ui: 'json',
    page: `
<div class="panes counter">
  <div>${field('JSON', '.json,.geojson,.webmanifest,.map,.txt,application/json')}
  </div>
  <div class="result"><p id="verdict" role="status"></p><div id="details"></div></div>
</div>`,
    steps: ['How to check JSON', [
      ['Paste it or open a file', 'It is checked against the JSON standard, RFC 8259, while you type.'],
      ['Read the message', 'It names the line and column and says what is missing or not allowed.'],
      ['Go to the place', 'The button selects it in your text. Correct it, and the check runs again.']]],
    body: `
<section class="split text wrap">
  <h2>The errors people meet most</h2>
  <div>
    <dl>
      <dt>A comma after the last item</dt><dd><code>[1, 2, ]</code> is fine in JavaScript and Python, but not in JSON.</dd>
      <dt>Single quotes</dt><dd>Names and text need double quotes: <code>{"name": "Ada"}</code>.</dd>
      <dt>Words from Python</dt><dd><code>True</code>, <code>False</code> and <code>None</code> are written <code>true</code>, <code>false</code> and <code>null</code>.</dd>
      <dt>Curly quotes</dt><dd>Word processors and some chat apps replace straight quotes by curly ones when you copy code.</dd>
      <dt>Comments</dt><dd>JSON has none. Some programs accept them in settings files, but other programs will refuse the file.</dd>
    </dl>
  </div>
</section>`,
    faq: [
      ['Why is a repeated name only a warning?', 'The standard says names should be unique, but does not forbid it. Most programs keep the last one and lose the others, so it is nearly always a mistake.'],
      ['Does it check a JSON Schema?', 'No. It checks whether the text is valid JSON, not whether it has the fields your program expects.'],
      ['Why does it show one error at a time?', 'After the first error, everything that follows is a guess. Correct it and you see the next one, if there is one.'],
      ['Is my data uploaded?', 'No. It is checked in your browser and never sent.']],
    related: ['/json-formatter', '/word-counter', '/character-counter']
  }
];

export const TOOLS = [
  ...Object.entries(LISTED).map(([path, entry]) => {
    const page = LANDING.find((landing) => landing.path === path);
    if (!page) throw new Error(`There is no page ${path}`);
    return { ...page, ...entry };
  }),
  ...SMALL
];
for (const { path } of LANDING) if (!LISTED[path]) throw new Error(`${path} is missing in site/tools.mjs`);
