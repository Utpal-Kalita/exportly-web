/* The server side of Exportly: what a browser cannot do because other sites do not allow it.
 * It reads a share link, sends the contact form, and fetches a picture whose host refuses direct access.
 * Documents are made in the browser. Bundled into public/_worker.js. */
import { sendFeedback } from './_lib/feedback.js';
import { HttpError, json, limited, post } from './_lib/http.js';
import { importLink } from './_lib/import.js';
import { ORIGIN, REDIRECTS } from '../site/config.mjs';
import { checkImageUrl, inspectImage, readLimited } from '../src/images.js';

const ROUTES = {
  '/api/import': limited(20, post(async ({ url }) => json(await importLink(url)))),
  '/api/feedback': limited(5, post(async (body, env) => json(await sendFeedback(body, env)))),
  '/api/image': limited(300, post(async ({ url }) => fetchImage(url)))
};

async function fetchImage(raw) {
  let target = raw;
  for (let hop = 0; hop < 4; hop++) {
    const url = checkImageUrl(target); // every redirect is checked again
    if (!url) throw new HttpError(400, 'Its address is not a public web address.');
    let response;
    try {
      response = await fetch(url, { redirect: 'manual', headers: { accept: 'image/png,image/jpeg,image/gif,image/webp' }, signal: AbortSignal.timeout(10000) });
    } catch (err) {
      throw new HttpError(502, 'Its website did not answer.');
    }
    if (response.status >= 300 && response.status < 400 && response.headers.get('location')) {
      try { target = new URL(response.headers.get('location'), url).href; } catch (err) { break; }
      continue;
    }
    if (!response.ok) throw new HttpError(502, `Its website answered with error ${response.status}.`);
    const bytes = await readLimited(response);
    if (!bytes) throw new HttpError(413, 'It is larger than 8 MB.');
    const image = inspectImage(bytes);
    if (!image) throw new HttpError(415, 'It is not a PNG, JPEG, GIF or WebP picture.');
    return new Response(bytes, { headers: { 'content-type': image.type, 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', 'content-disposition': 'attachment' } });
  }
  throw new HttpError(502, 'Its website redirected too often.');
}

/* For every page and file. The page's own policy is in its <meta>; only a header can say who may frame it. */
const HEADERS = {
  'content-security-policy': "frame-ancestors 'self'",
  'x-frame-options': 'SAMEORIGIN',
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'strict-origin-when-cross-origin',
  'permissions-policy': 'camera=(), microphone=(), geolocation=()',
  'strict-transport-security': 'max-age=31536000'
};

/* How long a browser may keep a file. Names with a hash and fonts never change; everything else is asked for again. */
const LASTING = [
  [/^\/assets\/app\/.+-[A-Z0-9]{8}\.js$|\.woff2$/, 'public, max-age=31536000, immutable'],
  [/^\/assets\/doc\//, 'public, max-age=604800'], // document fonts, needed again when the connection is gone
  [/^\/(assets\/site\/.+|favicon)\.(webp|png|jpg|svg|ico)$/, 'public, max-age=86400']
];

export default {
  async fetch(request, env) {
    const { pathname, search } = new URL(request.url);
    if (ROUTES[pathname]) return ROUTES[pathname](request, env);
    const moved = REDIRECTS[pathname.replace(/(?<=.)\/$/, '')];
    if (moved) return new Response(null, { status: 301, headers: { location: moved + search } });
    const page = !/\.\w+$/.test(pathname); // every page also exists as Markdown, for assistants that ask for it
    const asMarkdown = page && request.method === 'GET' && /\btext\/markdown\b/.test(request.headers.get('accept') || '');
    let response = asMarkdown ? await env.ASSETS.fetch(new Request(new URL(`${pathname === '/' ? '/index' : pathname.replace(/\/$/, '')}.md`, request.url))) : null;
    if (!response?.ok) response = await env.ASSETS.fetch(request);
    const sent = new Response(response.body, response);
    if (page) sent.headers.append('vary', 'Accept');
    if (response.ok && (pathname.endsWith('.md') || asMarkdown)) {
      sent.headers.set('content-type', 'text/markdown; charset=utf-8');
      if (pathname.endsWith('.md') && pathname !== '/skill.md') sent.headers.set('link', `<${ORIGIN}${pathname.replace(/(index)?\.md$/, '')}>; rel="canonical"`);
    }
    if (pathname === '/.well-known/ai-catalog.json') { sent.headers.set('content-type', 'application/ai-catalog+json'); sent.headers.set('access-control-allow-origin', '*'); }
    for (const [name, value] of Object.entries(HEADERS)) sent.headers.set(name, value);
    const lasting = response.ok && LASTING.find(([files]) => files.test(pathname));
    if (lasting) sent.headers.set('cache-control', lasting[1]);
    return sent;
  }
};
