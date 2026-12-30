/* LaTeX, parsed once by KaTeX: HTML for the page and PDF, a MathML tree for Word. */
import katex from 'katex';
import 'katex/contrib/mhchem';

const OPTIONS = { trust: false, strict: 'ignore', maxExpand: 1000, maxSize: 30, throwOnError: true };
const cache = new Map();

/* -> { html, tree } or { error } when KaTeX cannot read it; callers then show the source. */
export function readMath(tex, display) {
  const key = (display ? 'd' : 'i') + tex;
  if (cache.has(key)) return cache.get(key);
  // numbered environments would count from (1) in one format and not the other
  const source = tex.replace(/\\(begin|end)\{(equation|align|gather|alignat)\}/g, '\\$1{$2*}').replace(/\\label\{[^}]*\}/g, '');
  let result;
  for (const displayMode of display ? [true] : [false, true]) { // some environments exist only in display mode
    try {
      const render = (output) => katex.renderToString(source, { ...OPTIONS, displayMode, output });
      result = { html: render('html'), tree: parseXml(render('mathml')) };
      break;
    } catch (err) {
      result = { error: err instanceof Error ? err.message : String(err) };
    }
  }
  if (cache.size > 5000) cache.clear();
  cache.set(key, result);
  return result;
}

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
const decode = (text) => text.replace(/&(?:#x([0-9a-f]+)|#(\d+)|(\w+));/gi, (whole, hex, dec, name) =>
  (hex ? String.fromCodePoint(parseInt(hex, 16)) : dec ? String.fromCodePoint(+dec) : ENTITIES[name] ?? whole));

/* KaTeX writes well-formed markup, so a few lines read it without a DOM. */
function parseXml(xml) {
  const root = { tag: '', attrs: {}, children: [], text: '' };
  const stack = [root];
  for (const [, close, tag, attrs, empty, text] of xml.matchAll(/<(\/?)([a-z]+)((?:\s[^\s=>]+="[^"]*")*)\s*(\/?)>|([^<]+)/gi)) {
    const top = stack[stack.length - 1];
    if (text !== undefined) top.text += decode(text);
    else if (close) stack.pop();
    else {
      const node = { tag, attrs: {}, children: [], text: '' };
      for (const [, name, value] of attrs.matchAll(/([^\s=]+)="([^"]*)"/g)) node.attrs[name] = decode(value);
      top.children.push(node);
      if (!empty) stack.push(node);
    }
  }
  const find = (node) => (node.tag === 'semantics' ? node.children[0] : node.children.map(find).find(Boolean));
  return find(root);
}

/* Rough width in em, for sharing out table columns. */
export function mathWidth(tex) {
  const { tree } = readMath(tex, false);
  const width = (node) => {
    if (!node) return 0;
    const parts = node.children.map(width);
    const sum = parts.reduce((a, b) => a + b, 0);
    if (!node.children.length) return [...node.text].length * (node.tag === 'mo' ? 0.9 : 0.6);
    if (node.tag === 'mfrac') return Math.max(...parts) + 0.3;
    if (/^m(sub|sup|under|over)/.test(node.tag)) return parts[0] + 0.7 * Math.max(...parts.slice(1));
    if (node.tag === 'mtable') return Math.max(...parts);
    return sum + (node.tag === 'mtr' ? node.children.length : node.tag === 'msqrt' ? 0.9 : 0);
  };
  return tree ? width(tree) : tex.length * 0.6;
}
