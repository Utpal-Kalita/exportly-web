# Exportly web

Paste a ChatGPT share link, download the conversation as Markdown, PDF or Word.

One Cloudflare Worker serves the page and the API. No dependencies, no database, no storage.

- POST /api/preview  {"url": "https://chatgpt.com/share/<id>"} -> parsed conversation + Markdown
- POST /api/export   {"url": ..., "format": "md" | "pdf" | "docx"} -> the file
- POST /api/export   {"text": "..."} -> same, for private or revoked links
- GET  /             -> the page

The conversation comes from https://chatgpt.com/backend-api/share/<id>, the JSON behind ChatGPT public share pages. No login needed. That endpoint is undocumented; if OpenAI changes it, fetchShare() in worker.js is the only place to update.

Deploy: Cloudflare dashboard -> Workers & Pages -> Create -> Worker, paste worker.js.

Not affiliated with OpenAI.
