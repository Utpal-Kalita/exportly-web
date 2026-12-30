import { buildDoc, toMarkdown, jsonError } from '../_lib/convert.js';

export async function onRequestPost({ request }) {
  let body;
  try {
    body = await request.json();
  } catch (err) {
    return jsonError('Send JSON.');
  }
  try {
    const doc = await buildDoc(body);
    const markdown = toMarkdown(doc);
    return new Response(JSON.stringify({
      title: doc.title,
      source: doc.source,
      turns: doc.turns.length,
      words: markdown.split(/\s+/).filter(Boolean).length,
      markdown,
      messages: doc.turns
    }), { headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } });
  } catch (err) {
    return jsonError(err.message || 'Something went wrong.', err.status || 500);
  }
}

export async function onRequest({ request }) {
  if (request.method === 'POST') return onRequestPost({ request });
  return jsonError('Use POST.', 405);
}
