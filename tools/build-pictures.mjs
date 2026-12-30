/* Makes the pictures on the home page with the real export pipeline: the first page of the
 * sample in every style, a page of every template, the close-ups in the features section,
 * and from those the picture shown where a link to Exportly is shared.
 * Run it after changing a style, the sample or the renderer. Needs Playwright.
 *
 *   node tools/build-pictures.mjs */
import { mkdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { TEMPLATES } from '../src/templates.js';
import { SAMPLE } from '../src/sample.js';
import { exportAll } from './sample.mjs';
import { serve } from './serve.mjs';

const site = fileURLToPath(new URL('../public/assets/site/', import.meta.url));
const save = (path, { files, problems }) => {
  if (problems.length) throw new Error(problems.join('\n'));
  return Object.entries(files).forEach(([name, { bytes }]) => writeFileSync(site + path(name), bytes));
};
for (const dir of ['styles', 'proof', 'templates']) mkdirSync(site + dir, { recursive: true });

save((name) => `styles/${name}`, await exportAll(SAMPLE, { formats: ['webp'] }));
for (const { id, theme, purpose, picture: page } of TEMPLATES) save(() => `templates/${id}.webp`, await exportAll(SAMPLE, { themes: [theme], formats: ['webp'], setups: { '': { template: id, purpose, page } } }));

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

/* The preview of a shared link, and the icon for a phone's home screen. Neither may be SVG or WebP everywhere. */
const PORT = 8791;
const server = await serve(PORT);
const browser = await createRequire(import.meta.url)('playwright').chromium.launch();
const draw = async (name, width, height, style, body) => {
  const page = await browser.newPage({ viewport: { width, height } });
  await page.route('**/draw.html', (route) => route.fulfill({ contentType: 'text/html', body: `<!doctype html><link rel="stylesheet" href="/assets/site/font.css"><style>*{box-sizing:border-box}body{margin:0;width:${width}px;height:${height}px;position:relative;overflow:hidden;background:#131517;color:#f3f4f5;font-family:"Instrument Sans"}${style}</style>${body}` }));
  await page.goto(`http://127.0.0.1:${PORT}/draw.html`, { waitUntil: 'networkidle' });
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: site + name });
};
await draw('social.png', 1200, 630, `
  .brand{position:absolute;left:64px;top:58px;display:flex;align-items:center;gap:14px;font-weight:600;font-size:34px;letter-spacing:-.015em}.brand img{width:50px}
  h1{position:absolute;left:64px;bottom:58px;margin:0;width:620px;font-weight:600;font-size:86px;line-height:1;letter-spacing:-.042em}
  .page{position:absolute;width:380px;background:#fff;border-radius:3px;outline:6px solid #131517}`, `
  <div class="brand"><img src="/assets/site/mark.svg" alt="">Exportly</div>
  <h1>Your AI chats, beautifully documented.</h1>
  <img class="page" src="/assets/site/styles/technical.webp" alt="" style="right:-150px;top:44px">
  <img class="page" src="/assets/site/styles/professional.webp" alt="" style="right:-20px;top:106px">
  <img class="page" src="/assets/site/styles/aesthetic.webp" alt="" style="right:110px;top:168px">`);
await draw('icon.png', 180, 180, 'img{position:absolute;inset:30px;width:120px}', '<img src="/assets/site/mark.svg" alt="">');
await browser.close();
server.close();
