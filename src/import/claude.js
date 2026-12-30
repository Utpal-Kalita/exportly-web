/* One conversation of Claude's data export: { name, created_at, chat_messages: [{ sender, content, text }] }. */
const fenced = (text, language) => {
  const fence = '`'.repeat(Math.max(3, ...(text.match(/`+/g) || []).map((run) => run.length + 1)));
  return `${fence}${language || ''}\n${text}\n${fence}`;
};

/* A document Claude wrote beside the chat. Edits to it arrive as patches, which are not applied. */
function artifact({ input }) {
  if (!input || typeof input.content !== 'string' || !input.content.trim() || (input.command && !['create', 'rewrite'].includes(input.command))) return null;
  const body = input.type === 'text/markdown' ? input.content : fenced(input.content, input.language || { 'text/html': 'html', 'image/svg+xml': 'xml', 'application/vnd.ant.react': 'jsx', 'application/vnd.ant.mermaid': 'mermaid' }[input.type]);
  return input.title ? `## ${input.title}\n\n${body}` : body;
}

/* The answers on the last branch, if the export says which message follows which. */
function lastBranch(messages) {
  const byId = new Map(messages.map((message) => [message.uuid, message]));
  if (!messages.length || !messages.every((message) => message.uuid && message.parent_message_uuid)) return messages;
  const branch = [];
  for (let at = messages[messages.length - 1]; at && !branch.includes(at); at = byId.get(at.parent_message_uuid)) branch.unshift(at);
  return branch;
}

function read(raw) {
  const messages = [];
  let skipped = false;
  for (const message of lastBranch(raw.chat_messages.filter((entry) => entry && typeof entry === 'object'))) {
    const blocks = Array.isArray(message.content) ? message.content : [];
    const parts = blocks.map((block) => {
      if (block && block.type === 'text' && typeof block.text === 'string') return block.text;
      const written = block && block.type === 'tool_use' && artifact(block);
      if (!written) skipped = true; // thinking, searches, tool results
      return written || '';
    }).filter((part) => part.trim());
    if (!parts.length && typeof message.text === 'string') parts.push(message.text);
    const files = [...(message.attachments || []), ...(message.files || [])].map((file) => file && file.file_name).filter((name) => typeof name === 'string' && name);
    const text = [...files.map((name) => `[Attached file, not included: ${name}]`), ...parts].join('\n\n').replace(/\r\n/g, '\n').trim();
    if (!text) continue;
    const role = message.sender === 'human' ? 'user' : 'assistant';
    const last = messages[messages.length - 1];
    if (last && last.role === role) last.text += `\n\n${text}`;
    else messages.push({ role, text });
  }
  return {
    title: (raw.name || '').trim() || 'Claude conversation', source: 'Claude data export', assistant: 'Claude', messages,
    notices: skipped ? ['Claude\u2019s working steps (searches, tools, thinking) are not part of the document.'] : []
  };
}

export const claudeExport = {
  detect: (raw) => Boolean(raw && Array.isArray(raw.chat_messages)),
  title: (raw) => raw.name,
  date: (raw) => (raw.created_at ? new Date(raw.created_at) : null),
  read
};
