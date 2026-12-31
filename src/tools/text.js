/* Counts in a text. Words are counted as word processors do, by the spaces between them; Chinese, Japanese,
 * Thai and similar scripts have no spaces, so the browser's own word list divides those. */
const UNSPACED = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}\p{Script=Lao}\p{Script=Khmer}\p{Script=Myanmar}]/u;
const SEGMENTS = typeof Intl !== 'undefined' && 'Segmenter' in Intl;
const segmenter = (granularity) => new Intl.Segmenter(undefined, { granularity });
/* Average adult speeds in words a minute, silent and aloud: Brysbaert 2019, doi.org/10.1016/j.jml.2019.104047 */
const SILENT = 238;
const ALOUD = 183;

function* wordsOf(text) {
  const divide = SEGMENTS ? segmenter('word') : null;
  for (const [token] of text.matchAll(/[^\s\u2014]+/g)) {
    if (!/[\p{L}\p{N}]/u.test(token)) continue;
    if (UNSPACED.test(token)) {
      if (divide) for (const { segment, isWordLike } of divide.segment(token)) { if (isWordLike) yield segment; }
      else for (const [sign] of token.matchAll(/[\p{L}\p{N}]/gu)) yield sign;
    } else yield token;
  }
}

/* What a reader sees as one character: an emoji or a letter with its accent is one. */
function* characters(text) {
  if (!/[^\u0000-\u02ff]/.test(text)) { for (const [sign] of text.matchAll(/\r\n|[\s\S]/g)) yield sign; return; }
  if (SEGMENTS) for (const { segment } of segmenter('grapheme').segment(text)) yield segment;
  else yield* text;
}

const bytes = (text) => new TextEncoder().encode(text).length;

export function countWords(text) {
  const used = new Map();
  let words = 0;
  for (const word of wordsOf(text)) {
    words += 1;
    const plain = word.toLowerCase().replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '').replace(/\u2019/g, "'");
    if ([...plain].length >= (UNSPACED.test(plain) ? 2 : 4)) used.set(plain, (used.get(plain) || 0) + 1);
  }
  let sentences = 0;
  if (SEGMENTS) { for (const { segment } of segmenter('sentence').segment(text)) if (/[\p{L}\p{N}]/u.test(segment)) sentences += 1; }
  else sentences = text.split(/[.!?…。！？]+(?:\s|$)|\n+/).filter((part) => /[\p{L}\p{N}]/u.test(part)).length;
  let signs = 0;
  for (const sign of characters(text)) if (!/^[\r\n]+$/.test(sign)) signs += 1;
  return {
    words, sentences, characters: signs,
    paragraphs: text.split(/(?:\r\n|\r|\n)[ \t]*(?:\r\n|\r|\n)/).filter((part) => part.trim()).length,
    reading: Math.round((words / SILENT) * 60), aloud: Math.round((words / ALOUD) * 60),
    top: [...used].filter(([, times]) => times > 1).sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)).slice(0, 10)
  };
}

/* The alphabet of a text message (GSM 03.38). Any other sign makes the whole message use two bytes a sign. */
const GSM = new Set('@£$¥èéùìòÇ\nØø\rÅåΔ_ΦΓΛΩΠΨΣΘΞÆæßÉ !"#¤%&\'()*+,-./0123456789:;<=>?¡ABCDEFGHIJKLMNOPQRSTUVWXYZÄÖÑÜ§¿abcdefghijklmnopqrstuvwxyzäöñüà');
const GSM_TWICE = new Set('^{}\\[~]|€\f');
export function sms(text) {
  let length = 0;
  for (const sign of text) {
    if (GSM.has(sign)) length += 1;
    else if (GSM_TWICE.has(sign)) length += 2;
    else return { length: text.length, parts: text.length <= 70 ? Math.min(1, text.length) : Math.ceil(text.length / 67), one: 70 };
  }
  return { length, parts: length <= 160 ? Math.min(1, length) : Math.ceil(length / 153), one: 160 };
}

/* As X counts: a web address is 23, an emoji or a Chinese, Japanese or Korean sign is 2. */
export function postLength(text) {
  let length = 0;
  const rest = text.trim().normalize('NFC').replace(/https?:\/\/[^\s]+/g, () => { length += 23; return ''; });
  for (const sign of characters(rest)) {
    if (/\p{Extended_Pictographic}|\p{Regional_Indicator}/u.test(sign) && !/^[\u0000-\u00ff]$/.test(sign)) { length += 2; continue; }
    for (const part of sign) {
      const code = part.codePointAt(0);
      length += code <= 4351 || (code >= 8192 && code <= 8205) || (code >= 8208 && code <= 8223) || (code >= 8242 && code <= 8247) ? 1 : 2;
    }
  }
  return length;
}

export function countCharacters(text) {
  const counts = { characters: 0, visible: 0, letters: 0, digits: 0, punctuation: 0, spaces: 0 };
  for (const sign of characters(text)) {
    if (/^[\r\n\u2028\u2029]+$/.test(sign)) continue;
    counts.characters += 1;
    if (/^\s+$/u.test(sign)) { counts.spaces += 1; continue; }
    counts.visible += 1;
    if (/^\p{L}/u.test(sign)) counts.letters += 1;
    else if (/^\p{Nd}\p{M}*$/u.test(sign)) counts.digits += 1;
    else if (/^\p{P}/u.test(sign)) counts.punctuation += 1;
  }
  return { ...counts, lines: text ? text.split(/\r\n|\r|\n/).length : 0, units: text.length, bytes: bytes(text), post: postLength(text), sms: sms(text) };
}
