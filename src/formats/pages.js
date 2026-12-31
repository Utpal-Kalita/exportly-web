/* A document model -> finished pages, each a list of { item, x, top, bottom, width } in points
 * from the page's top left. The PDF and the on-screen preview draw this same list, so the
 * preview is the exported page. */
import { ATTRIBUTION } from '../document/themes.js';
import { fitEquations, renderHtml } from './html.js';
import { paginate, readLayout } from './pdf-layout.js';

const PT = 0.75; // CSS pixels to points

/* -> { doc, pages, areas, headings, dispose }. The browser typesets the document in a frame that
 * cannot run scripts; the frame stays until dispose() because its fonts and pictures are drawn from. */
export async function layOut(model) {
  const frame = document.createElement('iframe');
  frame.setAttribute('sandbox', 'allow-same-origin');
  frame.setAttribute('aria-hidden', 'true');
  frame.tabIndex = -1;
  frame.style.cssText = `position:fixed;left:-10000px;top:0;width:${Math.ceil(model.theme.page.width / PT)}px;height:1200px;border:0;visibility:hidden`;
  frame.srcdoc = renderHtml(model);
  const loaded = new Promise((resolve) => { frame.onload = resolve; });
  document.body.append(frame);
  try {
    await loaded;
    const doc = frame.contentDocument;
    await doc.fonts.ready;
    await Promise.all([...doc.images].map((image) => image.decode().catch(() => {})));
    fitEquations(doc);
    let placed = placePages(model, doc);
    const numbers = doc.querySelectorAll('.on-page');
    if (numbers.length) { // the contents name pages that are known only now
      for (const { entry, page } of placed.headings) if (entry !== null) numbers[entry].textContent = page + 1;
      placed = placePages(model, doc);
    }
    return { doc, ...placed, dispose: () => frame.remove() };
  } catch (err) {
    frame.remove();
    throw err;
  }
}

/* Extensions for dark mode, fonts and the like restyle every frame, this one too. */
function removeForeignStyles(doc) {
  for (const sheet of doc.querySelectorAll('style:not([data-own]),link[rel~=stylesheet]:not([data-own])')) sheet.remove();
  if (doc.adoptedStyleSheets && doc.adoptedStyleSheets.length) doc.adoptedStyleSheets = [];
}

function placePages(model, doc) {
  const { theme } = model;
  const { page } = theme;
  removeForeignStyles(doc);
  const layout = readLayout(doc, model.theme.ink);
  const sheets = paginate(layout, (page.height - page.top - page.bottom) / PT);
  const named = model.options.headerText || model.title;
  const title = [...named].length > 70 ? [...named].slice(0, 69).join('').trimEnd() + '…' : named;
  const header = layout.running(title);

  const credit = model.attribution && layout.running(ATTRIBUTION.text, 'attribution');

  const head = doc.querySelector('header').getBoundingClientRect();
  const band = !theme.band ? 0 : model.options.cover ? page.height : Math.min(page.height, page.top + (head.bottom - doc.body.getBoundingClientRect().top - sheets[0].start) * PT);
  const pages = sheets.map((sheet, index) => {
    const out = [];
    const put = (item, origin, from, to) => { // origin: the layout position that lands on the top margin
      let { top, bottom } = item;
      if (item.type === 'box') { // a box that runs over a page end is cut there; panels keep a little of their padding
        const room = item.edge && bottom - top < 3 ? 0 : 7;
        top = Math.max(top, from - room);
        bottom = Math.min(bottom, to + room);
        if (bottom <= top) return;
      }
      out.push({ item, x: item.x * PT, width: item.width * PT, top: page.top + (top - origin) * PT, bottom: page.top + (bottom - origin) * PT });
    };
    const between = (from, to) => layout.items.filter((item) => (item.type === 'box' ? item.bottom > from + 0.5 && item.top < to - 0.5 : item.top >= from - 0.5 && item.top < to - 0.5));
    const { table } = sheet;
    if (table) for (const item of between(table.top, table.headBottom)) put(item, table.top, table.top, table.headBottom);
    for (const item of between(sheet.start, sheet.end)) {
      if (table && item.type === 'box' && item.top < table.headBottom - 1 && item.bottom < table.bottom - 1) continue; // drawn with the head
      put(item, sheet.start - (table ? table.height : 0), sheet.start, sheet.end);
    }
    if (band && !index) out.unshift({ item: { type: 'box', colour: theme.band.match(/../g).map((part) => parseInt(part, 16) / 255), radius: 0 }, x: 0, width: page.width, top: 0, bottom: band });
    const line = ({ items }, x, top) => items.forEach((item) => out.push({ item, x: x + item.x * PT, width: item.width * PT, top, bottom: top + (item.bottom - item.top) * PT }));
    const cover = model.options.cover && !index;
    if (index && model.options.header) line(header, page.side, page.top - 34);
    const footer = layout.running(`${index + 1} of ${sheets.length}`);
    const foot = page.height - page.bottom + 26;
    if (model.options.pageNumbers && !cover) line(footer, model.theme.centred ? (page.width - footer.width * PT) / 2 : page.width - page.side - footer.width * PT, foot);
    if (credit) { // left margin, on the page number's baseline
      const top = foot + (footer.items[0].baseline - credit.items[0].baseline) * PT;
      line(credit, page.side, top);
      out.push({ item: { type: 'link', url: ATTRIBUTION.url }, x: page.side, width: credit.width * PT, top: top - 3, bottom: top + 13 });
    }
    return out;
  });
  const headings = layout.headings.filter((heading) => heading.text).map((heading) => {
    const index = Math.max(0, sheets.findIndex((sheet) => heading.top < sheet.end));
    return { level: heading.level, text: heading.text, entry: heading.entry, page: index, top: page.top + (heading.top - sheets[index].start) * PT };
  });
  /* Where each part of the draft is, page by page: what the page editor puts its handles on. */
  const origin = doc.body.getBoundingClientRect().top;
  const parts = [...doc.querySelectorAll('[data-block]')].map((element) => ({ element, box: element.getBoundingClientRect() })).filter(({ box }) => box.height);
  const areas = sheets.map((sheet) => {
    const start = sheet.start - (sheet.table ? sheet.table.height : 0);
    return parts.flatMap(({ element, box }) => {
      const [from, to] = [box.top - origin, box.bottom - origin];
      const top = Math.max(from, sheet.start);
      const bottom = Math.min(to, sheet.end);
      if (bottom - top < 1) return [];
      const { block: id, part, parts: count } = element.dataset;
      return [{ id, part: Number(part), parts: Number(count), starts: from >= sheet.start - 1, ends: to <= sheet.end + 1, x: box.left * PT, width: box.width * PT, top: page.top + (top - start) * PT, bottom: page.top + (bottom - start) * PT }];
    });
  });
  const placed = new Set(pages.flat().map(({ item }) => item));
  return { pages, areas, headings, band, lost: layout.items.filter((item) => !['box', 'link'].includes(item.type) && !placed.has(item)).length };
}

/* Draws one page onto a canvas, `width` device pixels wide. */
export function paintPage(canvas, model, laid, index, width) {
  const { page } = model.theme;
  // drawn on a canvas of the frame's own document, which is where the fonts are loaded
  const sheet = laid.doc.createElement('canvas');
  const scale = width / page.width;
  sheet.width = Math.round(width);
  sheet.height = Math.round(page.height * scale);
  const context = sheet.getContext('2d');
  context.scale(scale, scale);
  context.fillStyle = '#fff';
  context.fillRect(0, 0, page.width, page.height);
  for (const { item, x, top, bottom, width: w } of laid.pages[index]) {
    if (item.type === 'link') continue;
    const colour = item.colour && `rgb(${item.colour.map((part) => Math.round(part * 255)).join(' ')})`;
    context.fillStyle = colour || '#000';
    context.strokeStyle = colour || '#000';
    if (item.type === 'box') {
      const h = bottom - top;
      if (item.dashed) {
        context.setLineDash([3, 2.2]);
        context.lineWidth = Math.min(w, h);
        context.beginPath();
        context.moveTo(w > h ? x : x + w / 2, w > h ? top + h / 2 : top);
        context.lineTo(w > h ? x + w : x + w / 2, w > h ? top + h / 2 : bottom);
        context.stroke();
        context.setLineDash([]);
      } else if (item.radius) {
        context.beginPath();
        context.roundRect(x, top, w, h, item.radius * PT);
        context.fill();
      } else context.fillRect(x, top, w, h);
    } else if (item.type === 'image') context.drawImage(item.element, x, top, w, bottom - top);
    else if (item.type === 'path') {
      context.save();
      context.beginPath();
      context.rect(x, top, w, bottom - top);
      context.clip();
      const [a, b, c, d, e, f] = item.matrix;
      context.transform(a * PT, b * PT, c * PT, d * PT, e * PT, top + (f - item.top) * PT);
      const path = new Path2D(item.d);
      if (item.stroke) { context.lineWidth = item.stroke; context.stroke(path); } else context.fill(path);
      context.restore();
    } else {
      const { font } = item;
      context.font = `${font.style} ${font.weight} ${font.size * PT}px ${font.family}`;
      context.direction = item.rtl ? 'rtl' : 'ltr';
      context.textAlign = 'left';
      if ('letterSpacing' in context) {
        context.letterSpacing = '0px';
        if (item.type === 'text') context.letterSpacing = `${(w - context.measureText(item.text).width) / [...item.text].length}px`;
      }
      context.fillText(item.text, x, top + item.baseline * PT);
    }
  }
  canvas.width = sheet.width;
  canvas.height = sheet.height;
  canvas.getContext('2d').drawImage(sheet, 0, 0);
}
