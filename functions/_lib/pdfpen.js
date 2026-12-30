/* Text for the PDF writer: picks a font for every character, measures, draws,
 * and embeds only the glyphs that were used.
 *
 * F1 regular, F2 bold, F3 mono and F4 emoji are embedded. Chinese, Japanese and
 * Korean use the standard Adobe character collections (F5 to F7), which PDF
 * readers draw with their own fonts: embedding one would add megabytes. */
import { FONT } from './fontdata.js';
import { subsetTtf } from './ttf.js';

const EMBEDDED = {
  F1: { data: FONT.regular, name: 'EXPREG+DejaVuSans' },
  F2: { data: FONT.bold, name: 'EXPBLD+DejaVuSans-Bold' },
  F3: { data: FONT.mono, name: 'EXPMON+DejaVuSansMono' },
  F4: { data: FONT.emoji, name: 'EXPEMO+NotoEmoji' }
};
const CJK = {
  F5: { name: 'STSong-Light', ordering: 'GB1', supplement: 4, cmap: 'UniGB-UTF16-H' },
  F6: { name: 'HeiseiKakuGo-W5', ordering: 'Japan1', supplement: 4, cmap: 'UniJIS-UTF16-H' },
  F7: { name: 'HYGoThic-Medium', ordering: 'Korea1', supplement: 1, cmap: 'UniKS-UTF16-H' }
};

const HANGUL = /[\u1100-\u11ff\u3130-\u318f\uac00-\ud7af]/;
const KANA = /[\u3040-\u30ff]/;
const WIDE = /[\u1100-\u11ff\u2e80-\ua4cf\uac00-\ud7af\uf900-\ufaff\ufe30-\ufe4f\uff00-\uffef\u{20000}-\u{3ffff}]/u;
/* joiners, variation selectors, skin tones and control characters have no glyph of their own */
const INVISIBLE = /[\u0000-\u0008\u000b-\u001f\u007f-\u009f\u00ad\u200b-\u200f\u2028-\u202e\u2060-\u2064\ufe00-\ufe0f\ufeff\u{1f3fb}-\u{1f3ff}\u{e0000}-\u{e007f}]/gu;

export const isWide = (ch) => WIDE.test(ch);
export const visible = (text) => String(text).normalize('NFC').replace(INVISIBLE, '');

const has = (key, ch) => EMBEDDED[key].data.glyphs[ch.codePointAt(0)];

function resolve(ch, key) {
  for (const candidate of [key, 'F1', 'F4']) {
    if (has(candidate, ch)) return candidate;
  }
  return WIDE.test(ch) ? 'CJK' : null;
}

export function measure(text, key, size) {
  let width = 0;
  for (const ch of visible(text)) {
    const font = resolve(ch, key);
    if (font === 'CJK') { width += size; continue; }
    const { data } = EMBEDDED[font || 'F1'];
    width += (data.glyphs[font ? ch.codePointAt(0) : 63][1] * size) / data.upm;
  }
  return width;
}

const hex4 = (n) => n.toString(16).padStart(4, '0');
const utf16 = (ch) => ch.split('').map((unit) => hex4(unit.charCodeAt(0))).join('');

export class Pen {
  constructor(sample) {
    this.ops = [];
    this.used = {}; // font key -> Map(code point -> glyph id in the embedded subset)
    this.cjk = new Set();
    this.han = KANA.test(sample) ? 'F6' : HANGUL.test(sample) ? 'F7' : 'F5';
  }

  text(text, x, y, key, size, colour, italic) {
    let run = '';
    let runFont = null;
    let runText = '';
    let at = x;
    const flush = () => {
      if (!run) return;
      const skew = italic ? '0.2' : '0';
      this.ops.push(`BT ${colour || '0 0 0'} rg /${runFont} ${size.toFixed(2)} Tf 1 0 ${skew} 1 ${at.toFixed(2)} ${y.toFixed(2)} Tm <${run}> Tj ET`);
      at += measure(runText, key, size);
      run = '';
      runText = '';
    };
    for (let ch of visible(text)) {
      let font = resolve(ch, key);
      if (!font) { ch = '?'; font = 'F1'; }
      if (font === 'CJK') font = HANGUL.test(ch) ? 'F7' : KANA.test(ch) ? 'F6' : this.han;
      if (font !== runFont) { flush(); runFont = font; }
      run += CJK[font] ? utf16(ch) : hex4(this.glyph(font, ch));
      runText += ch;
      if (CJK[font]) this.cjk.add(font);
    }
    flush();
  }

  glyph(font, ch) {
    const used = this.used[font] || (this.used[font] = new Map());
    const cp = ch.codePointAt(0);
    if (!used.has(cp)) used.set(cp, used.size + 1);
    return used.get(cp);
  }

  rect(x, y, w, h, colour) {
    this.ops.push(`${colour || '0 0 0'} rg ${x.toFixed(2)} ${y.toFixed(2)} ${w.toFixed(2)} ${h.toFixed(2)} re f`);
  }

  line(x1, y1, x2, y2, colour) {
    this.ops.push(`${colour} RG 0.6 w ${x1.toFixed(2)} ${y1.toFixed(2)} m ${x2.toFixed(2)} ${y2.toFixed(2)} l S`);
  }

  takePage() {
    const { ops } = this;
    this.ops = [];
    return ops;
  }

  /* Writes the font objects through add(body, stream) -> object number, and
     returns the entries of the page's /Font dictionary. */
  writeFonts(add) {
    const entries = [];
    for (const [key, used] of Object.entries(this.used)) {
      const { data, name } = EMBEDDED[key];
      const cps = [...used.keys()];
      const file = subsetTtf(fromBase64(data.base64), [0, ...cps.map((cp) => data.glyphs[cp][0])]);
      const widths = cps.map((cp) => Math.round((data.glyphs[cp][1] * 1000) / data.upm)).join(' ');
      const fileId = add(`/Length1 ${file.length}`, file);
      const unicodeId = add('', toUnicodeCMap(cps));
      const descriptor = add(`<< /Type /FontDescriptor /FontName /${name} /Flags 4 /FontBBox [-1021 -463 1793 1232] ` +
        `/ItalicAngle 0 /Ascent 928 /Descent -236 /CapHeight 700 /StemV 80 /FontFile2 ${fileId} 0 R >>`);
      const cid = add(`<< /Type /Font /Subtype /CIDFontType2 /BaseFont /${name} ` +
        `/CIDSystemInfo << /Registry (Adobe) /Ordering (Identity) /Supplement 0 >> ` +
        `/FontDescriptor ${descriptor} 0 R /DW 1000 /W [1 [${widths}]] /CIDToGIDMap /Identity >>`);
      entries.push(`/${key} ${add(`<< /Type /Font /Subtype /Type0 /BaseFont /${name} /Encoding /Identity-H ` +
        `/DescendantFonts [${cid} 0 R] /ToUnicode ${unicodeId} 0 R >>`)} 0 R`);
    }
    for (const key of this.cjk) {
      const { name, ordering, supplement, cmap } = CJK[key];
      const descriptor = add(`<< /Type /FontDescriptor /FontName /${name} /Flags 4 /FontBBox [-25 -254 1000 880] ` +
        '/ItalicAngle 0 /Ascent 880 /Descent -120 /CapHeight 880 /StemV 93 >>');
      const cid = add(`<< /Type /Font /Subtype /CIDFontType0 /BaseFont /${name} ` +
        `/CIDSystemInfo << /Registry (Adobe) /Ordering (${ordering}) /Supplement ${supplement} >> ` +
        `/FontDescriptor ${descriptor} 0 R /DW 1000 >>`);
      entries.push(`/${key} ${add(`<< /Type /Font /Subtype /Type0 /BaseFont /${name}-${cmap} /Encoding /${cmap} ` +
        `/DescendantFonts [${cid} 0 R] >>`)} 0 R`);
    }
    return entries.join(' ');
  }
}

function fromBase64(text) {
  const raw = atob(text);
  const bytes = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
  return bytes;
}

function toUnicodeCMap(cps) {
  const blocks = [];
  for (let i = 0; i < cps.length; i += 100) {
    const chunk = cps.slice(i, i + 100).map((cp, n) => `<${hex4(i + n + 1)}> <${utf16(String.fromCodePoint(cp))}>`);
    blocks.push(`${chunk.length} beginbfchar\n${chunk.join('\n')}\nendbfchar`);
  }
  return `/CIDInit /ProcSet findresource begin
12 dict begin
begincmap
/CIDSystemInfo << /Registry (Adobe) /Ordering (UCS) /Supplement 0 >> def
/CMapName /Adobe-Identity-UCS def
/CMapType 2 def
1 begincodespacerange
<0000> <ffff>
endcodespacerange
${blocks.join('\n')}
endcmap
CMapName currentdict /CMap defineresource pop
end
end`;
}
