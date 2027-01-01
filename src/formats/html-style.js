/* The document stylesheet, built from a theme (themes.js). Direction from the Taste skill:
 * one calm scale, a neutral ink, one accent, sentence case, space instead of ornament. */
export const KATEX_SCALE = 1.1;

const HAN = { ja: ['jp', 'sc', 'kr'], ko: ['kr', 'sc', 'jp'], 'zh-Hans': ['sc', 'jp', 'kr'] };
function stack(first, language) {
  const scripts = ['arabic', 'hebrew', 'devanagari', 'bengali', 'tamil', 'telugu', 'thai', 'gujarati', 'gurmukhi', 'kannada', 'malayalam',
    ...(HAN[language] || HAN['zh-Hans'])].map((script) => 'noto-sans-' + script);
  return [first, 'noto-sans', ...scripts, 'noto-sans-math', 'noto-sans-symbols', 'noto-sans-symbols-2', 'noto-emoji']
    .map((id) => `'Doc ${id}'`).join(',');
}

/* Room between the details below the title and the end of the colour behind them. */
export const bandSpace = (theme) => (theme.dense ? 14 : 28);

export function documentCss({ theme, language }) {
  const { page, font, size, leading, ink, soft, line, tint, panel, note, band, accent, link, syntax, track, radius } = theme;
  const text = `${stack(font.text, language)},sans-serif`;
  const display = font.display ? `${stack(font.display, language)},sans-serif` : text;
  const mono = `${stack(font.mono, language)},monospace`;
  const between = '*+.code,.code+*,*+table,table+*,*+figure,figure+*,*+blockquote,blockquote+*,*+.missing,.missing+*';
  return `
*{box-sizing:border-box}
/* a high-contrast mode would set white text here, and the document would come out blank */
*{forced-color-adjust:none}
html{color-scheme:light only;-webkit-text-size-adjust:none;text-size-adjust:none;font-variant-emoji:text}
body{margin:0;background:#fff;color:#${ink};font:400 ${size.body}pt/${leading.body} ${text};width:${page.width}pt;padding:${page.top}pt ${page.side}pt ${page.bottom}pt;overflow-wrap:anywhere;font-synthesis:none;font-variant-ligatures:none}
h1,h2,h3,h4,h5,h6,p,dl,dd,figure,blockquote,pre,ul,ol,table{margin:0;padding:0}
main>*+*,.start>*+*,section>*+*,blockquote>*+*,li>*+*{margin-top:8.5pt}

header{padding-top:${theme.titleSpace}pt;margin-bottom:${theme.titleGap}pt}
${theme.headRule ? `header{padding-bottom:14pt;border-bottom:1.5pt solid #${accent}}` : ''}
${band ? `header{padding-bottom:${bandSpace(theme)}pt}.h3{color:#${ink}}.question .speaker,.contents .depth0{color:#${accent}}.marker:not(.box){color:#${accent}}` : ''}
${theme.centred ? 'header{text-align:center}header dl div{justify-content:center;gap:6pt}header dt{flex:none}' : ''}
h1,h2,h3,h4,h5,h6{color:#${accent};font-family:${display}}
h1{font-size:${size.title}pt;line-height:${leading.title};font-weight:700;letter-spacing:${track}em;text-wrap:balance}
dl{margin-top:14pt;font-size:${size.small}pt;line-height:1.5;color:#${soft}}
dl div{display:flex;gap:12pt}
dt{flex:0 0 46pt;font-weight:600;color:#${ink}}
dd{min-width:0}

.cover{padding-top:${Math.round((page.height - page.top - page.bottom) * 0.27)}pt}
.cover h1{font-size:${(size.title * 1.28).toFixed(1)}pt}
.kind{margin-top:12pt;font-size:${size.h2}pt;line-height:1.35;color:#${soft}}
.cover dl{margin-top:26pt}
.contents-title{font-family:${display};font-size:${size.h1}pt;font-weight:700;line-height:1.3;color:#${accent};margin-bottom:14pt}
.contents+*{margin-top:30pt}
.entry{display:flex;gap:16pt;justify-content:space-between;line-height:1.4}
.contents .entry{margin-top:5.5pt}.contents .depth0{margin-top:10pt;font-weight:600}.depth1{padding-left:14pt}
.on-page{flex:none;min-width:2.4em;text-align:right;color:#${soft};font-weight:400;font-variant-numeric:tabular-nums}
main>.new-page,.start>.new-page{margin-top:36pt}
h2,h3,h4,h5,h6{line-height:${leading.heading};text-wrap:balance}
.h1{font-size:${size.h1}pt;font-weight:700;letter-spacing:-.01em}
.h2{font-size:${size.h2}pt;font-weight:700;letter-spacing:-.006em}
.h3{font-size:${size.h3}pt;font-weight:700}
.h4{font-size:${size.h4}pt;font-weight:700;color:#${soft}}
*+.h1{margin-top:28pt}*+.h2{margin-top:23pt}*+.h3{margin-top:18pt}*+.h4{margin-top:14pt}
.speaker+.h1,.speaker+.h2,.speaker+.h3,.speaker+.h4{margin-top:8pt}
.h1+*,.h2+*{margin-top:8pt}.h3+*,.h4+*{margin-top:5pt}

main>section+section,.start>section+section{margin-top:20pt}
main>section+.part,.start>section+.part{margin-top:34pt}
main>.part+section,.start>.part+section{margin-top:12pt}
.answer+.question{margin-top:34pt}
.speaker{font-size:${size.small}pt;font-weight:600;color:#${soft};margin-bottom:-4pt}
.question p:not(.speaker,.language){white-space:pre-wrap}
${{
    panel: `.question{background:#${panel};border-radius:${radius}pt;padding:11pt 14pt 13pt}.question .code,.question p code{background:#fff}`,
    plain: '',
    rules: `.question{border-top:.75pt solid #${soft};border-bottom:.75pt solid #${soft};padding:12pt 0 14pt}`,
    edge: `.question{border-left:3pt solid #${link};padding:1pt 0 2pt 13pt}`
  }[theme.question]}
${{
    spaced: '',
    justified: '.start>p,main>p,.answer>p:not(.speaker){text-align:justify}',
    indented: '.answer>p:not(.speaker)+p,main>p+p,.start>p+p{margin-top:0;text-indent:15pt}'
  }[theme.prose]}

strong{font-weight:700}em{font-style:italic}
a{color:#${link};text-decoration:underline;text-decoration-thickness:.6pt;text-underline-offset:2pt}
code{font-family:${mono};font-size:.86em}
p code,li code,td code,th code,h2 code,h3 code,h4 code{background:#${tint};padding:.08em .28em;border-radius:2pt}

ul,ol{padding-left:19pt;list-style:none}
li{position:relative}
.marker{position:absolute;right:calc(100% + 5pt);white-space:nowrap;color:#${soft};font-variant-numeric:tabular-nums}
.marker.box{color:#${ink}}
.marker+*{margin-top:0}
.tight>li+li{margin-top:3.5pt}.loose>li+li{margin-top:8.5pt}
.tight>li>*+ul,.tight>li>*+ol{margin-top:3.5pt}

.code{background:#${tint};border-radius:${radius}pt;padding:10pt 12pt}
.language{font-size:${size.small - 1}pt;font-weight:600;color:#${soft};line-height:1.3;margin-bottom:5pt}
.language+pre{margin-top:0}
${theme.code === 'frame' ? `.code{background:#fff;border:.75pt solid #${line};border-radius:0;padding:0}.code pre{padding:9pt 11pt}.language{background:#${tint};border-bottom:.75pt solid #${line};padding:4.5pt 11pt;margin:0}` : ''}
pre{white-space:pre-wrap;direction:ltr;text-align:left}
pre code{background:none;padding:0;border-radius:0;font-size:${size.code}pt;line-height:${leading.code};display:block}
.keyword{color:#${syntax.keyword};font-weight:700}.string{color:#${syntax.string}}.number{color:#${syntax.number}}
.comment{color:#${syntax.comment};font-style:italic}.title{color:#${syntax.title}}
${between}{margin-top:13pt}
${theme.dense ? 'main>*+*,.start>*+*{margin-top:5.5pt}*+.h1{margin-top:17pt}*+.h2{margin-top:14pt}*+.h3{margin-top:11pt}.equation{margin:7pt 0}*+.code,.code+*,*+table,table+*{margin-top:8pt}.code{padding:7pt 9pt}td,th{padding-block:3.5pt}' : ''}

blockquote{${note ? `background:#${note};border-radius:${radius}pt;padding:11pt 15pt 12pt` : `border-left:2.25pt solid #${soft};padding-left:13pt;color:#${soft}`}}
${note ? 'blockquote p code,blockquote li code{background:#fff}blockquote blockquote{padding:0 0 0 13pt}' : ''}

table{width:100%;table-layout:fixed;border-collapse:separate;border-spacing:0;font-size:${size.table}pt;line-height:${leading.table};font-variant-numeric:tabular-nums lining-nums}
th,td{padding:5.5pt var(--side);text-align:left;vertical-align:top;border:0 solid #${line};border-bottom-width:.6pt}
th{background:#${tint};font-weight:700;border-bottom:1.1pt solid #${soft};vertical-align:bottom}
${theme.table === 'grid' ? 'th,td{border-right-width:.6pt}th:first-child,td:first-child{border-left-width:.6pt}th{border-top-width:.6pt}'
    : theme.table === 'soft' ? `th,td{border-width:0}th{background:none;color:#${accent}}thead tr{background:#${band}}thead tr,tbody tr{border-radius:${Math.round(radius * 0.6)}pt}tbody tr:nth-child(even){background:#${tint}}th{padding-block:7pt}td{padding-block:6.5pt}td code{background:none!important;padding:0!important}`
    : `th{border-top:1.1pt solid #${soft}}tbody tr:last-child td{border-bottom:1.1pt solid #${soft}}${theme.head === 'plain' ? 'th{background:none}th:first-child,td:first-child{padding-left:0}th:last-child,td:last-child{padding-right:0}' : ''}`}
${theme.head === 'fill' ? `th{background:#${accent};color:#fff;border-color:#${accent}}` : ''}
td:empty::before{content:"\\200b"}
[dir=rtl]{text-align:right}
.right{text-align:right}.center{text-align:center}

.katex{font-size:${KATEX_SCALE}em}
.glue{white-space:nowrap}
.equation{text-align:center;margin:13pt 0}
.equation .katex-display,.equation .katex-display>.katex{margin:0;white-space:normal;text-align:center}
.equation .katex-display>.katex>.katex-html>.base{margin:1.5pt 0}
.equation .katex-display>.katex>.katex-html>.tag{position:relative;display:inline-block;margin-left:2em}
p .katex,li .katex,td .katex{white-space:normal}

figure{text-align:center}figure.left{text-align:left}figure.right{text-align:right}
img{max-width:100%;max-height:${Math.round((page.height - page.top - page.bottom) * 0.72)}pt;width:auto;height:auto;object-fit:contain;vertical-align:middle}
img.photo{max-height:190pt}
td img{max-height:140pt}
figcaption{margin-top:6pt;font-size:${size.small}pt;line-height:1.45;color:#${soft}}
.missing{border:.75pt dashed #${soft};border-radius:${radius}pt;padding:7pt 10pt;font-size:${size.small}pt;color:#${soft}}
span.missing{display:inline-block;padding:2pt 5pt}
hr{border:0;border-top:.6pt solid #${line};margin:22pt 0}
${band ? `hr{width:54pt;border-top:3pt solid #${band};margin-inline:auto}` : ''}
.running{position:absolute;left:0;top:-200pt;white-space:pre;font-size:${size.small - 0.75}pt;line-height:1.3;color:#${soft};font-variant-numeric:tabular-nums}
.running.attribution{font-size:${theme.attribution}pt}
`;
}
