/* The server side of Exportly: what a browser cannot do because other sites do not allow it.
 * It reads a share link, and fetches a picture whose host refuses direct access.
 * Documents are made in the browser. Bundled into public/_worker.js. */
import { HttpError, json, post } from './_lib/http.js';
import { importLink } from './_lib/import.js';
import { checkImageUrl, inspectImage, readLimited } from '../src/images.js';

const ROUTES = {
  '/api/import': post(async ({ url }) => json(await importLink(url))),
  '/api/image': post(async ({ url }) => fetchImage(url))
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

export default {
  async fetch(request, env) {
    const { pathname } = new URL(request.url);
    if (ROUTES[pathname]) return ROUTES[pathname](request);
    const response = await env.ASSETS.fetch(request);
    if (!response.ok || !pathname.startsWith('/assets/doc/')) return response;
    const kept = new Response(response.body, response); // document fonts, needed again when the connection is gone
    kept.headers.set('cache-control', 'public, max-age=604800');
    return kept;
  }
};
