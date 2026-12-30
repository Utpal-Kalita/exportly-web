/* Gemini's answer for a shared conversation -> { title, source, assistant, messages, notices }.
 * It is JSON in several lines, and the conversation is JSON inside that, in lists without names:
 * share = [_, turns, [_, title]], turn = [_, _, [[question], ...], [candidates, _, _, chosen id]],
 * candidate = [id, [Markdown]]. */
export const NOT_FOUND = 5;

/* -> { share } or { error: number } */
export function readReply(text) {
  for (const line of text.split('\n')) {
    if (!line.startsWith('[[')) continue;
    const reply = JSON.parse(line).find((entry) => Array.isArray(entry) && entry[0] === 'wrb.fr');
    if (!reply) continue;
    if (typeof reply[2] === 'string') return { share: (JSON.parse(reply[2]) || [])[0] };
    return { error: Array.isArray(reply[5]) ? reply[5][0] : 0 };
  }
  return { error: 0 };
}

/* What Gemini shows in place of these addresses is not in the shared data. */
const PLACEHOLDER = /^[ \t]*https?:\/\/googleusercontent\.com\/(\w+)\/\d+[ \t]*$/gm;
const clean = (text) => text.replace(/\r\n/g, '\n')
  .replace(PLACEHOLDER, (all, kind) => (/image/.test(kind) ? '[Image not included: Gemini does not hand it over with the conversation.]' : '[Part of this answer is not included: Gemini does not hand it over with the conversation.]'))
  .replace(/\[cite_start\]|[ \t]?\[cite: ?[\d, ]+\]/g, '').trim();

export function docFromGemini(share, source) {
  const messages = [];
  let attached = false;
  for (const turn of (Array.isArray(share) && share[1]) || []) {
    const [, , asked, answered] = Array.isArray(turn) ? turn : [];
    const question = asked && asked[0] && asked[0][0];
    if (asked && asked[0] && asked[0].slice(1).some((extra) => Array.isArray(extra) && extra.length)) attached = true;
    if (typeof question === 'string' && question.trim()) messages.push({ role: 'user', text: question.trim() });
    const candidates = (answered && Array.isArray(answered[0]) && answered[0]) || [];
    const chosen = candidates.find((candidate) => candidate && candidate[0] === answered[3]) || candidates[0];
    const answer = chosen && chosen[1] && chosen[1][0];
    if (typeof answer === 'string' && clean(answer)) messages.push({ role: 'assistant', text: clean(answer) });
  }
  const title = share && share[2] && share[2][1];
  return {
    title: (typeof title === 'string' && title.trim()) || 'Gemini conversation', source, assistant: 'Gemini', messages,
    notices: attached ? ['Files you gave to Gemini are not in the shared link, so they are not in the document.'] : []
  };
}
