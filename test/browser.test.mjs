/* Drives the built site in Chromium. Skipped where Playwright is not installed. */
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { inflateSync } from 'node:zlib';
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
const contrast = (hex) => {
  const [r, g, b] = hex.match(/../g).map((part) => parseInt(part, 16) / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 1.05 / (0.2126 * r + 0.7152 * g + 0.0722 * b + 0.05);
};
const answer = (text) => ({ title: 'Test', source: 'test', messages: [{ role: 'assistant', text }], notices: [] });

let server;
let browser;
before(async () => { if (chromium) { server = await serve(8795); browser = await chromium.launch(); } });
const newPage = async (context) => { const page = await context.newPage(); page.setDefaultTimeout(10000); return page; };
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
    })
  ]);
});
