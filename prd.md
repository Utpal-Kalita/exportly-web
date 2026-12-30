# Exportly web — product note

## Problem
ChatGPT answers are useful, but getting one out of the chat is clumsy: copy-paste loses tables and
code fences, screenshots are not editable, and printing to PDF keeps the chat UI.

## What it does
Paste a ChatGPT share link or the text itself. See the conversation as a finished document, choose one of
six styles, and export a PDF, a Word file or Markdown. Headings, lists, tables, highlighted code, links,
pictures and typeset equations are kept; anything that cannot be included is named where it was.

## Who it is for
People who move ChatGPT output into notes, docs, reports or coursework: students, writers, analysts.

## Shape
- The landing page is the tool: import, choose, export, all in one place.
- A "Pasted text" tab for conversations that are private, deleted or revoked.
- The preview shows the real pages, not a mock-up.
- No accounts, no sign-up, no storage.

## Why a server
Documents are made in the browser. A share link still needs a server: the JSON behind it sends no CORS
headers, so a page on another site cannot read it. The worker fetches it and passes it on. It does the
same for pictures whose host refuses direct access.

## Formats
- PDF: selectable text, embedded fonts, vector equations, links, bookmarks, page numbers.
- Word: real headings, lists and tables, editable code, native equations.
- Markdown: ChatGPT's own text, equations as LaTeX.

## Free and Pro
Free PDFs have a small "Made with Exportly" line in the footer. Pro users can remove it. The option is
built, but nobody can be on Pro until there are accounts and payments.

## Not done
- No payments, no accounts, no rate limiting, no analytics.
- No domain purchased.
