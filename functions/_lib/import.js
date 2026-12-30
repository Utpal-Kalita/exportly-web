/* A ChatGPT or Gemini share link -> { title, source, messages: [{ role, text }], notices }.
 * These are the requests a signed-out visitor's browser makes, without cookies. They are undocumented:
 * if OpenAI or Google changes them, update this file and the reader it uses. */
import { docFromPostShare, docFromShare } from '../../src/import/chatgpt.js';
import { NOT_FOUND, docFromGemini, readReply } from '../../src/import/gemini.js';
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
  if (url.hostname === 'share.gemini.google') {
    const short = url.pathname.match(/^\/([A-Za-z0-9_-]{6,40})\/?$/);
    return short ? { kind: 'gemini-short', id: short[1] } : { kind: 'garbage' };
  }
  if (url.hostname === 'gemini.google.com' || url.hostname === 'g.co') {
    const share = url.pathname.match(/\/share\/([0-9a-f]{8,64})\/?$/);
    if (share) return { kind: 'gemini', id: share[1] };
    return { kind: /\/app\/[0-9a-f]+/.test(url.pathname) ? 'gemini-private' : 'garbage' };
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

const GONE = 'This share link no longer works. It may have been deleted. Create a new link in Gemini, or paste the text instead.';

async function askGemini(url, options) {
  try {
    return await fetch(url, { ...options, signal: AbortSignal.timeout(20000) });
  } catch (err) {
    throw new HttpError(502, 'Gemini did not answer. Try again, or paste the text instead.');
  }
}

/* The short address redirects to the real one. Only its id is used, wherever it points. */
async function followShort(id) {
  const response = await askGemini(`https://share.gemini.google/${id}`, { redirect: 'manual' });
  const found = classifyLink(response.headers.get('location'));
  if (found.kind !== 'gemini') throw new HttpError(404, GONE);
  return found.id;
}

async function readGemini(id) {
  const call = JSON.stringify([[['ujx1Bf', JSON.stringify([null, id, [4]]), null, 'generic']]]);
  const response = await askGemini('https://gemini.google.com/_/BardChatUi/data/batchexecute?rpcids=ujx1Bf&rt=c', {
    method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded;charset=UTF-8' }, body: new URLSearchParams({ 'f.req': call }).toString()
  });
  if (!response.ok) throw new HttpError(502, `Gemini refused that link (${response.status}). Try again later, or paste the text instead.`);
  let reply;
  try {
    reply = readReply(await response.text());
  } catch (err) {
    throw new HttpError(502, 'Gemini sent something unreadable for that link. Paste the text instead.');
  }
  if (reply.error === NOT_FOUND) throw new HttpError(404, GONE);
  if (!reply.share) throw new HttpError(502, 'Gemini did not hand over that conversation. Try again later, or paste the text instead.');
  return docFromGemini(reply.share, `https://gemini.google.com/share/${id}`);
}

export async function importLink(raw) {
  const found = classifyLink(raw);
  if (found.kind === 'gemini-private') {
    throw new HttpError(400, "That's a private conversation link. In Gemini choose Share conversation and copy that link, or paste the text instead.");
  }
  if (found.kind.startsWith('gemini')) {
    const shared = await readGemini(found.kind === 'gemini-short' ? await followShort(found.id) : found.id);
    if (!shared.messages.length) throw new HttpError(422, 'That conversation has no readable messages. Paste the text instead.');
    return shared;
  }
  if (found.kind === 'private') {
    throw new HttpError(400, "That's a private conversation link. In ChatGPT choose Share and copy that link, or paste the text instead.");
  }
  if (found.kind === 'garbage') {
    throw new HttpError(400, "That doesn't look like a share link from ChatGPT or Gemini. It should start with chatgpt.com/share/, chatgpt.com/s/, gemini.google.com/share/ or share.gemini.google/.");
  }
  const link = found.kind === 'share' ? `https://chatgpt.com/share/${found.id}` : `https://chatgpt.com/s/${found.id}`;
  const doc = found.kind === 'share' ? docFromShare(await fetchJson(found.id), link) : docFromPostShare(await fetchJson('post/' + found.id), link);
  if (!doc.messages.length) throw new HttpError(422, 'That conversation has no readable messages. Paste the text instead.');
  return doc;
}
