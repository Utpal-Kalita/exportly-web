/* Bundles the exporter (src/app.js), the small tools (src/tool.js), the lists of tools (src/directory.js) and the server (functions/worker.js), and writes the pages (site/), into public/.
 *
 *   node tools/build.mjs           write the bundles
 *   node tools/build.mjs --check   fail if the committed bundles are out of date */
import { existsSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { pages, publicFile } from './build-site.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
const common = { absWorkingDir: root, bundle: true, format: 'esm', target: 'es2022', charset: 'utf8', write: false, legalComments: 'none', logLevel: 'warning' };
/* Of pdf-lib only its reader and writer are used. It does not say that its files can be left out one by one, and it
 * carries fonts and a PNG reader that nothing here calls: 430 KB instead of about 100. */
const onlyCore = {
  name: 'only the core of pdf-lib',
  setup({ onResolve, onLoad, resolve }) {
    onResolve({ filter: /^@pdf-lib\/(standard-fonts|upng)$/ }, ({ path }) => ({ path, namespace: 'unused', sideEffects: false }));
    onLoad({ filter: /.*/, namespace: 'unused' }, () => ({ contents: 'export const Font = {}, FontNames = {}, Encodings = {}; export default {};' }));
    onResolve({ filter: /.*/ }, async ({ path, pluginData, ...from }) => {
      if (pluginData === 'done' || !/node_modules.pdf-lib/.test(from.resolveDir) && path !== 'pdf-lib') return undefined;
      return { ...await resolve(path, { importer: from.importer, kind: from.kind, resolveDir: from.resolveDir, pluginData: 'done' }), sideEffects: false };
    });
  }
};
const outputs = [
  ...(await build({ ...common, entryPoints: ['functions/worker.js'], outfile: 'public/_worker.js' })).outputFiles,
  ...(await build({ ...common, entryPoints: ['src/app.js', 'src/tool.js', 'src/directory.js', { in: 'src/tools/worker.js', out: 'worker' }, { in: 'src/tools/pdf-worker.js', out: 'pdf-worker' }].map((entry) => (entry.in ? entry : { in: entry, out: entry.slice(4, -3) })), outdir: 'public/assets/app', plugins: [onlyCore], splitting: true, minify: true, chunkNames: '[name]-[hash]' })).outputFiles,
  ...Object.entries(pages()).map(([name, text]) => ({ path: publicFile(name), text, contents: Buffer.from(text) }))
];
const app = join(root, 'public/assets/app');
const present = existsSync(app) ? readdirSync(app).map((name) => join(app, name)) : [];
const stale = present.filter((path) => !outputs.some((file) => file.path === path));

if (process.argv.includes('--check')) {
  if (stale.length || outputs.some((file) => !existsSync(file.path) || readFileSync(file.path, 'utf8') !== file.text)) {
    console.error('The bundles in public/ are out of date: run npm run build');
    process.exit(1);
  }
} else {
  stale.forEach((path) => rmSync(path));
  for (const file of outputs) {
    await mkdir(dirname(file.path), { recursive: true });
    await writeFile(file.path, file.contents);
    console.log(file.path.slice(root.length), file.contents.length);
  }
}
