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
- **Editing on the page.** Each part of a page knows the block it came from. `page-editor.js` selects, moves and sizes parts, `page-typing.js` lets one part be typed in with the document's own styles, `write.js` turns it back into Markdown and `edit.js` changes the draft. Content stays in the flow of the document, so the PDF, Word and Markdown files all follow.
- **The last edited document stays on the device.** `keep.js` holds one document in IndexedDB for 7 days, so a reload or Start over loses nothing. An import that nobody edited is not kept.
- **One model.** `src/document/` parses messages into blocks and inline tokens. Every format renders from it.
- **One page list.** The browser lays the document out in a hidden frame that cannot run scripts. `pages.js` divides the result into pages. The PDF and the preview draw that same list, so the preview is the exported page.
- **One set of styles.** `themes.js` holds the six styles, used by the PDF, the Word file and the previews.
- **The server** only does what other sites do not allow a browser to do: `POST /api/import` reads a share link and `POST /api/image` fetches a picture whose host refuses direct access. It stores nothing, and allows each address a limited number of requests a minute; the count is per running copy of the worker, so it is no defence against a large attack. It also adds the security headers to every page. Pasted text and chosen files are never sent.

## Layout

```
site/                        the text of every page: home, one page per use (landing.mjs), guides (guides.mjs)
site/config.mjs              address of the site, redirects, search engine codes, analytics
public/*.html, sitemap.xml, robots.txt, site.webmanifest   generated from site/; do not edit
public/_worker.js            generated from functions/
public/assets/app/           generated from src/
public/assets/doc/           document fonts and KaTeX (see the licences there)
public/assets/site/          the page's own style, font and pictures
site/tools.mjs               the list of all tools: directory, search, start page, footer, sitemap
src/tool.js, src/tools/      the small tools: a shared frame, a background worker, one page file per tool
src/directory.js             search, categories, saved and recently used tools
src/store.js                 choices kept in the browser; never a document
src/app.js                   the document exporter: import, choices, preview, export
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
npm run build        # rebuild the pages, public/_worker.js and public/assets/app; commit them
npm test             # fails if the build is out of date; browser tests need Playwright
node tools/sample.mjs          # regenerate samples/ (Playwright)
node tools/build-pictures.mjs  # regenerate the page's pictures from real exports (Playwright, LibreOffice, pdftoppm)
```

After a change to a style or a renderer, regenerate the samples and the pictures, and look at them.

## Add a tool

`site/tools.mjs` lists every tool. A tool is listed only when it works.

1. Put its logic in `src/tools/<name>.js`, free of the DOM so that `test/tools.test.mjs` can test it. Heavy work becomes a job in `src/tools/worker.js`, which runs beside the page.
2. Write `src/tools/<name>-page.js` with the parts from `src/tools/frame.js` (text and files coming in, status, copy, download) and add it to `PAGES` in `src/tool.js`. Its code loads only on its page.
   A tool that takes files uses `src/tools/files.js` (list, order, progress, result) and a job in `src/tools/pdf-worker.js` instead. `pdf-lib` reads and writes PDF files there; the build leaves out the parts we do not use, so do not import its `PDFDocument` in `src/`. How pages, links, bookmarks and forms move is in `src/tools/pdf.js`.
3. Add the entry to `site/tools.mjs`: text, interface, steps, questions, related tools. The build makes the page, its Markdown version and all links to it.
4. Run `node tools/build.mjs`, then `node tools/build-pictures.mjs` for the preview picture.

A tool that only sets up the document exporter for one use is a page in `site/landing.mjs` and a line in `LISTED`.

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

## Contact form

`/contact` posts to `/api/feedback`, which emails the message to `CONTACT` in `site/config.mjs` through [Resend](https://resend.com). Nothing is stored. To switch it on:

1. Make a free Resend account **with the address in `CONTACT`**. Without a domain of your own, Resend only delivers to the address of the account.
2. Create an API key with sending access only.
3. `npx wrangler pages secret put RESEND_API_KEY --project-name exportly`, paste the key, and deploy again.

Until then, or when Resend fails, the form offers an email with the text filled in.

## Search engines

A page for a use belongs in `site/landing.mjs`, a guide in `site/guides.mjs`. Both have the converter on the page, started with `preset`. The build adds titles, canonical addresses, previews for shared links, structured data, the sitemap and links between pages; the tests check them. After adding one, run `node tools/build-pictures.mjs` for its preview picture. When the text of a guide changes, change its `updated` date too.

Only write a page that answers something the others do not. A synonym gets a redirect in `site/config.mjs` (`/chatgpt-to-docx`), not a page of its own: Google treats near-identical pages for similar searches as spam.

Structured data says only what the page shows. There are no ratings, because there are none to show, and no `FAQPage`, because Google no longer uses it.

### Assistants and agents

All generated from `site/agents.mjs` and the pages themselves:

- `/llms.txt`: what Exportly does, with links to every page as Markdown. Each page also exists as `.md`, or for a request with `Accept: text/markdown`.
- `/skill.md`: when and how an agent should use Exportly. `/.well-known/ai-catalog.json` points to it (Agentic Resource Discovery, a draft).
- `/#link=<share link>` on the home page and every use page opens it with the link filled in. The visitor starts the import.
- `src/agent.js`: the tools `import_conversation` and `export_document` for agents in the browser (WebMCP). This is a draft too: Chromium 159 has `document.modelContext` behind a flag, and the specification has moved on to `window.toolManager`. Follow it when browsers do.

`robots.txt` allows every crawler, those of AI companies included. Conversations are never on the site, so none can be read.

### After the first deployment


1. **Google Search Console**: add the site as a *URL prefix* property, choose *HTML tag*, put the code in `VERIFY.google`, build, deploy, verify. A `pages.dev` address has no DNS of its own, so the *Domain* property needs a custom domain.
2. Submit `sitemap.xml` under Sitemaps. Check `/`, `/chatgpt-to-pdf` and one guide with URL Inspection and request indexing.
3. **Bing Webmaster Tools**: import the site from Search Console, or use `VERIFY.bing`.
4. Optional: put a Cloudflare Web Analytics token in `ANALYTICS`. It counts page views and loading times without cookies. The build then also changes the security policy and the privacy policy. Do not switch it on in the Cloudflare dashboard as well: the script would be blocked, and the privacy policy would be wrong.

Watch each month: indexed pages and the reasons for the others; impressions, clicks, click rate and position by page and by search; Core Web Vitals; pages that get impressions but few clicks (title and description), and searches no page answers yet.

With a custom domain, change `ORIGIN`, build, and redirect the `pages.dev` address to it.

## Deploy

```
npx wrangler login
npx wrangler pages deploy public --project-name exportly --branch main
```

`--branch` must name the project's production branch in Cloudflare; any other name publishes a preview instead. The dashboard upload no longer works: it takes at most 1,000 files, and the document fonts make this more. No compatibility flags are needed.
