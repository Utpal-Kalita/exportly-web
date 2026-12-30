/* LaTeX -> OMML (Office Math). Word renders these as editable equations. */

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
  Phi: 'Φ', Psi: 'Ψ', Omega: 'Ω'
};

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const run = (text, plain) => `<m:r>${plain ? '<m:rPr><m:nor/></m:rPr>' : ''}<m:t xml:space="preserve">${esc(text)}</m:t></m:r>`;

/* Reads one argument: {…}, a single command, or a single character. */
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

/* Parses a script run of atoms; returns OMML for the sequence. */
function parseSeq(src, state, stopAtBrace) {
  let out = '';
  let pendingBase = null;
  const flushBase = () => {
    if (pendingBase !== null) { out += pendingBase; pendingBase = null; }
  };

  while (state.i < src.length) {
    const ch = src[state.i];
    if (stopAtBrace && ch === '}') break;

    if (ch === '\\') {
      const name = /^\\[A-Za-z]+/.exec(src.slice(state.i));
      if (!name) {
        const next = src[state.i + 1] || '';
        state.i += 2;
        if (next === ',' || next === ';' || next === ':' || next === '!') { flushBase(); out += run(' '); continue; }
        if ('{}%$#&_'.includes(next)) { flushBase(); out += run(next); continue; }
        flushBase(); out += run(next);
        continue;
      }
      const word = name[0].slice(1);
      state.i += name[0].length;

      if (word === 'frac') {
        const num = readArg(src, state);
        const den = readArg(src, state);
        const node = `<m:f><m:num>${ommlForLatex(num)}</m:num><m:den>${ommlForLatex(den)}</m:den></m:f>`;
        if (pendingBase !== null) { out += wrapScripts(pendingBase, src, state); pendingBase = null; }
        out += node;
        continue;
      }
      if (word === 'sqrt') {
        const arg = readArg(src, state);
        out += `<m:rad><m:radPr><m:degHide m:val="1"/></m:radPr><m:deg/><m:e>${ommlForLatex(arg)}</m:e></m:rad>`;
        continue;
      }
      if (word === 'int' || word === 'sum' || word === 'prod' || word === 'oint') {
        const chr = word === 'sum' ? '∑' : word === 'prod' ? '∏' : word === 'oint' ? '∮' : '∫';
        let sub = '';
        let sup = '';
        while (src[state.i] === '_' || src[state.i] === '^') {
          const kind = src[state.i];
          state.i++;
          const arg = readArg(src, state);
          if (kind === '_') sub = ommlForLatex(arg); else sup = ommlForLatex(arg);
        }
        out += `<m:nary><m:naryPr><m:chr m:val="${chr}"/><m:limLoc m:val="subSup"/></m:naryPr>` +
          `<m:sub>${sub}</m:sub><m:sup>${sup}</m:sup><m:e>${parseSeq(src, state, stopAtBrace)}</m:e></m:nary>`;
        return out;
      }
      if (word === 'text' || word === 'mathrm' || word === 'operatorname') {
        out += run(readArg(src, state).replace(/[{}]/g, ''), true);
        continue;
      }
      if (word === 'left' || word === 'right') continue;
      if (word === 'quad' || word === 'qquad') { out += run(' '); continue; }
      if (SYM[word] !== undefined) {
        flushBase();
        out += run(SYM[word]);
        if (SYM[word] === '°') while (src[state.i] === ' ') state.i++;
        continue;
      }
      flushBase();
      out += run(word);
      continue;
    }

    if (ch === '^' || ch === '_') {
      state.i++;
      const arg = readArg(src, state);
      const script = ommlForLatex(arg);
      const base = pendingBase !== null ? pendingBase : run('');
      pendingBase = null;
      if (ch === '^') {
        if (src[state.i] === '_') { state.i++; const lower = ommlForLatex(readArg(src, state));
          out += `<m:sSubSup><m:e>${base}</m:e><m:sub>${lower}</m:sub><m:sup>${script}</m:sup></m:sSubSup>`; }
        else {
          out += `<m:sSup><m:e>${base}</m:e><m:sup>${script}</m:sup></m:sSup>`;
          if (script.includes('°')) while (src[state.i] === ' ') state.i++;
        }
      } else {
        if (src[state.i] === '^') { state.i++; const upper = ommlForLatex(readArg(src, state));
          out += `<m:sSubSup><m:e>${base}</m:e><m:sub>${script}</m:sub><m:sup>${upper}</m:sup></m:sSubSup>`; }
        else out += `<m:sSub><m:e>${base}</m:e><m:sub>${script}</m:sub></m:sSub>`;
      }
      continue;
    }

    if (ch === '{' || ch === '}') { state.i++; continue; }
    if (/[A-Za-z0-9]/.test(ch)) {
      let word = '';
      while (state.i < src.length && /[A-Za-z0-9.]/.test(src[state.i])) { word += src[state.i]; state.i++; }
      flushBase();
      pendingBase = run(word);
      continue;
    }
    flushBase();
    out += run(ch);
    state.i++;
  }
  flushBase();
  return out;
}

function wrapScripts(baseXml, src, state) {
  if (src[state.i] === '^') {
    state.i++;
    return `<m:sSup><m:e>${baseXml}</m:e><m:sup>${ommlForLatex(readArg(src, state))}</m:sup></m:sSup>`;
  }
  if (src[state.i] === '_') {
    state.i++;
    return `<m:sSub><m:e>${baseXml}</m:e><m:sub>${ommlForLatex(readArg(src, state))}</m:sub></m:sSub>`;
  }
  return baseXml;
}

export function ommlForLatex(latex) {
  const state = { i: 0 };
  return parseSeq(String(latex), state, false);
}

/* Splits text into plain and maths segments. */
export function splitMath(text) {
  const parts = [];
  const pattern = /\\\[([\s\S]*?)\\\]|\\\(([\s\S]*?)\\\)|\$\$([\s\S]*?)\$\$|\$([^$\n]+)\$/g;
  let last = 0;
  let match;
  while ((match = pattern.exec(text))) {
    if (match.index > last) parts.push({ plain: text.slice(last, match.index) });
    const body = match[1] || match[2] || match[3] || match[4] || '';
    parts.push({ math: body, display: Boolean(match[1] || match[3]) });
    last = pattern.lastIndex;
  }
  if (last < text.length) parts.push({ plain: text.slice(last) });
  return parts;
}

export function ommlInline(text) {
  return splitMath(text).map((part) => {
    if (part.plain !== undefined) return null;
    return `<m:oMath>${ommlForLatex(part.math)}</m:oMath>`;
  }).filter(Boolean).join('');
}
