/* What search engines and shared links see: every page of the built site. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { ORIGIN, REDIRECTS } from '../site/config.mjs';
import { TOOLS } from '../site/tools.mjs';
import { inspectImage } from '../src/images.js';
import { pages } from '../tools/build-site.mjs';
import worker from '../public/_worker.js';

const all = pages();
const html = Object.entries(all).filter(([name]) => name.endsWith('.html'));
const addressOf = (name) => (name === 'index.html' ? '/' : `/${name.replace(/\.html$/, '')}`);
const listed = html.filter(([name]) => name !== '404.html');
const one = (page, pattern, what) => {
  const found = [...page.matchAll(pattern)];
  assert.equal(found.length, 1, what);
  return found[0][1].replace(/&quot;/g, '"').replace(/&amp;/g, '&');
};
const isPublic = (path) => existsSync(new URL(`../public${path}`, import.meta.url));
const resolves = (path) => path === '/' || isPublic(path) || isPublic(`${path}.html`);

test('every page has its own title, description and address, of a useful length', () => {
  const seen = { title: new Set(), description: new Set(), heading: new Set() };
  for (const [name, page] of listed) {
    const title = one(page, /<title>([^<]+)<\/title>/g, `${name}: title`);
    const description = one(page, /<meta name="description" content="([^"]+)">/g, `${name}: description`);
    const heading = one(page.replace(/<h1 id="work-title"[^>]*><\/h1>/, ''), /<h1>([^<]+)<\/h1>/g, `${name}: one h1`);
    assert.ok(title.length <= 65, `${name}: title has ${title.length} characters`);
    assert.ok(description.length >= 70 && description.length <= 160, `${name}: description has ${description.length} characters`);
    for (const [kind, value] of Object.entries({ title, description, heading })) { assert.ok(!seen[kind].has(value), `${name}: ${kind} is used twice`); seen[kind].add(value); }
    assert.equal(one(page, /<link rel="canonical" href="([^"]+)">/g, `${name}: canonical`), ORIGIN + addressOf(name));
    assert.equal(one(page, /<meta property="og:url" content="([^"]+)">/g, `${name}: og:url`), ORIGIN + addressOf(name));
    assert.match(page, /<html lang="en"/);
    assert.match(page, /<meta name="viewport" content="width=device-width,initial-scale=1">/);
    assert.doesNotMatch(page, /noindex|nofollow|\{\{|undefined/, name);
    const social = one(page, /<meta property="og:image" content="([^"]+)">/g, `${name}: og:image`);
    assert.ok(page.includes(`<meta name="twitter:image" content="${social}">`));
    const { width, height } = inspectImage(readFileSync(new URL(`../public${social.slice(ORIGIN.length)}`, import.meta.url)));
    assert.deepEqual([width, height], [1200, 630], social);
  }
  assert.match(all['404.html'], /<meta name="robots" content="noindex">/);
});

test('no page uses an id twice', () => {
  for (const [name, page] of html) {
    const ids = [...page.matchAll(/\sid="([^"]+)"/g)].map((match) => match[1]);
    assert.deepEqual(ids.filter((id, i) => ids.indexOf(id) !== i), [], name);
  }
});

test('headings do not skip a level, and pictures have a size and a description', () => {
  for (const [name, page] of html) {
    const body = page.slice(page.indexOf('<main'), page.indexOf('</main>')).replace(/<section class="workspace"[\s\S]*?<\/section>/, '');
    let last = 0;
    for (const [, level] of body.matchAll(/<h([1-6])/g)) { assert.ok(level <= last + 1, `${name}: h${level} after h${last}`); last = Number(level); }
    const decorative = /<div class="fan[\s\S]*?<\/div>/;
    for (const [tag] of body.replace(decorative, '').matchAll(/<img [^>]+>/g)) {
      assert.match(tag, /alt="[^"]{12,}"/, `${name}: ${tag}`);
      assert.match(tag, /width="\d+" height="\d+"/, `${name}: ${tag}`);
    }
  }
});

test('every internal link and file exists, and no page is an orphan', () => {
  const linked = new Set();
  for (const [name, page] of html) {
    for (const [, path] of page.matchAll(/(?:href|src)="(\/[^"#?]*)(?:[#?][^"]*)?"/g)) { assert.ok(resolves(path), `${name}: ${path}`); if (addressOf(name) !== path) linked.add(path); }
    for (const [, set] of page.matchAll(/srcset="([^"]+)"/g)) for (const entry of set.split(', ')) assert.ok(isPublic(entry.split(' ')[0]), entry);
    for (const [, path, id] of page.matchAll(/href="(\/?)#([^"]+)"/g)) assert.ok((path ? all['index.html'] : page).includes(`id="${id}"`), `${name}: #${id}`);
  }
  for (const [name] of listed) assert.ok(linked.has(addressOf(name)), `nothing links to ${name}`);
});

test('the sitemap lists exactly the pages to index, and robots.txt lets them be read', () => {
  const inMap = [...all['sitemap.xml'].matchAll(/<loc>([^<]+)<\/loc>/g)].map(([, url]) => url);
  assert.deepEqual(inMap.sort(), listed.map(([name]) => ORIGIN + addressOf(name)).sort());
  assert.deepEqual(all['robots.txt'].match(/Disallow: .*/g), ['Disallow: /api/']);
  assert.ok(all['robots.txt'].includes(`Sitemap: ${ORIGIN}/sitemap.xml`));
  assert.doesNotThrow(() => JSON.parse(all['site.webmanifest']).icons.forEach(({ src }) => assert.ok(isPublic(src))));
});

test('structured data is valid JSON, complete and says only what the page says', () => {
  const kinds = {};
  for (const [name, page] of listed) {
    for (const [, text] of page.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)) {
      const { '@context': context, '@graph': graph } = JSON.parse(text);
      assert.equal(context, 'https://schema.org');
      const known = new Set(graph.map((entry) => entry['@id']).filter(Boolean));
      for (const entry of graph) {
        for (const type of [entry['@type']].flat()) (kinds[type] ||= new Set()).add(name);
        for (const value of Object.values(entry)) if (value && value['@id']) assert.ok(known.has(value['@id']), `${name}: ${value['@id']} is not described`);
        assert.ok(!('aggregateRating' in entry) && !('review' in entry), 'there are no ratings to show');
        if (entry['@type'] === 'Article') { assert.ok(page.includes(`<h1>${entry.headline}</h1>`)); assert.ok(page.includes(`datetime="${entry.dateModified}"`)); }
        if (entry['@type'] === 'BreadcrumbList') entry.itemListElement.forEach(({ position, item }, i) => { assert.equal(position, i + 1); assert.ok(resolves(item.slice(ORIGIN.length))); });
        if (entry.offers) assert.match(page, /Free, with no account/);
      }
    }
  }
  assert.ok(['WebSite', 'Organization', 'SoftwareApplication'].every((type) => kinds[type].has('index.html')));
  assert.equal(kinds.BreadcrumbList.size, 10 + TOOLS.length);
  for (const { path, ui } of TOOLS) if (ui) assert.ok(kinds.WebApplication.has(`${path.slice(1)}.html`), path);
  assert.equal(kinds.Article.size, 8);
});

test('other addresses lead to the right page with a permanent redirect', async () => {
  for (const [from, to] of Object.entries(REDIRECTS)) {
    assert.ok(resolves(to), to);
    assert.ok(!resolves(from), `${from} is also a page`);
    for (const path of [from, `${from}/`]) {
      const response = await worker.fetch(new Request(`https://x${path}?a=1`), {});
      assert.deepEqual([response.status, response.headers.get('location')], [301, `${to}?a=1`]);
    }
  }
});

test('public/ holds no page that the build no longer writes', () => {
  const files = [...readdirSync(new URL('../public/', import.meta.url)), ...readdirSync(new URL('../public/guides/', import.meta.url)).map((name) => `guides/${name}`)];
  assert.deepEqual(files.filter((name) => /\.(html|md|txt)$/.test(name) && !all[name]), []);
});

test('assistants find every page as Markdown, a summary and a skill', async () => {
  assert.match(all['llms.txt'], /^# Exportly\n\n> /);
  for (const [name] of listed) {
    const text = all[name.replace(/html$/, 'md')];
    assert.match(text, /^# \S/, name);
    assert.doesNotMatch(text, /<\/?[a-z][^>]*>|\u0000|\{\{|undefined|&\w+;/, name);
    assert.ok(text.length > (name.startsWith('guides/') ? 1800 : name === 'contact.html' ? 200 : 800), `${name}: ${text.length} characters`);
    if (name !== 'guides.html') assert.ok(all['llms.txt'].includes(`${ORIGIN}/${name.replace(/html$/, 'md')}`), `llms.txt misses ${name}`);
  }
  for (const file of ['llms.txt', 'skill.md']) for (const [, path] of all[file].matchAll(/https:\/\/exportly\.pages\.dev(\/[\w./-]*)/g)) assert.ok(resolves(path) || path === '/api/', `${file}: ${path}`);
  assert.match(all['skill.md'], /^---\nname: exportly\ndescription: .{50,1024}\n---\n/);
  const { entries: [entry] } = JSON.parse(all['.well-known/ai-catalog.json']);
  assert.ok(isPublic(entry.url.slice(ORIGIN.length)));
  assert.match(entry.identifier, /^urn:air:exportly\.pages\.dev:/);
});

test('a page is sent as Markdown to those who ask for it', async () => {
  const env = { ASSETS: { fetch: async (request) => { const { pathname } = new URL(request.url); const file = all[pathname === '/' ? 'index.html' : /\.\w+$/.test(pathname) ? pathname.slice(1) : `${pathname.slice(1)}.html`]; return new Response(file || 'none', { status: file ? 200 : 404, headers: { 'content-type': 'text/html' } }); } } };
  const get = (path, accept = 'text/html') => worker.fetch(new Request(`https://x${path}`, { headers: { accept } }), env);
  for (const path of ['/', '/chatgpt-to-pdf', '/guides/save-ai-conversations']) {
    const asked = await get(path, 'text/markdown, text/html;q=0.8');
    assert.match(asked.headers.get('content-type'), /^text\/markdown/);
    assert.match(await asked.text(), /^# /);
    assert.match(await (await get(path)).text(), /^<!doctype html>/);
    assert.equal(asked.headers.get('vary'), 'Accept');
  }
  assert.equal((await get('/index.md')).headers.get('link'), `<${ORIGIN}/>; rel="canonical"`);
  assert.equal((await get('/ai-to-pdf.md')).headers.get('link'), `<${ORIGIN}/ai-to-pdf>; rel="canonical"`);
  assert.equal((await get('/nope', 'text/markdown')).status, 404);
});
