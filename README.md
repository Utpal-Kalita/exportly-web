# Exportly web

Turns ChatGPT, Claude and Gemini conversations into a PDF, a Word document or Markdown. The documents are made in the browser.

Live: **https://exportly.pages.dev**

A Cloudflare Pages project: static files plus one small worker. No database, no storage, no accounts.

## How it works

```
share link ─ worker ─┐
pasted text ─────────┴─ conversation ─ document model ─┬─ HTML ─ browser typesets it ─ placed pages ─┬─ PDF
                                                       │                                             └─ preview
                                                       ├─ Word
                                                       └─ Markdown
```

- **A draft in between.** `draft.js` keeps an import as sections and blocks of Markdown. Document types (`purposes.js`) arrange it by rules, using only words from the conversation; the editor changes it; `settings.js` adjusts the page. The original is never changed.
- **One model.** `src/document/` parses messages into blocks and inline tokens. Every format renders from it.
- **One page list.** The browser lays the document out in a hidden frame that cannot run scripts. `pages.js` divides the result into pages. The PDF and the preview draw that same list, so the preview is the exported page.
- **One set of styles.** `themes.js` holds the six styles, used by the PDF, the Word file and the previews.
- **The server** only does what other sites do not allow a browser to do: `POST /api/import` reads a share link and `POST /api/image` fetches a picture whose host refuses direct access. It stores nothing, and allows each address a limited number of requests a minute; the count is per running copy of the worker, so it is no defence against a large attack. It also adds the security headers to every page. Pasted text and chosen files are never sent.

## Layout

```
public/index.html            the page and the tool
public/404.html, robots.txt, sitemap.xml   update the last one with a new page
public/_worker.js            generated from functions/
public/assets/app/           generated from src/
public/assets/doc/           document fonts and KaTeX (see the licences there)
public/assets/site/          the page's own style, font and pictures
src/app.js                   import, choices, preview, export
src/editor.js                the document editor
src/templates.js             example documents, also the pictures of the document types
src/plan.js                  free or Pro
src/images.js                limits and checks for pictures, shared with the worker
src/document/                Markdown, maths, code, drafts, document types, settings, model, themes
src/formats/index.js         the list of formats; a new one is an entry here and a renderer
src/formats/                 html, pdf-layout, pages, pdf, docx, markdown, ttf, zip
functions/_lib/import.js     fetches a share link
src/import/                  one reader per assistant, pasted text, files and ZIPs -> conversation
src/merge.js                 several conversations -> one
tools/                       build, development server, samples, fonts, pictures
test/fixtures/conversation.md  the test conversation (made up for testing)
samples/                     that conversation, exported in every style
```

## Develop

Node 22.

```
npm install
npm start            # http://127.0.0.1:8788
npm run build        # rebuild public/_worker.js and public/assets/app; commit them
npm test             # fails if the build is out of date; browser tests need Playwright
node tools/sample.mjs          # regenerate samples/ (Playwright)
node tools/build-pictures.mjs  # regenerate the page's pictures from real exports (Playwright)
```

After a change to a style or a renderer, regenerate the samples and the pictures, and look at them.

## "Made with Exportly"

Each page of a PDF has this line in its footer, linked to the site. Text and address are `ATTRIBUTION` in `themes.js`, and each style sets its size. It is placed with the page number, apart from the document's content.

Pro users get a checkbox to remove it. There are no accounts or payments yet, so every visitor is on the free plan: an account system switches Pro on by serving `<html data-plan="pro">`. As PDFs are made in the browser, someone who edits the page can remove the line too.

## Share links

- `chatgpt.com/share/<id>` reads `https://chatgpt.com/backend-api/share/<id>`.
- `chatgpt.com/s/t_<hash>` reads `https://chatgpt.com/backend-api/share/post/<id>`: a shared post, whose `attachments[].messages[]` are the turns.
- `gemini.google.com/share/<id>` and `g.co/gemini/share/<id>` read the `ujx1Bf` call of Gemini's own page; `share.gemini.google/<short>` redirects to such a link first.
- A private `/c/` or `/app/` link, a dead link, the wrong host or plain junk each get one plain sentence.

These are the requests a signed-out visitor's browser makes, sent without cookies. They are undocumented. If one changes, update `functions/_lib/import.js` and the reader in `src/import/`.

| | Share link | Pasted text | File |
|---|---|---|---|
| ChatGPT | yes | yes | data export (.zip, .json) |
| Claude | no | yes | data export (.zip, .json) |
| Gemini | yes | yes | .md or .txt |

The readers for the data exports follow published descriptions of the formats. They have not been tried on a real export yet.

## Limits

- 3 million characters; 80 pictures of up to 8 MB each, 60 MB together.
- Shared links do not give access to pictures uploaded to or made in ChatGPT. The document says where one is missing.
- WebP pictures are not part of the Word format; the Word file says where one was.
- In a PDF, scripts whose letters join or stack (Arabic, Hindi, Thai) are drawn as sharp pictures with selectable text beneath.
- Word paginates by itself, so page breaks can differ slightly from the PDF.
- Exporting needs a current browser (`CompressionStream`). Tested in Chromium only.

## Deploy

```
npx wrangler login
npx wrangler pages deploy public --project-name exportly --branch main
```

`--branch` must name the project's production branch in Cloudflare; any other name publishes a preview instead. The dashboard upload no longer works: it takes at most 1,000 files, and the document fonts make this more. No compatibility flags are needed.
