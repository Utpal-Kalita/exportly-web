/* A ChatGPT share link -> { title, source, messages: [{ role, text }], notices }.
 * Both endpoints are undocumented: if OpenAI changes them, update this file and the reader it uses. */
import { docFromPostShare, docFromShare } from '../../src/import/chatgpt.js';
import { HttpError } from './http.js';

const ALLOWED_HOSTS = new Set(['chatgpt.com', 'www.chatgpt.com', 'chat.openai.com']);

/* ------------------------------------------------------------------ *
 * Share link -> document
 * ------------------------------------------------------------------ */

/* What kind of link is this? A share id, a private /c/ link, the newer /s/t_ form,
   or something that is not a ChatGPT link at all. The page shows one sentence per case. */
export function classifyLink(raw) {
  const text = String(raw || '').trim();
  if (!text) return { kind: 'garbage' };
  let url;
  try {
    url = new URL(text);
  } catch (err) {
    const share = text.match(/share\/([A-Za-z0-9-]{8,})/);
    if (share) return { kind: 'share', id: share[1] };
    if (/\/c\/[A-Za-z0-9-]{8,}/.test(text)) return { kind: 'private' };
    const post = text.match(/\/s\/(t_[A-Za-z0-9]+)/);
    if (post) return { kind: 'postshare', id: post[1] };
    return { kind: 'garbage' };
  }
  if (!ALLOWED_HOSTS.has(url.hostname)) return { kind: 'garbage' };
  const share = url.pathname.match(/\/share\/([A-Za-z0-9-]{8,})/);
  if (share) return { kind: 'share', id: share[1] };
  if (/^\/c\/[A-Za-z0-9-]{8,}/.test(url.pathname)) return { kind: 'private' };
  const post = url.pathname.match(/^\/s\/(t_[A-Za-z0-9]+)/);
  if (post) return { kind: 'postshare', id: post[1] };
  return { kind: 'garbage' };
}

async function fetchJson(path) {
  let response;
  try {
    response = await fetch('https://chatgpt.com/backend-api/share/' + path, {
      headers: {
        'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
        accept: 'application/json'
      },
      signal: AbortSignal.timeout(20000)
    });
  } catch (err) {
    throw new HttpError(502, 'ChatGPT did not answer. Try again, or paste the text instead.');
  }
  if (response.status === 404) throw new HttpError(404, 'This share link no longer works. It may have been deleted. Create a new link in ChatGPT, or paste the text instead.');
  if (!response.ok) throw new HttpError(502, `ChatGPT refused that link (${response.status}). Try again later, or paste the text instead.`);
  try {
    return await response.json();
  } catch (err) {
    throw new HttpError(502, 'ChatGPT sent something unreadable for that link. Paste the text instead.');
  }
}

export async function importLink(raw) {
  const found = classifyLink(raw);
  if (found.kind === 'private') {
    throw new HttpError(400, "That's a private conversation link. In ChatGPT choose Share and copy that link, or paste the text instead.");
  }
  if (found.kind === 'garbage') {
    throw new HttpError(400, "That doesn't look like a ChatGPT share link. It should start with chatgpt.com/share/ or chatgpt.com/s/.");
  }
  const link = found.kind === 'share' ? `https://chatgpt.com/share/${found.id}` : `https://chatgpt.com/s/${found.id}`;
  const doc = found.kind === 'share' ? docFromShare(await fetchJson(found.id), link) : docFromPostShare(await fetchJson('post/' + found.id), link);
  if (!doc.messages.length) throw new HttpError(422, 'That conversation has no readable messages. Paste the text instead.');
  return doc;
}
