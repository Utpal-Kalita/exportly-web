/* Syntax colours: code -> [{ text, kind? }], kind being a key of theme.syntax. */
import hljs from 'highlight.js/lib/common';

const KINDS = {
  keyword: 'keyword', literal: 'keyword', built_in: 'title', type: 'title', title: 'title', section: 'title', name: 'keyword',
  'selector-tag': 'keyword', attr: 'title', attribute: 'title', property: 'title', variable: 'title', 'template-variable': 'title',
  string: 'string', regexp: 'string', symbol: 'string', char: 'string', addition: 'string', link: 'string',
  number: 'number', deletion: 'number', bullet: 'number', comment: 'comment', quote: 'comment', meta: 'comment', doctag: 'comment'
};
const NAMES = {
  js: 'JavaScript', javascript: 'JavaScript', jsx: 'JSX', ts: 'TypeScript', typescript: 'TypeScript', tsx: 'TSX', py: 'Python', python: 'Python',
  sh: 'Shell', bash: 'Bash', shell: 'Shell', html: 'HTML', xml: 'XML', css: 'CSS', scss: 'SCSS', json: 'JSON', yaml: 'YAML', yml: 'YAML', sql: 'SQL',
  c: 'C', cpp: 'C++', 'c++': 'C++', cs: 'C#', csharp: 'C#', php: 'PHP', md: 'Markdown', markdown: 'Markdown', latex: 'LaTeX', tex: 'LaTeX',
  r: 'R', objc: 'Objective-C', vbnet: 'VB.NET', graphql: 'GraphQL', ini: 'INI', toml: 'TOML', matlab: 'MATLAB', powershell: 'PowerShell'
};
const PLAIN = new Set(['', 'text', 'txt', 'plaintext', 'plain', 'output', 'console']);

export function languageName(lang) {
  if (PLAIN.has(lang)) return '';
  return NAMES[lang] || (/^[a-z][\w+#.-]{0,20}$/i.test(lang) ? lang[0].toUpperCase() + lang.slice(1) : '');
}

export function highlight(text, lang) {
  if (PLAIN.has(lang) || !hljs.getLanguage(lang) || text.length > 100000) return [{ text }];
  const out = [];
  const stack = [];
  const { value } = hljs.highlight(text, { language: lang, ignoreIllegals: true });
  for (const [, classes, close, chunk] of value.matchAll(/<span class="([^"]*)">|(<\/span>)|([^<]+)/g)) {
    if (classes !== undefined) stack.push(KINDS[classes.split(' ')[0].replace(/^hljs-/, '')] || stack[stack.length - 1]);
    else if (close) stack.pop();
    else {
      const plain = chunk.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#x27;/g, "'").replace(/&amp;/g, '&');
      const kind = stack[stack.length - 1];
      const last = out[out.length - 1];
      if (last && last.kind === kind) last.text += plain;
      else out.push(kind ? { text: plain, kind } : { text: plain });
    }
  }
  return out;
}
