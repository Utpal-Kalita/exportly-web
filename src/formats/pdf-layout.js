/* A laid-out document (the preview frame) -> pages of drawing items.
 *
 * The browser has already done the typesetting. This reads where it put every word, line and
 * picture, finds page breaks that cut nothing, and returns what to draw on each page.
 * Coordinates are CSS pixels from the top left of the document. */

const COMPLEX = /[\u0300-\u036f\u0590-\u08ff\u0900-\u0dff\u0e00-\u0eff\u0f00-\u109f\u1780-\u17ff\u200c\u200d\u20d0-\u20ff\ufb1d-\ufdff\ufe70-\ufeff\u{1f1e6}-\u{1f1ff}\u{1f3fb}-\u{1f3ff}]/u;

/* `ink` is the text colour the document asks for, as hex. */
export function readLayout(doc, ink) {
  const view = doc.defaultView;
  const items = [];
  const range = doc.createRange();
  const colour = (value) => {
    const parts = (/rgba?\(([^)]+)\)/.exec(value) || ['', ''])[1].split(/[\s,/]+/).map(Number);
    return parts.length < 3 || parts[3] === 0 ? null : parts.slice(0, 3).map((part) => part / 255);
  };
  /* The browser may insist on colours of its own, which could be white text. Then all text is ink. */
  const wanted = ink.match(/../g).map((part) => parseInt(part, 16) / 255);
  const overruled = String(colour(view.getComputedStyle(doc.body).color)) !== String(wanted);

  /* Where the baseline sits below the top of a text rectangle, asked of the browser once per font. */
  const baselines = new Map();
  const probe = doc.createElement('div');
  probe.style.cssText = 'position:absolute;left:0;top:-400px;white-space:pre;line-height:normal';
  doc.body.append(probe);
  const baseline = (style) => {
    const key = `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
    if (!baselines.has(key)) {
      probe.style.font = key;
      probe.innerHTML = 'x<span style="display:inline-block;width:0;height:0"></span>';
      range.selectNodeContents(probe.firstChild);
      baselines.set(key, probe.lastChild.getBoundingClientRect().bottom - range.getBoundingClientRect().top);
    }
    return baselines.get(key);
  };

  const text = (node, style, link) => {
    const value = node.data;
    const paint = overruled ? wanted : colour(style.color);
    if (!paint) return;
    const font = { family: style.fontFamily, size: parseFloat(style.fontSize), weight: Number(style.fontWeight), style: style.fontStyle };
    const push = (from, to, rect) => {
      const string = value.slice(from, to);
      items.push({
        type: COMPLEX.test(string) ? 'shaped' : 'text', text: string, font, colour: paint, baseline: baseline(style), rtl: style.direction === 'rtl',
        x: rect.left, top: rect.top, bottom: rect.bottom, width: rect.width, link
      });
    };
    for (const word of value.matchAll(/[^\s\u200b]+/g)) {
      const start = word.index;
      const end = start + word[0].length;
      range.setStart(node, start);
      range.setEnd(node, end);
      const rects = [...range.getClientRects()].filter((rect) => rect.width || rect.height);
      if (!rects.length) continue;
      if (rects.length === 1) { push(start, end, rects[0]); continue; }
      // the word continues on another line: find where each part ends
      let from = start;
      let current = null;
      for (let at = start; at < end;) {
        const step = value.codePointAt(at) > 0xffff ? 2 : 1;
        range.setStart(node, at);
        range.setEnd(node, at + step);
        const rect = range.getBoundingClientRect();
        if (current && Math.abs(rect.top - current.top) > 1 && rect.width) {
          push(from, at, current);
          from = at;
          current = null;
        }
        if (rect.width || !current) {
          current = current ? { left: Math.min(current.left, rect.left), top: current.top, bottom: current.bottom, right: Math.max(current.right, rect.right) } : { left: rect.left, top: rect.top, bottom: rect.bottom, right: rect.right };
          current.width = current.right - current.left;
        }
        at += step;
      }
      push(from, end, current);
    }
  };

  const boxes = (element, style) => {
    const fill = overruled ? null : colour(style.backgroundColor);
    const sides = ['Top', 'Right', 'Bottom', 'Left'].map((side) => ({
      width: style[`border${side}Style`] === 'none' ? 0 : parseFloat(style[`border${side}Width`]), dashed: style[`border${side}Style`] === 'dashed', colour: overruled ? wanted : colour(style[`border${side}Color`])
    }));
    if (!fill && !sides.some((side) => side.width && side.colour)) return;
    const rects = style.display === 'inline' ? [...element.getClientRects()] : [element.getBoundingClientRect()];
    for (const rect of rects) {
      const base = { x: rect.left, top: rect.top, bottom: rect.bottom, width: rect.width };
      if (fill && rect.width && rect.height) items.push({ ...base, type: 'box', colour: fill, radius: parseFloat(style.borderTopLeftRadius) || 0, inline: style.display === 'inline' });
      const [top, right, bottom, left] = sides;
      const edge = (side, x, y, width, height) => {
        if (side.width && side.colour && width > 0 && height > 0) items.push({ type: 'box', colour: side.colour, dashed: side.dashed, x, top: y, bottom: y + height, width, radius: 0, edge: true });
      };
      edge(top, rect.left, rect.top, rect.width, top.width);
      edge(bottom, rect.left, rect.bottom - bottom.width, rect.width, bottom.width);
      edge(left, rect.left, rect.top, left.width, rect.height);
      edge(right, rect.right - right.width, rect.top, right.width, rect.height);
    }
  };

  const drawing = (svg, style) => { // KaTeX draws roots, braces and arrows as paths
    let clip = svg.getBoundingClientRect();
    for (let at = svg.parentElement; at && !at.classList.contains('katex'); at = at.parentElement) {
      if (view.getComputedStyle(at).overflowX !== 'visible') {
        const box = at.getBoundingClientRect();
        const left = Math.max(clip.left, box.left);
        clip = { left, top: clip.top, bottom: clip.bottom, width: Math.min(clip.left + clip.width, box.right) - left };
      }
    }
    for (const shape of svg.querySelectorAll('path,line')) {
      const { a, b, c, d, e, f } = shape.getScreenCTM();
      const value = (name) => shape[name].baseVal.value;
      items.push({
        type: 'path', d: shape.tagName === 'path' ? shape.getAttribute('d') : `M${value('x1')} ${value('y1')}L${value('x2')} ${value('y2')}`, stroke: shape.tagName === 'line' ? parseFloat(view.getComputedStyle(shape).strokeWidth) || 1 : 0,
        matrix: [a, b, c, d, e, f], colour: overruled ? wanted : colour(style.color), x: clip.left, top: clip.top, bottom: clip.bottom, width: clip.width
      });
    }
  };

  const walk = (element, link) => {
    const style = view.getComputedStyle(element);
    if (style.display === 'none' || style.visibility === 'hidden' || element.classList.contains('running')) return;
    if (style.opacity === '0' || style.color === 'rgba(0, 0, 0, 0)') return;
    if (element.tagName === 'A') {
      link = element.href;
      for (const rect of element.getClientRects()) {
        const at = rect.top + baseline(style) + parseFloat(style.fontSize) * 0.16;
        items.push({ type: 'box', colour: colour(style.color), x: rect.left, top: at, bottom: at + 0.8, width: rect.width, radius: 0, edge: true, link, linkTop: rect.top, linkBottom: rect.bottom });
      }
    }
    if (element.tagName === 'S') {
      for (const rect of element.getClientRects()) {
        const at = rect.top + baseline(style) - parseFloat(style.fontSize) * 0.27;
        items.push({ type: 'box', colour: colour(style.color), x: rect.left, top: at, bottom: at + 0.9, width: rect.width, radius: 0, edge: true });
      }
    }
    if (element.tagName === 'IMG') {
      const rect = element.getBoundingClientRect();
      items.push({ type: 'image', element, alt: element.alt, x: rect.left, top: rect.top, bottom: rect.bottom, width: rect.width });
      return;
    }
    if (element.tagName.toLowerCase() === 'svg') { drawing(element, style); return; }
    boxes(element, style);
    if (element.dataset.goesTo) {
      const rect = element.getBoundingClientRect();
      items.push({ type: 'link', entry: Number(element.dataset.goesTo), x: rect.left, top: rect.top, bottom: rect.bottom, width: rect.width, edge: true });
    }
    for (const child of element.childNodes) {
      if (child.nodeType === 3) text(child, style, link);
      else if (child.nodeType === 1) walk(child, link);
    }
  };

  walk(doc.querySelector('header'), null);
  walk(doc.querySelector('main'), null);
  const offset = -doc.body.getBoundingClientRect().top;
  for (const item of items) {
    item.top += offset;
    item.bottom += offset;
    if (item.matrix) item.matrix[5] += offset;
    if (item.linkTop !== undefined) { item.linkTop += offset; item.linkBottom += offset; }
  }

  const running = (string, kind = '') => { // a line of text for the page margins
    const before = items.length;
    const element = Object.assign(doc.createElement('div'), { className: `running ${kind}`, textContent: string });
    doc.body.append(element);
    text(element.firstChild, view.getComputedStyle(element), null);
    const width = element.getBoundingClientRect().width;
    const top = element.getBoundingClientRect().top;
    element.remove();
    return { width, items: items.splice(before).map((item) => ({ ...item, bottom: item.bottom - top, top: 0 })) };
  };
  const start = doc.querySelector('header').getBoundingClientRect().top + offset;
  const result = { items, running, start, ...readBreaks(doc, items, offset) };
  probe.remove();
  return result;
}

/* Vertical spans a page break must not fall inside: `lines` never, `groups` if it can be helped. */
function readBreaks(doc, items, offset) {
  const span = (top, bottom) => [top + offset, bottom + offset];
  const lines = items.filter((item) => !['box', 'path', 'link'].includes(item.type)).map((item) => [item.top, item.bottom]);
  for (const root of doc.querySelectorAll('.katex-html>.base')) { const box = root.getBoundingClientRect(); lines.push(span(box.top, box.bottom)); }
  const groups = [];
  const lineHeight = (element) => parseFloat(doc.defaultView.getComputedStyle(element).lineHeight);
  for (const element of doc.querySelectorAll('tr,figure,.equation,.missing,header')) {
    const box = element.getBoundingClientRect();
    groups.push(span(box.top, box.bottom));
  }
  for (const element of doc.querySelectorAll('p,pre,figcaption')) { // no single lines left behind
    const box = element.getBoundingClientRect();
    const line = lineHeight(element.querySelector('code') && element.tagName === 'PRE' ? element.firstChild : element);
    if (box.height < line * 3.9) groups.push(span(box.top, box.bottom));
    else groups.push(span(box.top, box.top + line * 1.9), span(box.bottom - line * 1.9, box.bottom));
  }
  for (const element of doc.querySelectorAll('.code')) {
    const box = element.getBoundingClientRect();
    groups.push(span(box.top, box.height < 260 ? box.bottom : box.top + 60));
  }
  for (const element of doc.querySelectorAll('h2,h3,h4,h5,h6,.speaker,.language,.label')) { // keep with what follows
    const next = element.nextElementSibling;
    if (!next) continue;
    const box = next.getBoundingClientRect();
    const whole = next.tagName === 'TABLE' && box.height < 260; // a short table moves to the next page in one piece
    groups.push(span(element.getBoundingClientRect().top, whole ? box.bottom : box.top + Math.min(box.height, 44)));
  }
  for (const element of doc.querySelectorAll('.question,blockquote')) { // no empty edge of a panel at a page's end
    const box = element.getBoundingClientRect();
    groups.push(span(box.top, box.top + 40), span(box.bottom - 30, box.bottom));
  }
  for (const element of doc.querySelectorAll('.equation')) { // an equation stays with the line that leads into it
    const lead = element.previousElementSibling;
    if (lead && lead.tagName === 'P') groups.push(span(lead.getBoundingClientRect().bottom - 30, element.getBoundingClientRect().bottom));
  }
  const tables = [...doc.querySelectorAll('table')].map((table) => {
    const head = table.tHead.getBoundingClientRect();
    const box = table.getBoundingClientRect();
    if (box.height < 260) groups.push(span(box.top, box.bottom));
    else if (table.rows[1]) groups.push(span(head.top, table.rows[1].getBoundingClientRect().bottom));
    return { top: head.top + offset, headBottom: head.bottom + offset, bottom: box.bottom + offset, height: head.height };
  });
  const headings = [...doc.querySelectorAll('h1,h2,h3,h4,h5,h6')].map((element) => ({
    level: Number(element.tagName[1]), text: element.textContent.replace(/\s+/g, ' ').trim(), top: element.getBoundingClientRect().top + offset, entry: element.dataset.entry ? Number(element.dataset.entry) : null
  }));
  // a little above the element, as tall letters reach out of their box; its margin leaves room for that
  const breaks = [...doc.querySelectorAll('.new-page')].map((element) => element.getBoundingClientRect().top + offset - 10);
  return { lines, groups, tables, headings, breaks };
}

/* -> [{ start, end, table }]: `table` is one whose header row is repeated at the top. */
export function paginate({ items, lines, groups, tables, breaks = [], start }, height) {
  const merge = (spans) => {
    const sorted = spans.map((span) => [...span]).sort((a, b) => a[0] - b[0]);
    const out = [];
    for (const span of sorted) {
      const last = out[out.length - 1];
      if (last && span[0] < last[1] - 0.5) last[1] = Math.max(last[1], span[1]);
      else out.push(span);
    }
    return out;
  };
  const solidLines = merge(lines);
  const solid = merge([...lines, ...groups]);
  const cutAt = (spans, y) => { // the span y falls inside, by binary search
    let low = 0;
    let high = spans.length - 1;
    while (low <= high) {
      const middle = (low + high) >> 1;
      if (spans[middle][1] <= y + 0.01) low = middle + 1;
      else if (spans[middle][0] >= y - 0.01) high = middle - 1;
      else return spans[middle];
    }
    return null;
  };
  const tops = items.filter((item) => !item.edge).map((item) => item.top).sort((a, b) => a - b);
  const end = Math.max(...items.map((item) => item.bottom));
  const pages = [];
  start = Math.min(start, tops[0] ?? start); // tall letters can reach above their own box
  while (start < end - 0.5) {
    const table = pages.length ? tables.find((entry) => start >= entry.headBottom - 1 && start < entry.bottom - 1 && entry.height < height * 0.4) : null;
    const room = height - (table ? table.height : 0);
    let stop = start + room;
    if (stop >= end) stop = end;
    else {
      const group = cutAt(solid, stop);
      const line = cutAt(solidLines, stop);
      if (group && group[0] > start + room * 0.3) stop = group[0];
      else if (line && line[0] > start + 1) stop = line[0];
      else {
        // merged groups can reach far back: try the individual ones
        const own = groups.filter((span) => span[0] < stop && span[1] > stop && span[0] > start + 1 && span[1] - span[0] < room).map((span) => span[0]);
        if (own.length) stop = Math.max(Math.min(...own), start + 1);
      }
    }
    const forced = breaks.find((y) => y > start + 1 && y < stop);
    if (forced) stop = forced;
    // the next page starts with the next thing on it, not with the space before
    let next = tops.find((top) => top >= stop - 0.5);
    if (next === undefined) next = end;
    const inside = tables.find((entry) => stop > entry.headBottom + 1 && stop < entry.bottom - 1);
    pages.push({ start, end: stop, table });
    start = inside ? stop : Math.max(stop, next);
  }
  return pages;
}
