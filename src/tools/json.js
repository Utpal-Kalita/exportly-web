/* Checks and formats JSON by its own text. JSON.parse would round long numbers (12345678901234567890),
 * drop repeated keys and describe an error differently in every browser. */
const SPACE = /[ \t\n\r]*/y;
const STRING = /"[^"\\\u0000-\u001f]*(?:\\(?:["\\/bfnrt]|u[0-9a-fA-F]{4})[^"\\\u0000-\u001f]*)*"/y;
const NUMBER = /-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?/y;
const WORD = /[\p{L}_$][\p{L}\p{N}_$]*/uy;
const DEEPEST = 1000;
const MOST_WARNINGS = 20;

export class JsonError extends Error {
  constructor(message, index) { super(message); this.index = index; }
}

/* text -> { root, stats, warnings }. A node is { raw } or { open, items } or { open, keys, items }. */
export function parseJson(text) {
  let at = 0;
  const stats = { objects: 0, arrays: 0, keys: 0, values: 0, depth: 0 };
  const warnings = [];
  const match = (pattern) => { pattern.lastIndex = at; const found = pattern.exec(text); return found ? found[0] : ''; };
  const space = () => { at += match(SPACE).length; };
  const fail = (message, index = at) => { throw new JsonError(message, index); };
  const show = (index) => JSON.stringify(String.fromCodePoint(text.codePointAt(index)));

  function string(what) {
    const raw = match(STRING);
    if (raw) { at += raw.length; return raw; }
    for (let i = at + 1; i < text.length; i += 1) { // say what is wrong inside it
      if (text[i] === '"') break;
      if (text[i] === '\n' || text[i] === '\r') fail(`This ${what} does not end on its line. Close it with ", or write a line break as \\n.`);
      if (text[i] < ' ') fail('A tab or control character must be escaped inside text, for example as \\t.', i);
      if (text[i] !== '\\') continue;
      const next = text[i + 1];
      if (next === 'u' ? !/^[0-9a-fA-F]{4}$/.test(text.slice(i + 2, i + 6)) : !next || !'"\\/bfnrt'.includes(next)) fail('This backslash does not start a valid escape. Write \\\\ for a backslash.', i);
      i += 1;
    }
    return fail(`This ${what} is not closed. A " is missing.`);
  }
  function unexpected(expected) {
    if (at >= text.length) fail(`The text ends too early. ${expected}`);
    if (text[at] === "'") fail('JSON needs double quotes ("), not single quotes.');
    if (/[“”„]/.test(text[at])) fail('These are curly quotes. JSON needs straight ones (").');
    if (text.startsWith('//', at) || text.startsWith('/*', at)) fail('JSON does not allow comments.');
    fail(`${show(at)} is not expected here. ${expected}`);
  }
  function value(depth) {
    if (depth > DEEPEST) fail(`This is nested more than ${DEEPEST} levels deep, which Exportly does not read.`);
    const first = text[at];
    if (first === '{' || first === '[') return first === '{' ? object(depth + 1) : array(depth + 1);
    stats.values += 1;
    if (first === '"') return { raw: string('text') };
    const number = match(NUMBER);
    if (number) {
      const next = text[at + number.length];
      if (/^-?0$/.test(number) && /\d/.test(next || '')) fail('A number cannot start with 0.');
      if (next === '.') fail('A number needs a digit after the decimal point.', at + number.length);
      at += number.length;
      return { raw: number };
    }
    const word = match(WORD);
    if (['true', 'false', 'null'].includes(word)) { at += word.length; return { raw: word }; }
    const meant = { True: 'true', TRUE: 'true', False: 'false', FALSE: 'false', None: 'null', NULL: 'null', Null: 'null', nil: 'null' }[word];
    if (meant) fail(`Write ${meant}, not ${word}.`);
    if (['undefined', 'NaN', 'Infinity'].includes(word)) fail(`JSON has no ${word}. Use null instead.`);
    if (word) fail(`${word.slice(0, 40)} needs double quotes around it if it is text.`);
    if (first === '+' || first === '.') fail('A number starts with a digit or a minus sign.');
    return unexpected('A value should be here.');
  }
  /* After an item: a comma and another item, or the end. */
  function more(close, start, kind) {
    space();
    if (text[at] === ',') {
      const comma = at;
      at += 1;
      space();
      if (text[at] === close) fail(`Remove this comma: nothing comes after it in the ${kind}.`, comma);
      return true;
    }
    if (text[at] === close) { at += 1; return false; }
    if (at >= text.length) fail(`This ${kind} is not closed. A ${close} is missing.`, start);
    if (/["{[\d\-tfn]/.test(text[at])) fail('A comma is missing before this.');
    return unexpected(`A comma or ${close} should be here.`);
  }
  function array(depth) {
    const start = at;
    const items = [];
    stats.arrays += 1;
    stats.depth = Math.max(stats.depth, depth);
    at += 1;
    space();
    if (text[at] === ']') { at += 1; return { open: '[', items }; }
    do { items.push(value(depth)); } while (more(']', start, 'list'));
    return { open: '[', items };
  }
  function object(depth) {
    const start = at;
    const keys = [];
    const items = [];
    const seen = new Set();
    stats.objects += 1;
    stats.depth = Math.max(stats.depth, depth);
    at += 1;
    space();
    if (text[at] === '}') { at += 1; return { open: '{', keys, items }; }
    do {
      if (text[at] !== '"') {
        const word = match(WORD);
        if (word) fail(`The name ${word.slice(0, 40)} needs double quotes around it.`);
        unexpected('A name in double quotes should be here.');
      }
      const place = at;
      const raw = string('name');
      const name = raw.includes('\\') ? JSON.parse(raw) : raw.slice(1, -1);
      if (seen.has(name) && warnings.length < MOST_WARNINGS) warnings.push({ message: `The name ${raw.slice(0, 60)} is in the same object more than once. Most programs keep only the last one.`, index: place });
      seen.add(name);
      keys.push({ raw, name });
      stats.keys += 1;
      space();
      if (text[at] !== ':') fail(`A colon is missing after the name ${raw.slice(0, 60)}.`);
      at += 1;
      space();
      items.push(value(depth));
    } while (more('}', start, 'object'));
    return { open: '{', keys, items };
  }

  if (text.charCodeAt(0) === 0xfeff) at = 1;
  space();
  if (at >= text.length) fail('There is no JSON here yet.');
  const root = value(0);
  space();
  if (at < text.length) fail(text[at] === '}' || text[at] === ']' ? `This ${text[at]} closes nothing. Remove it.` : 'The JSON is already complete before this. A file holds one object, list or value.');
  return { root, stats, warnings };
}

/* indent: '  ', '\t' or '' for one line without spaces */
export function printJson(root, { indent = '  ', sort = false } = {}) {
  const out = [];
  const line = indent ? (depth) => `\n${indent.repeat(depth)}` : () => '';
  const colon = indent ? ': ' : ':';
  (function print(node, depth) {
    if (!node.items) { out.push(node.raw); return; }
    const close = node.open === '{' ? '}' : ']';
    if (!node.items.length) { out.push(node.open, close); return; }
    let order = node.items.map((_, i) => i);
    if (sort && node.keys) order = order.sort((a, b) => (node.keys[a].name < node.keys[b].name ? -1 : node.keys[a].name > node.keys[b].name ? 1 : a - b));
    out.push(node.open);
    order.forEach((i, n) => {
      out.push(n ? ',' : '', line(depth + 1));
      if (node.keys) out.push(node.keys[i].raw, colon);
      print(node.items[i], depth + 1);
    });
    out.push(line(depth), close);
  })(root, 0);
  return out.join('');
}

/* Where a position is, with the lines around it. */
export function placeOf(text, index) {
  const before = text.slice(0, index);
  const line = (before.match(/\r\n|\r|\n/g) || []).length + 1;
  const start = Math.max(before.lastIndexOf('\n'), before.lastIndexOf('\r')) + 1;
  const end = /[\r\n]|$/.exec(text.slice(index, index + 24)).index;
  const from = Math.max(start, index - 20);
  return { line, column: index - start + 1, index, excerpt: `${from > start ? '…' : ''}${text.slice(from, index + end)}`.replace(/\t/g, ' '), caret: index - from + (from > start ? 1 : 0) };
}

export function runJson({ text, indent, sort, print = true }) {
  try {
    const { root, stats, warnings } = parseJson(text);
    return { valid: true, stats, warnings: warnings.map(({ message, index }) => ({ message, ...placeOf(text, index) })), output: print ? printJson(root, { indent, sort }) : '' };
  } catch (err) {
    if (!(err instanceof JsonError)) throw err;
    return { valid: false, message: err.message, ...placeOf(text, err.index) };
  }
}
