/* Tools for AI agents that work in the visitor's browser (WebMCP, a draft: https://github.com/webmachinelearning/webmcp).
 * They do what the buttons do and no more. Browsers without it are not affected. */
import { PURPOSES } from './document/purposes.js';
import { THEMES } from './document/themes.js';
import { FORMATS } from './formats/index.js';

const ids = (list) => (Array.isArray(list) ? list : Object.values(list)).map(({ id }) => id);

export function offerTools({ importLink, importText, exportAs }) {
  const context = document.modelContext;
  if (!context?.registerTool) return;
  const offer = async (tool) => { try { await context.registerTool(tool); } catch (err) { /* the draft has changed; the page works without */ } };
  offer({
    name: 'import_conversation',
    description: 'Opens an AI conversation in Exportly to make a document from it. Give either a public ChatGPT or Gemini share link, or the text of the conversation in Markdown. Claude links do not work: use the text.',
    inputSchema: {
      type: 'object',
      properties: {
        link: { type: 'string', description: 'A public share link, such as https://chatgpt.com/share/...' },
        text: { type: 'string', description: 'The conversation or answer in Markdown. To keep both sides, write "You:" and "Assistant:" on lines of their own.' }
      }
    },
    execute: ({ link, text } = {}) => (link ? importLink(String(link)) : importText(String(text || '')))
  });
  offer({
    name: 'export_document',
    description: 'Makes a file from the conversation that is open in Exportly and saves it to the visitor’s downloads.',
    inputSchema: {
      type: 'object',
      properties: {
        format: { type: 'string', enum: ids(FORMATS), description: 'md is Markdown' },
        style: { type: 'string', enum: ids(THEMES) },
        type: { type: 'string', enum: ['original', ...ids(PURPOSES)], description: 'What kind of document. "original" keeps the conversation as it was.' }
      },
      required: ['format']
    },
    execute: (choices = {}) => exportAs(choices)
  });
}
