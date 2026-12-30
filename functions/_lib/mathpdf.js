/* Math layout for the PDF writer.
 * Everything is laid out first, in local coordinates with the baseline at y = 0,
 * and only then emitted as absolute Tm / Tj / rectangle fills.
 * TeX constants (in em): axis .25, rule .04, num1 .677, denom1 .686,
 * sup1 .413, supDrop .386, sub1 .15, subDrop .05, scriptScale .7.
 */
import { FONT } from './fontdata.js';

const AXIS = 0.25, RULE = 0.04, NUM1 = 0.677, DENOM1 = 0.686;
const SUP1 = 0.413, SUP_DROP = 0.386, SUB1 = 0.15, SUB_DROP = 0.05, SCRIPT = 0.7;

const SYM = {
  approx: '≈', circ: '°', degree: '°', times: '×', cdot: '·', pm: '±', mp: '∓',
  le: '≤', leq: '≤', ge: '≥', geq: '≥', ne: '≠', neq: '≠', infty: '∞', to: '→',
  rightarrow: '→', leftarrow: '←', Rightarrow: '⇒', partial: '∂', nabla: '∇',
  sim: '∼', simeq: '≃', propto: '∝', equiv: '≡', ll: '≪', gg: '≫', in: '∈', notin: '∉',
  cup: '∪', cap: '∩', forall: '∀', exists: '∃', prime: '′', dots: '…', ldots: '…',
  alpha: 'α', beta: 'β', gamma: 'γ', delta: 'δ', epsilon: 'ε', zeta: 'ζ', eta: 'η',
  theta: 'θ', iota: 'ι', kappa: 'κ', lambda: 'λ', mu: 'μ', nu: 'ν', xi: 'ξ', pi: 'π',
  rho: 'ρ', sigma: 'σ', tau: 'τ', upsilon: 'υ', phi: 'φ', chi: 'χ', psi: 'ψ', omega: 'ω',
  Gamma: 'Γ', Delta: 'Δ', Theta: 'Θ', Lambda: 'Λ', Xi: 'Ξ', Pi: 'Π', Sigma: 'Σ',
  Phi: 'Φ', Psi: 'Ψ', Omega: 'Ω', int: '∫', sum: '∑', prod: '∏', oint: '∮', sqrt: '√'
};

const NARY = { int: '∫', sum: '∑', prod: '∏', oint: '∮' };

function glyph(font, ch) {
  const entry = font.glyphs[String(ch.codePointAt(0))];
  return entry || font.glyphs['63'] || [3, 600];
}

function emptyBox() { return { width: 0, ascent: 0, descent: 0, prims: [] }; }

/* text box: width from hmtx, ascent/descent from the face's own metrics */
function textBox(text, size, font, opts) {
  const scale = size / font.upm;
  let width = 0;
  for (const ch of text) width += glyph(font, ch)[1] * scale;
  const ascent = 0.76 * size;
  const descent = 0.24 * size;
  const prims = text ? [{ type: 'text', x: 0, y: 0, size, font: opts && opts.fontKey ? opts.fontKey : 'F1', text }] : [];
  return { width, ascent: text ? ascent : 0, descent: text ? descent : 0, prims };
}

function shift(box, dx, dy) {
  return {
    width: box.width,
    ascent: box.ascent,
    descent: box.descent,
    prims: box.prims.map((p) => Object.assign({}, p, { x: p.x + dx, y: p.y + dy }))
  };
}

function hcat(boxes, gap) {
  const out = emptyBox();
  let x = 0;
  for (const box of boxes) {
    if (!box) continue;
    out.prims = out.prims.concat(shift(box, x, 0).prims);
    x += box.width + (gap || 0);
    out.ascent = Math.max(out.ascent, box.ascent);
    out.descent = Math.max(out.descent, box.descent);
  }
  out.width = Math.max(0, x - (gap || 0));
  return out;
}

function scaleBox(box, factor) {
  return {
    width: box.width * factor,
    ascent: box.ascent * factor,
    descent: box.descent * factor,
    prims: box.prims.map((p) => Object.assign({}, p, {
      x: p.x * factor,
      y: p.y * factor,
      size: p.size ? p.size * factor : p.size,
      w: p.w ? p.w * factor : p.w,
      h: p.h ? p.h * factor : p.h
    }))
  };
}

function fracBox(num, den, size) {
  const rule = RULE * size;
  const gap = 0.12 * size;
  const pad = 0.08 * size;
  const width = Math.max(num.width, den.width) + 2 * pad;
  const numBaseline = gap + rule / 2 + num.descent;
  const denBaseline = -(gap + rule / 2 + den.ascent);
  const prims = [];
  prims.push(...shift(num, (width - num.width) / 2, numBaseline).prims);
  prims.push(...shift(den, (width - den.width) / 2, denBaseline).prims);
  prims.push({ type: 'rect', x: 0, y: -rule / 2, w: width, h: rule });
  return {
    width,
    ascent: numBaseline + num.ascent,
    descent: -denBaseline + den.descent,
    prims
  };
}

function supBox(base, sup, size) {
  const raise = Math.max(SUP1 * size, base.ascent - SUP_DROP * size);
  const box = hcat([base, shift(sup, 0, raise)], 0.02 * size);
  box.ascent = Math.max(base.ascent, raise + sup.ascent);
  box.descent = base.descent;
  return box;
}

function subBox(base, sub, size) {
  const drop = Math.max(SUB1 * size, base.descent + SUB_DROP * size);
  const box = hcat([base, shift(sub, 0, -drop)], 0.02 * size);
  box.ascent = base.ascent;
  box.descent = Math.max(base.descent, drop + sub.descent);
  return box;
}

function subSupBox(base, sub, sup, size) {
  const raise = Math.max(SUP1 * size, base.ascent - SUP_DROP * size);
  const drop = Math.max(SUB1 * size, base.descent + SUB_DROP * size);
  const scriptWidth = Math.max(sub.width, sup.width);
  const width = base.width + 0.02 * size + scriptWidth;
  const prims = [];
  prims.push(...base.prims);
  prims.push(...shift(sub, base.width + 0.02 * size, -drop).prims);
  prims.push(...shift(sup, base.width + 0.02 * size, raise).prims);
  return {
    width,
    ascent: Math.max(base.ascent, raise + sup.ascent),
    descent: Math.max(base.descent, drop + sub.descent),
    prims
  };
}

function naryBox(chr, sub, sup, body, size, display) {
  const opSize = size * (display ? 1.6 : 1.15);
  const op = textBox(chr, opSize, FONT.regular, { fontKey: 'F1' });
  const parts = [];
  let ascent = op.ascent;
  let descent = op.descent;
  let width = op.width;
  if (sup) {
    const gap = 0.1 * size;
    parts.push(...shift(sup, Math.max(0, (op.width - sup.width) / 2), op.ascent + gap).prims);
    ascent = Math.max(ascent, op.ascent + gap + sup.ascent);
  }
  if (sub) {
    const gap = 0.1 * size;
    parts.push(...shift(sub, Math.max(0, (op.width - sub.width) / 2), -(op.descent + gap + sub.ascent)).prims);
    descent = Math.max(descent, op.descent + gap + sub.ascent);
  }
  parts.push(...op.prims);
  const opBox = { width, ascent, descent, prims: parts };
  const rest = body ? hcat([opBox, shift(body, 0, 0)], 0.08 * size) : opBox;
  return rest;
}

function sqrtBox(radicand, size) {
  const glyphSize = Math.max(radicand.ascent + radicand.descent, size) * 1.05;
  const sign = textBox('√', glyphSize, FONT.regular, { fontKey: 'F1' });
  const clearance = 0.08 * size;
  const barY = radicand.ascent + clearance;
  const prims = [];
  prims.push(...shift(sign, 0, -(radicand.descent * 0.4)).prims);
  prims.push(...shift(radicand, sign.width * 0.85, 0).prims);
  prims.push({ type: 'rect', x: sign.width * 0.85, y: barY, w: radicand.width + 0.04 * size, h: RULE * size });
  return {
    width: sign.width * 0.85 + radicand.width + 0.04 * size,
    ascent: Math.max(sign.ascent, barY + RULE * size),
    descent: Math.max(sign.descent, radicand.descent),
    prims
  };
}

/* ---- parser: LaTeX -> boxes ---- */
function readArg(src, state) {
  while (src[state.i] === ' ') state.i++;
  if (src[state.i] === '{') {
    let depth = 0;
    const start = state.i;
    for (; state.i < src.length; state.i++) {
      if (src[state.i] === '{') depth++;
      else if (src[state.i] === '}') {
        depth--;
        if (depth === 0) { const out = src.slice(start + 1, state.i); state.i++; return out; }
      }
    }
    return src.slice(start + 1);
  }
  if (src[state.i] === '\\') {
    const m = /^\\[A-Za-z]+/.exec(src.slice(state.i));
    if (m) { state.i += m[0].length; return m[0]; }
  }
  const ch = src[state.i] || '';
  state.i++;
  return ch;
}

function parseSeq(src, state, size, display) {
  const items = [];
  let base = null;

  const push = (box) => { items.push(box); };

  while (state.i < src.length) {
    const ch = src[state.i];

    if (ch === '\\') {
      const name = /^\\[A-Za-z]+/.exec(src.slice(state.i));
      if (!name) {
        const next = src[state.i + 1] || '';
        state.i += 2;
        if (next === ',' || next === ';' || next === ':' || next === '!' || next === ' ') push(textBox(' ', size, FONT.regular));
        else if ('{}%$#&_'.includes(next)) push(textBox(next, size, FONT.regular));
        else push(textBox(next, size, FONT.regular));
        continue;
      }
      const word = name[0].slice(1);
      state.i += name[0].length;

      if (word === 'frac') {
        const num = parseSeq(readArg(src, state), { i: 0 }, size, display);
        const den = parseSeq(readArg(src, state), { i: 0 }, size, display);
        push(fracBox(num, den, size));
        continue;
      }
      if (word === 'sqrt') {
        const inner = parseSeq(readArg(src, state), { i: 0 }, size, display);
        push(sqrtBox(inner, size));
        continue;
      }
      if (NARY[word]) {
        let sub = null;
        let sup = null;
        while (src[state.i] === '_' || src[state.i] === '^') {
          const kind = src[state.i];
          state.i++;
          const arg = parseSeq(readArg(src, state), { i: 0 }, size * SCRIPT, display);
          if (kind === '_') sub = arg; else sup = arg;
        }
        const body = parseSeq(src, state, size, display);
        push(naryBox(NARY[word], sub, sup, body, size, display));
        return hcat(items, 0);
      }
      if (word === 'text' || word === 'mathrm' || word === 'operatorname') {
        push(textBox(readArg(src, state).replace(/[{}]/g, ''), size, FONT.regular));
        continue;
      }
      if (word === 'left' || word === 'right') continue;
      if (word === 'quad' || word === 'qquad') { push(textBox('  ', size, FONT.regular)); continue; }
      if (SYM[word] !== undefined) { push(textBox(SYM[word], size, FONT.regular)); continue; }
      push(textBox(word, size, FONT.regular));
      continue;
    }

    if (ch === '^' || ch === '_') {
      state.i++;
      const argSrc = readArg(src, state);
      const arg = parseSeq(argSrc, { i: 0 }, size * SCRIPT, display);
      if (argSrc === '\\circ' || argSrc === '\\degree') { while (src[state.i] === ' ') state.i++; }
      const prev = items.length ? items.pop() : textBox('', size, FONT.regular);
      if (ch === '^') {
        if (src[state.i] === '_') {
          state.i++;
          const lower = parseSeq(readArg(src, state), { i: 0 }, size * SCRIPT, display);
          push(subSupBox(prev, lower, arg, size));
        } else push(supBox(prev, arg, size));
      } else {
        if (src[state.i] === '^') {
          state.i++;
          const upper = parseSeq(readArg(src, state), { i: 0 }, size * SCRIPT, display);
          push(subSupBox(prev, arg, upper, size));
        } else push(subBox(prev, arg, size));
      }
      continue;
    }

    if (ch === '{' || ch === '}') { state.i++; continue; }
    if (ch === ' ') { state.i++; push(textBox(' ', size, FONT.regular)); continue; }
    push(textBox(ch, size, FONT.regular));
    state.i++;
  }
  return hcat(items, 0);
}

export function layoutMath(latex, size) {
  const box = parseSeq(String(latex), { i: 0 }, size, true);
  return box;
}

/* Emits absolute Tm operators; (x, baselineY) is where the box's baseline starts. */
export function emitBox(box, x, baselineY, ops, color) {
  for (const prim of box.prims) {
    if (prim.type === 'text') {
      const px = x + prim.x;
      const py = baselineY + prim.y;
      ops.push(`BT ${color || '0 0 0'} rg /${prim.font} ${prim.size.toFixed(2)} Tf 1 0 0 1 ${px.toFixed(2)} ${py.toFixed(2)} Tm <${hexFor(prim.text, prim.font)}> Tj ET`);
    } else if (prim.type === 'rect') {
      ops.push(`${color || '0 0 0'} rg ${(x + prim.x).toFixed(2)} ${(baselineY + prim.y).toFixed(2)} ${prim.w.toFixed(2)} ${prim.h.toFixed(2)} re f`);
    }
  }
}

const FONTS = { F1: FONT.regular, F2: FONT.bold, F3: FONT.mono };
function hexFor(text, fontKey) {
  const font = FONTS[fontKey] || FONT.regular;
  const fallback = font.glyphs['63'] ? font.glyphs['63'][0] : 3;
  let hex = '';
  for (const ch of String(text)) {
    const entry = font.glyphs[String(ch.codePointAt(0))];
    hex += (entry ? entry[0] : fallback).toString(16).padStart(4, '0');
  }
  return hex;
}

export function mathWidth(box) { return box.width; }
