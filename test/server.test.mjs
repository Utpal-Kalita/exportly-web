import test, { afterEach } from 'node:test';
import assert from 'node:assert/strict';
import worker from '../public/_worker.js';
import { classifyLink } from '../functions/_lib/import.js';
import { docFromPostShare, docFromShare } from '../src/import/chatgpt.js';
import { LIMITS, checkImageUrl, inspectImage } from '../src/images.js';

const realFetch = globalThis.fetch;
afterEach(() => { globalThis.fetch = realFetch; });
const post = (path, body, headers = {}) => worker.fetch(new Request('https://x' + path, { method: 'POST', headers, body: typeof body === 'string' ? body : JSON.stringify(body) }), {});
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
const node = (role, parts, more = {}) => ({ message: { author: { role }, content: { content_type: 'text', parts }, ...more } });

test('a share link becomes a conversation', async () => {
  globalThis.fetch = async (url) => {
    assert.equal(String(url), 'https://chatgpt.com/backend-api/share/6a55a5a4-9e00');
    return Response.json({ title: 'T', mapping: { a: { ...node('user', ['Hi']), children: ['b'] }, b: { ...node('assistant', ['**Yes**']), parent: 'a' } } });
  };
  const response = await post('/api/import', { url: 'https://chatgpt.com/share/6a55a5a4-9e00' });
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('cache-control'), 'no-store');
  assert.deepEqual((await response.json()).messages, [{ role: 'user', text: 'Hi' }, { role: 'assistant', text: '**Yes**' }]);
});

test('a Gemini share link becomes a conversation, also through its short address', async () => {
  const id = '0123456789abcdef0123456789abcdef';
  const turn = (question, extra, answers, chosen) => [['c'], null, [[question, 0, null, extra], 2], [answers.map(([key, text]) => [key, [text]]), null, null, chosen]];
  const share = [null, [turn('Hi', null, [['a', 'Old'], ['b', '**Yes** [cite: 1, 2]\n\nhttp://googleusercontent.com/image_generation_content/0']], 'b'), turn('More', [['file']], [['c', 'Fine']], 'c')], [false, 'Title']];
  const reply = (data, error) => new Response(`)]}'\n\n10\n${JSON.stringify([['wrb.fr', 'ujx1Bf', data && JSON.stringify([data]), null, null, error, 'generic']])}\n25\n[["e",4]]`);
  let location = `https://gemini.google.com/share/${id}?skid=1`;
  let answer = () => reply(share);
  const asked = [];
  globalThis.fetch = async (url, options = {}) => {
    asked.push(new URL(url).hostname);
    if (asked[asked.length - 1] === 'share.gemini.google') { assert.equal(options.redirect, 'manual'); return new Response(null, { status: 301, headers: { location } }); }
    assert.match(new URLSearchParams(options.body).get('f.req'), new RegExp(id));
    return answer();
  };
  const read = async (url) => { const response = await post('/api/import', { url }); return { status: response.status, ...(await response.json()) }; };
  const found = await read('https://share.gemini.google/AbCdEf123');
  assert.deepEqual([found.status, found.title, found.assistant, found.source], [200, 'Title', 'Gemini', `https://gemini.google.com/share/${id}`]);
  assert.deepEqual(found.messages.map(({ text }) => text), ['Hi', '**Yes**\n\n[Image not included: Gemini does not hand it over with the conversation.]', 'More', 'Fine']);
  assert.match(found.notices[0], /Files you gave to Gemini/);
  assert.equal((await read(`https://g.co/gemini/share/${id}`)).status, 200);
  answer = () => reply(null, [5]);
  assert.match((await read(`https://gemini.google.com/share/${id}`)).error, /no longer works/);
  answer = () => new Response('<html>');
  assert.equal((await read(`https://gemini.google.com/share/${id}`)).status, 502);
  asked.length = 0;
  location = 'http://169.254.169.254/share/0123456789abcdef';
  assert.equal((await read('https://share.gemini.google/AbCdEf123')).status, 404);
  assert.deepEqual(asked, ['share.gemini.google'], 'a redirect elsewhere is not followed');
  assert.match((await read('https://gemini.google.com/app/0123456789abcdef')).error, /private/);
});

test('links that cannot be read get a clear answer and are not fetched', async () => {
  globalThis.fetch = async () => { throw new Error('must not fetch'); };
  for (const [url, words] of [['https://chatgpt.com/c/6a55a5a4-9e00', /private/], ['https://evil.example/share/6a55a5a4-9e00', /share link/], ['', /share link/], ['http://169.254.169.254/', /share link/]]) {
    const response = await post('/api/import', { url });
    assert.equal(response.status, 400);
    assert.match((await response.json()).error, words);
  }
  globalThis.fetch = async () => new Response('', { status: 404 });
  const gone = await post('/api/import', { url: 'https://chatgpt.com/share/6a55a5a4-9e00' });
  assert.equal(gone.status, 404);
  assert.match((await gone.json()).error, /deleted/);
});

test('malformed requests and other sites are refused', async () => {
  assert.equal((await post('/api/import', 'not json')).status, 400);
  assert.equal((await post('/api/import', 'null')).status, 400);
  assert.equal((await post('/api/image', { url: 'https://e.org/a.png' }, { 'sec-fetch-site': 'cross-site' })).status, 403);
  assert.equal((await worker.fetch(new Request('https://x/api/image'), {})).status, 405);
});

test('internal and disguised addresses are refused', () => {
  for (const url of ['http://e.org/a', 'https://127.0.0.1/a', 'https://2130706433/', 'https://0x7f.1/', 'https://[::1]/', 'https://localhost/', 'https://a.localhost/', 'https://e.org:8443/', 'https://u:p@e.org/',
    'https://printer.local/', 'https://metadata.google.internal/', 'https://127.0.0.1.nip.io/', 'https://intranet/', 'file:///etc/passwd', 'https://localhost./', 'https://１２７.0.0.1/']) assert.equal(checkImageUrl(url), null, url);
  assert.ok(checkImageUrl('https://images.example.org/a.png?x=1'));
});

test('a redirect to an internal address is not followed', async () => {
  const seen = [];
  globalThis.fetch = async (url) => { seen.push(String(url)); return new Response(null, { status: 302, headers: { location: 'https://169.254.169.254/latest' } }); };
  assert.equal((await post('/api/image', { url: 'https://e.org/a.png' })).status, 400);
  assert.deepEqual(seen, ['https://e.org/a.png']);
});

test('only real pictures within the limits pass', async () => {
  globalThis.fetch = async () => new Response(png, { headers: { 'content-type': 'text/html' } });
  const good = await post('/api/image', { url: 'https://e.org/a' });
  assert.equal(good.headers.get('content-type'), 'image/png');
  globalThis.fetch = async () => new Response('<svg onload="x"/>'.padEnd(100));
  assert.equal((await post('/api/image', { url: 'https://e.org/a' })).status, 415);
  globalThis.fetch = async () => new Response(new Uint8Array(LIMITS.bytes + 1));
  assert.equal((await post('/api/image', { url: 'https://e.org/a' })).status, 413);
  const bomb = Buffer.from(png);
  bomb.writeUInt32BE(100000, 16);
  bomb.writeUInt32BE(100000, 20);
  assert.equal(inspectImage(bomb), null);
});

test('a bug does not leak details', async () => {
  const log = console.error;
  console.error = () => {};
  globalThis.fetch = async () => Response.json({ mapping: { a: null }, linear_conversation: 5 });
  const response = await post('/api/import', { url: 'https://chatgpt.com/share/6a55a5a4-9e00' });
  console.error = log;
  assert.ok(response.status >= 400);
  assert.doesNotMatch(await response.text(), /TypeError|undefined|at /);
});

test('missing pictures, files and steps are named', () => {
  const { messages, notices } = docFromShare({ title: 'T', mapping: {
    a: { ...node('user', [{ content_type: 'image_asset_pointer' }, 'What is this?'], { metadata: { attachments: [{ name: 'cat.png' }] } }), children: ['b'] },
    b: { ...node('assistant', ['search()'], { recipient: 'web' }), parent: 'a', children: ['c'] },
    c: { ...node('assistant', ['A cat.']), parent: 'b' }
  } }, 'x');
  assert.match(messages[0].text, /Attached file, not included: cat\.png.*Image not included.*What is this\?/s);
  assert.equal(messages[1].text, 'A cat.');
  assert.equal(notices.length, 1);
});

test('shared posts keep inline code, comparisons, list nesting and pictures', () => {
  const { messages } = docFromPostShare({ post: { text: 'T', attachments: [{ messages: [node('assistant', ['Use `<div>` here\n- a\n  - b']).message, node('assistant', ['<box>\n<AsyncImage src="https://e.org/a.png" alt="A"/>\n</box>']).message] }] } });
  assert.match(messages[0].text, /^Use `<div>` here\n- a\n {2}- b\n\n!\[A\]\(https:\/\/e\.org\/a\.png\)$/);
});

test('pictures from the web that ChatGPT found are placed where its answer shows them', () => {
  const text = '## Animals \u{1f405}\n<box gap={3}>\n  <row>\n    <AsyncImage query="Tiger in a forest" maxWidth="116px"/>\n    <box flex="1">\n      **1. Tiger** \u{1f405}\n    </box>\n  </row>\n  <row>\n    <AsyncImage query="Red panda"/>\n    **2. Panda**\n  </row>\n  <AsyncImage query="Unknown"/>\n</box>';
  const at = (query) => { const from = Array.from(text.slice(0, text.indexOf(`<AsyncImage query="${query}"`))).length; return { type: 'async_image', start_index: from, end_index: from + Array.from(/<AsyncImage[^>]*>/.exec(text.slice(text.indexOf(`<AsyncImage query="${query}"`)))[0]).length }; };
  const copy = (name) => `https://images.openai.com/static-rsc-4/${name}?purpose=inline`;
  const metadata = {
    genui_components: [{ ...at('Tiger in a forest'), component_resolution_id: 'a' }, { ...at('Red panda'), safe_urls: [{ url: 'https://www.pandas.org/x' }, { url: copy('B') }] }, { ...at('Unknown'), safe_urls: [{ url: 'javascript:alert(1)' }] }],
    model_dil_v2: { appData: { opGenui: { componentResults: { a: { state: { images: [{ url: 'https://e.org/tigers', thumbnail_url: copy('A'), title: 'Tigers' }] } } } } } }
  };
  const one = { ...node('assistant', [text]).message, metadata };
  const expected = `## Animals \u{1f405}\n\n![Tiger in a forest (e.org)](${copy('A')}#photo)\n\n**1. Tiger** \u{1f405}\n\n![Red panda (pandas.org)](${copy('B')}#photo)\n\n**2. Panda**\n\n[Image not included: ChatGPT does not hand it over with the conversation.]`;
  assert.equal(docFromPostShare({ post: { text: 'T', attachments: [{ messages: [one] }] } }).messages[0].text, expected);
  assert.equal(docFromShare({ mapping: { a: { message: one } } }, 'x').messages[0].text, expected, 'a whole conversation too');
});

test('a row of pictures is included, or named when it is not there', () => {
  const row = '\ue200image_group\ue202{"query":["tiger"]}\ue201';
  const read = (metadata) => docFromShare({ mapping: { a: { message: { ...node('assistant', [`Look:\n\n${row}\n\nDone.`]).message, metadata } } } }, 'x').messages[0].text.replace(/\n+/g, '\n');
  assert.match(read({}), /^Look:\n\[Pictures from the web not included.*\]\nDone\.$/);
  assert.equal(read({ content_references: [{ type: 'image_group', matched_text: row, images: [{ image_result: { url: 'https://e.org/', title: 'Tiger', thumbnail_url: 'https://e.org/$&.jpg' } }] }] }), 'Look:\n![Tiger (e.org)](https://e.org/$&.jpg#photo)\nDone.');
});

test('a chart that ChatGPT draws itself is named, not dropped', () => {
  const read = (text) => docFromPostShare({ post: { text: 'T', attachments: [{ messages: [node('assistant', [text]).message] }] } }).messages[0].text;
  assert.equal(read('<box>\nSales\n<BarChart data={[1, 2]} title="Sales"/>\n<Icon name="x"/>\n</box>'), 'Sales\n\n[Chart not included: ChatGPT did not hand over its data.]');
});

test('citation markers are removed, named entities keep their name', () => {
  const text = 'Whales sing. \ue200cite\ue202turn0search4\ue202turn0news2\ue201 See \ue200entity\ue202["company","SAGE","publisher"]\ue201 now.';
  assert.equal(docFromShare({ mapping: { a: node('assistant', [text]) } }, 'x').messages[0].text, 'Whales sing. See SAGE now.');
});

test('the worker does not need Node compatibility', async () => {
  const { readFile } = await import('node:fs/promises');
  assert.doesNotMatch(await readFile(new URL('../public/_worker.js', import.meta.url), 'utf8'), /\bBuffer\b|\bprocess\./);
});

test('a link without a real title is named after its first heading', () => {
  const titled = (text, answer) => docFromPostShare({ post: { text, attachments: [{ messages: [node('assistant', [answer]).message] }] } }).title;
  assert.equal(titled('Check out this chat', 'Sure.\n\n# Question **10**\n\nText'), 'Question 10');
  assert.equal(titled('Check out this chat', 'No heading'), 'Check out this chat');
  assert.equal(titled('My notes', '# Other'), 'My notes');
});

test('a link works without https:// and inside a sentence, and only on its own site', () => {
  const id = '6a55a5a4-9e00';
  for (const [text, expected] of [
    [`chatgpt.com/share/${id}`, { kind: 'share', id }],
    [`Look: https://chatgpt.com/share/${id}.`, { kind: 'share', id }],
    ['gemini.google.com/share/6ba99504ab08', { kind: 'gemini', id: '6ba99504ab08' }],
    ['share.gemini.google/AbCdEf123', { kind: 'gemini-short', id: 'AbCdEf123' }],
    [`claude.ai/share/${id}`, { kind: 'garbage' }],
    [`evil.example/chatgpt.com/share/${id}`, { kind: 'garbage' }],
    [`https://chatgpt.com/g/g-p-abc-name/c/${id}`, { kind: 'private' }],
    ['gemini.google.com/u/1/app/0123456789abcdef', { kind: 'gemini-private' }]
  ]) assert.deepEqual(classifyLink(text), expected, text);
});

test('one address cannot send requests without end', async () => {
  globalThis.fetch = async () => new Response('', { status: 404 });
  const ask = async (ip) => (await post('/api/import', { url: 'https://chatgpt.com/share/6a55a5a4-9e00' }, { 'cf-connecting-ip': ip })).status;
  const seen = await Promise.all(Array.from({ length: 21 }, () => ask('192.0.2.1')));
  assert.deepEqual([seen[19], seen[20]], [404, 429]);
  assert.equal(await ask('192.0.2.2'), 404, 'others are not affected');
});

test('pages keep their status and say who may frame them', async () => {
  const env = { ASSETS: { fetch: async (request) => new Response('x', { status: request.url.endsWith('/nope') ? 404 : 200, headers: { 'content-type': 'text/html' } }) } };
  for (const [path, status] of [['/', 200], ['/nope', 404]]) {
    const response = await worker.fetch(new Request('https://x' + path), env);
    assert.equal(response.status, status);
    assert.match(response.headers.get('content-security-policy'), /frame-ancestors 'self'/);
    assert.equal(response.headers.get('content-type'), 'text/html');
  }
});

test('files that never change are kept by the browser, pages are not', async () => {
  const env = { ASSETS: { fetch: async () => new Response('x', { headers: { 'cache-control': 'public, max-age=0, must-revalidate' } }) } };
  const kept = async (path) => Number(/max-age=(\d+)/.exec((await worker.fetch(new Request(`https://x${path}`), env)).headers.get('cache-control'))[1]);
  assert.equal(await kept('/assets/app/chunk-7YFXYAXG.js'), 31536000);
  assert.equal(await kept('/assets/site/styles/minimal.webp'), 86400);
  for (const path of ['/', '/chatgpt-to-pdf', '/assets/app/app.js', '/assets/site/site.css', '/sitemap.xml']) assert.equal(await kept(path), 0, path);
});

test('the contact form sends one email, and says so when it cannot', async () => {
  const real = globalThis.fetch;
  const sent = [];
  let status = 200;
  globalThis.fetch = async (url, options) => { sent.push({ url, ...options, body: JSON.parse(options.body) }); return new Response('{}', { status }); };
  const write = async (body, env = { RESEND_API_KEY: 'key' }) => {
    const response = await worker.fetch(new Request('https://x/api/feedback', { method: 'POST', body: JSON.stringify(body) }), env);
    return [response.status, await response.json()];
  };
  try {
    assert.deepEqual(await write({ topic: 'problem', message: ' It broke. ', email: 'a@example.com' }), [200, { sent: true }]);
    assert.equal(sent[0].url, 'https://api.resend.com/emails');
    assert.equal(sent[0].body.subject, 'Exportly: Problem');
    assert.equal(sent[0].body.reply_to, 'a@example.com');
    assert.match(sent[0].body.text, /^It broke\./);
    await write({ topic: 'constructor', message: 'x' });
    assert.equal(sent[1].body.subject, 'Exportly: Feedback');
    assert.ok(!('reply_to' in sent[1].body));
    for (const bad of [{}, { message: '  ' }, { message: 'x'.repeat(2001) }, { message: 'x', email: 'a@b.com\nBcc: c@d.com' }, { message: 'x', email: 'nobody' }, { message: ['x'] }]) assert.equal((await write(bad))[0], 400, JSON.stringify(bad).slice(0, 60));
    assert.deepEqual(await write({ message: 'buy', website: 'spam.example' }), [200, { sent: true }]);
    assert.equal(sent.length, 2);
    assert.equal((await write({ message: 'x' }, {}))[0], 503);
    status = 403;
    const [code, { error }] = await write({ message: 'x' });
    assert.equal(code, 502);
    assert.doesNotMatch(error, /key|resend/i);
  } finally { globalThis.fetch = real; }
});
