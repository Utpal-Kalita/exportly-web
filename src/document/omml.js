/* MathML tree (from math.js) -> Office Math, which Word shows as editable equations. */

const NARY = /^[∑∏∐∫∬∭∮∯∰⋂⋃⋁⋀⨀⨁⨂⨄⨆]$/;
const RELATION = /^[=<>≤≥≠≈≡≅∼≃≐≪≫∝→←↔⇒⇐⇔⟹⟸⟺⟶⟵↦∈∉⊂⊆⊃⊇,;]$/;
const INVISIBLE = /[\u2061-\u2064\u200b]/g;
const ACCENTS = {
  '^': '\u0302', 'ˆ': '\u0302', '~': '\u0303', '˜': '\u0303', 'ˉ': '\u0304', '¯': '\u0304', '⃗': '\u20d7', '→': '\u20d7',
  '˙': '\u0307', '¨': '\u0308', '⃛': '\u20db', 'ˇ': '\u030c', '˘': '\u0306', '`': '\u0300', 'ˋ': '\u0300', '´': '\u0301', 'ˊ': '\u0301', '˚': '\u030a'
};
const VARIANTS = {
  normal: '<m:sty m:val="p"/>', bold: '<m:sty m:val="b"/>', italic: '<m:sty m:val="i"/>', 'bold-italic': '<m:sty m:val="bi"/>',
  'double-struck': '<m:scr m:val="double-struck"/><m:sty m:val="p"/>', script: '<m:scr m:val="script"/>',
  fraktur: '<m:scr m:val="fraktur"/><m:sty m:val="p"/>', 'sans-serif': '<m:scr m:val="sans-serif"/><m:sty m:val="p"/>',
  monospace: '<m:scr m:val="monospace"/><m:sty m:val="p"/>'
};
const esc = (text) => String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const FONT = '<w:rPr><w:rFonts w:ascii="Cambria Math" w:hAnsi="Cambria Math"/></w:rPr>';

function run(text, properties = '') {
  const clean = text.replace(INVISIBLE, '');
  return clean ? `<m:r>${properties ? `<m:rPr>${properties}</m:rPr>` : ''}${FONT}<m:t xml:space="preserve">${esc(clean)}</m:t></m:r>` : '';
}

/* wrappers that carry no meaning of their own */
const open = (node) => {
  let at = node;
  while (at && /^(mrow|mstyle|mpadded)$/.test(at.tag) && at.children.length === 1) [at] = at.children;
  return at;
};
const isFence = (node) => node && node.tag === 'mo' && node.attrs.fence === 'true';
const operator = (node) => {
  const at = open(node);
  return at && at.tag === 'mo' ? at.text : null;
};
const isEmpty = (node) => !node || (!node.children.length && !node.text.replace(INVISIBLE, '') && /^(mrow|mi|mtext|mstyle|mpadded)$/.test(node.tag))
  || (/^(mrow|mstyle|mpadded)$/.test(node.tag) && node.children.every(isEmpty));

/* \ce{} hangs scripts on an invisible letter; Word should hang them on the real one. */
const isPhantom = (node) => node && (node.tag === 'mphantom'
  || (/^(mrow|mstyle|mpadded)$/.test(node.tag) && node.children.some(isPhantom) && node.children.every((child) => isPhantom(child) || isEmpty(child))));
const withoutPhantoms = (node) => (isPhantom(node) ? null : { ...node, children: node.children.map(withoutPhantoms).filter(Boolean) });

function naryOf(node) {
  if (operator(node) && NARY.test(operator(node))) return { chr: operator(node), under: true };
  if (!/^(msub|msup|msubsup|munder|mover|munderover)$/.test(node.tag) || !NARY.test(operator(node.children[0]) || '')) return null;
  const [base, a, b] = node.children;
  const low = /^(msub|munder)/.test(node.tag);
  return { chr: operator(base), under: node.tag.startsWith('mu') || node.tag === 'mover', sub: low ? a : null, sup: low ? b : a };
}

function sequence(nodes) {
  const out = []; // one entry per atom, so a script can still take the one before it
  let last = null; // the node behind out's last entry
  for (let i = 0; i < nodes.length; i++) {
    const node = nodes[i];
    const nary = naryOf(node);
    if (nary) {
      let end = i + 1;
      while (end < nodes.length && !RELATION.test(operator(nodes[end]) || '')) end++;
      const hide = `${nary.sub ? '' : '<m:subHide m:val="1"/>'}${nary.sup ? '' : '<m:supHide m:val="1"/>'}`;
      out.push(`<m:nary><m:naryPr><m:chr m:val="${nary.chr}"/><m:limLoc m:val="${nary.under ? 'undOvr' : 'subSup'}"/>${hide}</m:naryPr>` +
        `<m:sub>${nary.sub ? convert(nary.sub) : ''}</m:sub><m:sup>${nary.sup ? convert(nary.sup) : ''}</m:sup><m:e>${sequence(nodes.slice(i + 1, end))}</m:e></m:nary>`);
      last = node;
      i = end - 1;
      continue;
    }
    if (operator(nodes[i + 1] || null) === '\u2061') { // function application: sin x, lim f
      let at = i + 2;
      while (nodes[at] && nodes[at].tag === 'mspace') at++;
      if (nodes[at] && !operator(nodes[at]) && !naryOf(nodes[at])) {
        out.push(`<m:func><m:fName>${convert(node)}</m:fName><m:e>${convert(nodes[at])}</m:e></m:func>`);
        last = node;
        i = at;
        continue;
      }
    }
    if (/^m(sub|sup|subsup)$/.test(node.tag) && (isEmpty(node.children[0]) || isPhantom(node.children[0]))) {
      const [, a, b] = node.children.map((child) => withoutPhantoms(child) || { tag: 'mrow', attrs: {}, children: [], text: '' });
      const sub = node.tag === 'msup' ? null : a;
      const sup = node.tag === 'msub' ? null : b || a;
      if ((!sub || isEmpty(sub)) && (!sup || isEmpty(sup))) continue;
      let next = i + 1;
      while (nodes[next] && isEmpty(nodes[next])) next++;
      if (last && !operator(last) && last.tag !== 'mspace') { // H₂
        const base = wrap('e', out.pop());
        if (sub && sup) out.push(`<m:sSubSup>${base}${wrap('sub', convert(sub))}${wrap('sup', convert(sup))}</m:sSubSup>`);
        else out.push(sub ? `<m:sSub>${base}${wrap('sub', convert(sub))}</m:sSub>` : `<m:sSup>${base}${wrap('sup', convert(sup))}</m:sSup>`);
        continue;
      }
      if (nodes[next] && !operator(nodes[next])) { // ¹⁴C
        out.push(`<m:sPre>${wrap('sub', sub ? convert(sub) : '')}${wrap('sup', sup ? convert(sup) : '')}${wrap('e', convert(nodes[next]))}</m:sPre>`);
        last = nodes[next];
        i = next;
        continue;
      }
    }
    const xml = convert(node);
    if (xml) { out.push(xml); last = node; }
  }
  return out.join('');
}

const wrap = (tag, inner) => `<m:${tag}>${inner}</m:${tag}>`;

function scripts(node) {
  const [base, a, b] = node.children.map(convert);
  if (node.tag === 'msub') return `<m:sSub>${wrap('e', base)}${wrap('sub', a)}</m:sSub>`;
  if (node.tag === 'msup') return `<m:sSup>${wrap('e', base)}${wrap('sup', a)}</m:sSup>`;
  return `<m:sSubSup>${wrap('e', base)}${wrap('sub', a)}${wrap('sup', b)}</m:sSubSup>`;
}

function limits(node) {
  const [base, a, b] = node.children;
  const mark = operator(a);
  const above = node.tag === 'mover';
  if (node.tag !== 'munderover' && isEmpty(a)) return convert(base);
  if (node.tag !== 'munderover' && mark) {
    if (/^[‾_―]$/.test(mark) || (mark === '¯' && a.attrs.stretchy === 'true')) return `<m:bar><m:barPr><m:pos m:val="${above ? 'top' : 'bot'}"/></m:barPr>${wrap('e', convert(base))}</m:bar>`;
    if (/^[⏞⏟]$/.test(mark)) return `<m:groupChr><m:groupChrPr><m:chr m:val="${mark}"/><m:pos m:val="${above ? 'top' : 'bot'}"/><m:vertJc m:val="${above ? 'bot' : 'top'}"/></m:groupChrPr>${wrap('e', convert(base))}</m:groupChr>`;
    if (above && ACCENTS[mark]) return `<m:acc><m:accPr><m:chr m:val="${ACCENTS[mark]}"/></m:accPr>${wrap('e', convert(base))}</m:acc>`;
  }
  const low = (inner, limit) => `<m:limLow>${wrap('e', inner)}${wrap('lim', convert(limit))}</m:limLow>`;
  const upp = (inner, limit) => `<m:limUpp>${wrap('e', inner)}${wrap('lim', convert(limit))}</m:limUpp>`;
  if (node.tag === 'munder') return low(convert(base), a);
  if (above) return upp(convert(base), a);
  return upp(low(convert(base), a), b);
}

function matrix(node) {
  const rows = node.children.filter((row) => row.tag === 'mtr' || row.tag === 'mlabeledtr').map((row) => row.children);
  if (node.attrs.width === '100%') { // \tag{…}: blank, equation, blank, tag
    return rows.map((cells) => cells.filter((cell) => cell.children.length && !cell.children.every(isEmpty)).map(convert).join(run('\u2003'))).join('');
  }
  const columns = Math.max(1, ...rows.map((row) => row.length));
  const align = (node.attrs.columnalign || '').split(' ');
  const spacing = (node.attrs.columnspacing || '').split(' ');
  const aligned = align[0] === 'right' && align[1] === 'left'; // aligned equations: no gap at the alignment point
  const columnsXml = Array.from({ length: columns }, (_, c) => `<m:mc><m:mcPr><m:count m:val="1"/><m:mcJc m:val="${align[c] || (spacing.length > 1 ? align[0] : '') || 'center'}"/></m:mcPr></m:mc>`).join('');
  return `<m:m><m:mPr><m:plcHide m:val="1"/>${aligned ? '<m:cGpRule m:val="3"/><m:cGp m:val="0"/>' : ''}<m:mcs>${columnsXml}</m:mcs></m:mPr>` +
    rows.map((row) => wrap('mr', Array.from({ length: columns }, (_, c) => wrap('e', row[c] ? convert(row[c]) : '')).join(''))).join('') + '</m:m>';
}

function convert(node) {
  if (!node) return '';
  const { tag, attrs, children, text } = node;
  switch (tag) {
    case 'mi': return run(text, VARIANTS[attrs.mathvariant] || ([...text].length > 1 ? VARIANTS.normal : ''));
    case 'mn': return run(text, VARIANTS[attrs.mathvariant] || VARIANTS.normal);
    case 'mo': return run(text, VARIANTS[attrs.mathvariant] || '');
    case 'mtext': return run(text.replace(/\u00a0/g, ' '), '<m:nor/>');
    case 'mspace': {
      const width = parseFloat(attrs.width) || 0;
      return width >= 1 ? run('\u2003'.repeat(Math.min(4, Math.round(width)))) : width > 0.1 ? run('\u2005') : '';
    }
    case 'mfrac': return `<m:f>${/^0(px|em)?$/.test(attrs.linethickness || '') ? '<m:fPr><m:type m:val="noBar"/></m:fPr>' : ''}${wrap('num', convert(children[0]))}${wrap('den', convert(children[1]))}</m:f>`;
    case 'msqrt': return `<m:rad><m:radPr><m:degHide m:val="1"/></m:radPr><m:deg/>${wrap('e', sequence(children))}</m:rad>`;
    case 'mroot': return `<m:rad>${wrap('deg', convert(children[1]))}${wrap('e', convert(children[0]))}</m:rad>`;
    case 'msub': case 'msup': case 'msubsup': return naryOf(node) ? sequence([node]) : scripts(node);
    case 'munder': case 'mover': case 'munderover': return naryOf(node) ? sequence([node]) : limits(node);
    case 'mtable': return matrix(node);
    case 'mphantom': return `<m:phant><m:phantPr><m:show m:val="0"/></m:phantPr>${wrap('e', sequence(children))}</m:phant>`;
    case 'menclose': {
      const hide = ['Top', 'Bot', 'Left', 'Right'].map((side) => `<m:hide${side} m:val="1"/>`).join('');
      const notation = attrs.notation || '';
      const strikes = `${/horizontal/.test(notation) ? '<m:strikeH m:val="1"/>' : ''}${/updiagonal/.test(notation) ? '<m:strikeBLTR m:val="1"/>' : ''}${/downdiagonal/.test(notation) ? '<m:strikeTLBR m:val="1"/>' : ''}`;
      return `<m:borderBox>${strikes ? `<m:borderBoxPr>${hide}${strikes}</m:borderBoxPr>` : ''}${wrap('e', sequence(children))}</m:borderBox>`;
    }
    case 'mrow': {
      if (children.length > 1 && isFence(children[0])) {
        const closed = isFence(children[children.length - 1]);
        const end = closed ? children[children.length - 1].text : '';
        return `<m:d><m:dPr><m:begChr m:val="${esc(children[0].text)}"/><m:endChr m:val="${esc(end)}"/></m:dPr>` +
          `${wrap('e', sequence(children.slice(1, closed ? -1 : undefined)))}</m:d>`;
      }
      if (children.length > 1 && isFence(children[children.length - 1])) {
        return `<m:d><m:dPr><m:begChr m:val=""/><m:endChr m:val="${esc(children[children.length - 1].text)}"/></m:dPr>${wrap('e', sequence(children.slice(0, -1)))}</m:d>`;
      }
      return sequence(children);
    }
    default: return children.length ? sequence(children) : run(text);
  }
}

export const toOmml = (tree) => `<m:oMath>${convert(tree)}</m:oMath>`;
