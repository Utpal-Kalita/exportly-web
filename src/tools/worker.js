/* The text and JSON tools at work, off the main thread, so that a large file does not freeze the page. */
import { answer } from './answer.js';
import { runJson } from './json.js';
import { countCharacters, countWords } from './text.js';

answer({ json: runJson, words: ({ text }) => countWords(text), characters: ({ text }) => countCharacters(text) });
