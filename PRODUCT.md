# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users
Students, mainly. They have a useful answer or conversation from ChatGPT, Claude or Gemini and want to keep it as study notes, a paper, a revision sheet or a document to hand in or share.

Other people use it too, for reports, proposals, guides and single file tasks. They come second when a choice has to be made.

## Product Purpose
Exportly turns AI conversations and Markdown into finished PDF, Word and Markdown documents. It also offers small tools for PDF files, text and JSON. It succeeds when someone leaves with a document they would hand in or share without repairing it first.

## Positioning
Better-looking documents. The export is a designed document with real pages, typeset equations, proper tables and highlighted code, in six styles. It is not a printout of a chat window.

## Operating Context
- A conversation arrives as a public ChatGPT or Gemini share link, as pasted text, or as a file. Claude conversations are pasted.
- People then choose a document type and a style, edit on the pages if they want to, and download.
- It is used on phones and on computers.

## Capabilities and Constraints
- **Free, with no sign-up.** Every tool works without an account or payment. (Confirmed)
- **Files stay in the browser.** Pasted text and chosen files are never uploaded. Only share links, and pictures whose host refuses direct access, pass through the server, which stores nothing. (Confirmed)
- The last edited document is kept in the person's own browser for 7 days, so that work survives a reload. It is never sent anywhere, and they can delete it.
- Editing happens on the finished pages. Content stays in reading order, with no free placement, so that PDF, Word and Markdown can all follow.
- The preview is the exported page: both are drawn from the same list.
- Exported documents are always light.
- Plain JavaScript and esbuild, without a framework. Pages are generated from `site/` into `public/` and hosted on Cloudflare Pages.
- Exportly uses no AI itself.

Open: earlier briefs also asked that content is never changed silently, and that only working tools are shown, without invented claims or ads in the editor. Neither was reconfirmed when this file was written. Ask before dropping either.

## Brand Commitments
- Name: Exportly. Address: exportly.pages.dev.
- Voice: plain, short sentences in sentence case.
- Independent of OpenAI, Anthropic and Google; the footer says so.

## Evidence on Hand
- Real exported pages in all six styles: `public/assets/site/styles/`.
- Example documents written for the site: the templates on the home page.
- There are no testimonials, user numbers, ratings or press. Do not invent any.

## Product Principles
1. The finished document is the product. Judge a change by what comes out.
2. When audiences compete, decide for the student.
3. Nothing should stand between arriving and getting a document: no account, no payment.
4. Keep work on the person's device, and say plainly when something leaves it.
