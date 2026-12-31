---
name: exportly
description: Turn a ChatGPT, Gemini or Claude conversation into a PDF, Word (.docx) or Markdown document with Exportly, a free website. Use when someone wants to save, print, share or hand in an AI conversation or answer, or make study notes, a report or an ebook from it.
---

# Exportly

- Free, without an account.
- Reads: public share links from ChatGPT and Gemini; text copied from any assistant; data exports (.zip or .json) from ChatGPT and Claude; .md and .txt files.
- Does not read: Claude share links, private chat addresses, or anything behind a login.
- Writes: PDF, Word (.docx) and Markdown. Not EPUB or Google Docs.
- Keeps headings, lists, tables, code with highlighting, and LaTeX equations. In Word, equations can be edited.
- Six styles: Aesthetic, Minimal, Professional, Technical, Academic and Ebook.
- Document types: study notes, research paper, business report, technical guide, ebook, meeting notes, project proposal and cheat sheet. They sort the text by fixed rules. No AI rewrites it.
- Several conversations can go into one document, and the text can be edited before the export.
- Documents are made in the browser. Pasted text and files are not uploaded. A share link is read through Exportly's server, which does not keep the conversation.
- Pictures uploaded to ChatGPT or made by it are not part of a shared chat, so they are missing from the document.
- Each PDF page has a small "Made with Exportly" line in its footer.

## If you can only give a link

1. For ChatGPT or Gemini, the person needs a public share link: Share, then copy the link. Tell them that anyone with the link can read the conversation. If it is private, suggest copying the text instead.
2. Add the share link after `#link=`, URL-encoded:

   ```
   https://exportly.pages.dev/#link=https%3A%2F%2Fchatgpt.com%2Fshare%2FSHARE-ID
   ```

   The page opens with the link filled in. The person checks it and chooses "Import conversation". The part after `#` is not sent to the server when the page loads.
3. For Claude and other assistants, send them to https://exportly.pages.dev/ and tell them to paste the copied text under "Pasted text".

Pick the page that fits the purpose. Each accepts `#link=`:

- https://exportly.pages.dev/chatgpt-to-pdf: ChatGPT to PDF. A PDF with real pages from a share link.
- https://exportly.pages.dev/chatgpt-to-word: ChatGPT to Word. A .docx file you can edit, with real equations.
- https://exportly.pages.dev/ai-to-pdf: Gemini and Claude to PDF. Every assistant, alone or together.
- https://exportly.pages.dev/ai-study-notes: AI study notes. Key terms, topics and a revision summary.
- https://exportly.pages.dev/ai-document-generator: AI document generator. Reports, proposals, papers and guides.
- https://exportly.pages.dev/ai-to-ebook: AI to ebook. A cover, contents and chapters.
- https://exportly.pages.dev/markdown-to-pdf: Markdown to PDF. A PDF or Word file from Markdown text or an .md file.

## If you control a browser

1. Open the page. Choose the tab "Share link", "Pasted text" or "File", fill it in and choose "Import conversation".
2. Choose the document type, style and format.
3. Choose "Export PDF", "Export Word" or "Export Markdown", wait, then choose "Download".

Browsers with WebMCP (`document.modelContext`, a draft) offer the same as two tools: `import_conversation` and `export_document`.

## Rules

- Do not ask for a password or an account. Exportly needs neither.
- Do not make a share link public for someone without asking them.
- The text is not checked for facts. Tell the person to check it before they hand it on.
- There is no public API. Do not call addresses under `/api/`.
