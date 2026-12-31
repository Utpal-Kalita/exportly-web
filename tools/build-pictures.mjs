/* Makes the pictures on the home page with the real export pipeline: the first page of the
 * sample in every style, a page of every template, the close-ups in the features section,
 * the pages shown on the landing pages, the icons, and the picture for shared links of every page.
 * Run it after changing a style, the sample or the renderer. Needs Playwright, and LibreOffice and pdftoppm for the Word page.
 *
 *   node tools/build-pictures.mjs */
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { TEMPLATES } from '../src/templates.js';
import { SOCIAL } from './build-site.mjs';
import { SAMPLE } from '../src/sample.js';
import { exportAll } from './sample.mjs';
import { serve } from './serve.mjs';

const site = fileURLToPath(new URL('../public/assets/site/', import.meta.url));
const save = (path, { files, problems }) => {
  if (problems.length) throw new Error(problems.join('\n'));
  return Object.entries(files).forEach(([name, { bytes }]) => writeFileSync(site + path(name), bytes));
};
for (const dir of ['styles', 'proof', 'templates', 'previews', 'social']) mkdirSync(site + dir, { recursive: true });

const WIDTHS = [['', 720], ['-320', 320]];
for (const [suffix, width] of WIDTHS) save((name) => `styles/${name.replace('.webp', `${suffix}.webp`)}`, await exportAll(SAMPLE, { formats: ['webp'], setups: { '': { width } } }));
for (const { id, theme, purpose, picture: page } of TEMPLATES) for (const [suffix, width] of WIDTHS) save(() => `templates/${id}${suffix}.webp`, await exportAll(SAMPLE, { themes: [theme], formats: ['webp'], setups: { '': { template: id, purpose, page, width } } }));

const PROOF = {
  maths: ['academic', String.raw`
$$\int_{-\infty}^{\infty} e^{-x^2}\,dx = \sqrt{\pi} \qquad\quad \begin{bmatrix} \cos\theta & -\sin\theta \\ \sin\theta & \cos\theta \end{bmatrix}\begin{bmatrix} x \\ y \end{bmatrix}$$

$$\sigma = \sqrt{\frac{1}{N}\sum_{i=1}^{N}\left(x_i-\mu\right)^2} \qquad\quad x = \frac{-b \pm \sqrt{b^2-4ac}}{2a}$$`],
  code: ['technical', `\`\`\`python
from collections import Counter

def top_words(path, n=10):
    """Return the n most common words in a file."""
    with open(path, encoding="utf-8") as file:
        words = file.read().lower().split()
    # skip very short words
    return Counter(w for w in words if len(w) > 3).most_common(n)

for word, times in top_words("notes.txt", 5):
    print(f"{word:<12}{times:>4}")
\`\`\``],
  table: ['professional', `| City | Distance | Train | Flight |
|:--|--:|--:|--:|
| Paris to Lyon | 392 km | 2 h 00 | 1 h 10 |
| Paris to Marseille | 661 km | 3 h 20 | 1 h 20 |

1. Compare door to door:
   - add the way to the airport
   - add time for security
2. Then compare the price.`]
};
for (const [name, [theme, text]] of Object.entries(PROOF)) {
  save(() => `proof/${name}.webp`, await exportAll({ title: 'x', source: 'x', messages: [{ role: 'assistant', text }], notices: [] }, { themes: [theme], formats: ['crop'] }));
}


/* Pages for the landing pages. */
const ASKED = 'Why is the sky blue?';
const TWO = { title: 'Why the sky is blue: two answers', source: '', notices: [], messages: [
  { role: 'part', text: 'Asked Gemini' },
  { role: 'user', text: ASKED, assistant: 'Gemini' },
  { role: 'assistant', assistant: 'Gemini', text: 'Sunlight looks white, but it holds every colour. Air molecules scatter short wavelengths far more than long ones, so blue light reaches your eyes from all parts of the sky. This is called **Rayleigh scattering**.\n\nHow strongly light is scattered depends on its wavelength $\\lambda$:\n\n$$I \\propto \\frac{1}{\\lambda^4}$$' },
  { role: 'part', text: 'Asked Claude' },
  { role: 'user', text: ASKED, assistant: 'Claude' },
  { role: 'assistant', assistant: 'Claude', text: 'Blue light is scattered by the air much more than red light.\n\n| Colour | Wavelength | Scattering, red = 1 |\n|:--|--:|--:|\n| Red | 700 nm | 1.0 |\n| Green | 550 nm | 2.6 |\n| Blue | 450 nm | 5.9 |\n\nViolet is scattered even more. The sun sends out less of it, though, and our eyes are less sensitive to it.' }
] };
const PREVIEWS = [
  ['chatgpt-conversation-pdf-page-1', SAMPLE, 'professional', {}],
  ['chatgpt-conversation-pdf-page-2', SAMPLE, 'professional', { page: 1 }],
  ['gemini-and-claude-answers-in-one-pdf', TWO, 'minimal', {}],
  ...[['cover', 0], ['contents', 1], ['chapter', 3]].map(([name, page]) => [`ebook-${name}-page`, SAMPLE, 'ebook', { template: 'ebook-writing', purpose: 'ebook', page }])
];
for (const [name, conversation, theme, setup] of PREVIEWS) for (const [suffix, width] of WIDTHS) {
  save(() => `previews/${name}${suffix}.webp`, await exportAll(conversation, { themes: [theme], formats: ['webp'], setups: { '': { ...setup, width } } }));
}

const PORT = 8791;
const server = await serve(PORT);
const browser = await createRequire(import.meta.url)('playwright').chromium.launch();
const FONT = [400, 600].map((weight) => `@font-face{font-family:"Instrument Sans";font-weight:${weight};src:url(/assets/site/instrument-sans-latin-${weight}-normal.woff2)}`).join('');
const draw = async (name, width, height, style, body, options = {}) => {
  const page = await browser.newPage({ viewport: { width, height } });
  await page.route('**/draw.html', (route) => route.fulfill({ contentType: 'text/html', body: `<!doctype html><style>${FONT}*{box-sizing:border-box}body{margin:0;width:${width}px;height:${height}px;position:relative;overflow:hidden;background:#131517;color:#f3f4f5;font-family:"Instrument Sans"}${style}</style>${body}` }));
  await page.goto(`http://127.0.0.1:${PORT}/draw.html`, { waitUntil: 'networkidle' });
  await page.evaluate(() => document.fonts.ready);
  const bytes = await page.screenshot(options);
  if (name) writeFileSync(site + name, bytes);
  await page.close();
  return bytes;
};

/* The Word file as a word processor shows it. */
const folder = mkdtempSync(join(tmpdir(), 'exportly-'));
const { files } = await exportAll(SAMPLE, { themes: ['professional'], formats: ['docx'] });
writeFileSync(join(folder, 'word.docx'), files['professional.docx'].bytes);
execFileSync('soffice', [`-env:UserInstallation=file://${folder}/profile`, '--headless', '--convert-to', 'pdf', '--outdir', folder, join(folder, 'word.docx')], { stdio: 'ignore' });
execFileSync('pdftoppm', ['-png', '-f', '1', '-l', '1', '-singlefile', '-scale-to-x', '1440', '-scale-to-y', '-1', join(folder, 'word.pdf'), join(folder, 'word')]);
const word = readFileSync(join(folder, 'word.png'));
rmSync(folder, { recursive: true });
const painter = await browser.newPage();
const toWebp = async (name, png, width, suffix = '') => {
  const url = await painter.evaluate(async ([source, wide]) => {
    const image = Object.assign(new Image(), { src: `data:image/png;base64,${source}` });
    await image.decode();
    const canvas = Object.assign(document.createElement('canvas'), { width: wide, height: Math.round((wide * image.height) / image.width) });
    const context = canvas.getContext('2d');
    context.imageSmoothingQuality = 'high';
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/webp', 0.86);
  }, [png.toString('base64'), width]);
  writeFileSync(`${site}previews/${name}${suffix}.webp`, Buffer.from(url.split(',')[1], 'base64'));
};
for (const [suffix, width] of WIDTHS) await toWebp('chatgpt-answer-in-word-document', word, width, suffix);

/* Exportly itself, after an import. */
const tool = await browser.newPage({ viewport: { width: 1240, height: 800 }, deviceScaleFactor: 2, reducedMotion: 'reduce' });
await tool.goto(`http://127.0.0.1:${PORT}/chatgpt-to-pdf`);
await tool.click('#sample');
await tool.waitForSelector('#work-viewer canvas');
await tool.waitForTimeout(1500); // the small pictures of the styles are drawn last
const shot = await tool.screenshot({ clip: { x: 0, y: 76, width: 1240, height: 724 } });
await toWebp('chatgpt-chat-in-exportly-before-pdf-export', shot, 1440);
await toWebp('chatgpt-chat-in-exportly-before-pdf-export', shot, 320, '-320');
await tool.close();

/* The previews of shared links. */
for (const { name, heading, text = '', pictures } of SOCIAL) {
  const size = pictures.length ? (heading.length > 42 ? 66 : 84) : 124;
  await draw(`social/${name}.jpg`, 1200, 630, `
  .brand{position:absolute;left:64px;top:58px;display:flex;align-items:center;gap:14px;font-weight:600;font-size:34px;letter-spacing:-.015em}.brand img{width:50px}
  h1{position:absolute;left:64px;bottom:${text ? 128 : 58}px;margin:0;width:${pictures.length ? 610 : 1000}px;font-weight:600;font-size:${size}px;line-height:1.02;letter-spacing:-.04em;text-wrap:balance}
  p{position:absolute;left:68px;bottom:58px;margin:0;font-size:40px;color:#c3c8cd}
  .page{position:absolute;width:380px;background:#fff;border-radius:3px;outline:6px solid #131517}`, `
  <div class="brand"><img src="/assets/site/mark.svg" alt="">Exportly</div>
  <h1>${heading}</h1>${text ? `<p>${text}</p>` : ''}
  ${pictures.map((path, i) => { const back = pictures.length - 1 - i; return `<img class="page" src="/assets/site/${path}.webp" alt="" style="right:${(pictures.length === 1 ? 80 : 110) - back * 130}px;top:${(pictures.length === 1 ? 90 : 168) - back * 62}px">`; }).join('\n  ')}`, { type: 'jpeg', quality: 84 });
}

/* The icons. */
const icon = (name, size) => draw(name, size, size, `img{position:absolute;inset:${size / 6}px;width:${(size * 2) / 3}px}`, '<img src="/assets/site/mark.svg" alt="">');
for (const size of [180, 192, 512]) await icon(`icon-${size}.png`, size);
const small = await draw(null, 48, 48, 'body{background:none!important}img{width:48px;height:48px;display:block}', '<img src="/assets/site/mark.svg" alt="">', { omitBackground: true });
const ico = Buffer.alloc(22); // an .ico file is a list of pictures; this one has a single PNG
[[2, 1], [4, 1], [10, 1], [12, 32]].forEach(([at, value]) => ico.writeUInt16LE(value, at));
ico[6] = ico[7] = 48;
ico.writeUInt32LE(small.length, 14);
ico.writeUInt32LE(22, 18);
writeFileSync(fileURLToPath(new URL('../public/favicon.ico', import.meta.url)), Buffer.concat([ico, small]));
await browser.close();
server.close();
