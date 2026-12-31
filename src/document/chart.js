/* Charts. ChatGPT gives the data of a chart, not a picture of it. In a document's Markdown it is a code block:
 *   ```chart
 *   { "chartType": "bar", "xKey": "animal", "series": [{ "dataKey": "weight", "label": "Weight", "valueSuffix": " kg" }], "data": [{ "animal": "Tiger", "weight": 180 }] }
 *   ```
 * It becomes a picture (../draw-chart.js), or a table where a format has no pictures. */
const DRAWN = ['bar', 'line', 'area', 'pie'];
const words = (value) => (typeof value === 'string' || typeof value === 'number' ? String(value).replace(/\s+/g, ' ') : '');
const NUMBER = new Intl.NumberFormat('en', { maximumFractionDigits: 6 });

export const amount = (value, { prefix, suffix }) => (value === null ? '' : `${value < 0 ? '\u2212' : ''}${prefix}${NUMBER.format(Math.abs(value))}${suffix}`);

/* -> { type, description, labels, series: [{ label, prefix, suffix, values }], drawn }, or null when it is no chart.
 * drawn: whether we know how to draw it as it was. */
export function readChart(content) {
  if (typeof content === 'string') { try { content = JSON.parse(content); } catch (err) { return null; } }
  const { chartType, xKey, series, data, meta } = content || {};
  if (typeof chartType !== 'string' || typeof xKey !== 'string' || !Array.isArray(series) || !Array.isArray(data)) return null;
  if (!series.length || series.length > 12 || !data.length || data.length > 1000 || [...series, ...data].some((entry) => !entry || typeof entry !== 'object')) return null;
  const read = series.map(({ dataKey, label, valuePrefix, valueSuffix }) => ({
    label: words(label) || words(dataKey), prefix: words(valuePrefix), suffix: words(valueSuffix),
    values: data.map((row) => (typeof row[dataKey] === 'number' && Number.isFinite(row[dataKey]) ? row[dataKey] : null))
  }));
  if (read.some(({ values }) => values.every((value) => value === null))) return null;
  const type = chartType.toLowerCase();
  const round = type !== 'pie' || (read.length === 1 && read[0].values.every((value) => value === null || value >= 0) && read[0].values.some((value) => value > 0) && data.length <= 12);
  return { type, description: words(meta && (meta.title || meta.description)), labels: data.map((row) => words(row[xKey])), series: read, drawn: DRAWN.includes(type) && round };
}

export const chartName = ({ description, series }) => description || series.map(({ label }) => label).join(', ');

export function chartTable(chart) {
  const row = (cells) => `| ${cells.map((cell) => cell.replace(/\\/g, '\\\\').replace(/\|/g, '\\|')).join(' | ')} |`;
  const lines = [row(['', ...chart.series.map(({ label }) => label)]), row(['---', ...chart.series.map(() => '---:')])];
  chart.labels.forEach((label, i) => lines.push(row([label, ...chart.series.map((entry) => amount(entry.values[i], entry))])));
  return `${chart.description ? `*${chart.description.replace(/([\\*_`[\]])/g, '\\$1')}*\n\n` : ''}${lines.join('\n')}`;
}

/* What ChatGPT gave -> Markdown, or null. */
export function chartSource(content) {
  const chart = readChart(content);
  if (!chart) return null;
  if (!chart.drawn) return chartTable(chart);
  const text = JSON.stringify(typeof content === 'string' ? JSON.parse(content) : content);
  const fence = '`'.repeat(Math.max(3, ...(text.match(/`+/g) || []).map((run) => run.length + 1)));
  return `${fence}chart\n${text}\n${fence}`;
}

/* A document's Markdown with tables in place of its chart blocks. */
export const chartsAsTables = (text) => text.replace(/^(`{3,})chart(?: \{[^{}\n]*\})?\n(.+)\n\1$/gm, (all, fence, data) => { const chart = readChart(data); return chart ? chartTable(chart) : all; });
