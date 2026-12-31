/* Document model -> a complete HTML page: the preview, and the layout the PDF is made from. */
import { pictureShare } from '../document/settings.js';
import { KATEX_SCALE, documentCss } from './html-style.js';
import { highlight, languageName } from '../document/code.js';
import { readMath } from '../document/math.js';
import { blockIsRtl, contentsOf, formatDate, isLabel, missingImageText, tableLayout } from '../document/model.js';
import { safeHref } from '../document/inline.js';

export const esc = (text) => String(text)
  .replace(/[\u0000-\u0008\u000b-\u001f\ufe0f]/g, '') // U+FE0F would ask for colour emoji
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/* Punctuation right after an equation stays on its line. */
const trailing = (token) => (token && token.text && !token.code && !token.href && /^[.,;:!?)\u2019\u201d]+(?=\s|$)/.exec(token.text) || [''])[0];

const dir = (tokens) => (blockIsRtl(tokens) ? ' dir="rtl"' : '');

export function renderHtml(model, { assets = '/assets/doc/' } = {}) {
  const conversation = model.turns.some((turn) => turn.role === 'user');
  const context = { images: model.images };
  const { options } = model;
  const contents = options.contents ? contentsOf(model) : [];
  const listed = new Map(contents.map(({ block }, i) => [block, i]));
  const chapter = options.breaks && Math.min(...model.turns.flatMap((turn) => turn.blocks).filter((block) => block.type === 'heading').map((block) => block.level));

  const inline = (tokens, narrow) => tokens.map((token, i) => {
    if (token.math !== undefined) {
      const glued = trailing(tokens[i + 1]);
      return glued ? `<span class="glue">${math(token.math, false)}${esc(glued)}</span>` : math(token.math, false);
    }
    if (token.image) return image({ ...token.image }, 'span');
    const glued = i && tokens[i - 1].math !== undefined ? trailing(token) : '';
    let html = esc(token.text.slice(glued.length)).replace(/\n/g, '<br>');
    if (narrow && !token.code) html = html.replace(/(?<=\w\/)(?=\w)/g, '<wbr>'); // a column may break after a slash
    if (token.code) html = `<code>${html}</code>`;
    if (token.strike) html = `<s>${html}</s>`;
    if (token.italic) html = `<em>${html}</em>`;
    if (token.bold) html = `<strong>${html}</strong>`;
    return token.href ? `<a href="${esc(token.href)}">${html}</a>` : html;
  }).join('');

  const math = (tex, display) => {
    const result = readMath(tex, display);
    if (result.error) return display ? `<div class="code"><pre><code>${esc(tex)}</code></pre></div>` : `<code>${esc(tex)}</code>`;
    return display ? `<div class="equation" role="math" aria-label="${esc(tex)}">${result.html}</div>`
      : `<span role="math" aria-label="${esc(tex)}">${result.html}</span>`;
  };

  const image = (block, tag) => {
    const found = context.images.get(block.src);
    if (!found || found.error) {
      const href = safeHref(block.src);
      const text = esc(missingImageText(block, found));
      return `<${tag} class="missing">${text}${href ? ` <a href="${esc(href)}">${esc(href)}</a>` : ''}</${tag}>`;
    }
    const share = tag === 'span' ? 1 : pictureShare(model.theme, block.src);
    const kind = !model.theme.pictures && /#photo$/.test(block.src) ? ' class="photo"' : share < 1 ? ` style="max-width:${share * 100}%"` : '';
    const img = `<img${kind} src="${found.url}" alt="${esc(block.alt)}" width="${found.width}" height="${found.height}">`;
    return tag === 'span' ? img : `<figure>${img}${block.alt ? `<figcaption>${esc(block.alt)}</figcaption>` : ''}</figure>`;
  };

  const table = (block) => {
    const { shares, scale, side } = tableLayout(block, model.theme);
    const cells = (row, tag) => row.map((cell, c) => `<${tag}${block.align[c] && block.align[c] !== 'left' ? ` class="${block.align[c]}"` : ''}${dir(cell)}>${inline(cell, true)}</${tag}>`).join('');
    return `<table style="--side:${side}pt;font-size:${(model.theme.size.table * scale).toFixed(2)}pt">` +
      `<colgroup>${shares.map((share) => `<col style="width:${(share * 100).toFixed(2)}%">`).join('')}</colgroup>` +
      `<thead><tr>${cells(block.head, 'th')}</tr></thead><tbody>${block.rows.map((row) => `<tr>${cells(row, 'td')}</tr>`).join('')}</tbody></table>`;
  };

  const code = (block) => {
    const name = languageName(block.lang);
    const body = highlight(block.text.replace(/\t/g, '    '), block.lang)
      .map((part) => (part.kind ? `<span class="${part.kind}">${esc(part.text)}</span>` : esc(part.text))).join('');
    return `<div class="code">${name ? `<p class="language">${esc(name)}</p>` : ''}<pre><code>${body || ' '}</code></pre></div>`;
  };

  /* Markers are real text, so that the PDF writer can read them like any other. */
  const list = (block, level) => {
    const items = block.items.map((item, n) => {
      const marker = item.checked !== undefined ? `<span class="marker box">${item.checked ? '☑' : '☐'}</span>`
        : `<span class="marker">${block.ordered ? `${block.start + n}.` : '•–'[level % 2]}</span>`;
      return `<li>${marker}${blocks(item.blocks, level + 1)}</li>`;
    }).join('');
    const tag = block.ordered ? 'ol' : 'ul';
    const digits = String(block.start + block.items.length - 1).length;
    return `<${tag} class="${block.tight ? 'tight' : 'loose'}"${block.ordered && digits > 2 ? ` style="padding-left:${digits * 0.62 + 1}em"` : ''}>${items}</${tag}>`;
  };

  /* The first chapter follows a page break of its own, if there is a cover or contents. */
  const first = (block) => model.turns[0].blocks[0] === block;

  const RENDER = {
    heading: (block) => `<h${Math.min(block.level + 1, 6)} class="h${Math.min(block.level, 4)}${block.level === chapter && !first(block) ? ' new-page' : ''}"${listed.has(block) ? ` data-entry="${listed.get(block)}"` : ''}${dir(block.inline)}>${inline(block.inline)}</h${Math.min(block.level + 1, 6)}>`,
    paragraph: (block) => `<p${isLabel(block) ? ' class="label"' : ''}${dir(block.inline)}>${inline(block.inline)}</p>`,
    quote: (block, level) => `<blockquote>${blocks(block.blocks, level)}</blockquote>`,
    math: (block) => math(block.tex, true),
    image: (block) => image(block, 'p'),
    rule: () => '<hr>',
    list, table, code
  };
  const blocks = (all, level = 0) => all.map((block) => RENDER[block.type](block, level)).join('\n');

  const turns = model.turns.map((turn) => {
    if (!conversation) return blocks(turn.blocks);
    if (turn.role === 'part') return `<section class="part">${blocks(turn.blocks)}</section>`;
    const user = turn.role === 'user';
    return `<section class="${user ? 'question' : 'answer'}"><p class="speaker">${esc(turn.name)}</p>\n${blocks(turn.blocks)}</section>`;
  }).join('\n');
  const sources = model.source.split('\n').map((source) => {
    const link = safeHref(source);
    return link ? `<a href="${esc(link)}">${esc(source)}</a>` : esc(sentence(source));
  }).join('<br>');
  const toc = contents.length ? `<nav class="contents${options.cover ? ' new-page' : ''}"><p class="contents-title">Contents</p>${contents.map(({ block, depth }, i) =>
    `<p class="entry depth${depth}" data-goes-to="${i}"><span>${inline(block.inline.map((token) => ({ ...token, href: undefined })))}</span><span class="on-page"></span></p>`).join('')}</nav>` : '';
  const body = turns && (options.cover || (toc && options.breaks)) ? `<div class="new-page start">${turns}</div>` : turns;

  return `<!doctype html>
<html lang="${model.language || 'en'}"${model.rtl ? ' dir="rtl"' : ''}>
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'self' 'unsafe-inline'; font-src 'self'; img-src blob: data:; base-uri 'self'">
<base target="_blank">
<title>${esc(model.title)}</title>
<link data-own rel="stylesheet" href="${assets}fonts.css">
<link data-own rel="stylesheet" href="${assets}katex/katex.css">
<style data-own>${documentCss(model)}</style>
<meta name="darkreader-lock">
</head>
<body>
<header${options.cover ? ' class="cover"' : ''}>
<h1 dir="auto">${esc(model.title)}</h1>
${options.cover && model.kind ? `<p class="kind">${esc(model.kind)}</p>` : ''}
<dl>
${options.source ? `<div><dt>Source</dt><dd>${sources}</dd></div>` : ''}
${options.author ? `<div><dt>Author</dt><dd>${esc(options.author)}</dd></div>` : ''}
${options.date === false ? '' : `<div><dt>Exported</dt><dd>${formatDate(model.exportedAt)}</dd></div>`}
</dl>
</header>
<main>
${toc}
${body}
</main>
</body>
</html>`;
}

const sentence = (text) => text.charAt(0).toUpperCase() + text.slice(1);

/* An equation breaks after its own operators; one that still does not fit is set smaller. */
export function fitEquations(doc) {
  for (const box of doc.querySelectorAll('.equation')) {
    const katex = box.querySelector('.katex');
    const widest = Math.max(...[...box.querySelectorAll('.katex-html > .base')].map((base) => base.getBoundingClientRect().width));
    const room = box.getBoundingClientRect().width;
    if (widest > room) katex.style.fontSize = `${Math.max(0.3, (room / widest) * 0.98) * KATEX_SCALE}em`;
  }
}
