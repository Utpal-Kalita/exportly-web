import { $, copy, download, make, number, run, takeText } from './frame.js';

const formats = document.getElementById('output') !== null; // the validator has no output
const SHOWN = 200e3;
let output = '';

const place = ({ line, column }) => `Line ${number(line)}, column ${number(column)}`;
const goTo = (index) => make('button', { type: 'button', className: 'quiet', textContent: 'Go to the place', onclick: () => source.goTo(index) });
function problem(result) {
  return make('div', { className: 'problem' },
    make('p', {}, make('strong', { textContent: place(result) })), make('p', { textContent: result.message }),
    make('pre', { textContent: `${result.excerpt}\n${' '.repeat(result.caret)}^` }), goTo(result.index));
}
const LABELS = { objects: 'Objects', arrays: 'Lists', keys: 'Names', values: 'Values', depth: 'Levels deep' };

function show(result) {
  $('verdict').dataset.kind = result ? (result.valid ? 'good' : 'bad') : '';
  $('verdict').textContent = !result ? 'Paste JSON to check it.' : result.valid ? 'Valid JSON' : 'Not valid JSON';
  const details = [];
  if (result && !result.valid) details.push(problem(result));
  if (result && result.valid) {
    if (!formats) details.push(make('dl', { className: 'counts' }, ...Object.entries(LABELS).map(([key, label]) => make('div', {}, make('dt', { textContent: label }), make('dd', { textContent: number(result.stats[key]) })))));
    for (const warning of result.warnings) details.push(make('div', { className: 'problem' }, make('p', {}, make('strong', { textContent: place(warning) })), make('p', { textContent: warning.message }), goTo(warning.index)));
  }
  $('details').replaceChildren(...details);
  if (!formats) return;
  output = result && result.valid ? result.output : '';
  $('output').hidden = Boolean(result && !result.valid);
  $('output').value = output.slice(0, SHOWN);
  $('cut').hidden = output.length <= SHOWN;
  $('copy').disabled = $('download').disabled = !output;
}

const INDENT = { 2: '  ', 4: '    ', tab: '\t', none: '' };
const source = takeText({
  empty: () => show(null),
  work: async (text) => {
    const result = await run('json', { text, print: formats, ...(formats && { indent: INDENT[$('indent').value], sort: $('sort').checked }) });
    return () => show(result);
  },
  sample: formats
    ? '{"title":"Reading list","updated":"2026-03-14","books":[{"title":"Thinking in Systems","author":"Donella Meadows","pages":240,"read":true},{"title":"The Art of Statistics","author":"David Spiegelhalter","pages":448,"read":false}],"id":12345678901234567890}'
    : '{\n  "title": "Reading list",\n  "books": [\n    { "title": "Thinking in Systems", "pages": 240, "read": true },\n    { "title": "The Art of Statistics", "pages": 448, "read": False },\n  ]\n}'
});
if (formats) {
  $('indent').onchange = $('sort').onchange = () => source.again();
  $('copy').onclick = () => copy($('copy'), output);
  $('download').onclick = () => download(output, $('indent').value === 'none' ? 'data.min.json' : 'data.json', 'application/json');
}
