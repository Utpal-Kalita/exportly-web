import { readFileSync } from 'node:fs';

export function loadFixture() {
  const [, ...parts] = readFileSync(new URL('./conversation.md', import.meta.url), 'utf8').split(/^@@ /m);
  const messages = parts.map((part) => ({ role: part.slice(0, part.indexOf('\n')), text: part.slice(part.indexOf('\n') + 1).trim() }));
  return { title: messages.shift().text, source: 'https://chatgpt.com/share/00000000-test-fixture', messages, notices: [] };
}
