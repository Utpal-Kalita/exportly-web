import { $, make, number, run, takeText } from './frame.js';

const time = (seconds) => (seconds < 60 ? `${seconds} s` : `${Math.floor(seconds / 60)} min${seconds % 60 ? ` ${seconds % 60} s` : ''}`);
const show = ({ words, sentences, characters, paragraphs, reading, aloud, top }) => {
  const values = { words: number(words), characters: number(characters), sentences: number(sentences), paragraphs: number(paragraphs), reading: time(reading), aloud: time(aloud) };
  for (const [name, value] of Object.entries(values)) $(`count-${name}`).textContent = value;
  $('top').hidden = !top.length;
  $('top-words').replaceChildren(...top.map(([word, times]) => make('li', {}, make('span', { textContent: word }), make('strong', { textContent: number(times) }))));
};
const NONE = { words: 0, sentences: 0, characters: 0, paragraphs: 0, reading: 0, aloud: 0, top: [] };

takeText({
  empty: () => show(NONE),
  work: async (text) => { const counts = await run('words', { text }); return () => show(counts); },
  sample: 'Sleep helps the brain keep what it has learned. During deep sleep, new memories are replayed and moved to long-term storage.\n\nA short night does the opposite. Students who sleep less than six hours remember fewer facts the next day, even after the same amount of study. So the best way to end an evening of study is often to stop, and to sleep.'
});
