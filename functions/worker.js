/* The server side of Exportly: what a browser cannot do because other sites do not allow it.
 * It reads a share link, and fetches a picture whose host refuses direct access.
 * Documents are made in the browser. Bundled into public/_worker.js. */
import { HttpError, json, limited, post } from './_lib/http.js';
import { importLink } from './_lib/import.js';
import { checkImageUrl, inspectImage, readLimited } from '../src/images.js';

const ROUTES = {
  '/api/import': limited(20, post(async ({ url }) => json(await importLink(url)))),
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

export default {
  async fetch(request, env) {
    const { pathname } = new URL(request.url);
    if (ROUTES[pathname]) return ROUTES[pathname](request);
    const response = await env.ASSETS.fetch(request);
    const sent = new Response(response.body, response);
    for (const [name, value] of Object.entries(HEADERS)) sent.headers.set(name, value);
    if (response.ok && pathname.startsWith('/assets/doc/')) sent.headers.set('cache-control', 'public, max-age=604800'); // document fonts, needed again when the connection is gone
    return sent;
  }
};
