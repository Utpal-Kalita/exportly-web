/* An error whose message is written for the person using the page. */
export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

export function json(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' }
  });
}

/* Runs a POST handler; anything but an HttpError is a bug and stays vague. */
export function post(handler) {
  return async (request) => {
    if (request.method !== 'POST') return json({ error: 'Use POST.' }, 405);
    // the page is the only client: other sites may not spend our requests
    const from = request.headers.get('sec-fetch-site');
    if (from && from !== 'same-origin') return json({ error: 'Use this from the Exportly page.' }, 403);
    try {
      if (Number(request.headers.get('content-length')) > 10000) throw new HttpError(413, 'That request is too large.');
      let body;
      try { body = await request.json(); } catch (err) { throw new HttpError(400, 'Send JSON.'); }
      return await handler(body || {});
    } catch (err) {
      if (err instanceof HttpError) return json({ error: err.message }, err.status);
      console.error(err);
      return json({ error: 'Something went wrong.' }, 500);
    }
  };
}
