/* Drives the built site in Chromium. Skipped where Playwright is not installed. */
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { inflateRawSync, inflateSync } from 'node:zlib';
import { PDFDocument } from 'pdf-lib';
import { PURPOSES } from '../src/document/purposes.js';
import { GUIDES } from '../site/guides.mjs';
import { LANDING } from '../site/landing.mjs';
import { THEMES } from '../src/document/themes.js';
import { exportAll } from '../tools/sample.mjs';
import { serve } from '../tools/serve.mjs';
import { loadFixture } from './fixtures/load.mjs';

let chromium;
try { ({ chromium } = createRequire(import.meta.url)('playwright')); } catch (err) { /* skipped below */ }
const options = { skip: chromium ? false : 'Playwright is not installed' };

/* Text, page boxes and links of a PDF, decoded as a reader would through each font's ToUnicode map. */
function readPdf(bytes) {
  const raw = bytes.toString('latin1');
  const at = Object.fromEntries([...raw.matchAll(/(?:^|\n)(\d+) 0 obj\n/g)].map((m) => [m[1], m.index + m[0].length]));
  const dict = (id) => raw.slice(at[id], raw.indexOf('endobj', at[id])).split('stream\n')[0];
  const stream = (id) => {
    const start = raw.indexOf('stream\n', at[id]) + 7;
    return inflateSync(bytes.subarray(start, start + Number(/\/Length (\d+)/.exec(dict(id))[1]))).toString('latin1');
  };
  const maps = {};
  const unicode = (font) => {
    maps[font] ||= new Map([...stream(/\/ToUnicode (\d+)/.exec(dict(font))[1]).matchAll(/^<(.{4})> <(.+)>$/gm)]
      .map((m) => [m[1], String.fromCharCode(...m[2].match(/.{4}/g).map((unit) => parseInt(unit, 16)))]));
    return maps[font];
  };
  return /\/Kids \[(.*?)\]/.exec(dict(2))[1].match(/\d+(?= 0 R)/g).map((id) => {
    const page = dict(id);
    const fonts = Object.fromEntries([.../\/Font <<(.*?)>>/.exec(page)[1].matchAll(/\/(F\d+) (\d+)/g)].map((m) => [m[1], m[2]]));
    const [, width, height] = /MediaBox \[0 0 ([\d.]+) ([\d.]+)\]/.exec(page).map(Number);
    const words = [...stream(/\/Contents (\d+)/.exec(page)[1]).matchAll(/\/(F\d+) [\d.]+ Tf .*?([-\d.]+) ([-\d.]+) Td <([0-9a-f]+)> Tj/g)]
      .map(([, font, x, y, hex]) => ({ text: hex.match(/.{4}/g).map((gid) => unicode(fonts[font]).get(gid)).join(''), x: Number(x), y: Number(y) }));
    return { width, height, words, text: words.map((word) => word.text).join(' '), links: (/\/Annots \[(.*?)\]/.exec(page) || ['', ''])[1].match(/\d+(?= 0 R)/g) || [] };
  });
}
/* The addresses a page links to, with their boxes. */
const linksOf = (bytes) => [...bytes.toString('latin1').matchAll(/\/Rect \[([-\d. ]+)\] \/A << \/S \/URI \/URI \((.*?)\)/g)].map(([, box, url]) => ({ url, box: box.split(' ').map(Number) }));
/* One stored or deflated file of a ZIP. */
function unzip(bytes, name) {
  for (let at = bytes.indexOf('PK\x03\x04', 0, 'latin1'); at >= 0; at = bytes.indexOf('PK\x03\x04', at + 4, 'latin1')) {
    const start = at + 30 + bytes.readUInt16LE(at + 26) + bytes.readUInt16LE(at + 28);
    if (bytes.toString('utf8', at + 30, at + 30 + bytes.readUInt16LE(at + 26)) !== name) continue;
    const data = bytes.subarray(start, start + bytes.readUInt32LE(at + 18));
    return (bytes.readUInt16LE(at + 8) ? inflateRawSync(data) : data).toString('utf8');
  }
  return '';
}
const contrast = (hex) => {
  const [r, g, b] = hex.match(/../g).map((part) => parseInt(part, 16) / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 1.05 / (0.2126 * r + 0.7152 * g + 0.0722 * b + 0.05);
};
const answer = (text) => ({ title: 'Test', source: 'test', messages: [{ role: 'assistant', text }], notices: [] });

let server;
let browser;
before(async () => { if (chromium) { server = await serve(8795); browser = await chromium.launch(); } });
/* The page counter is the one thing a page may load from elsewhere (site/config.mjs). Tests get an empty script. */
const COUNTER = 'https://static.cloudflareinsights.com/beacon.min.js';
const isCounter = (request) => request.method() === 'GET' && request.url() === COUNTER;
const newPage = async (context) => { const page = await context.newPage(); await page.route(COUNTER, (route) => route.fulfill({ contentType: 'text/javascript', body: '' })); page.setDefaultTimeout(10000); return page; };
after(async () => { if (chromium) { await browser.close(); server.close(); } });

test('browser', options, async (t) => {
  await Promise.all([
    t.test('the fixture exports to PDF in every style, inside the margins', async () => {
      const { files, problems } = await exportAll(loadFixture(), { formats: ['pdf'], port: 8796 });
      assert.deepEqual(problems, []);
      for (const [id, theme] of Object.entries(THEMES)) {
        const { bytes, overflow, lost } = files[`${id}.pdf`];
        assert.deepEqual(overflow, [], id);
        assert.equal(lost, 0, `${id}: everything laid out is on a page`);
        const pages = readPdf(bytes);
        const text = pages.map((page) => page.text).join('').replace(/ /g, '');
        for (const part of ['Dampedoscillation', 'displacement', 'Guitarstring', '日本語', '한국어', 'Привет', 'नमस्ते', '-0.0005', '11.25', 'Imagenotincluded', 'undefinedthing', '2310']) assert.ok(text.includes(part), `${id}: ${part}`);
        assert.match(pages[0].text, /^Damped oscillation: from the equation to a working model/, id);
        pages.forEach((page, i) => {
          assert.ok(page.text.includes(`${i + 1} of ${pages.length}`), `${id}: page number ${i + 1}`);
          assert.ok(Math.abs(page.width - theme.page.width) < 0.1);
          for (const word of page.words) {
            assert.ok(word.x > theme.page.side - 1 && word.x < page.width - theme.page.side + 1, `${id} p${i + 1}: ${word.text} at x ${word.x}`);
            assert.ok(word.y > 30 && word.y < page.height - 20, `${id} p${i + 1}: ${word.text} at y ${word.y}`);
          }
        });
        // the attribution: once a page, same place, linked, readable, clear of the text and the page number
        const credits = linksOf(bytes).filter(({ url }) => url === 'https://exportly.pages.dev');
        assert.equal(credits.length, pages.length, id);
        assert.equal(new Set(credits.map(({ box }) => box.join())).size, 1, `${id}: same place on every page`);
        assert.ok(contrast(theme.soft) >= 4.5, id);
        const [left, low, right, high] = credits[0].box;
        assert.ok(low > 15 && high < theme.page.bottom, `${id}: inside the bottom margin`);
        for (const page of pages) {
          assert.equal(page.text.split('Made with Exportly').length, 2, id);
          const inside = page.words.filter((word) => word.x >= left - 1 && word.x <= right + 12 && word.y >= low && word.y <= high);
          assert.equal(inside.map((word) => word.text).join(' '), 'Made with Exportly', `${id}: nothing else there`);
        }
        assert.ok(pages.filter((page) => /Displacement/.test(page.text)).length >= 2, `${id}: table header repeats`);
        assert.ok(pages.reduce((sum, page) => sum + page.links.length, 0) >= 5, `${id}: links`);
        assert.match(bytes.toString('latin1'), /\/Type \/Outlines/);
      }
    }),
    t.test('long and extreme content paginates without loss', async () => {
      const cell = Array.from({ length: 2500 }, (_, i) => 'w' + i).join(' ');
      const code = Array.from({ length: 300 }, (_, i) => `line${i} = "${'x'.repeat(i % 130)}"`).join('\n');
      const sum = Array.from({ length: 60 }, (_, i) => `x_{${i}}`).join('');
      const text = `| A | B |\n|---|---|\n| ${cell} | x |\n\n\`\`\`python\n${code}\n\`\`\`\n\n${'unbroken'.repeat(400)}\n\n$$${sum}$$\n\nend`;
      const { files, problems } = await exportAll(answer(text), { themes: ['ebook'], formats: ['pdf'], port: 8797 });
      assert.deepEqual(problems, []);
      assert.deepEqual(files['ebook.pdf'].overflow, []);
      assert.equal(files['ebook.pdf'].lost, 0);
      const words = new Set(readPdf(files['ebook.pdf'].bytes).flatMap((page) => page.words.map((word) => word.text)));
      for (let i = 0; i < 2500; i++) assert.ok(words.has('w' + i), 'w' + i);
      for (let i = 0; i < 300; i++) assert.ok(words.has('line' + i), 'line' + i);
      assert.ok(words.has('end'));
    }),
    ...[['study', 'research', 'business', 'guide'], ['ebook', 'meeting', 'proposal', 'cheatsheet']].map((purposes, at) => t.test(`every style works with ${purposes.join(', ')}`, async () => {
      const setups = Object.fromEntries(purposes.map((purpose) => [`${purpose}-`, { purpose }]));
      const { files, problems } = await exportAll(loadFixture(), { formats: ['pdf'], setups, port: 8798 + at });
      assert.deepEqual(problems, []);
      assert.equal(Object.keys(files).length, 4 * 6);
      for (const [name, { bytes, overflow, lost }] of Object.entries(files)) {
        assert.deepEqual(overflow, [], name);
        assert.equal(lost, 0, name);
        const purpose = PURPOSES[name.split('-')[0]];
        const pages = readPdf(bytes);
        assert.ok(pages.every((page) => page.text.includes('Made with Exportly')), name);
        if (purpose.cover) assert.ok(pages[0].text.includes('Ebook') && !/\d of \d/.test(pages[0].text), `${name}: cover`);
        if (!purpose.contents) continue;
        const contents = pages.findIndex((page) => /Contents/.test(page.text));
        for (const heading of ['A working model', 'Measured values', 'Harder notation']) { // on the page the contents name, and linked
          const listed = Number(new RegExp(`${heading} (\\d+)`).exec(pages[contents].text)[1]);
          assert.ok(pages[listed - 1].text.includes(heading), `${name}: ${heading} on page ${listed}`);
        }
        assert.equal((bytes.toString('latin1').match(/\/Dest \/entry\d+/g) || []).length, (bytes.toString('latin1').match(/\/entry\d+ \[/g) || []).length, name);
      }
    })),
    t.test('page settings reach the PDF and the Word file alike', async () => {
      const settings = { paper: 'letter', landscape: true, font: 'source-serif-4', cover: true, contents: true, running: false, source: false, images: false };
      const { files, problems } = await exportAll(loadFixture(), { themes: ['minimal'], formats: ['pdf', 'docx', 'md'], setups: { '': { settings } }, port: 8801 });
      assert.deepEqual(problems, []);
      const pages = readPdf(files['minimal.pdf'].bytes);
      assert.deepEqual([pages[0].width, pages[0].height], [792, 612]);
      const text = pages.map((page) => page.text).join(' ');
      assert.doesNotMatch(text, / of \d+ |00000000-test-fixture|Image not included/);
      assert.match(files['minimal.pdf'].bytes.toString('latin1'), /source-serif-4/);
      const part = (name) => unzip(files['minimal.docx'].bytes, name);
      const body = part('word/document.xml');
      assert.match(body, /<w:pgSz w:w="15840" w:h="12240" w:orient="landscape"\/>/);
      assert.match(body, /TOC \\o/);
      assert.match(body, /<w:pageBreakBefore\/>/);
      assert.doesNotMatch(body, /00000000-test-fixture|<w:drawing>/);
      assert.match(part('word/styles.xml'), /Source Serif 4/);
      assert.doesNotMatch(part('word/footer1.xml'), /NUMPAGES/);
      assert.match(files['minimal.md'].bytes.toString(), /\*\*Contents\*\*/);
    }),
    t.test('document type, editing, undo and revert change the export, and the original is kept', async () => {
      const context = await browser.newContext({ acceptDownloads: true, reducedMotion: 'reduce' });
      const page = await newPage(context);
      const problems = [];
      page.on('pageerror', (err) => problems.push(String(err)));
      await page.goto('http://127.0.0.1:8795/');
      await page.click('#sample');
      await page.waitForSelector('.workspace:not([hidden])');
      const exported = async (format = 'md') => {
        await page.locator(`.format input[value=${format}]`).check({ force: true });
        await page.click('#export');
        await page.waitForSelector('#done:not([hidden])');
        const [download] = await Promise.all([page.waitForEvent('download'), page.click('#download')]);
        return readFileSync(await download.path());
      };
      const original = (await exported()).toString();
      await page.click('#type-open');
      await page.locator('[name=type][value=study]').check({ force: true });
      await page.click('#type-close');
      assert.match(await page.textContent('#notices'), /revision summary/);
      assert.match((await exported()).toString(), /# Revision summary/);

      const list = async () => { await page.click('#edit'); await page.click('#more-menu summary'); await page.click('#edit-as'); };
      const done = () => page.click('#edit-done');
      const fields = () => page.$$eval('#editor textarea', (areas) => areas.map((entry) => entry.value));
      await list();
      const section = (name) => page.locator('.part', { has: page.getByRole('checkbox', { name: `Include “${name}”` }) });
      await page.locator('#editor input.heading').first().fill('The basic rule');
      await section('What changes the result').getByRole('button', { name: 'Move up' }).click();
      await page.locator('#editor .grid input').nth(4).fill('5 | five');
      await section('Try it yourself').getByRole('checkbox').uncheck();
      await section('Revision summary').getByRole('button', { name: 'Delete section' }).click();
      await page.locator('.part-add').first().getByRole('button', { name: 'Add text' }).click();
      await page.keyboard.type('A line of my own.');
      await page.fill('#edit-title', 'Mine');
      await done();
      const edited = (await exported()).toString();
      for (const part of [/^# Mine\n/, /\n# The basic rule\n/, /\nA line of my own\.\n/, /5 \\\| five/]) assert.match(edited, part);
      assert.doesNotMatch(edited, /Try it yourself|Revision summary/);
      assert.ok(edited.indexOf('What changes the result') > 0);
      const pdf = readPdf(await exported('pdf')).map((sheet) => sheet.text).join(' ');
      assert.match(pdf, /A line of my own\./);
      assert.doesNotMatch(pdf, /Try it yourself/);

      await list();
      await page.click('#undo');
      assert.equal(await page.inputValue('#edit-title'), 'How compound interest works', 'the title is undone too');
      await page.click('#undo');
      assert.ok(!(await fields()).includes('A line of my own.'));
      await page.click('#redo');
      assert.ok((await fields()).includes('A line of my own.'));
      await page.click('#more-menu summary');
      await page.click('#revert');
      assert.ok(await section('Revision summary').isVisible());
      assert.ok(await page.isDisabled('#revert'));
      await done();
      await page.click('#type-open');
      await page.locator('[name=type][value=original]').check({ force: true });
      await page.click('#type-close');
      await page.fill('#title', 'How compound interest works');
      const stamp = /on \d{4}.*UTC/;
      assert.equal((await exported()).toString().replace(stamp, ''), original.replace(stamp, ''), 'the original is untouched');
      assert.deepEqual(problems, []);
      await context.close();
    }),
    t.test('text, tables, pictures and order are changed on the pages, and every format follows', async () => {
      const context = await browser.newContext({ acceptDownloads: true, reducedMotion: 'reduce', viewport: { width: 1440, height: 1000 } });
      const page = await newPage(context);
      const problems = [];
      page.on('pageerror', (err) => problems.push(err.message));
      page.on('console', (message) => { if (message.type() === 'error') problems.push(message.text()); });
      const outside = [];
      page.on('request', (request) => { if (!isCounter(request) && (!/^(?:http:\/\/127\.0\.0\.1:8795\/|blob:|data:|about:)/.test(request.url()) || request.method() !== 'GET')) outside.push(request.url()); });
      await page.goto('http://127.0.0.1:8795/chatgpt-to-pdf');
      await page.click('#tab-text');
      await page.fill('#text', '# First\n\nAlpha text with $x^2$ in it.\n\n- one\n- two\n\n# Second\n\nBeta text.\n\n| A | B |\n|---|--:|\n| 1 | 2 |\n\n```js\nlet a = 1;\n```\n\nLast text.');
      await page.click('#import');
      await page.waitForSelector('.workspace:not([hidden])');
      await page.click('#edit');
      const area = (words) => page.locator(`#work-viewer .area[aria-label*="${words}"]`).first();
      const frame = page.frameLocator('.typing[data-ready]');
      const open = async (words) => { await area(words).click(); await page.waitForSelector('.typing[data-ready]'); };
      const close = async (shown) => { await page.keyboard.press('Escape'); await page.waitForSelector('.typing', { state: 'detached' }); if (shown) await area(shown).waitFor(); };
      const pick = async (words) => { await open(words); await close(); };

      await open('Alpha');
      await page.keyboard.press('Control+End');
      await page.keyboard.type(' More *stars* ');
      await page.keyboard.press('Control+b');
      await page.keyboard.type('and bold');
      assert.equal(await page.getAttribute('.tool[aria-label=Bold]', 'aria-pressed'), 'true');
      await page.keyboard.press('Enter');
      await page.keyboard.press('Control+b');
      await page.evaluate(() => { // what is pasted is words, not markup
        const doc = document.querySelector('.typing').contentDocument;
        const data = new DataTransfer();
        data.setData('text/html', '<img src=x onerror="parent.hacked=1"><h1>Big</h1>');
        data.setData('text/plain', 'Pasted <img src=x onerror=alert(1)>');
        doc.querySelector('[contenteditable]').dispatchEvent(new (doc.defaultView.ClipboardEvent)('paste', { clipboardData: data, bubbles: true, cancelable: true }));
      });
      await close('Pasted');
      assert.equal(await page.evaluate(() => window.hacked), undefined);

      await open('List: one');
      await page.keyboard.press('Control+End');
      await page.keyboard.press('Enter');
      await page.keyboard.press('Tab');
      await page.keyboard.type('under two');
      await close('under two');

      await open('Text: Last');
      await page.keyboard.press('Control+a');
      await page.click('.tool[aria-label=Link]');
      await page.fill('.ask input', 'javascript:alert(1)');
      await page.click('.ask .primary');
      assert.match(await page.textContent('.ask p'), /not a web address/);
      await page.fill('.ask input', 'example.org/page');
      await page.click('.ask .primary');
      await close('Last text');

      await area('Table').click();
      await frame.locator('td').first().click();
      await page.keyboard.press('Control+a');
      await page.keyboard.type('x | y');
      await page.click('.tool[aria-label="Add a row"]');
      await page.keyboard.type('new row');
      await page.click('.tool[aria-label="Add a column"]');
      await close('new row');

      await open('let a');
      await page.keyboard.press('Control+End');
      await page.keyboard.press('Enter');
      await page.keyboard.type('let b = `2`;');
      await close('let b');

      await open('Beta');
      await page.selectOption('[aria-label="Kind of text"]', 'h2');
      await area('Heading: Beta').waitFor();
      await page.keyboard.press('Escape');
      await open('Title');
      await page.keyboard.press('Control+a');
      await page.keyboard.type('My title');
      await page.keyboard.press('Enter');
      await area('Title: My title').waitFor();

      // new text that gets no words is not left behind; new text with words is one step
      const add = async (what) => { await page.click('#add-menu summary'); await page.click(`#add-items button:text-is("${what}")`); };
      await pick('Heading: First');
      await add('Text');
      await page.waitForSelector('.typing[data-ready]');
      await close();
      await page.waitForFunction(() => !document.querySelector('.area[aria-label*="New text"]'));
      await pick('Heading: First');
      await add('Text');
      await page.waitForSelector('.typing[data-ready]');
      await page.keyboard.type('Brand new.');
      await close('Brand new.');
      await page.click('#undo');
      await area('Brand new.').waitFor({ state: 'detached' });
      assert.equal(await area('New text').count(), 0);
      await page.click('#redo');
      await area('Brand new.').waitFor();

      // a picture from the device: added, made smaller by dragging, moved aside, with a caption
      const png = await page.evaluate(() => { const canvas = Object.assign(document.createElement('canvas'), { width: 600, height: 300 }); const c = canvas.getContext('2d'); c.fillStyle = '#c33'; c.fillRect(0, 0, 600, 300); return canvas.toDataURL('image/png').split(',')[1]; });
      await pick('Brand new.');
      const chooser = page.waitForEvent('filechooser');
      await add('Picture');
      await (await chooser).setFiles({ name: 'red.png', mimeType: 'image/png', buffer: Buffer.from(png, 'base64') });
      await page.waitForSelector('.handle');
      const wide = async () => (await page.locator('.area[data-type=image]').boundingBox()).height;
      const before = await wide();
      const grab = await page.locator('.handle').boundingBox();
      await page.mouse.move(grab.x + 8, grab.y + 8);
      await page.mouse.down();
      await page.mouse.move(grab.x - 100, grab.y - 50, { steps: 4 });
      await page.mouse.up();
      await page.waitForFunction((was) => { const image = document.querySelector('.area[data-type=image]'); return image && image.getBoundingClientRect().height < was - 40; }, before);
      const share = await page.inputValue('[aria-label="Picture size"]');
      assert.ok(Number(share) > 20 && Number(share) < 80, share);
      await page.click('.tool[aria-label=Left]');
      await page.waitForSelector('.tool[aria-label=Left][aria-pressed=true]');
      await page.click('.tool:text-is("Caption")');
      await page.fill('.ask input', 'A red box');
      await page.click('.ask .primary');
      await area('A red box').waitFor();

      // order: by keyboard, and by dragging
      await pick('Text: Last');
      await page.keyboard.press('Alt+ArrowUp');
      const order = () => page.$$eval('.area', (areas) => areas.map((entry) => entry.getAttribute('aria-label')));
      await page.waitForFunction(() => { const all = [...document.querySelectorAll('.area')].map((entry) => entry.dataset.type); return all.lastIndexOf('code') === all.length - 1; });
      await pick('Text: Last');
      const grip = await page.locator('.grip').boundingBox();
      await page.mouse.move(grip.x + 10, grip.y + 10);
      await page.mouse.down();
      await page.mouse.move(grip.x, grip.y - 30, { steps: 3 });
      await page.evaluate(() => { document.querySelector('#work-viewer').scrollTop = 0; });
      const goal = await area('Heading: First').boundingBox();
      await page.mouse.move(goal.x + 20, goal.y + 3, { steps: 3 });
      await page.waitForSelector('.drop-line');
      await page.mouse.up();
      await page.waitForFunction(() => /Last text/.test(document.querySelectorAll('.area')[1].getAttribute('aria-label')));
      assert.match((await order())[2], /First/);

      await page.click('#edit-done');
      await page.waitForSelector('#export:visible');
      const exported = async (format) => {
        await page.locator(`[name=format][value=${format}]`).check({ force: true });
        await page.click('#export');
        await page.waitForSelector('#done:not([hidden])');
        const [download] = await Promise.all([page.waitForEvent('download'), page.click('#download')]);
        return readFileSync(await download.path());
      };
      const text = (await exported('md')).toString();
      assert.match(text, /^# My title\n/);
      const expected = ['[Last text.](https://example.org/page)', '# First', 'Brand new.', '![A red box](data:image/png;base64,', 'Alpha text with $x^2$ in it. More \\*stars\\* **and bold**', 'Pasted \\<img src=x onerror=alert(1)>', '- one\n- two\n  - under two', '# Second', '## Beta text.', '| A |  | B |\n| --- | --- | --: |\n| x \\| y |  | 2 |\n| new row |  |  |', '```js\nlet a = 1;\nlet b = `2`;\n```'];
      let at = 0;
      for (const part of expected) { const found = text.indexOf(part, at); assert.ok(found >= at, `${part}\n---\n${text.replace(/base64,[^)]+/, '')}`); at = found; }
      const pdf = await exported('pdf');
      assert.match(readPdf(pdf).map((sheet) => sheet.text).join(' '), /Last text\. First Brand new\. A red box Alpha text/);
      assert.match(pdf.toString('latin1'), /\/Subtype \/Image/);
      const word = await exported('docx');
      assert.match(unzip(word, 'word/document.xml'), /<w:jc w:val="left"\/>.*A red box/);
      const [, cx, cy] = /<wp:extent cx="(\d+)" cy="(\d+)"/.exec(unzip(word, 'word/document.xml')).map(Number);
      assert.ok(Math.abs(cx / cy - 2) < 0.01);
      assert.deepEqual(outside, [], 'nothing leaves the browser');
      assert.deepEqual(problems, []);
      await context.close();
    }),
    t.test('an edited document survives a reload and Start over, and only an edited one is kept', async () => {
      const context = await browser.newContext({ reducedMotion: 'reduce', viewport: { width: 1440, height: 1000 } });
      const page = await newPage(context);
      const dialogs = [];
      page.on('dialog', (dialog) => { dialogs.push(dialog.type()); dialog.accept(); });
      const outside = [];
      page.on('request', (request) => { if (request.method() !== 'GET') outside.push(request.url()); });
      const area = (words) => page.locator(`#work-viewer .area[aria-label*="${words}"]`).first();
      const opened = () => page.waitForSelector('.workspace:not([hidden])');
      const inStore = () => page.evaluate(() => new Promise((resolve) => { const ask = indexedDB.open('exportly', 1); ask.onsuccess = () => { const get = ask.result.transaction('work').objectStore('work').get('last'); get.onsuccess = () => resolve(get.result ? get.result.name : null); }; }));
      const settled = () => page.waitForTimeout(900);
      await page.goto('http://127.0.0.1:8795/');
      await page.click('#sample');
      await opened();
      await settled();
      assert.equal(await inStore(), null, 'an import alone is not kept');
      await page.click('#edit');
      const chooser = page.waitForEvent('filechooser');
      await page.click('#add-menu summary');
      await page.click('#add-items button:text-is("Picture")');
      const png = await page.evaluate(() => { const canvas = Object.assign(document.createElement('canvas'), { width: 60, height: 30 }); canvas.getContext('2d').fillRect(0, 0, 60, 30); return canvas.toDataURL('image/png').split(',')[1]; });
      await (await chooser).setFiles({ name: 'a.png', mimeType: 'image/png', buffer: Buffer.from(png, 'base64') });
      await page.waitForSelector('.area[data-type=image]');
      await area('Interest is').click();
      await page.waitForSelector('.typing[data-ready]');
      await page.keyboard.press('Control+End');
      await page.keyboard.type(' Still typing.');
      await settled();
      await page.reload(); // in the middle of it
      await page.waitForSelector('#resume:not([hidden])');
      assert.deepEqual(dialogs, [], 'what is kept needs no warning');
      await page.click('#resume-open');
      await opened();
      await page.click('#edit');
      await page.waitForSelector('.area[data-type=image]');
      await page.click('#more-menu summary');
      await page.click('#edit-as');
      const fields = () => page.$$eval('#editor textarea', (areas) => areas.map((entry) => entry.value).join('\n'));
      assert.match(await fields(), /Still typing\./);
      await page.click('#edit-done');

      // another document type starts from the edits; its own edits are not in the others, and that is said
      const type = async (id) => { await page.click('#type-open'); await page.locator(`[name=type][value=${id}]`).check({ force: true }); await page.click('#type-close'); };
      await type('study');
      await settled();
      assert.ok(await page.isHidden('#type-note'));
      await page.click('#edit');
      await page.click('#more-menu summary');
      await page.click('#edit-as');
      assert.match(await fields(), /Still typing\./);
      await page.locator('#editor textarea').first().fill('Only in the notes.');
      await page.click('#edit-done');
      await type('original');
      await page.waitForSelector('#type-note:not([hidden])');
      assert.match(await page.textContent('#type-note'), /Your edits in “Study notes” are not in this version/);
      await page.click('#type-note button');
      assert.equal(await page.textContent('#type-name'), 'Study notes');

      await page.click('#restart');
      await page.waitForSelector('#resume:not([hidden])');
      assert.equal(await page.evaluate(() => document.activeElement.id), 'resume-open');
      await page.click('#resume-open');
      await opened();
      assert.equal(await page.textContent('#type-name'), 'Study notes');
      await page.click('#restart');
      await page.click('#resume-drop');
      assert.ok(await page.isHidden('#resume'));
      assert.equal(await inStore(), null);
      assert.deepEqual(outside, [], 'nothing is sent');
      await context.close();
    }),
    t.test('a picture that cannot be opened and a template that cannot load say so where it happens', async () => {
      const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, reducedMotion: 'reduce' });
      const page = await newPage(context);
      await page.route('**/assets/app/engine*', (route) => route.abort());
      await page.goto('http://127.0.0.1:8795/');
      const use = page.locator('#templates button').first();
      await use.click();
      await page.waitForSelector('.card-error:not([hidden])');
      assert.ok(await page.locator('.card-error:not([hidden])').evaluate((error) => { const box = error.getBoundingClientRect(); return box.top > 0 && box.bottom < innerHeight; }));
      assert.equal(await use.textContent(), 'Use template');
      await page.unroute('**/assets/app/engine*');
      await page.reload();
      await use.click();
      await page.waitForSelector('#work-viewer .area');
      const chooser = page.waitForEvent('filechooser');
      await page.click('#add-menu summary');
      await page.click('#add-items button:text-is("Picture")');
      await (await chooser).setFiles({ name: 'photo.heic', mimeType: 'image/heic', buffer: Buffer.from('not a picture') });
      await page.waitForSelector('#edit-alert:not([hidden])');
      assert.match(await page.textContent('#edit-alert'), /cannot open photo\.heic/);
      await page.click('#edit-alert button');
      assert.ok(await page.isHidden('#edit-alert'));
      await context.close();
    }),
    t.test('on a phone, text is changed in a panel of its own', async () => {
      const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, reducedMotion: 'reduce' });
      const page = await newPage(context);
      await page.goto('http://127.0.0.1:8795/');
      await page.click('#sample');
      await page.waitForSelector('.workspace:not([hidden])');
      await page.click('#edit');
      const area = page.locator('.area[data-type=heading]').first();
      await area.tap();
      await page.locator('#part-tools .tool:text-is("Edit")').tap();
      await page.waitForSelector('.typing-panel .typing[data-ready]');
      await page.keyboard.press('Control+End');
      await page.keyboard.type(' again');
      await page.locator('.typing-panel .primary').tap();
      await page.waitForSelector('.area[aria-label="Heading: The formula again"]');
      assert.ok(await page.isHidden('.typing-panel'));
      assert.ok(await page.isVisible('#part-tools'));
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      await context.close();
    }),
    t.test('high contrast, dark-mode extensions and blocked fonts never give a blank PDF', async () => {
      const foreign = () => new MutationObserver(() => {
        for (const frame of document.querySelectorAll('iframe')) {
          frame.addEventListener('load', () => {
            const style = frame.contentDocument.createElement('style');
            style.textContent = '*{color:#eee!important;background:#111!important}';
            frame.contentDocument.head.append(style);
          }, { capture: true });
        }
      }).observe(document, { childList: true, subtree: true });
      await Promise.all([['contrast', { forcedColors: 'active', colorScheme: 'dark' }], ['extension', {}, foreign], ['blocked', {}, null, /fonts\.css/]].map(async ([name, settings, script, blocked]) => {
        const context = await browser.newContext({ ...settings, acceptDownloads: true });
        const page = await newPage(context);
        if (script) await page.addInitScript(script);
        if (blocked) await page.route(blocked, (route) => route.abort());
        await page.goto('http://127.0.0.1:8795/');
        await page.click('#sample');
        await page.waitForSelector('.workspace:not([hidden])');
        await page.click('#export');
        await page.waitForSelector('#done:not([hidden]),#export-error:not([hidden])');
        if (blocked) assert.match(await page.textContent('#export-error'), /font could not be loaded/);
        else {
          const [download] = await Promise.all([page.waitForEvent('download'), page.click('#download')]);
          const bytes = readFileSync(await download.path());
          const start = Number(/\/Contents (\d+)/.exec(bytes.toString('latin1'))[1]);
          const raw = bytes.toString('latin1');
          const from = raw.indexOf('stream\n', raw.indexOf(`\n${start} 0 obj`)) + 7;
          const colours = [...inflateSync(bytes.subarray(from)).toString('latin1').matchAll(/BT ([\d.]+) ([\d.]+) ([\d.]+) rg/g)].map((m) => Math.min(...m.slice(1).map(Number)));
          assert.ok(colours.length > 50, name);
          assert.ok(colours.filter((value) => value > 0.8).length < colours.length / 4, `${name}: the text is dark`); // a table head may be white on blue
        }
        await context.close();
      }));
    }),
    t.test('import, style, title, export and download work, offline once exported', async () => {
      const context = await browser.newContext({ acceptDownloads: true });
      const page = await newPage(context);
      const problems = [];
      page.on('pageerror', (err) => problems.push(String(err)));
      await page.route('**/api/import', (route) => (route.request().postDataJSON().url.includes('bad')
        ? route.fulfill({ status: 404, json: { error: 'This share link no longer works.' } }) : route.fulfill({ json: loadFixture() })));
      await page.goto('http://127.0.0.1:8795/');
      await page.fill('#url', 'https://chatgpt.com/share/bad');
      await page.click('#import');
      await page.waitForSelector('#status[data-kind=error]');
      assert.match(await page.textContent('#status'), /no longer works/);
      assert.ok(await page.isVisible('#paste-instead'));
      await page.fill('#url', 'https://chatgpt.com/share/00000000');
      await page.click('#import');
      await page.waitForSelector('.workspace:not([hidden])');
      assert.equal(await page.locator('#notices li').count(), 2);
      await page.waitForLoadState('networkidle');
      await context.setOffline(true);
      for (const id of ['docx', 'md', 'pdf']) { // each format, although nothing can be fetched any more
        await page.locator(`.format input[value=${id}]`).check({ force: true });
        assert.ok(await page.isVisible('#export'), 'a changed choice asks for a new export');
        if (id === 'pdf') await page.fill('#title', 'My: title?');
        await page.click('#export');
        await page.waitForSelector('#done:not([hidden])');
      }
      const [download] = await Promise.all([page.waitForEvent('download'), page.click('#download')]);
      assert.equal(download.suggestedFilename(), 'My title.pdf');
      assert.match(readPdf(readFileSync(await download.path()))[0].text, /My: title\?/);
      assert.deepEqual(problems, []);
      await context.close();
    }),
    t.test('only Pro can remove the attribution', async () => {
      const context = await browser.newContext({ acceptDownloads: true });
      const exported = async (plan) => {
        const page = await newPage(context);
        if (plan === 'pro') await page.route('http://127.0.0.1:8795/', async (route) => route.fulfill({ contentType: 'text/html', body: (await (await route.fetch()).text()).replace('data-plan="free"', 'data-plan="pro"') }));
        await page.goto('http://127.0.0.1:8795/');
        await page.click('#sample');
        await page.waitForSelector('.workspace:not([hidden])');
        assert.equal(await page.isVisible('#attribution-option'), plan === 'pro');
        if (plan === 'pro') await page.uncheck('#attribution');
        await page.click('#export');
        await page.waitForSelector('#done:not([hidden])');
        const [download] = await Promise.all([page.waitForEvent('download'), page.click('#download')]);
        return readFileSync(await download.path());
      };
      const [free, pro] = await Promise.all([exported('free'), exported('pro')]);
      assert.match(readPdf(free)[0].text, /Made with Exportly/);
      assert.doesNotMatch(readPdf(pro).map((page) => page.text).join(' '), /Made with Exportly/);
      assert.ok(!linksOf(pro).some(({ url }) => url.includes('exportly.pages.dev')));
      await context.close();
    }),
    t.test('pasted text never leaves the browser and cannot run scripts', async () => {
      const context = await browser.newContext();
      const page = await newPage(context);
      const sent = [];
      page.on('request', (request) => {
        if (isCounter(request)) return;
        if (request.method() !== 'GET' || (/^http/.test(request.url()) && !request.url().startsWith('http://127.0.0.1:8795/'))) sent.push(request.url());
      });
      await page.goto('http://127.0.0.1:8795/');
      await page.click('#tab-text');
      await page.fill('#text', 'You said:\nSecret <script>window.hacked=1</script>\nChatGPT said:\n<img src=x onerror="top.hacked=1"> fine');
      await page.click('#import');
      await page.waitForSelector('.workspace:not([hidden])');
      assert.equal(await page.evaluate(() => window.hacked), undefined);
      assert.deepEqual(sent, []);
      await context.close();
    }),
    t.test('several conversations from a file become one document that can be reordered', async () => {
      const context = await browser.newContext({ reducedMotion: 'reduce' });
      const page = await newPage(context);
      const sent = [];
      page.on('request', (request) => { if (request.method() !== 'GET') sent.push(request.url()); });
      const chat = (name, answer) => ({ uuid: name, name, created_at: '2026-01-02T10:00:00Z', chat_messages: [{ sender: 'human', text: `Ask ${name}` }, { sender: 'assistant', content: [{ type: 'text', text: answer }] }] });
      await page.goto('http://127.0.0.1:8795/');
      await page.click('#tab-file');
      await page.setInputFiles('#file', { name: 'conversations.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify([chat('Alpha', '# Apples\n\nRed.'), chat('Beta', '# Pears\n\n| A | B |\n|---|---|\n| 1 | 2 |'), chat('Unwanted', 'No.')])) });
      await page.check('#picker-list label:has-text("Alpha") input');
      await page.check('#picker-list label:has-text("Beta") input');
      await page.click('#picker-import');
      await page.waitForSelector('.workspace:not([hidden])');
      assert.equal(await page.inputValue('#title'), 'Alpha and Beta');
      await page.click('#add');
      await page.click('#tab-text');
      await page.fill('#text', 'You said:\nAsk Gamma\nGemini said:\n# Gamma\n\nPlums.');
      await page.click('#import');
      await page.waitForSelector('#add-dialog', { state: 'hidden' });
      await page.click('[aria-label="Move up “Gamma”"]');
      await page.click('[aria-label="Remove “Alpha”"]');
      assert.deepEqual(await page.locator('#sources li > span').allTextContents(), ['Gamma', 'Beta']);
      const save = async (format) => {
        await page.check(`input[name=format][value=${format}]`, { force: true });
        await page.click('#export');
        await page.waitForSelector('#done:not([hidden])');
        const [download] = await Promise.all([page.waitForEvent('download'), page.click('#download')]);
        return readFileSync(await download.path());
      };
      const text = readPdf(await save('pdf')).map((sheet) => sheet.text).join(' ');
      assert.match(text, /Gamma.*You.*Ask Gamma.*Gemini.*Plums.*Beta.*You.*Ask Beta.*Claude.*Pears/s);
      assert.doesNotMatch(text, /Apples|Unwanted/);
      assert.equal((await save('docx')).subarray(0, 2).toString(), 'PK');
      assert.deepEqual(sent, []);
      await context.close();
    }),
    t.test('a bold label is not left behind at the end of a page', async () => {
      const context = await browser.newContext({ reducedMotion: 'reduce' });
      const table = (rows) => `| A | B |\n|---|---|\n${'| cell | cell |\n'.repeat(rows)}`;
      await Promise.all([12, 14, 16, 18, 20].map(async (rows) => {
        const tab = await newPage(context);
        await tab.goto('http://127.0.0.1:8795/');
        await tab.click('#tab-text');
        await tab.fill('#text', `${table(rows)}\n**The label**\n\n${table(7).replace('| cell', '| kept')}`);
        await tab.click('#import');
        await tab.waitForSelector('.workspace:not([hidden])');
        await tab.click('#export');
        await tab.waitForSelector('#done:not([hidden])');
        const [download] = await Promise.all([tab.waitForEvent('download'), tab.click('#download')]);
        const sheet = readPdf(readFileSync(await download.path())).find(({ text }) => text.includes('The label'));
        assert.match(sheet.text, /The label.*kept/s, `${rows} rows`);
      }));
      await context.close();
    }),
    t.test('a template opens in the editor and exports', async () => {
      const context = await browser.newContext({ reducedMotion: 'reduce' });
      const page = await newPage(context);
      await page.goto('http://127.0.0.1:8795/');
      assert.equal(await page.locator('#templates article').count(), 8);
      await page.click('#templates article:has-text("Quarterly report") button');
      await page.waitForSelector('.workspace:not([hidden])');
      assert.equal(await page.inputValue('#title'), 'Third quarter review');
      await page.waitForSelector('#work-viewer .area');
      await context.close();
    }),
    t.test('the page answers odd input, hides itself behind a document, and has a menu on phones', async () => {
      const context = await browser.newContext({ reducedMotion: 'reduce', viewport: { width: 390, height: 844 } });
      const page = await newPage(context);
      let asked = 0;
      page.on('request', (request) => { if (request.url().includes('/api/')) asked++; });
      const gone = await page.goto('http://127.0.0.1:8795/nope');
      assert.equal(gone.status(), 404);
      assert.match(await page.textContent('h1'), /not found/);
      await page.goto('http://127.0.0.1:8795/');
      await page.fill('#url', 'claude.ai/share/8ec65eb7-1276');
      await page.click('#import');
      await page.waitForSelector('#status[data-kind=error]');
      assert.match(await page.textContent('#status'), /Claude does not let/);
      assert.equal(asked, 0);
      await page.click('#tab-text');
      await page.fill('#text', '\u200b \n\u2060');
      await page.click('#import');
      assert.match(await page.textContent('#status'), /Paste some text/);
      await page.click('#menu');
      assert.ok(await page.isVisible('#site-nav'));
      await page.keyboard.press('Escape');
      assert.ok(!await page.isVisible('#site-nav'));
      await page.click('#menu');
      await page.click('#site-nav >> text=Templates');
      assert.ok(!await page.isVisible('#site-nav'));
      await page.fill('#text', 'hello');
      await page.click('#import');
      await page.waitForSelector('.workspace:not([hidden])');
      assert.equal(await page.textContent('#work-meta'), '1 message, 1 word, 1 page');
      assert.equal(await page.locator('h1:visible').count(), 1);
      for (const gone of ['#about', '#menu', 'footer [aria-label=Product]']) assert.ok(!await page.isVisible(gone), gone);
      await page.click('#restart');
      await page.waitForSelector('#about:visible');
      assert.equal(await page.inputValue('[name=style-gallery]:checked'), 'aesthetic');
      await context.close();
    }),
    t.test('every page about a use and every guide has the working tool, set up for its subject', async () => {
      const context = await browser.newContext({ reducedMotion: 'reduce', acceptDownloads: true });
      const inTurn = (list, work) => list.reduce((before, entry) => before.then(() => work(entry)), Promise.resolve());
      const all = [...LANDING, ...GUIDES];
      await Promise.all([0, 1, 2, 3].map((lane) => inTurn(all.filter((_, i) => i % 4 === lane), async ({ path, preset }) => {
        const page = await newPage(context);
        const problems = [];
        page.on('pageerror', (err) => problems.push(String(err)));
        page.on('console', (message) => { if (message.type() === 'error') problems.push(message.text()); });
        const heavy = [];
        page.on('request', (request) => { if (/engine-|assets\/doc\//.test(request.url())) heavy.push(request.url()); });
        await page.goto(`http://127.0.0.1:8795${path}`, { waitUntil: 'networkidle' });
        assert.deepEqual(heavy, [], `${path}: the heavy part waits`);
        await page.click('#sample');
        await page.waitForSelector('.workspace:not([hidden])');
        if (path.startsWith('/guides/')) assert.ok(await page.isHidden('#opening'), `${path}: the article makes room for the document`);
        assert.equal(await page.inputValue('[name=style-work]:checked'), preset.style);
        assert.equal(await page.inputValue('[name=type]:checked'), preset.purpose || 'original');
        await page.click('#export');
        await page.waitForSelector('#done:not([hidden])');
        const [download] = await Promise.all([page.waitForEvent('download'), page.click('#download')]);
        assert.ok(download.suggestedFilename().endsWith(`.${preset.format}`), path);
        await page.click('#restart');
        await page.waitForSelector('#about:visible');
        assert.deepEqual(problems, [], path);
        await page.close();
      })));
      await context.close();
    }),
    t.test('the sample on the home page follows the style and shows its other pages when read', async () => {
      const page = await newPage(browser);
      await page.goto('http://127.0.0.1:8795/');
      await page.check('[name=style-gallery][value=academic]', { force: true });
      assert.match(await page.getAttribute('#sample-viewer img', 'src'), /academic/);
      assert.equal(await page.textContent('#style-name'), 'Academic');
      await page.locator('#sample-viewer').evaluate((viewer) => { viewer.scrollTop = 40; });
      await page.waitForSelector('#sample-viewer .sheet:nth-child(2) canvas', { state: 'attached' });
      await page.close();
    }),
    t.test('a link from an assistant fills in the share link and waits for the visitor', async () => {
      const page = await newPage(browser);
      const asked = [];
      page.on('request', (request) => { if (request.url().includes('/api/')) asked.push(request.url()); });
      const share = 'https://chatgpt.com/share/0f9d2c1e-0000-4000-8000-000000000000';
      await page.goto(`http://127.0.0.1:8795/chatgpt-to-word#link=${encodeURIComponent(share)}`);
      await page.waitForFunction(() => document.getElementById('url').value);
      assert.equal(await page.inputValue('#url'), share);
      assert.match(await page.textContent('#status'), /Check the link/);
      assert.equal(new URL(page.url()).hash, '');
      await page.goto('http://127.0.0.1:8795/#link=javascript:alert(1)');
      await page.waitForSelector('#status[data-kind=error]');
      assert.deepEqual(asked, []);
      await page.close();
    }),
    t.test('an agent in the browser can import text and export a file', async () => {
      const agentic = await chromium.launch({ args: ['--enable-features=WebMCP,WebMCPTesting'] });
      try {
        const page = await agentic.newPage();
        page.setDefaultTimeout(10000);
        await page.addInitScript(() => {
          const context = document.modelContext;
          if (!context) return;
          window.tools = {};
          const register = context.registerTool.bind(context);
          context.registerTool = async (tool) => { await register(tool); window.tools[tool.name] = tool; }; // only what the browser has accepted
        });
        await page.goto('http://127.0.0.1:8795/');
        await page.waitForFunction(() => window.tools && Object.keys(window.tools).length === 2);
        const call = (name, input) => page.evaluate(([tool, given]) => window.tools[tool].execute(given).then((text) => ({ text }), (err) => ({ error: err.message })), [name, input]);
        assert.match((await call('export_document', { format: 'pdf' })).error, /import_conversation first/);
        assert.match((await call('import_conversation', { link: 'https://example.com/x' })).error, /./);
        assert.match((await call('import_conversation', { text: 'You:\nWhat is 2 + 2?\n\nAssistant:\n# Sums\n\nIt is $4$.' })).text, /^Opened “Sums” with 2 messages/);
        assert.match((await call('export_document', { format: 'exe' })).error, /does not exist/);
        const [download, done] = await Promise.all([page.waitForEvent('download'), call('export_document', { format: 'docx', style: 'academic', type: 'study' })]);
        assert.match(download.suggestedFilename(), /\.docx$/);
        assert.match(done.text, /^Saved .+\.docx/);
        assert.equal(await page.inputValue('[name=style-work]:checked'), 'academic');
      } finally { await agentic.close(); }
    }),
    t.test('author, header text, text size and dates reach the PDF and the Word file, and lasting ones are remembered', async () => {
      const context = await browser.newContext({ acceptDownloads: true, reducedMotion: 'reduce' });
      const page = await newPage(context);
      await page.goto('http://127.0.0.1:8795/markdown-to-pdf');
      await page.fill('#text', `---\ntitle: Plan (draft)\n---\n# One\n\n${'Some text here. '.repeat(400)}\n\n# Two\n\nYou said:\n\nMore.`);
      await page.click('#import');
      await page.waitForSelector('.workspace:not([hidden])');
      assert.equal(await page.inputValue('#title'), 'Plan (draft)');
      const file = async (format) => {
        await page.locator(`.format input[value=${format}]`).check({ force: true });
        await page.click('#export');
        await page.waitForSelector('#done:not([hidden])');
        const [download] = await Promise.all([page.waitForEvent('download'), page.click('#download')]);
        return readFileSync(await download.path());
      };
      const plain = readPdf(await file('pdf'));
      assert.doesNotMatch(plain[0].text, /Exported|Source/, 'a Markdown file has no chat details');
      await page.click('.settings summary');
      await page.fill('#set-author', 'Zoë Example');
      await page.fill('#set-header', 'Internal copy');
      await page.selectOption('#set-size', 'large');
      await page.selectOption('#set-margins', 'wide');
      await page.check('[data-setting=breaks]');
      await page.check('[data-setting=date]');
      const bytes = await file('pdf');
      const pages = readPdf(bytes);
      assert.ok(pages.length > plain.length);
      assert.match(pages[0].text, /Author.*Zoë Example.*Exported/);
      assert.match(pages[1].text, /Internal copy/);
      assert.ok(pages.at(-1).text.includes('Two') && !pages.at(-1).text.includes('Some text'), 'the second section has its own page');
      assert.match(bytes.toString('latin1'), /\/Author /);
      const word = await file('docx');
      assert.match(unzip(word, 'docProps/core.xml'), /<dc:creator>Zoë Example</);
      assert.match(unzip(word, 'word/header1.xml'), /Internal copy/);
      assert.match(unzip(word, 'word/document.xml'), /Author[\s\S]*Zoë Example/);
      await page.goto('http://127.0.0.1:8795/');
      assert.deepEqual(await page.evaluate(() => JSON.parse(localStorage.getItem('exportly:settings'))), { size: 'large', margins: 'wide', author: 'Zoë Example' });
      assert.equal(await page.inputValue('#set-author'), 'Zoë Example');
      assert.equal(await page.inputValue('#set-header'), '', 'the header belongs to one document');
      await context.close();
    }),
    t.test('tools are found by search and category, and saved and used ones are remembered', async () => {
      const context = await browser.newContext({ reducedMotion: 'reduce' });
      const page = await newPage(context);
      await page.goto('http://127.0.0.1:8795/');
      assert.ok(await page.evaluate(() => document.querySelector('#import').getBoundingClientRect().bottom < innerHeight && document.querySelector('.fan').getBoundingClientRect().top < innerHeight), 'the import form and real pages come first');
      const shown = () => page.locator('#directory [data-group] li:visible a').allTextContents();
      assert.equal((await shown()).length, 15);
      await page.fill('#directory-search', 'tweet');
      assert.deepEqual(await shown(), ['Character counter']);
      await page.fill('#directory-search', 'zzz');
      assert.ok(await page.isVisible('#directory-none'));
      await page.fill('#directory-search', 'minify');
      await Promise.all([page.waitForURL('**/json-formatter'), page.press('#directory-search', 'Enter')]);
      await page.click('#sample');
      await page.waitForFunction(() => document.getElementById('output').value);
      await page.goto('http://127.0.0.1:8795/word-counter');
      await page.click('[data-actions] button >> nth=0');
      assert.equal(await page.textContent('[data-actions] button >> nth=0'), 'Saved');
      await page.goto('http://127.0.0.1:8795/tools');
      assert.deepEqual(await page.evaluate(() => [getComputedStyle(document.body).opacity, getComputedStyle(document.body).display]), ['1', 'block'], 'the page can be seen');
      const yours = page.locator('#yours li a');
      assert.deepEqual(await yours.allTextContents(), ['Word counter', 'JSON formatter']);
      await page.click('[data-category=study]');
      assert.equal(await page.locator('[data-group] li:visible').count(), 2);
      await page.click('[data-category=""]');
      await page.fill('#directory-search', 'json');
      assert.equal(await page.textContent('#directory-count'), '2 tools');
      await page.click('#yours [data-star="/word-counter"]');
      assert.deepEqual(await yours.allTextContents(), ['JSON formatter']);
      await page.click('#forget');
      assert.ok(await page.isHidden('#yours'));
      await context.close();
    }),
    t.test('the small tools take text and files, show errors, and copy and download', async () => {
      const context = await browser.newContext({ acceptDownloads: true, permissions: ['clipboard-read', 'clipboard-write'], viewport: { width: 390, height: 800 } });
      const page = await newPage(context);
      const problems = [];
      const asked = [];
      page.on('pageerror', (err) => problems.push(String(err)));
      page.on('console', (message) => { if (message.type() === 'error') problems.push(message.text()); });
      page.on('request', (request) => { if (request.method() !== 'GET' || request.url().includes('/api/')) asked.push(request.url()); });
      await page.goto('http://127.0.0.1:8795/word-counter');
      await page.fill('#input', 'One two three.');
      await page.waitForFunction(() => document.getElementById('count-words').textContent === '3');
      await page.setInputFiles('#open', { name: 'long.txt', mimeType: 'text/plain', buffer: Buffer.from('word '.repeat(1e6)) });
      await page.waitForFunction(() => document.getElementById('count-words').textContent === '1,000,000');
      assert.match(await page.textContent('#status'), /long\.txt \(5\.0 MB\)/);
      await page.setInputFiles('#open', { name: 'x.pdf', mimeType: 'application/pdf', buffer: Buffer.from([0x25, 0x50, 0xff, 0x00, 0xfe]) });
      await page.waitForSelector('#status[data-kind=error]');
      await page.setInputFiles('#open', { name: 'big.txt', mimeType: 'text/plain', buffer: Buffer.alloc(21e6, 'a') });
      await page.waitForFunction(() => /limit is 20/.test(document.getElementById('status').textContent));
      await page.click('#clear');
      await page.waitForFunction(() => document.getElementById('count-words').textContent === '0');

      await page.goto('http://127.0.0.1:8795/character-counter');
      await page.fill('#input', 'x'.repeat(281));
      await page.waitForFunction(() => /^1 too many$/.test(document.querySelector('[data-count=post] .left').textContent));

      await page.goto('http://127.0.0.1:8795/json-formatter');
      await page.fill('#input', '{"b":1,"a":12345678901234567890}');
      await page.waitForFunction(() => document.getElementById('output').value.includes('\n  "b": 1'));
      await page.selectOption('#indent', 'none');
      await page.check('#sort');
      await page.waitForFunction(() => document.getElementById('output').value.startsWith('{"a"'));
      await page.click('#copy');
      assert.equal(await page.evaluate(() => navigator.clipboard.readText()), '{"a":12345678901234567890,"b":1}');
      const [download] = await Promise.all([page.waitForEvent('download'), page.click('#download')]);
      assert.equal(readFileSync(await download.path(), 'utf8'), '{"a":12345678901234567890,"b":1}');
      assert.equal(download.suggestedFilename(), 'data.min.json');

      await page.goto('http://127.0.0.1:8795/json-validator');
      await page.fill('#input', '{\n "a": 1,\n}');
      await page.waitForSelector('#verdict[data-kind=bad]');
      await page.click('.problem button');
      assert.equal(await page.locator('#input').evaluate((field) => field.selectionStart), 9);
      await page.fill('#input', '{"<img src=x onerror=alert(1)>": 1, "<img src=x onerror=alert(1)>": 2}');
      await page.waitForSelector('#verdict[data-kind=good]');
      assert.equal(await page.locator('#details img').count(), 0);
      assert.match(await page.textContent('#details'), /more than once/);
      assert.deepEqual([problems, asked], [[], []]);
      await context.close();
    }),
    t.test('charts and web pictures of a shared answer are in the PDF', async () => {
      const context = await browser.newContext({ acceptDownloads: true });
      const page = await newPage(context);
      const chart = { chartType: 'bar', xKey: 'x', meta: { description: 'Weights of animals' }, series: [{ dataKey: 'y', label: 'Weight' }], data: [{ x: 'Tiger', y: 180 }, { x: 'Panda', y: 5 }] };
      const text = `Before.\n\n\`\`\`chart\n${JSON.stringify(chart)}\n\`\`\`\n\n![A tiger](https://images.openai.com/tiger?purpose=inline#photo)\n\nAfter.`;
      await context.route('https://images.openai.com/**', (route) => route.abort());
      await context.route('**/api/import', (route) => route.fulfill({ json: { title: 'Animals', source: 'https://chatgpt.com/s/t_1', messages: [{ role: 'assistant', text }], notices: [] } }));
      await context.route('**/api/image', (route) => route.fulfill({ path: new URL('../public/assets/site/icon-180.png', import.meta.url).pathname, contentType: 'image/png' }));
      await page.goto('http://127.0.0.1:8795/chatgpt-to-pdf', { waitUntil: 'networkidle' });
      await page.fill('#url', 'https://chatgpt.com/s/t_1');
      await page.press('#url', 'Enter');
      await page.waitForSelector('.workspace:not([hidden])');
      await page.click('#export');
      await page.waitForSelector('#done:not([hidden])');
      const [download] = await Promise.all([page.waitForEvent('download'), page.click('#download')]);
      const bytes = readFileSync(await download.path());
      assert.match(readPdf(bytes).map((sheet) => sheet.text).join(' '), /Before\..*Weights of animals.*A tiger.*After\./s);
      const file = bytes.toString('latin1');
      assert.match(file, /\/Subtype \/Image \/Width 1600/);
      assert.match(file, /\/Subtype \/Image \/Width 180/);
      await page.locator('.format input[value=docx]').check({ force: true });
      await page.click('.settings summary');
      const widths = {};
      for (const size of ['small', 'large']) {
        await page.selectOption('#set-pictures', size);
        await page.click('#export');
        await page.waitForSelector('#done:not([hidden])');
        const [word] = await Promise.all([page.waitForEvent('download'), page.click('#download')]);
        widths[size] = [...unzip(readFileSync(await word.path()), 'word/document.xml').matchAll(/<wp:extent cx="(\d+)"/g)].map(([, wide]) => Number(wide));
      }
      const [chartSmall, chartLarge] = [widths.small[0], widths.large[0]];
      assert.ok(Math.abs(chartSmall / chartLarge - 0.65) < 0.01, 'the chart follows the setting, but stays readable');
      assert.equal(widths.large[1], 135 * 12700, 'a small picture is not enlarged');
      await context.close();
    }),
    t.test('the PDF tools join, split, shrink and make files, without a connection and without an upload', async () => {
      const context = await browser.newContext({ acceptDownloads: true, viewport: { width: 390, height: 800 } });
      const page = await newPage(context);
      const problems = [];
      page.on('pageerror', (err) => problems.push(String(err)));
      const open = (path) => page.goto(`http://127.0.0.1:8795${path}`, { waitUntil: 'networkidle' });
      const result = async () => {
        await page.click('#start');
        await page.waitForSelector('#ready:not([hidden])');
        const [download] = await Promise.all([page.waitForEvent('download'), page.click('#download')]);
        return { name: download.suggestedFilename(), bytes: readFileSync(await download.path()), facts: await page.textContent('#ready-facts') };
      };
      const pdfOf = (bytes) => PDFDocument.load(bytes);

      await open('/images-to-pdf');
      const photo = Buffer.from(await page.evaluate(async () => { // smooth colours with some noise, as a photo has
        const canvas = new OffscreenCanvas(2400, 1600);
        const pen = canvas.getContext('2d');
        const pixels = pen.createImageData(2400, 1600);
        for (let i = 0, seed = 1; i < pixels.data.length; i += 4) { seed = (seed * 48271) % 2147483647; pixels.data.set([(i / 9600) % 255, (i / 60000) % 255, 90 + (seed % 40), 255], i); }
        pen.putImageData(pixels, 0, 0);
        return [...new Uint8Array(await (await canvas.convertToBlob({ type: 'image/jpeg', quality: 0.95 })).arrayBuffer())];
      }));
      const icon = readFileSync(new URL('../public/assets/site/icon-180.png', import.meta.url));
      await context.setOffline(true);
      await page.setInputFiles('#open', [{ name: 'b.jpg', mimeType: 'image/jpeg', buffer: photo }, { name: 'a.png', mimeType: 'image/png', buffer: icon }]);
      await page.click('#sort');
      assert.deepEqual(await page.locator('.file-name strong').allTextContents(), ['a.png', 'b.jpg']);
      await page.click('[aria-label="Move b.jpg up"]');
      await page.selectOption('#paper', 'a4');
      const album = await result();
      assert.ok(album.bytes.includes(photo), 'the photo is in the file as it was');
      const sizes = (await pdfOf(album.bytes)).getPages().map((sheet) => sheet.getWidth() > sheet.getHeight());
      assert.deepEqual([album.name, sizes], ['images.pdf', [true, false]]);
      await page.setInputFiles('#open', { name: 'x.svg', mimeType: 'image/svg+xml', buffer: Buffer.from('<svg/>') });
      assert.match(await page.textContent('#status'), /x\.svg/);
      await context.setOffline(false);

      await open('/pdf-compressor');
      await page.setInputFiles('#open', { name: 'album.pdf', mimeType: 'application/pdf', buffer: album.bytes });
      await page.waitForSelector('#start:enabled');
      await page.check('[name=level][value=small]');
      const small = await result();
      assert.ok(small.bytes.length < album.bytes.length / 3, `${small.facts}`);
      assert.equal((await pdfOf(small.bytes)).getPageCount(), 2);
      await page.setInputFiles('#open', []);
      await page.click('[aria-label="Remove album.pdf"]');
      await page.setInputFiles('#open', { name: 'small.pdf', mimeType: 'application/pdf', buffer: small.bytes });
      await page.waitForSelector('#start:enabled');
      await page.click('#start');
      await page.waitForFunction(() => /already as small/.test(document.getElementById('status').textContent));

      await open('/pdf-merger');
      await page.setInputFiles('#open', [{ name: 'one.pdf', mimeType: 'application/pdf', buffer: small.bytes }, { name: 'broken.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.7 nothing') }]);
      await page.waitForSelector('#files .bad');
      assert.ok(await page.isDisabled('#start'));
      await page.click('[aria-label="Remove broken.pdf"]');
      assert.match(await page.textContent('#status'), /one more file/);
      await page.setInputFiles('#open', { name: '<img src=x>.pdf', mimeType: 'application/pdf', buffer: small.bytes });
      await page.waitForSelector('#start:enabled');
      const joined = await result();
      assert.equal((await pdfOf(joined.bytes)).getPageCount(), 4);
      assert.equal(await page.locator('#files img').count(), 0);

      await open('/pdf-splitter');
      await page.setInputFiles('#open', { name: 'four.pdf', mimeType: 'application/pdf', buffer: joined.bytes });
      await page.waitForSelector('#start:enabled');
      await page.fill('#pages', '4, 1-2');
      const some = await result();
      assert.deepEqual([some.name, (await pdfOf(some.bytes)).getPageCount()], ['four-pages.pdf', 3]);
      await page.check('[name=mode][value=ranges]');
      assert.ok(await page.isHidden('#ready'), 'an old result does not stay beside new choices');
      const parts = await result();
      assert.equal(parts.name, 'four-split.zip');
      for (const part of ['four-page-4.pdf', 'four-page-1-2.pdf']) assert.ok(parts.bytes.includes(part), part);
      await page.fill('#pages', '7');
      await page.click('#start');
      await page.waitForSelector('#status[data-kind=error]');
      assert.deepEqual(problems, []);
      await context.close();
    }),
    t.test('the contact form sends a message, or offers an email with the same text', async () => {
      const page = await newPage(browser);
      await page.goto('http://127.0.0.1:8795/contact?topic=problem');
      await page.waitForFunction(() => document.getElementById('topic').value === 'problem');
      await page.click('#contact-form button');
      await page.waitForSelector('#contact-status[data-kind=error]');
      await page.fill('#message', 'Tables & "quotes"\nbroke');
      await page.click('#contact-form button'); // the test server has no key
      const link = await page.getAttribute('#contact-status a', 'href');
      assert.equal(new URL(link).searchParams.get('body'), 'Tables & "quotes"\nbroke');
      assert.equal(await page.inputValue('#message'), 'Tables & "quotes"\nbroke', 'nothing is lost');
      let body;
      await page.route('**/api/feedback', (route) => { body = route.request().postDataJSON(); return route.fulfill({ json: { sent: true } }); });
      await page.fill('#email', 'a@example.com');
      await page.click('#contact-form button');
      await page.waitForSelector('#contact-status[data-kind=done]');
      assert.deepEqual(body, { topic: 'problem', message: 'Tables & "quotes"\nbroke', email: 'a@example.com', website: '' });
      assert.equal(await page.inputValue('#message'), '');
      await page.close();
    })
  ]);
});
