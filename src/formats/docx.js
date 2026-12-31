/* Document model -> Word: real styles, numbered lists, tables, hyperlinks, pictures and Office Math. */
import { pictureShare } from '../document/settings.js';
import { highlight, languageName } from '../document/code.js';
import { safeHref } from '../document/inline.js';
import { readMath } from '../document/math.js';
import { blockIsRtl, contentsOf, formatDate, isLabel, missingImageText, tableLayout } from '../document/model.js';
import { toOmml } from '../document/omml.js';
import { FAMILIES } from '../document/themes.js';
import { bandSpace } from './html-style.js';
import { zip } from './zip.js';

const tw = (points) => Math.round(points * 20); // twentieths of a point
const half = (points) => Math.round(points * 2);
const emu = (points) => Math.round(points * 12700);
const LIST_STEP = 19;

const esc = (text) => String(text)
  .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]|[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/g, '')
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const NS = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:m="http://schemas.openxmlformats.org/officeDocument/2006/math" ' +
  'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" ' +
  'xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"';
const REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/';
const XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
const PICTURES = { 'image/png': 'png', 'image/jpeg': 'jpeg', 'image/gif': 'gif' };

/* loadAsset(path) -> Uint8Array, for files under assets/doc. `headings` are the ones laid out for
 * the PDF: their pages fill the table of contents until Word counts its own. `band` is the height
 * of the colour behind the title there. */
export async function renderDocx(model, loadAsset, { headings = [], band = 0 } = {}) {
  const { theme, options } = model;
  const { page, size, leading, ink, soft, line, tint, panel, syntax } = theme;
  const monoName = FAMILIES[theme.font.mono].name;
  const relations = [];
  const media = [];
  const numbering = [];
  const relate = (type, target, external) => {
    const found = relations.find((entry) => entry.type === type && entry.target === target);
    if (found) return found.id;
    relations.push({ id: `rId${relations.length + 1}`, type, target, external });
    return `rId${relations.length}`;
  };
  ['styles', 'numbering', 'settings', 'fontTable'].forEach((part) => relate(part, part + '.xml'));
  const headerId = relate('header', 'header1.xml');
  const footerId = relate('footer', 'footer1.xml');
  const firstHeaderId = relate('header', 'header2.xml');
  const firstFooterId = relate('footer', 'footer2.xml');

  const run = (text, style = {}, rtl = false) => {
    const font = style.code ? `<w:rFonts w:ascii="${monoName}" w:hAnsi="${monoName}" w:cs="${monoName}"/>` : '';
    const properties = `${style.href ? '<w:rStyle w:val="Hyperlink"/>' : ''}${font}${style.bold ? '<w:b/><w:bCs/>' : ''}${style.italic ? '<w:i/><w:iCs/>' : ''}` +
      `${style.strike ? '<w:strike/>' : ''}${style.colour ? `<w:color w:val="${style.colour}"/>` : ''}${style.code && !style.block ? `<w:sz w:val="${half(size.body * 0.88)}"/><w:shd w:val="clear" w:color="auto" w:fill="${style.fill || tint}"/>` : ''}${rtl ? '<w:rtl/>' : ''}`;
    const body = text.split('\n').map((part) => part.split('\t').map((piece) => (piece ? `<w:t xml:space="preserve">${esc(piece)}</w:t>` : '')).join('<w:tab/>')).join('<w:br/>');
    return `<w:r>${properties ? `<w:rPr>${properties}</w:rPr>` : ''}${body}</w:r>`;
  };

  const inline = (tokens, base = {}) => tokens.map((token) => {
    if (token.math !== undefined) {
      const { tree } = readMath(token.math, false);
      return tree ? toOmml(tree) : run(token.math, { code: true, ...base });
    }
    if (token.image) return picture(token.image, 100) || run(`[${missing(token.image)}]`, { colour: soft });
    const xml = run(token.text, { ...base, ...token, bold: token.bold || base.bold }, base.rtl);
    return token.href ? `<w:hyperlink r:id="${relate('hyperlink', token.href, true)}" w:history="1">${xml}</w:hyperlink>` : xml;
  }).join('');

  const missing = (block) => {
    const found = model.images.get(block.src);
    return missingImageText(block, found && !found.error ? { error: 'Word files cannot hold WebP pictures. The PDF includes it.' } : found);
  };

  const picture = (block, room) => {
    const found = model.images.get(block.src);
    if (!found || found.error || !PICTURES[found.type]) return null;
    const extension = PICTURES[found.type];
    let item = media.find((entry) => entry.src === block.src);
    if (!item) {
      item = { src: block.src, name: `image${media.length + 1}.${extension}`, extension, bytes: found.bytes };
      media.push(item);
    }
    const scale = Math.min(block.width ? Infinity : 0.75, room / found.width, (page.height - page.top - page.bottom - 90) / found.height, !block.width && !theme.pictures && /#photo$/.test(block.src) ? 190 / found.height : Infinity); // 96 dpi to points
    const cx = Math.max(1, emu(found.width * scale));
    const cy = Math.max(1, emu(found.height * scale));
    const n = (picture.count = (picture.count || 0) + 1);
    return `<w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="${cx}" cy="${cy}"/><wp:docPr id="${n}" name="Picture ${n}" descr="${esc(block.alt)}"/>` +
      '<a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic>' +
      `<pic:nvPicPr><pic:cNvPr id="${n}" name="${item.name}"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="${relate('image', 'media/' + item.name)}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill>` +
      `<pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r>`;
  };

  const contents = options.contents ? contentsOf(model) : [];
  const listed = new Map(contents.map(({ block }, i) => [block, i]));
  const topLevel = new Set(model.turns.flatMap((turn) => turn.blocks));
  const chapter = options.breaks ? Math.min(...[...topLevel].filter((block) => block.type === 'heading').map((block) => block.level)) : null;
  const startsPage = options.cover || (contents.length > 0 && options.breaks); // the text begins on a page of its own
  const firstBlock = model.turns[0] && model.turns[0].blocks[0];
  const named = model.turns.some((turn) => turn.role === 'user') && model.turns[0].role !== 'part'; // then the page starts with who speaks
  const AFTER = '<w:p><w:pPr><w:pStyle w:val="AfterTable"/></w:pPr></w:p>';
  const room = (context) => context.room || page.content;
  /* context: { left, room, quote, note, question, list } describes where a block sits */
  const paragraph = (content, context, { style, newPage, number, rtl, keepNext, border = '', shade, right = context.question ? context.question.right : 0, align, tight, first, close } = {}) => {
    const left = context.left || 0;
    const quote = context.quote && !border ? `<w:pBdr><w:left w:val="single" w:sz="18" w:space="9" w:color="${soft}"/></w:pBdr>` : '';
    const panel = context.question && !border ? context.question.border : '';
    const fill = shade || (context.question ? context.question.fill : null);
    const properties = `${style ? `<w:pStyle w:val="${style}"/>` : ''}${keepNext ? '<w:keepNext/>' : ''}${newPage ? '<w:pageBreakBefore/>' : ''}` +
      `${number ? `<w:numPr><w:ilvl w:val="${number.level}"/><w:numId w:val="${number.id}"/></w:numPr>` : ''}${border || quote || panel}` +
      `${fill ? `<w:shd w:val="clear" w:color="auto" w:fill="${fill}"/>` : ''}${rtl ? '<w:bidi/>' : ''}` +
      `${tight || first || close ? `<w:spacing${first ? ` w:before="${tw(3)}"` : ''}${tight || close ? ` w:after="${close ? 0 : tw(3.5)}"` : ''}/>` : ''}` +
      `${number ? `<w:ind w:left="${tw(left)}" w:hanging="${tw(LIST_STEP - 3)}"/>` : left || right ? `<w:ind w:left="${tw(left)}" w:right="${tw(right)}"/>` : ''}${align ? `<w:jc w:val="${align}"/>` : ''}`;
    return `<w:p>${properties ? `<w:pPr>${properties}</w:pPr>` : ''}${content}</w:p>`;
  };
  const panelBorder = (colour) => `<w:pBdr>${['top', 'left', 'bottom', 'right'].map((side) => `<w:${side} w:val="single" w:sz="4" w:space="${side === 'top' || side === 'bottom' ? 5 : 8}" w:color="${colour}"/>`).join('')}</w:pBdr>`;

  const flow = (style) => (block, context) => {
    const rtl = blockIsRtl(block.inline);
    const base = { rtl, ...(context.quote ? { colour: soft } : {}), ...(context.question && context.question.fill ? { fill: 'FFFFFF' } : {}) };
    const entry = listed.get(block);
    const text = inline(block.inline, base);
    const marked = entry === undefined ? text : `<w:bookmarkStart w:id="${entry}" w:name="_Toc${1000 + entry}"/>${text}<w:bookmarkEnd w:id="${entry}"/>`;
    const newPage = block === firstBlock ? startsPage && !named : block.type === 'heading' && block.level === chapter && topLevel.has(block);
    return paragraph(marked, context, { style: style || context.style, keepNext: isLabel(block), newPage, rtl, number: context.number, tight: context.tight, first: context.first, close: context.close });
  };

  /* A quote on a colour: a table of one cell, as the lists in it would leave gaps in coloured paragraphs. */
  const note = (block, context) => {
    const left = context.left || 0;
    const width = room(context) - left;
    const side = 14;
    const inner = blocks(block.blocks, { note: true, room: width - side * 2 }).replace(/<w:p><w:pPr><w:pStyle w:val="AfterTable"\/><\/w:pPr><\/w:p>$/, '');
    return `<w:tbl><w:tblPr><w:tblW w:w="${tw(width)}" w:type="dxa"/>${left ? `<w:tblInd w:w="${tw(left)}" w:type="dxa"/>` : ''}<w:tblLayout w:type="fixed"/><w:tblCellMar><w:top w:w="${tw(10)}" w:type="dxa"/><w:left w:w="${tw(side)}" w:type="dxa"/><w:bottom w:w="${tw(3)}" w:type="dxa"/><w:right w:w="${tw(side)}" w:type="dxa"/></w:tblCellMar></w:tblPr>` +
      `<w:tblGrid><w:gridCol w:w="${tw(width)}"/></w:tblGrid><w:tr><w:tc><w:tcPr><w:tcW w:w="${tw(width)}" w:type="dxa"/><w:shd w:val="clear" w:color="auto" w:fill="${theme.note}"/></w:tcPr>${inner}${/<\/w:tbl>$/.test(inner) || !inner ? AFTER : ''}</w:tc></w:tr></w:tbl>${AFTER}`;
  };

  const RENDER = {
    paragraph: (block, context) => {
      const top = !context.style && !context.quote && context.list === undefined;
      return flow(top ? (context.runOn ? 'ProseRunOn' : 'Prose') : null)(block, context);
    },
    heading: (block, context) => flow(`Heading${block.level}`)(block, context),
    math: (block, context) => {
      const { tree } = readMath(block.tex, true);
      if (!tree) return RENDER.code({ lang: '', text: block.tex }, context);
      return paragraph(`<m:oMathPara><m:oMathParaPr><m:jc m:val="center"/></m:oMathParaPr>${toOmml(tree)}</m:oMathPara>`, context, { style: 'Equation', align: 'center' });
    },
    code: (block, context) => {
      const panel = context.question && context.question.fill;
      const fill = theme.code === 'frame' ? 'FFFFFF' : panel || tint;
      const options = { shade: fill, border: panelBorder(theme.code === 'frame' ? line : fill), right: 8 };
      const inset = panel ? context : { ...context, left: (context.left || 0) + 8 }; // in a tinted panel, code is part of it
      const name = languageName(block.lang);
      const body = highlight(block.text, block.lang)
        .map((part) => run(part.text, { code: true, block: true, ...(part.kind ? { colour: syntax[part.kind], bold: part.kind === 'keyword' } : {}) })).join('');
      return (name ? paragraph(run(name), inset, { ...options, style: 'CodeLanguage', keepNext: true }) : '') + paragraph(body, inset, { ...options, style: 'Code' });
    },
    list: (block, context) => {
      const level = Math.min(8, context.list === undefined ? 0 : context.list + 1);
      numbering.push({ ordered: block.ordered, start: block.start, level });
      const number = { id: numbering.length, level };
      const left = (context.left || 0) + LIST_STEP;
      return block.items.map((item, n) => {
        const inner = { ...context, left, list: level, number: undefined, first: false, runOn: false, close: false, tight: block.tight && (level > 0 || n < block.items.length - 1) };
        const mark = item.checked === undefined ? number : { id: numbering.push({ checked: item.checked, level }), level };
        const [first, ...rest] = item.blocks;
        // the number belongs to a paragraph; an item that starts with something else gets an empty one
        const lead = first && (first.type === 'paragraph' || first.type === 'heading')
          ? RENDER[first.type](first, { ...inner, number: mark }) + blocks(rest, inner)
          : paragraph('', inner, { number: mark, tight: true }) + blocks(item.blocks, inner);
        return lead;
      }).join('');
    },
    quote: (block, context) => (theme.note && !context.note && !context.question ? note(block, context) : blocks(block.blocks, { ...context, quote: true, left: (context.left || 0) + 14 })),
    rule: (block, context) => paragraph('', theme.band ? { ...context, left: (page.content - 54) / 2 } : context, { style: 'Rule', ...(theme.band ? { right: (page.content - 54) / 2 } : {}), border: `<w:pBdr><w:bottom w:val="single" w:sz="${theme.band ? 24 : 4}" w:space="1" w:color="${theme.band || line}"/></w:pBdr>` }),
    image: (block, context) => {
      const xml = picture(block, (room(context) - (context.left || 0)) * (block.width ? block.width / 100 : pictureShare(theme, block.src)));
      if (!xml) {
        const href = safeHref(block.src);
        const text = run(missing(block)) + (href ? run(' ') + inline([{ text: href, href }]) : '');
        const border = `<w:pBdr>${['top', 'left', 'bottom', 'right'].map((side) => `<w:${side} w:val="dashed" w:sz="6" w:space="5" w:color="${soft}"/>`).join('')}</w:pBdr>`;
        return paragraph(text, { ...context, left: (context.left || 0) + 6 }, { style: 'MissingImage', border, right: 6 });
      }
      return paragraph(xml, context, { style: 'Figure', align: block.align, keepNext: Boolean(block.alt) }) + (block.alt ? paragraph(run(block.alt), context, { style: 'Caption', align: block.align }) : '');
    },
    table: (block, context) => {
      const left = context.left || 0;
      const width = room(context) - left;
      const { shares, scale, side } = tableLayout(block, theme, width);
      const widths = shares.map((share) => tw(width * share));
      const plainTable = theme.table === 'soft';
      const cell = (tokens, c, head, tinted) => `<w:tc><w:tcPr><w:tcW w:w="${widths[c]}" w:type="dxa"/>` +
        `${head ? `${plainTable ? '' : `<w:tcBorders><w:bottom w:val="single" w:sz="8" w:space="0" w:color="${soft}"/></w:tcBorders>`}${theme.head === 'plain' ? '' : `<w:shd w:val="clear" w:color="auto" w:fill="${theme.head === 'fill' ? theme.accent : theme.band || tint}"/>`}<w:vAlign w:val="bottom"/>` : tinted ? `<w:shd w:val="clear" w:color="auto" w:fill="${tint}"/>` : ''}</w:tcPr>` +
        `<w:p><w:pPr><w:pStyle w:val="TableText"/>${head ? '<w:keepNext/>' : ''}${blockIsRtl(tokens) ? '<w:bidi/>' : ''}${block.align[c] ? `<w:jc w:val="${block.align[c]}"/>` : ''}</w:pPr>` +
        `${sized(inline(tokens, { bold: head, rtl: blockIsRtl(tokens), ...(head && (theme.head === 'fill' || plainTable) ? { colour: plainTable ? theme.accent : 'FFFFFF' } : {}) }), scale, size.table)}</w:p></w:tc>`;
      const row = (tokens, head, tinted) => `<w:tr><w:trPr>${tokens.every((t) => t.reduce((n, x) => n + (x.text || '').length, 0) < 900) ? '<w:cantSplit/>' : ''}${head ? '<w:tblHeader/>' : ''}</w:trPr>${tokens.map((t, c) => cell(t, c, head, tinted)).join('')}</w:tr>`;
      return `<w:tbl><w:tblPr><w:tblStyle w:val="DocumentTable"/><w:tblW w:w="${tw(width)}" w:type="dxa"/>${left ? `<w:tblInd w:w="${tw(left)}" w:type="dxa"/>` : ''}<w:tblLayout w:type="fixed"/><w:tblCellMar><w:left w:w="${tw(side)}" w:type="dxa"/><w:right w:w="${tw(side)}" w:type="dxa"/></w:tblCellMar><w:tblLook w:val="0420" w:firstRow="1" w:noVBand="1"/></w:tblPr>` +
        `<w:tblGrid>${widths.map((w) => `<w:gridCol w:w="${w}"/>`).join('')}</w:tblGrid>${row(block.head, true)}${block.rows.map((r, n) => row(r, false, plainTable && n % 2 === 1)).join('')}</w:tbl>` +
        '<w:p><w:pPr><w:pStyle w:val="AfterTable"/></w:pPr></w:p>';
    }
  };
  const blocks = (all, context) => all.map((block, i) => {
    const beside = (other) => theme.prose === 'indented' && !context.style && !context.quote && context.list === undefined && block.type === 'paragraph' && other && other.type === 'paragraph';
    return RENDER[block.type](block, { ...context, first: context.first && i === 0, runOn: beside(all[i - 1]), close: beside(all[i + 1]) });
  }).join('');

  const rule = (side, colour, width, space) => `<w:${side} w:val="single" w:sz="${width}" w:space="${space}" w:color="${colour}"/>`;
  const QUESTION = {
    panel: { left: 8, right: 8, fill: panel, border: panelBorder(panel) },
    rules: { left: 0, right: 0, border: `<w:pBdr>${rule('top', soft, 6, 8)}${rule('bottom', soft, 6, 8)}</w:pBdr>` },
    plain: { left: 0, right: 0, border: '' },
    edge: { left: 14, right: 0, border: `<w:pBdr>${rule('left', theme.link, 24, 10)}</w:pBdr>` }
  };
  const conversation = model.turns.some((turn) => turn.role === 'user');
  const source = model.source.split('\n').map((line) => {
    const link = safeHref(line);
    return link ? inline([{ text: line, href: link }]) : run(line.charAt(0).toUpperCase() + line.slice(1));
  }).join('<w:r><w:br/></w:r>'); // the hanging indent lines them up
  const field = (name, shown = '1') => `<w:r><w:fldChar w:fldCharType="begin"/></w:r><w:r><w:instrText xml:space="preserve"> ${name} </w:instrText></w:r><w:r><w:fldChar w:fldCharType="separate"/></w:r><w:r><w:t>${shown}</w:t></w:r><w:r><w:fldChar w:fldCharType="end"/></w:r>`;
  const details = [
    ...(options.source ? [['Source', source]] : []), ...(options.author ? [['Author', run(options.author)]] : []),
    ...(options.date === false ? [] : [['Exported', run(formatDate(model.exportedAt))]])
  ];
  if (!details.length) details.push(['', '']); // it carries the space and the line below the title
  let body = paragraph(run(model.title), {}, { style: options.cover ? 'CoverTitle' : 'Title', rtl: model.rtl }) +
    (options.cover && model.kind ? paragraph(run(model.kind), {}, { style: 'CoverKind' }) : '') +
    details.map(([name, value], i) => paragraph(name ? run(name, { bold: true, colour: ink }) + run(theme.centred ? '  ' : '\t') + value : '', {}, { style: i === details.length - 1 ? 'DetailsLast' : 'Details' })).join('');
  if (contents.length) {
    const levels = Math.max(...contents.map(({ depth }) => depth)) + Math.min(...contents.map(({ block }) => block.level));
    body += paragraph(run('Contents'), {}, { style: 'ContentsTitle', newPage: options.cover });
    contents.forEach(({ block, depth }, i) => {
      const page = headings.find((heading) => heading.entry === i);
      const open = i ? '' : `<w:r><w:fldChar w:fldCharType="begin"/></w:r><w:r><w:instrText xml:space="preserve"> TOC \\o "1-${levels}" \\h \\z \\u </w:instrText></w:r><w:r><w:fldChar w:fldCharType="separate"/></w:r>`;
      const close = i === contents.length - 1 ? '<w:r><w:fldChar w:fldCharType="end"/></w:r>' : '';
      const text = inline(block.inline.map((token) => ({ ...token, href: undefined })));
      body += paragraph(`${open}<w:hyperlink w:anchor="_Toc${1000 + i}" w:history="1">${text}<w:r><w:tab/></w:r>${field(`PAGEREF _Toc${1000 + i} \\h`, page ? page.page + 1 : '')}</w:hyperlink>${close}`, {}, { style: `TOC${depth + 1}` });
    });
  }
  if (startsPage && firstBlock && !named && !firstBlock.inline) body += '<w:p><w:pPr><w:pStyle w:val="AfterTable"/><w:pageBreakBefore/></w:pPr></w:p>'; // a table or code cannot ask for a new page
  for (const turn of model.turns) {
    const question = turn.role === 'user' && QUESTION[theme.question];
    const context = question ? { question, left: question.left, style: 'Question' } : {};
    const speaker = conversation && turn.role !== 'part';
    if (speaker) body += paragraph(run(turn.name, question && theme.band ? { colour: theme.accent } : {}), context, { style: 'Speaker', newPage: startsPage && turn === model.turns[0], keepNext: true, right: question ? question.right : 0 });
    body += blocks(turn.blocks, { ...context, first: speaker });
    if (question) body += '<w:p><w:pPr><w:pStyle w:val="AfterTable"/></w:pPr></w:p>';
  }

  const fonts = await embedFonts(theme, loadAsset);
  const document = `${XML}<w:document ${NS}><w:body>${body}<w:sectPr><w:headerReference w:type="default" r:id="${headerId}"/><w:headerReference w:type="first" r:id="${firstHeaderId}"/>` +
    `<w:footerReference w:type="default" r:id="${footerId}"/><w:footerReference w:type="first" r:id="${options.cover ? firstFooterId : footerId}"/><w:pgSz w:w="${tw(page.width)}" w:h="${tw(page.height)}"${page.width > page.height ? ' w:orient="landscape"' : ''}/>` +
    `<w:pgMar w:top="${tw(page.top)}" w:right="${tw(page.side)}" w:bottom="${tw(page.bottom)}" w:left="${tw(page.side)}" w:header="${tw(38)}" w:footer="${tw(38)}" w:gutter="0"/><w:titlePg/></w:sectPr></w:body></w:document>`;
  const heading = options.headerText || model.title;
  const title = [...heading].length > 80 ? [...heading].slice(0, 79).join('') + '…' : heading;
  const overrides = { document: 'document.main', styles: 'styles', numbering: 'numbering', settings: 'settings', fontTable: 'fontTable', header1: 'header', header2: 'header', footer1: 'footer', footer2: 'footer' };

  const blob = await zip([
    { name: '[Content_Types].xml', data: `${XML}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="odttf" ContentType="application/vnd.openxmlformats-officedocument.obfuscatedFont"/>${['png', 'jpeg', 'gif'].map((e) => `<Default Extension="${e}" ContentType="image/${e}"/>`).join('')}${Object.entries(overrides).map(([part, type]) => `<Override PartName="/word/${part}.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.${type}+xml"/>`).join('')}<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/></Types>` },
    { name: '_rels/.rels', data: rels([{ id: 'rId1', type: 'officeDocument', target: 'word/document.xml' }, { id: 'rId2', full: 'http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties', target: 'docProps/core.xml' }]) },
    { name: 'docProps/core.xml', data: `${XML}<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>${esc(model.title)}</dc:title><dc:creator>${esc(options.author || 'Exportly')}</dc:creator><dcterms:created xsi:type="dcterms:W3CDTF">${model.exportedAt.toISOString().slice(0, 19)}Z</dcterms:created></cp:coreProperties>` },
    { name: 'word/document.xml', data: document },
    { name: 'word/_rels/document.xml.rels', data: rels(relations) },
    { name: 'word/styles.xml', data: styles(theme, model.language, options) },
    { name: 'word/numbering.xml', data: numberingXml(theme, numbering) },
    { name: 'word/settings.xml', data: `${XML}<w:settings ${NS}><w:embedTrueTypeFonts/><w:defaultTabStop w:val="720"/><w:characterSpacingControl w:val="doNotCompress"/><w:compat><w:compatSetting w:name="compatibilityMode" w:uri="http://schemas.microsoft.com/office/word" w:val="15"/></w:compat><m:mathPr><m:mathFont m:val="Cambria Math"/><m:dispDef/><m:defJc m:val="centerGroup"/></m:mathPr></w:settings>` },
    { name: 'word/fontTable.xml', data: fonts.table },
    { name: 'word/_rels/fontTable.xml.rels', data: rels(fonts.relations) },
    { name: 'word/header1.xml', data: `${XML}<w:hdr ${NS}>${paragraph(options.header ? run(title) : '', {}, { style: 'Header' })}</w:hdr>` },
    { name: 'word/header2.xml', data: `${XML}<w:hdr ${NS}><w:p><w:pPr><w:pStyle w:val="Header"/></w:pPr>${band ? behindPage(page.width, band) : ''}</w:p></w:hdr>` },
    ...(band ? [{ name: 'word/_rels/header2.xml.rels', data: rels([{ id: 'rId1', type: 'image', target: 'media/band.gif' }]) }, { name: 'word/media/band.gif', data: onePixel(theme.band) }] : []),
    { name: 'word/footer1.xml', data: `${XML}<w:ftr ${NS}><w:p><w:pPr><w:pStyle w:val="Footer"/></w:pPr>${options.pageNumbers ? `${field('PAGE')}${run(' of ')}${field('NUMPAGES')}` : ''}</w:p></w:ftr>` },
    { name: 'word/footer2.xml', data: `${XML}<w:ftr ${NS}><w:p><w:pPr><w:pStyle w:val="Footer"/></w:pPr></w:p></w:ftr>` },
    ...media.map((item) => ({ name: 'word/media/' + item.name, data: item.bytes })),
    ...fonts.files
  ], model.exportedAt);
  return new Blob([blob], { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' });
}

/* A GIF of one pixel, stretched behind the title: Word has no simpler way to colour part of a page. */
const onePixel = (hex) => new Uint8Array([0x47, 0x49, 0x46, 0x38, 0x39, 0x61, 1, 0, 1, 0, 0x80, 0, 0, ...hex.match(/../g).map((part) => parseInt(part, 16)), 0, 0, 0, 0x2c, 0, 0, 0, 0, 1, 0, 1, 0, 0, 2, 2, 0x44, 1, 0, 0x3b]);
const behindPage = (width, height) => {
  const extent = `cx="${emu(width)}" cy="${emu(height)}"`;
  const at = (axis) => `<wp:position${axis} relativeFrom="page"><wp:posOffset>0</wp:posOffset></wp:position${axis}>`;
  return `<w:r><w:drawing><wp:anchor distT="0" distB="0" distL="0" distR="0" simplePos="0" relativeHeight="1" behindDoc="1" locked="1" layoutInCell="1" allowOverlap="1"><wp:simplePos x="0" y="0"/>${at('H')}${at('V')}<wp:extent ${extent}/><wp:effectExtent l="0" t="0" r="0" b="0"/><wp:wrapNone/><wp:docPr id="9001" name="Title colour" descr=""/>` +
    '<a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic><pic:nvPicPr><pic:cNvPr id="9001" name="band.gif"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="rId1"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill>' +
    `<pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext ${extent}/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:anchor></w:drawing></w:r>`;
};

const rels = (entries) => `${XML}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${entries.map((entry) =>
  `<Relationship Id="${entry.id}" Type="${entry.full || REL + entry.type}" Target="${esc(entry.target)}"${entry.external ? ' TargetMode="External"' : ''}/>`).join('')}</Relationships>`;

/* A smaller type size for crowded tables, applied to every run that has none. */
function sized(xml, scale, points) {
  if (scale >= 1) return xml;
  const sz = `<w:sz w:val="${half(points * scale)}"/>`;
  return xml.replace(/<w:sz w:val="\d+"\/>/g, sz)
    .replace(/<w:r>(?!<w:rPr>)/g, `<w:r><w:rPr>${sz}</w:rPr>`)
    .replace(/<w:r><w:rPr>((?:(?!<\/w:rPr>|<w:sz ).)*?)(<w:rtl\/>)?<\/w:rPr>/g, (whole, inner, rtl) => `<w:r><w:rPr>${inner}${sz}${rtl || ''}</w:rPr>`);
}

function styles(theme, language, options) {
  const roomy = theme.dense ? 0.6 : 1; // space around headings and paragraphs
  const { size, leading, ink, soft, line, link, accent } = theme;
  const [textName, monoName] = [FAMILIES[theme.font.text].name, FAMILIES[theme.font.mono].name];
  const font = (name) => `<w:rFonts w:ascii="${name}" w:hAnsi="${name}" w:cs="${name}"/>`;
  const style = (id, name, { based = 'Normal', next, p = '', r = '', extra = '' } = {}) => `<w:style w:type="paragraph" w:styleId="${id}"><w:name w:val="${name}"/>` +
    `${based ? `<w:basedOn w:val="${based}"/>` : ''}${next ? `<w:next w:val="${next}"/>` : ''}<w:qFormat/>${extra}<w:pPr>${p}</w:pPr><w:rPr>${r}</w:rPr></w:style>`;
  // Word measures line spacing from the font's own line height
  const lines = (factor, natural) => Math.round((factor * 240) / natural);
  const space = (before, after, factor, natural = FAMILIES[theme.font.text].line) => `<w:spacing w:before="${tw(before)}" w:after="${tw(after)}"${factor ? ` w:line="${lines(factor, natural)}" w:lineRule="auto"` : ''}/>`;
  const display = theme.font.display ? font(FAMILIES[theme.font.display].name) : '';
  const type = (points, { bold, colour, italic, track } = {}) => `${bold ? '<w:b/><w:bCs/>' : ''}${italic ? '<w:i/><w:iCs/>' : ''}${colour ? `<w:color w:val="${colour}"/>` : ''}${track ? `<w:spacing w:val="${track}"/>` : ''}<w:sz w:val="${half(points)}"/><w:szCs w:val="${half(points)}"/>`;
  const heading = (level, points, before, after, colour = accent) => style(`Heading${level}`, `heading ${level}`, {
    next: 'Normal', p: `<w:keepNext/><w:keepLines/>${space(before * roomy, after * roomy, leading.heading)}<w:outlineLvl w:val="${level - 1}"/>`, r: display + type(points, { bold: true, colour })
  });
  return `${XML}<w:styles ${NS}><w:docDefaults><w:rPrDefault><w:rPr>${font(textName)}<w:color w:val="${ink}"/><w:sz w:val="${half(size.body)}"/><w:szCs w:val="${half(size.body)}"/><w:lang w:val="en-GB" w:eastAsia="${{ ja: 'ja-JP', ko: 'ko-KR' }[language] || 'zh-CN'}" w:bidi="ar-SA"/></w:rPr></w:rPrDefault>` +
    `<w:pPrDefault><w:pPr>${space(0, theme.dense ? 5.5 : 8.5, leading.body)}</w:pPr></w:pPrDefault></w:docDefaults>` +
    '<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style>' +
    '<w:style w:type="character" w:default="1" w:styleId="DefaultParagraphFont"><w:name w:val="Default Paragraph Font"/></w:style>' +
    `<w:style w:type="character" w:styleId="Hyperlink"><w:name w:val="Hyperlink"/><w:rPr><w:color w:val="${link}"/><w:u w:val="single"/></w:rPr></w:style>` +
    style('Title', 'Title', { next: 'Normal', p: `<w:keepNext/>${space(theme.titleSpace, 13, leading.title)}${theme.centred ? '<w:jc w:val="center"/>' : ''}`, r: display + type(size.title, { bold: true, colour: accent, track: Math.round(size.title * theme.track * 20) }) }) +
    style('CoverTitle', 'Cover Title', { based: 'Title', next: 'Normal', p: space(theme.titleSpace + (theme.page.height - theme.page.top - theme.page.bottom) * 0.27, options.cover ? 10 : 13, leading.title), r: display + type(size.title * 1.28, { bold: true, colour: accent, track: Math.round(size.title * theme.track * 20) }) }) +
    style('CoverKind', 'Cover Subtitle', { p: `${space(0, 24, 1.35)}${theme.centred ? '<w:jc w:val="center"/>' : ''}`, r: type(size.h2, { colour: soft }) }) +
    style('ContentsTitle', 'Contents Title', { next: 'Normal', p: `<w:keepNext/>${space(0, 10, 1.3)}`, r: display + type(size.h1, { bold: true, colour: accent }) }) +
    style('TOC1', 'toc 1', { p: `<w:tabs><w:tab w:val="right" w:pos="${tw(theme.page.content)}"/></w:tabs>${space(8, 0, 1.4)}`, r: `<w:b/><w:bCs/>${theme.band ? `<w:color w:val="${accent}"/>` : ''}` }) +
    style('TOC2', 'toc 2', { p: `<w:tabs><w:tab w:val="right" w:pos="${tw(theme.page.content)}"/></w:tabs>${space(4, 0, 1.4)}<w:ind w:left="${tw(14)}"/>` }) +
    style('Details', 'Document Details', { p: theme.centred ? `${space(0, 0, 1.5)}<w:jc w:val="center"/>` : `<w:tabs><w:tab w:val="left" w:pos="${tw(58)}"/></w:tabs>${space(0, 0, 1.5)}<w:ind w:left="${tw(58)}" w:hanging="${tw(58)}"/>`, r: type(size.small, { colour: soft }) }) +
    style('DetailsLast', 'Document Details Last', { based: 'Details', p: `${theme.headRule ? `<w:pBdr><w:bottom w:val="single" w:sz="12" w:space="12" w:color="${accent}"/></w:pBdr>` : ''}${space(0, theme.titleGap + (theme.band ? bandSpace(theme) : 0), 1.5)}` }) +
    heading(1, size.h1, 26, 8) + heading(2, size.h2, 21, 7) + heading(3, size.h3, 16, 5, theme.band ? ink : accent) + heading(4, size.h4, 13, 4, soft) + heading(5, size.h4, 13, 4, soft) + heading(6, size.h4, 13, 4, soft) +
    style('Prose', 'Prose', { p: theme.prose === 'justified' ? '<w:jc w:val="both"/>' : '' }) +
    style('ProseRunOn', 'Prose Run-on', { based: 'Prose', p: `<w:ind w:firstLine="${tw(15)}"/>` }) +
    style('Speaker', 'Speaker', { next: 'Normal', p: `<w:keepNext/>${space(14, 4, 1.3)}`, r: type(size.small, { bold: true, colour: soft }) }) +
    style('Question', 'Question', { p: `${space(0, 0, leading.body)}` }) +
    style('Code', 'Code', { p: `${space(0, 16, leading.code, FAMILIES[theme.font.mono].line)}`, r: `${font(monoName)}<w:noProof/>${type(size.code)}` }) +
    style('CodeLanguage', 'Code Language', { next: 'Code', p: `<w:keepNext/>${space(8, 0, 1.6)}`, r: type(size.small - 1, { colour: soft }) }) +
    style('Equation', 'Equation', { p: `${space(6, 14)}<w:jc w:val="center"/>` }) +
    style('TableText', 'Table Text', { p: space(0, 0, leading.table), r: type(size.table) }) +
    style('AfterTable', 'After Table', { p: '<w:spacing w:before="0" w:after="0" w:line="240" w:lineRule="exact"/>', r: type(6) }) +
    style('Figure', 'Figure', { p: `${space(6, 6)}<w:jc w:val="center"/>` }) +
    style('Caption', 'caption', { p: `${space(0, 14, 1.45)}<w:jc w:val="center"/>`, r: type(size.small, { colour: soft }) }) +
    style('MissingImage', 'Missing Image', { p: space(8, 14, 1.45), r: type(size.small, { colour: soft }) }) +
    style('Rule', 'Rule', { p: space(8, 20) }) +
    style('Header', 'header', { p: space(0, 0, 1.3), r: type(size.small - 0.75, { colour: soft }) }) +
    style('Footer', 'footer', { p: `${space(0, 0, 1.3)}<w:jc w:val="right"/>`, r: type(size.small - 0.75, { colour: soft }) }) +
    '<w:style w:type="table" w:default="1" w:styleId="TableNormal"><w:name w:val="Normal Table"/><w:tblPr><w:tblInd w:w="0" w:type="dxa"/><w:tblCellMar><w:top w:w="0" w:type="dxa"/><w:left w:w="108" w:type="dxa"/><w:bottom w:w="0" w:type="dxa"/><w:right w:w="108" w:type="dxa"/></w:tblCellMar></w:tblPr></w:style>' +
    `<w:style w:type="table" w:styleId="DocumentTable"><w:name w:val="Document Table"/><w:basedOn w:val="TableNormal"/><w:tblPr><w:tblBorders>${(theme.table === 'soft' ? [] : theme.table === 'grid' ? ['top', 'left', 'bottom', 'right', 'insideH', 'insideV'] : ['top', 'bottom', 'insideH']).map((side) => `<w:${side} w:val="single" w:sz="${theme.table === 'rules' && side !== 'insideH' ? 8 : 4}" w:space="0" w:color="${theme.table === 'rules' && side !== 'insideH' ? soft : line}"/>`).join('')}</w:tblBorders>` +
    `<w:tblCellMar><w:top w:w="${tw(5)}" w:type="dxa"/><w:left w:w="${tw(6.5)}" w:type="dxa"/><w:bottom w:w="${tw(5)}" w:type="dxa"/><w:right w:w="${tw(6.5)}" w:type="dxa"/></w:tblCellMar></w:tblPr></w:style></w:styles>`;
}

function numberingXml({ soft, accent, band }, lists) {
  const level = (n, format, text, extra = '') => `<w:lvl w:ilvl="${n}"><w:start w:val="1"/><w:numFmt w:val="${format}"/><w:lvlText w:val="${text}"/><w:lvlJc w:val="left"/>` +
    `<w:pPr><w:ind w:left="${tw((n + 1) * LIST_STEP)}" w:hanging="${tw(LIST_STEP - 3)}"/></w:pPr><w:rPr>${extra}<w:color w:val="${band && !extra.includes('Symbol') ? accent : soft}"/></w:rPr></w:lvl>`;
  const nine = Array.from({ length: 9 }, (_, n) => n);
  const bullets = ['•', '–'];
  const box = (id, glyph) => `<w:abstractNum w:abstractNumId="${id}"><w:multiLevelType w:val="hybridMultilevel"/>${nine.map((n) => level(n, 'bullet', glyph, '<w:rFonts w:ascii="Segoe UI Symbol" w:hAnsi="Segoe UI Symbol" w:eastAsia="Segoe UI Symbol" w:cs="Segoe UI Symbol"/>')).join('')}</w:abstractNum>`;
  const kind = (list) => (list.checked === undefined ? Number(list.ordered) : list.checked ? 2 : 3);
  return `${XML}<w:numbering ${NS}><w:abstractNum w:abstractNumId="0"><w:multiLevelType w:val="hybridMultilevel"/>${nine.map((n) => level(n, 'bullet', bullets[n % 2], '<w:rFonts w:ascii="Arial" w:hAnsi="Arial" w:cs="Arial"/>')).join('')}</w:abstractNum>` +
    `<w:abstractNum w:abstractNumId="1"><w:multiLevelType w:val="hybridMultilevel"/>${nine.map((n) => level(n, 'decimal', `%${n + 1}.`)).join('')}</w:abstractNum>` + box(2, '☑') + box(3, '☐') +
    lists.map((list, i) => `<w:num w:numId="${i + 1}"><w:abstractNumId w:val="${kind(list)}"/>${list.ordered ? `<w:lvlOverride w:ilvl="${list.level}"><w:startOverride w:val="${list.start}"/></w:lvlOverride>` : ''}</w:num>`).join('') + '</w:numbering>';
}

/* The font files a style embeds: { family, face, path }. */
const embeddedFaces = (theme) => [...new Set([theme.font.text, theme.font.mono, ...(theme.font.display ? [theme.font.display] : [])])].flatMap((family) =>
  Object.entries({ Regular: '400Regular', Bold: '700Bold', Italic: '400Regular_Italic', BoldItalic: '700Bold_Italic' })
    .filter(([face]) => (FAMILIES[family].headings ? face === 'Bold' : FAMILIES[family].family !== 'modern' || !/Italic/.test(face)))
    .map(([face, suffix]) => ({ family, face, path: `docx/${family}-${suffix}.ttf` })));
export const fontFiles = (theme) => embeddedFaces(theme).map(({ path }) => path);

/* Word stores embedded fonts with their first 32 bytes XORed with a GUID. */
async function embedFonts(theme, loadAsset) {
  const relations = [];
  const files = [];
  let table = '';
  const faces = embeddedFaces(theme);
  for (const id of new Set(faces.map(({ family }) => family))) {
    const font = FAMILIES[id];
    let embeds = '';
    for (const { face, path } of faces.filter((entry) => entry.family === id)) {
      const n = files.length + 1;
      const key = Array.from({ length: 16 }, (_, i) => (n * 37 + i * 91 + 17) & 0xff);
      const hex = key.map((byte) => byte.toString(16).padStart(2, '0').toUpperCase()).join('');
      const data = (await loadAsset(path)).slice();
      for (let i = 0; i < 32; i++) data[i] ^= key[15 - (i % 16)];
      files.push({ name: `word/fonts/font${n}.odttf`, data });
      relations.push({ id: `rId${n}`, type: 'font', target: `fonts/font${n}.odttf` });
      embeds += `<w:embed${face} r:id="rId${n}" w:fontKey="{${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}}"/>`;
    }
    table += `<w:font w:name="${font.name}"><w:altName w:val="${font.alt}"/><w:family w:val="${font.family}"/><w:pitch w:val="${font.family === 'modern' ? 'fixed' : 'variable'}"/>${embeds}</w:font>`;
  }
  return { files, relations, table: `${XML}<w:fonts ${NS}>${table}</w:fonts>` };
}
