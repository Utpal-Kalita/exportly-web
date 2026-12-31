import { $, number, run, takeText } from './frame.js';

const COUNTS = ['characters', 'visible', 'letters', 'digits', 'punctuation', 'spaces', 'lines', 'units', 'bytes'];
const plain = { characters: 0, visible: 0, letters: 0, digits: 0, punctuation: 0, spaces: 0, lines: 0, units: 0, bytes: 0, post: 0, sms: { length: 0, parts: 0, one: 160 } };
function show(counts) {
  for (const name of COUNTS) $(`count-${name}`).textContent = number(counts[name]);
  for (const row of document.querySelectorAll('[data-limit]')) {
    const most = row.dataset.count === 'sms' ? counts.sms.one : Number(row.dataset.limit);
    const length = row.dataset.count === 'sms' ? counts.sms.length : row.dataset.count === 'post' ? counts.post : counts.characters;
    const left = most - length;
    row.querySelector('meter').value = Math.min(1, length / most);
    row.querySelector('.left').textContent = row.dataset.count === 'sms' && counts.sms.parts > 1 ? `${counts.sms.parts} messages` : left < 0 ? `${number(-left)} too many` : `${number(left)} left`;
    row.classList.toggle('over', left < 0);
  }
}

takeText({
  empty: () => show(plain),
  work: async (text) => { const counts = await run('characters', { text }); return () => show(counts); },
  sample: 'Our reading group meets on Thursday at 18:00 in room 204. This week: chapter 3, with a short quiz at the end. New members are welcome 🙂 https://example.com/reading-group'
});
