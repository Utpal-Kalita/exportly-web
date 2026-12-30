/* Several imported conversations -> one. A message with the role `part` is the heading that
 * starts each of them; everything else keeps its order, words and formatting. */
import { count } from './document/model.js';

const LONG = 200; // shorter answers may well be the same twice by chance

/* Questions with the answer to them. */
function exchanges(messages) {
  const out = [];
  for (const message of messages) {
    const last = out[out.length - 1];
    if (last && !last.some(({ role }) => role === 'assistant')) last.push(message);
    else out.push([message]);
  }
  return out;
}
const answerOf = (exchange) => exchange.filter(({ role }) => role === 'assistant').map(({ text }) => text.replace(/\s+/g, ' ').trim()).join('\n');

/* The conversation that is already in the list, whatever it is called. */
export function findSame(list, conversation) {
  const text = (entry) => entry.messages.map((message) => message.text.replace(/\s+/g, ' ').trim()).join('\n');
  return list.find((entry) => (/^https?:/.test(entry.source) && entry.source === conversation.source) || text(entry) === text(conversation));
}

export function combine(list) {
  if (list.length < 2) return list[0];
  const seen = new Map();
  const notices = [];
  const messages = list.flatMap((conversation) => {
    const repeated = new Map();
    const kept = exchanges(conversation.messages).filter((exchange) => {
      const answer = answerOf(exchange);
      const first = answer.length >= LONG && seen.get(answer);
      if (first && first !== conversation) repeated.set(first, (repeated.get(first) || 0) + 1);
      else if (!first) seen.set(answer, conversation);
      return !first || first === conversation;
    });
    for (const [first, times] of repeated) notices.push(`${count(times, 'answer')} in “${conversation.title}” ${times === 1 ? 'is' : 'are'} left out, because “${first.title}” already has ${times === 1 ? 'it' : 'them'}.`);
    if (!kept.length) return [];
    return [{ role: 'part', text: conversation.title.replace(/\s+/g, ' ') }, ...kept.flat().map((message) => ({ ...message, assistant: conversation.assistant || 'ChatGPT' }))];
  });
  const pair = list.map(({ title }) => title).join(' and ');
  const links = [...new Set(list.map(({ source }) => source).filter(Boolean))];
  return {
    title: list.length === 2 && pair.length <= 70 ? pair : `${list[0].title} and ${count(list.length - 1, 'more conversation')}`,
    source: links.join('\n'), messages, notices: [...new Set(list.flatMap((conversation) => conversation.notices)), ...notices]
  };
}
