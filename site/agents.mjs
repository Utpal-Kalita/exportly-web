/* What AI assistants and agents read: llms.txt, the Markdown version of every page, a skill and the catalogue that points to it. */
import { CONTACT, ORIGIN } from './config.mjs';

/* HTML as the files in site/ use it -> Markdown. */
export function toMarkdown(html) {
  const kept = [];
  const keep = (text) => `\u0000${kept.push(text) - 1}\u0000`;
  const plain = (text) => text.replace(/<[^>]+>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&');
  const inline = (text) => plain(text
    .replace(/<code>([\s\S]*?)<\/code>/g, (_, code) => keep(`\`${plain(code)}\``))
    .replace(/<strong>([\s\S]*?)<\/strong>/g, '**$1**').replace(/<em>([\s\S]*?)<\/em>/g, '*$1*')
    .replace(/<a [^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/g, (_, href, label) => `[${label}](${href.startsWith('/') ? ORIGIN + href : href})`)
    .replace(/<br>/g, ' ')).replace(/\s+/g, ' ').trim();
  const rows = (table) => [...table.matchAll(/<tr>([\s\S]*?)<\/tr>/g)].map(([, row]) => [...row.matchAll(/<t[hd][^>]*>([\s\S]*?)<\/t[hd]>/g)].map(([, cell]) => inline(cell).replace(/\|/g, '\\|')));
  const block = (text) => `\n\n${keep(text)}\n\n`;
  const text = html
    .replace(/<(svg|button|script|select|textarea|form|template)\b[\s\S]*?<\/\1>/g, '')
    .replace(/<pre><code>([\s\S]*?)<\/code><\/pre>/g, (_, code) => block(`\`\`\`\n${plain(code)}\n\`\`\``))
    .replace(/<table>([\s\S]*?)<\/table>/g, (_, table) => { const [head, ...body] = rows(table); return block([head, head.map(() => '---'), ...body].map((row) => `| ${row.join(' | ')} |`).join('\n')); })
    .replace(/<(ul|ol)\b[^>]*>([\s\S]*?)<\/\1>/g, (_, kind, items) => block([...items.matchAll(/<li\b[^>]*>([\s\S]*?)<\/li>/g)].map(([, item], i) => `${kind === 'ol' ? `${i + 1}.` : '-'} ${inline(item.replace(/<span>/, ': <span>').replace(/<\/h[23]>/, ': '))}`).join('\n')))
    .replace(/<blockquote>([\s\S]*?)<\/blockquote>/g, (_, quote) => block(`> ${inline(quote)}`))
    .replace(/<h([1-3])[^>]*>([\s\S]*?)<\/h\1>/g, (_, level, heading) => block(`${'#'.repeat(level)} ${inline(heading)}`))
    .replace(/<summary>([\s\S]*?)<\/summary>/g, (_, question) => block(`### ${inline(question)}`))
    .replace(/<dt>([\s\S]*?)<\/dt>/g, (_, term) => block(`**${inline(term)}**`))
    .replace(/<img [^>]*alt="([^"]{12,})"[^>]*>/g, (_, alt) => block(`Picture: ${plain(alt)}`))
    .replace(/<\/?(?:p|div|section|figure|figcaption|article|dl|dd|details|nav)\b[^>]*>/g, '\n\n');
  const done = text.split(/\n\s*\n/).map(inline).filter(Boolean).join('\n\n');
  let whole = done;
  while (/\u0000\d+\u0000/.test(whole)) whole = whole.replace(/\u0000(\d+)\u0000/g, (_, i) => kept[i]);
  return `${whole}\n`;
}

const FACTS = `- Free, without an account.
- Reads: public share links from ChatGPT and Gemini; text copied from any assistant; data exports (.zip or .json) from ChatGPT and Claude; .md and .txt files.
- Does not read: Claude share links, private chat addresses, or anything behind a login.
- Writes: PDF, Word (.docx) and Markdown. Not EPUB or Google Docs.
- Keeps headings, lists, tables, code with highlighting, and LaTeX equations. In Word, equations can be edited.
- Six styles: Aesthetic, Minimal, Professional, Technical, Academic and Ebook.
- Document types: study notes, research paper, business report, technical guide, ebook, meeting notes, project proposal and cheat sheet. They sort the text by fixed rules. No AI rewrites it.
- Several conversations can go into one document, and the text can be edited before the export.
- Documents are made in the browser. Pasted text and files are not uploaded. A share link is read through Exportly's server, which does not keep the conversation.
- Pictures uploaded to ChatGPT or made by it are not part of a shared chat, so they are missing from the document.
- Each PDF page has a small "Made with Exportly" line in its footer.`;

const LINK = `Add the share link after \`#link=\`, URL-encoded:

\`\`\`
${ORIGIN}/#link=https%3A%2F%2Fchatgpt.com%2Fshare%2FSHARE-ID
\`\`\`

The page opens with the link filled in. The person checks it and chooses "Import conversation". The part after \`#\` is not sent to the server when the page loads.`;

export const llms = (tools, guides) => `# Exportly

> Exportly is a free website with tools that turn ideas and AI conversations into useful documents. The main one makes PDF, Word and Markdown documents from conversations with ChatGPT, Gemini and Claude. Everything runs in the browser.

The document exporter:

${FACTS}

## Open Exportly with a conversation

${LINK}

The same works on every page listed under Document tools and Guides. Each starts with the settings for its purpose.

## Document tools

- [Home](${ORIGIN}/index.md): what Exportly does, with questions and answers
- [All tools](${ORIGIN}/tools.md): every tool by category
${tools.filter(({ ui }) => !ui).map(({ path, name, description }) => `- [${name}](${ORIGIN}${path}.md): ${description}`).join('\n')}

## PDF, text and data tools

${tools.filter(({ ui }) => ui).map(({ path, name, description }) => `- [${name}](${ORIGIN}${path}.md): ${description}`).join('\n')}

## Guides

${guides.map(({ path, heading, description }) => `- [${heading}](${ORIGIN}${path}.md): ${description}`).join('\n')}

## About

- [Contact](${ORIGIN}/contact.md): a form, or ${CONTACT}
- [Privacy policy](${ORIGIN}/privacy.md): what stays in the browser and what does not
- [Terms of service](${ORIGIN}/terms.md)
- [Skill for agents](${ORIGIN}/skill.md): when and how to use Exportly for someone
`;

const SKILL_USE = 'Turn a ChatGPT, Gemini or Claude conversation into a PDF, Word (.docx) or Markdown document with Exportly, a free website. Use when someone wants to save, print, share or hand in an AI conversation or answer, or make study notes, a report or an ebook from it.';
export const skill = (landing) => `---
name: exportly
description: ${SKILL_USE}
---

# Exportly

${FACTS}

## If you can only give a link

1. For ChatGPT or Gemini, the person needs a public share link: Share, then copy the link. Tell them that anyone with the link can read the conversation. If it is private, suggest copying the text instead.
2. ${LINK.replace(/\n(?=.)/g, '\n   ')}
3. For Claude and other assistants, send them to ${ORIGIN}/ and tell them to paste the copied text under "Pasted text".

Pick the page that fits the purpose. Each accepts \`#link=\`:

${landing.map(({ path, use, name }) => `- ${ORIGIN}${path}: ${name}. ${use}.`).join('\n')}

## If you control a browser

1. Open the page. Choose the tab "Share link", "Pasted text" or "File", fill it in and choose "Import conversation".
2. Choose the document type, style and format.
3. Choose "Export PDF", "Export Word" or "Export Markdown", wait, then choose "Download".

Browsers with WebMCP (\`document.modelContext\`, a draft) offer the same as two tools: \`import_conversation\` and \`export_document\`.

## Rules

- Do not ask for a password or an account. Exportly needs neither.
- Do not make a share link public for someone without asking them.
- The text is not checked for facts. Tell the person to check it before they hand it on.
- There is no public API. Do not call addresses under \`/api/\`.
`;

export const catalogue = () => `${JSON.stringify({
  entries: [{
    description: SKILL_USE,
    displayName: 'Exportly',
    identifier: `urn:air:${new URL(ORIGIN).host}:exportly:skill`,
    representativeQueries: ['Save this ChatGPT conversation as a PDF', 'Export a ChatGPT answer with equations to Word', 'Turn my Gemini chat into study notes', 'Make an ebook from several AI conversations'],
    type: 'application/agent-skills+md',
    url: `${ORIGIN}/skill.md`
  }],
  host: { displayName: 'Exportly' },
  specVersion: '1.0'
}, null, 2)}\n`;
