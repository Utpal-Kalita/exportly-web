/* The heavy part of the tools, off the main thread, so that a large file does not freeze the page. */
import { runJson } from './json.js';
import { countCharacters, countWords } from './text.js';

const JOBS = { json: runJson, words: ({ text }) => countWords(text), characters: ({ text }) => countCharacters(text) };

self.onmessage = ({ data: { id, job, input } }) => {
  try { self.postMessage({ id, result: JOBS[job](input) }); } catch (err) { self.postMessage({ id, error: err.message }); }
};
