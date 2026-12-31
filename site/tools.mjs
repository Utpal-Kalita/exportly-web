/* Every tool of Exportly, in one list. The tools directory, the search, the start page, the footer, the sitemap and
 * llms.txt are made from it. A tool is listed only when it works: add its page and its code first, then its entry here.
 *
 *   category   a key of CATEGORIES
 *   words      what people may search for that the name and the description do not say
 *   blob       the page shows pictures from the visitor's own files
 *   pick       shown on the start page before anybody searches
 *   fresh      marked as new; remove it from older tools when you add one
 *
 * The tools with an `ui` are small pages of their own (src/tools/). The others are the document exporter, set up for
 * one use (landing.mjs). */
import { LANDING } from './landing.mjs';

export const CATEGORIES = {
  documents: ['Documents', 'Turn conversations and Markdown into files you can share, print or edit.'],
  pdf: ['PDF files', 'Join, split and shrink PDF files, or make one from pictures.'],
  study: ['AI and study', 'Put the answers you collected in an order you can learn from or build on.'],
  data: ['Text and data', 'Count, check and tidy up text and JSON.']
};

const LISTED = {
  '/chatgpt-to-pdf': { category: 'documents', pick: true, words: 'export save download chat conversation gpt openai print' },
  '/chatgpt-to-word': { category: 'documents', pick: true, words: 'docx microsoft google docs export chat conversation gpt edit' },
  '/ai-to-pdf': { category: 'documents', words: 'claude gemini chatgpt copilot conversation export' },
  '/markdown-to-pdf': { category: 'documents', pick: true, words: 'md readme convert docx word export' },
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

/* The frame of a tool that takes files; src/tools/files.js brings it to life. */
const fileTool = ({ choose, hint, accept, many = false, options, action }) => `
  <label class="drop" id="drop"><input type="file" id="open" accept="${accept}"${many ? ' multiple' : ''} aria-describedby="status"><strong>${choose}</strong><span>${hint}</span></label>
  <div id="chosen" hidden>${many ? `
    <div class="field-head"><p id="chosen-facts"></p><div><button type="button" class="plain" id="sort">Sort by name</button></div></div>` : ''}
    <ol id="files"></ol>
  </div>
  <div id="options" hidden>${options}
  </div>
  <div class="go"><button type="button" class="primary" id="start" disabled>${action}</button><progress id="progress" max="1" value="0" aria-label="Progress" hidden></progress><button type="button" class="quiet" id="cancel" hidden>Stop</button></div>
  <p id="status" role="status"></p>
  <div id="ready" hidden><p><strong id="ready-name"></strong><span id="ready-facts"></span></p><button type="button" class="primary" id="download">Download</button><ul id="ready-notes"></ul></div>`;
const radios = (legend, id, items) => `
    <fieldset class="radios"><legend>${legend}</legend>${items.map(([value, title, text], i) => `
      <label><input type="radio" name="${id}" value="${value}"${i ? '' : ' checked'}><span><strong>${title}</strong>${text}</span></label>`).join('')}
    </fieldset>`;
const PRIVATE = ['Are my files uploaded?', 'No. The files are read and the new one is made in your browser. Nothing is sent to us, and nothing is kept when you close the page. You can load the page, turn off your internet connection and still use the tool.'];
const LOCKED = ['Why is my PDF refused as protected?', 'It has a password or a rule against changes. Exportly does not remove protection. If you may change the file, open it in your PDF program and save a copy without protection.'];

const SMALL = [
  {
    path: '/pdf-merger', name: 'PDF merger', use: 'Several PDF files in one, in your order', category: 'pdf', pick: true, fresh: true,
    words: 'combine join merge concatenate append pdf files together',
    title: 'PDF merger that keeps links and bookmarks | Exportly',
    description: 'Merge PDF files in the order you choose. Links, bookmarks and form fields keep working, and the files are never uploaded. Free, with no account.',
    heading: 'Merge PDF files',
    lede: 'Put several PDF files into one, in the order you want. Nothing is uploaded. Free, with no account.',
    ui: 'pdf-merge',
    page: fileTool({ choose: 'Choose PDF files, or drop them here', hint: 'Up to 300 MB together. They stay on your device.', accept: '.pdf,application/pdf', many: true, action: 'Merge the files', options: `
    <label class="option"><input type="checkbox" id="bookmarks" checked><span>Add a bookmark with the name of each file</span></label>` }),
    steps: ['How to merge PDF files', [
      ['Add the files', 'Choose them together or one after another. You see how many pages each one has.'],
      ['Put them in order', 'Use the arrows, or sort by name. The first file in the list comes first.'],
      ['Merge and download', 'You get one PDF. The files you started with do not change.']]],
    body: `
<section class="split text wrap">
  <h2>What stays, and what cannot</h2>
  <div>
    <p>The pages go into the new file as they are. Text stays text, and pictures keep their quality. Page sizes may differ, so an A4 letter and a wide table can be in one file.</p>
    <p>Many tools copy only what you see and lose the rest. Here, links from one page to another still work, and each file keeps its own bookmarks. If two forms have a field with the same name, one is renamed, so that filling in one does not change the other.</p>
    <p>Three things do not come along: attached files, scripts, and the hidden structure that screen readers use. A digital signature is only valid in the original, because merging changes the document.</p>
  </div>
</section>`,
    faq: [
      PRIVATE,
      ['How many files can I merge?', 'There is no fixed number. Together they can have up to 300 MB. A phone may run out of memory earlier.'],
      ['Can I merge only some pages of a file?', 'Yes, in two steps. Take the pages out with the <a href="/pdf-splitter">PDF splitter</a> first, then merge the result.'],
      ['Can I add a picture?', 'Turn it into a PDF with <a href="/images-to-pdf">Images to PDF</a>, then add that file here.'],
      LOCKED],
    related: ['/pdf-splitter', '/pdf-compressor', '/images-to-pdf', '/chatgpt-to-pdf']
  },
  {
    path: '/pdf-splitter', name: 'PDF splitter', use: 'Take pages out, or cut a PDF into parts', category: 'pdf', fresh: true,
    words: 'split extract pages separate cut remove delete reorder pdf',
    title: 'PDF splitter: take out pages or cut into parts | Exportly',
    description: 'Take pages out of a PDF or cut it into several files, by page numbers or every few pages. It happens in your browser, so the file is not uploaded.',
    heading: 'Split a PDF',
    lede: 'Take out the pages you need, or cut a PDF into several files. Nothing is uploaded. Free, with no account.',
    ui: 'pdf-split',
    page: fileTool({ choose: 'Choose a PDF file, or drop it here', hint: 'Up to 300 MB. It stays on your device.', accept: '.pdf,application/pdf', action: 'Split the PDF', options: `${radios('What do you want?', 'mode', [
      ['one', 'One file with some pages', 'For example only pages 2 to 5'], ['ranges', 'A file for each part', 'For example 1-3 and 4-10 as two files'], ['every', 'Equal parts', 'For example a file for every page']])}
    <div id="pages-field"><label for="pages">Pages</label><input id="pages" type="text" inputmode="text" placeholder="1-3, 5, 8-" autocomplete="off" aria-describedby="pages-help"><p id="pages-help">Use commas between parts. “8-” means page 8 to the end. The pages come in the order you write them.</p></div>
    <div id="every-field" hidden><label for="every">Pages in each file</label><input id="every" type="number" min="1" step="1" value="1" inputmode="numeric"></div>` }),
    steps: ['How to split a PDF', [
      ['Choose the file', 'You see how many pages it has.'],
      ['Say which pages', 'Write numbers and ranges such as 1-3, 5, 8-. Count from the first page of the file, not from the number printed on it.'],
      ['Split and download', 'One part is saved as a PDF. Several parts come in one ZIP file.']]],
    body: `
<section class="split text wrap">
  <h2>More than cutting</h2>
  <div>
    <p>The pages appear in the order you write them, so this also changes the order of pages. Write <code>5-1</code> to turn five pages around, or <code>3, 1-2</code> to put page 3 first.</p>
    <p>To delete page 4 of a file with ten pages, keep the others: <code>1-3, 5-</code>.</p>
    <p>The new file has only what its pages need. Text, pictures and form entries of the other pages are not hidden in it. A bookmark that stood above both kept and removed pages stays, with its title. Links between the pages you keep still work.</p>
  </div>
</section>`,
    faq: [
      PRIVATE,
      ['Why do my page numbers not fit?', 'Many books start with a cover and pages numbered i, ii, iii. The splitter counts every page from the first one, as the page field of a PDF reader does.'],
      ['Why is one page almost as large as the whole file?', 'Fonts and pictures that the page uses go with it. If all pages share them, each part needs its own copy. The <a href="/pdf-compressor">PDF compressor</a> can help.'],
      ['How many files can I get?', 'Up to 1,000 at once, in one ZIP file.'],
      LOCKED],
    related: ['/pdf-merger', '/pdf-compressor', '/images-to-pdf', '/word-counter']
  },
  {
    path: '/pdf-compressor', name: 'PDF compressor', use: 'A smaller PDF for email and uploads', category: 'pdf', pick: true, fresh: true,
    words: 'compress reduce size shrink optimise smaller email upload limit pdf',
    title: 'PDF compressor that says what it changes | Exportly',
    description: 'Make a PDF smaller for email or an upload form. Choose how much picture quality to give up, or change nothing you can see. Your file is not uploaded.',
    heading: 'Compress a PDF',
    lede: 'Make a PDF small enough to send. Text stays sharp, and nothing is uploaded. Free, with no account.',
    ui: 'pdf-compress',
    page: fileTool({ choose: 'Choose a PDF file, or drop it here', hint: 'Up to 300 MB. It stays on your device.', accept: '.pdf,application/pdf', action: 'Compress the PDF', options: radios('How small?', 'level', [
      ['balanced', 'Good for reading and printing', 'Large photographs get fewer pixels'], ['small', 'As small as possible', 'Even fewer pixels, softer up close'], ['same', 'Without any change', 'Only packs the file better. Often saves little']]) }),
    steps: ['How to compress a PDF', [
      ['Choose the file', 'It is read on your device, so even a large one starts at once.'],
      ['Choose how small', 'Start with the first setting. If the result is still too large, try the second.'],
      ['Compare and download', 'You see the old and the new size. Open the new file and look at the pictures before you send it.']]],
    body: `
<section class="split text wrap">
  <h2>Where the size comes from</h2>
  <div>
    <p>Nearly always from photographs and scans. A phone photo has about 12 million pixels, which is far more than a page can show. Exportly keeps enough pixels to fill the whole page at 150 dots an inch, or 100 with the second setting, and saves the picture again as JPEG.</p>
    <p>Text, drawings and fonts are never turned into pictures. They stay sharp at every size, and the text can still be searched. Screenshots and diagrams are left alone too, unless they shrink to less than half, because JPEG makes thin lines dirty.</p>
    <p>All settings also remove leftovers of earlier versions and store a font or logo that appears several times only once. That helps most after merging files.</p>
  </div>
</section>`,
    faq: [
      PRIVATE,
      ['Why does my PDF not get smaller?', 'If it has mostly text, there is little to save, and some programs already pack files well. Exportly tells you so and does not give you a file that is larger.'],
      ['Which pictures does it leave alone?', 'Those in print colours (CMYK), black-and-white scans, and some rare formats such as JPEG 2000. Changing them in a browser could spoil their colours.'],
      ['Can I choose an exact size, such as 2 MB?', 'No. The size depends on what is in the file. Try both settings, or cut the file into parts with the <a href="/pdf-splitter">PDF splitter</a>.'],
      LOCKED],
    related: ['/pdf-merger', '/pdf-splitter', '/images-to-pdf', '/ai-to-pdf']
  },
  {
    path: '/images-to-pdf', name: 'Images to PDF', use: 'Photos and scans as the pages of one PDF', category: 'pdf', fresh: true,
    words: 'jpg jpeg png webp heic photo picture scan convert to pdf',
    title: 'Images to PDF: JPG and PNG in full quality | Exportly',
    description: 'Turn JPG, PNG and WebP pictures into one PDF, in your order. JPEG photos go in without losing quality, and no picture is uploaded.',
    heading: 'Turn images into a PDF',
    lede: 'Put photos, scans and screenshots into one PDF, one on each page. Nothing is uploaded. Free, with no account.',
    ui: 'pdf-pictures', blob: true,
    page: fileTool({ choose: 'Choose pictures, or drop them here', hint: 'JPEG, PNG, WebP, GIF, AVIF or BMP. They stay on your device.', accept: 'image/*,.heic,.heif', many: true, action: 'Make the PDF', options: `
    <div class="choices"><label>Page <select id="paper"><option value="fit">As large as the picture</option><option value="a4">A4</option><option value="letter">Letter</option></select></label><label>Margin <select id="margin"><option value="0">None</option><option value="28">Small</option><option value="57">Wide</option></select></label></div>` }),
    steps: ['How to turn pictures into a PDF', [
      ['Add the pictures', 'Choose several at once. On a phone you can take them from your photos.'],
      ['Set the order and the page', 'Move them with the arrows or sort by name. For printing, choose A4 or Letter.'],
      ['Make the PDF', 'Every picture gets its own page. Wide pictures get a page on its side.']]],
    body: `
<section class="split text wrap">
  <h2>What happens to the quality</h2>
  <div>
    <p>JPEG photos go into the PDF exactly as they are, with their colour profile. Nothing is compressed a second time. PNG, WebP and other pictures are stored without loss, and see-through parts stay see-through.</p>
    <p>Phones often save a photo on its side and add a note on how to turn it. Exportly reads that note, so the pages are the right way up. The place and time that a camera writes into a JPEG stay inside the picture. If that matters, remove them before you share the PDF.</p>
    <p>Because nothing is lost, many photos make a large file. For email, run the result through the <a href="/pdf-compressor">PDF compressor</a>.</p>
  </div>
</section>`,
    faq: [
      PRIVATE,
      ['Can I use HEIC photos from an iPhone?', 'In Safari, yes. Other browsers cannot read HEIC. An iPhone can also save photos as JPEG: Settings, Camera, Formats, Most Compatible.'],
      ['Can I put two pictures on one page?', 'Not here. For a page with text and pictures, a Word processor is the better tool.'],
      ['Can I search the text of a scan?', 'No. The page is a picture, and Exportly does not recognise text in pictures.'],
      ['Why is only the first image of my GIF there?', 'A PDF page does not move, so the first picture of an animation is used.']],
    related: ['/pdf-merger', '/pdf-compressor', '/pdf-splitter', '/markdown-to-pdf']
  },
  {
    path: '/word-counter', name: 'Word counter', use: 'Words, sentences and reading time', category: 'data',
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
    path: '/character-counter', name: 'Character counter', use: 'Characters, bytes and what still fits in a post', category: 'data',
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
    path: '/json-formatter', name: 'JSON formatter', use: 'Indent, sort or shorten JSON', category: 'data',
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
    path: '/json-validator', name: 'JSON validator', use: 'Find the exact place of an error', category: 'data',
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
