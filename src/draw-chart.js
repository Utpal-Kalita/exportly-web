/* A chart (document/chart.js) -> a PNG, 1600 pixels wide: about 240 dots an inch on a page. */
import { amount, readChart } from './document/chart.js';

const W = 1600;
const INK = '#20262d';
const SOFT = '#59626d';
const LINE = '#dde1e5';
const COLOURS = ['#2f6690', '#d9782d', '#4f8a5b', '#8a5a9e', '#c2504d', '#6f7d8c', '#b08d2e', '#3f8f94', '#a65f7f', '#5b6bb0', '#85a03b', '#8c6a4f'];
const FAMILY = '"Instrument Sans",Arial,"Noto Sans",sans-serif';
const font = (size, weight = 400) => `${weight} ${size}px ${FAMILY}`;
const SMALL = 30;

/* Round steps from below the lowest to above the highest value; bars start at zero. */
export function ticks(low, high, zero = true) {
  let from = zero ? Math.min(0, low) : low;
  let to = zero ? Math.max(0, high) : high;
  if (from === to) { from -= from ? Math.abs(from) / 2 : 0; to += to ? Math.abs(to) / 2 : 1; }
  const raw = (to - from) / 5;
  const power = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((n) => n * power).find((n) => n >= raw * 0.999);
  const first = Math.floor(from / step + 1e-9);
  const last = Math.ceil(to / step - 1e-9);
  return Array.from({ length: last - first + 1 }, (_, i) => Number(((first + i) * step).toPrecision(12)));
}

function short(pen, text, room) {
  if (pen.measureText(text).width <= room) return text;
  let cut = Array.from(text);
  while (cut.length > 1 && pen.measureText(`${cut.join('')}…`).width > room) cut = cut.slice(0, -1);
  return `${cut.join('').trimEnd()}…`;
}

export async function drawChart(source) {
  const chart = readChart(source);
  if (!chart || !chart.drawn) return null;
  await Promise.all([document.fonts.load(font(SMALL)), document.fonts.load(font(SMALL, 600))]).catch(() => {});
  const canvas = document.createElement('canvas');
  canvas.width = W;
  const pen = canvas.getContext('2d');
  pen.font = font(SMALL);
  const { type, labels, series } = chart;
  const measure = (text) => pen.measureText(text).width;
  const widest = Math.max(...labels.map(measure));
  const lying = type === 'bar' && (labels.length > 14 || widest > ((W - 160) / labels.length) * 0.94); // names that do not fit side by side
  const inGroup = lying ? Math.max(24, Math.min(46, 1500 / (labels.length * series.length))) : 0;
  const HEAD = 78;
  canvas.height = lying ? Math.min(2100, Math.round(HEAD + labels.length * (inGroup * series.length + 22) + 70)) : type === 'pie' ? 760 : 860;
  const H = canvas.height;
  pen.fillStyle = '#fff';
  pen.fillRect(0, 0, W, H);
  const write = (text, x, y, { align = 'left', colour = INK, weight = 400 } = {}) => { pen.font = font(SMALL, weight); pen.textAlign = align; pen.textBaseline = 'middle'; pen.fillStyle = colour; pen.fillText(text, x, y); };

  if (type === 'pie') {
    const [{ values }] = series;
    const total = values.reduce((sum, value) => sum + (value || 0), 0);
    const R = 320;
    let at = -Math.PI / 2;
    values.forEach((value, i) => {
      const to = at + ((value || 0) / total) * Math.PI * 2;
      pen.beginPath(); pen.moveTo(400, H / 2); pen.arc(400, H / 2, R, at, to); pen.closePath();
      pen.fillStyle = COLOURS[i % COLOURS.length]; pen.fill(); pen.strokeStyle = '#fff'; pen.lineWidth = 4; pen.stroke();
      at = to;
      const y = H / 2 + (i - (values.length - 1) / 2) * 56;
      pen.fillRect(820, y - 13, 26, 26);
      const share = `${Math.round(((value || 0) / total) * 1000) / 10}%`;
      const own = amount(value, series[0]);
      const said = own.endsWith('%') ? own : own ? `${own} (${share})` : '';
      write(short(pen, labels[i], 690 - measure(said)), 864, y);
      write(said, W - 20, y, { align: 'right', colour: SOFT });
    });
  } else {
    if (series.length > 1) { // which colour is which
      let x = 20;
      series.forEach(({ label }, i) => { const text = short(pen, label, 360); if (x + measure(text) + 44 > W) return; pen.fillStyle = COLOURS[i]; pen.fillRect(x, 20, 26, 26); write(text, x + 38, 34); x += measure(text) + 84; });
    } else write(short(pen, series[0].label, W - 40), 20, 34, { weight: 600 });
    const all = series.flatMap(({ values }) => values).filter((value) => value !== null);
    const marks = ticks(Math.min(...all), Math.max(...all), type !== 'line');
    const units = series.every(({ prefix, suffix }) => prefix === series[0].prefix && suffix === series[0].suffix) ? series[0] : { prefix: '', suffix: '' };
    const said = marks.map((mark) => amount(mark, units));
    const part = (value) => (value - marks[0]) / (marks.at(-1) - marks[0]);
    pen.lineWidth = 2;
    pen.strokeStyle = LINE;
    const stroke = (...points) => { pen.beginPath(); points.forEach(([x, y], i) => (i ? pen.lineTo(x, y) : pen.moveTo(x, y))); pen.stroke(); };
    if (lying) {
      const left = Math.min(widest, 680) + 40;
      const right = W - 40 - Math.max(...series.flatMap((entry) => entry.values.map((value) => measure(amount(value, entry)))));
      const X = (value) => left + part(value) * (right - left);
      const bottom = H - 60;
      let shown = -Infinity;
      marks.forEach((mark, i) => { stroke([X(mark), HEAD], [X(mark), bottom]); if (X(mark) - measure(said[i]) / 2 > shown + 16) { write(said[i], X(mark), H - 30, { align: 'center', colour: SOFT }); shown = X(mark) + measure(said[i]) / 2; } });
      const band = (bottom - HEAD) / labels.length;
      labels.forEach((label, i) => {
        const middle = HEAD + band * (i + 0.5);
        write(short(pen, label, left - 40), left - 20, middle, { align: 'right' });
        series.forEach((entry, k) => {
          const value = entry.values[i];
          if (value === null) return;
          const thick = (band - 14) / series.length;
          const y = middle + (k - series.length / 2) * thick;
          pen.fillStyle = COLOURS[k];
          pen.fillRect(Math.min(X(0), X(value)), y + 1, Math.max(2, Math.abs(X(value) - X(0))), thick - 2);
          if (thick >= 24) write(amount(value, entry), Math.max(X(0), X(value)) + 12, y + thick / 2, { colour: SOFT });
        });
      });
    } else {
      const left = Math.max(...said.map(measure)) + 44;
      const right = W - 20;
      const top = HEAD + 44;
      const bottom = H - 66;
      const Y = (value) => bottom - part(value) * (bottom - top);
      marks.forEach((mark, i) => { stroke([left, Y(mark)], [right, Y(mark)]); write(said[i], left - 20, Y(mark), { align: 'right', colour: SOFT }); });
      const band = (right - left) / labels.length;
      const middle = (i) => left + band * (i + 0.5);
      const each = Math.max(1, Math.ceil(Math.min(widest + 20, 300) / band)); // every how many names fit
      labels.forEach((label, i) => { if (i % each === 0) write(short(pen, label, Math.max(band * each - 12, 60)), middle(i), H - 30, { align: 'center' }); });
      series.forEach((entry, k) => {
        pen.fillStyle = pen.strokeStyle = COLOURS[k];
        const points = entry.values.map((value, i) => (value === null ? null : [middle(i), Y(value)]));
        const fits = (i) => measure(amount(entry.values[i], entry)) < (type === 'bar' ? Math.min(band * 0.9, 220) / series.length : band) - 4;
        const allFit = points.every((point, i) => !point || fits(i)); // some numbers but not others would look like a choice
        if (type === 'bar') {
          const wide = Math.min(band * 0.72, 240) / series.length;
          points.forEach((point, i) => {
            if (!point) return;
            const x = point[0] + (k - series.length / 2) * wide;
            const value = entry.values[i];
            pen.fillStyle = COLOURS[k];
            pen.fillRect(x + 1, Math.min(Y(0), point[1]), wide - 2, Math.max(2, Math.abs(point[1] - Y(0))));
            if (allFit) write(amount(value, entry), x + wide / 2, value < 0 ? point[1] + 24 : point[1] - 24, { align: 'center' });
          });
          return;
        }
        for (let i = 0; i < points.length;) { // a gap in the data is a gap in the line
          if (!points[i]) { i += 1; continue; }
          let to = i;
          while (points[to + 1]) to += 1;
          const run = points.slice(i, to + 1);
          if (type === 'area') { pen.globalAlpha = 0.2; pen.beginPath(); pen.moveTo(run[0][0], Y(0)); run.forEach(([x, y]) => pen.lineTo(x, y)); pen.lineTo(run.at(-1)[0], Y(0)); pen.fillStyle = COLOURS[k]; pen.fill(); pen.globalAlpha = 1; }
          pen.strokeStyle = COLOURS[k];
          pen.lineWidth = 5;
          pen.lineJoin = 'round';
          stroke(...run);
          i = to + 1;
        }
        points.forEach((point, i) => {
          if (!point || points.length > 40) return;
          pen.fillStyle = COLOURS[k];
          pen.beginPath(); pen.arc(point[0], point[1], 8, 0, Math.PI * 2); pen.fill();
          if (series.length === 1 && allFit) write(amount(entry.values[i], entry), point[0], point[1] - 30, { align: 'center' });
        });
      });
    }
  }
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
  return new Uint8Array(await blob.arrayBuffer());
}
