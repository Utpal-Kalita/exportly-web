/* Exports a conversation in every theme with the real pipeline, in Chromium.
 *
 *   node tools/sample.mjs [folder] [conversation.json]
 *
 * Without arguments: the test fixture, into samples/. Needs Playwright; the site does not. */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { THEMES } from '../src/document/themes.js';
import { loadFixture } from '../test/fixtures/load.mjs';
import { serve } from './serve.mjs';

export async function exportAll(conversation, { themes = Object.keys(THEMES), formats = ['pdf', 'docx', 'md'], setups = { '': {} }, port = 8790 } = {}) {
  const { chromium } = createRequire(import.meta.url)('playwright');
  const root = fileURLToPath(new URL('..', import.meta.url));
  const harness = (await build({ absWorkingDir: root, entryPoints: ['test/browser/harness.js'], bundle: true, format: 'iife', write: false, charset: 'utf8' })).outputFiles[0].text;
  const server = await serve(port);
  const browser = await chromium.launch();
  const problems = [];
  const files = {};
  try {
    const page = await browser.newPage();
    page.on('pageerror', (err) => problems.push(String(err)));
    await page.route('**/harness.html', (route) => route.fulfill({ contentType: 'text/html', body: '<!doctype html><meta charset="utf-8"><body>' }));
    await page.goto(`http://127.0.0.1:${port}/harness.html`);
    await page.addScriptTag({ content: harness });
    for (const theme of themes) {
      for (const [prefix, setup] of Object.entries(setups)) for (const format of formats) {
        if (format === 'md' && theme !== themes[0]) continue; // Markdown has no theme
        const { base64, ...facts } = await page.evaluate(([c, t, f, s]) => window.exportOne(c, t, f, s), [conversation, theme, format, setup]);
        files[`${prefix}${theme}.${format}`] = { bytes: Buffer.from(base64, 'base64'), ...facts };
      }
    }
  } finally {
    await browser.close();
    server.close();
  }
  return { files, problems };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const folder = resolve(process.argv[2] || 'samples');
  const conversation = process.argv[3] ? JSON.parse(readFileSync(process.argv[3], 'utf8')) : loadFixture();
  mkdirSync(folder, { recursive: true });
  const { files, problems } = await exportAll(conversation);
  for (const [name, { bytes, ...facts }] of Object.entries(files)) {
    writeFileSync(join(folder, name), bytes);
    console.log(name, bytes.length, JSON.stringify(facts));
  }
  if (problems.length) console.log('Problems:', problems);
}
