/* Pages advanced mode: one worker serves the API and the static assets.
 * tools/build-worker.mjs bundles this into public/_worker.js. */
import { onRequest as preview } from '../functions/api/preview.js';
import { onRequest as exportFile } from '../functions/api/export.js';

const ROUTES = { '/api/preview': preview, '/api/export': exportFile };

export default {
  async fetch(request, env) {
    const route = ROUTES[new URL(request.url).pathname];
    return route ? route({ request }) : env.ASSETS.fetch(request);
  }
};
