# Exportly web — product note

## Problem
ChatGPT answers are useful, but getting one out of the chat is clumsy: copy-paste loses tables and
code fences, screenshots are not editable, and printing to PDF keeps the chat UI.

## What it does
Paste a ChatGPT share link. Pick Markdown, PDF or Word. Get a clean file with the whole conversation:
headings, lists, tables, code blocks with their language, and LaTeX kept as LaTeX.

## Who it is for
People who move ChatGPT output into notes, docs, reports or coursework: students, writers, analysts.

## Shape
- One page, one input, three download buttons.
- A "paste text" tab for conversations that are private, deleted or revoked.
- Preview of the Markdown before downloading.
- No accounts, no sign-up, no storage.

## Why a server
The share page HTML contains no conversation; the JSON behind it does, and it sends no CORS headers.
So the fetch has to happen server-side. That is the whole reason this is a Worker and not a static page.

## Formats
- Markdown: ChatGPT's own text, cleaned (escaped underscores and asterisks restored, hidden system
  messages dropped, consecutive turns of the same role merged).
- PDF: built with a small PDF writer (embedded DejaVu Sans, wrapping, headings, code blocks, tables,
  page numbers). Text is selectable, not an image.
- DOCX: real OOXML with heading styles, code in Consolas, and tables as Word tables.

## Not done
- No payments, no accounts, no rate limiting, no analytics.
- No branding beyond the wordmark; no domain purchased.
