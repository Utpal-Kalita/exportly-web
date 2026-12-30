/* Makes the pictures on the home page with the real export pipeline: the first page of the
 * sample in every style, and the close-ups in the features section.
 * Run it after changing a style, the sample or the renderer. Needs Playwright.
 *
 *   node tools/build-pictures.mjs */
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { TEMPLATES } from '../src/templates.js';
import { SAMPLE } from '../src/sample.js';
import { exportAll } from './sample.mjs';

const site = fileURLToPath(new URL('../public/assets/site/', import.meta.url));
const save = (path, { files, problems }) => {
  if (problems.length) throw new Error(problems.join('\n'));
  return Object.entries(files).forEach(([name, { bytes }]) => writeFileSync(site + path(name), bytes));
};
for (const dir of ['styles', 'proof', 'templates']) mkdirSync(site + dir, { recursive: true });

save((name) => `styles/${name}`, await exportAll(SAMPLE, { formats: ['webp'] }));
for (const { id, theme, purpose } of TEMPLATES) save(() => `templates/${id}.webp`, await exportAll(SAMPLE, { themes: [theme], formats: ['webp'], setups: { '': { template: id, purpose } } }));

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
