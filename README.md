# Exportly web

Paste a ChatGPT share link, download the conversation as Markdown, PDF or Word.

Live: **https://exportly.pages.dev**

A Cloudflare Pages project: a static page plus one advanced-mode worker. No dependencies, no database, no storage. The conversation is fetched, converted in memory and returned to the browser.

## Layout

```
public/index.html        the page: paste a link or text, pick a format, download
public/_worker.js        generated: the worker that serves /api/preview, /api/export and the assets
public/exportly-1.0.0.zip  the Chrome extension build
functions/api/preview.js  POST /api/preview -> parsed conversation + Markdown
functions/api/export.js   POST /api/export  -> the file (md | pdf | docx)
functions/_lib/convert.js   share fetch, Markdown blocks, PDF writer, DOCX writer
functions/_lib/inline.js    inline Markdown and maths -> tokens for the PDF and DOCX writers
functions/_lib/omml.js      LaTeX -> Office Math, so Word shows real equations
functions/_lib/mathpdf.js   maths layout for the PDF: stacked fractions, scripts, radicals
functions/_lib/pdfpen.js    PDF text: font choice per character, measuring, embedding
functions/_lib/ttf.js       TrueType subsetter
functions/_lib/fontdata.js  generated: DejaVu Sans (Bitstream Vera licence) and Noto Emoji (OFL 1.1) subsets
tools/worker-entry.js       the worker's router
tools/build-worker.mjs      bundles the modules into public/_worker.js
tools/build-font.mjs        rebuilds the font subsets
test/                       tests, run against the built worker
```

## Develop

Edit `functions/` or `tools/worker-entry.js`, never `public/_worker.js`. Needs only Node 22; there is nothing to install.

```
npm run build   # regenerate public/_worker.js; commit it with the source
npm test        # fails if the bundle is out of date, then runs the tests
```

## Share links

- `chatgpt.com/share/<id>` reads `https://chatgpt.com/backend-api/share/<id>`.
- `chatgpt.com/s/t_<hash>` reads `https://chatgpt.com/backend-api/share/post/<id>`: a shared post, whose `attachments[].messages[]` are the turns. Its widget markup (`<box>`, `<row>`, `<badge>`, `<AsyncImage/>`) is stripped and its text kept.
- A private `/c/` link, a dead link, the wrong host or plain junk each get one plain sentence, never a raw error.

Both endpoints are undocumented. If OpenAI changes them, `functions/_lib/convert.js` is the only place to update.

## Deploy

Cloudflare dashboard -> Workers & Pages -> `exportly` -> Create deployment -> upload the built output. Or `npx wrangler pages deploy public --project-name exportly`. The advanced-mode `_worker.js` must be inside the uploaded folder; a `functions/` directory alone is not enough with the dashboard upload, which treats it as static files. No compatibility flags are needed.

## Maths

Markdown keeps the original LaTeX. Word gets Office Math (stacked fractions, `m:sSup`/`m:sSub`, `m:nary` integrals). The PDF gets a small layout engine using TeX constants, so text stays selectable.

## PDF fonts

Each PDF embeds only the glyphs it uses. Latin, Greek, Cyrillic, symbols and monochrome emoji are embedded. Chinese, Japanese and Korean are drawn with the PDF reader's own fonts. Scripts that need shaping (Arabic, Hebrew, Devanagari, Thai and others) come out as `?` in the PDF; Word and Markdown keep them.
