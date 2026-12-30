/* Document types: how a conversation is organised, separate from how it looks (themes.js).
 *
 * This works by rules, in the browser, and only with words that are in the conversation. It
 * recognises parts by their headings, puts them in the order the type calls for, and repeats
 * sentences where a type has a summary. A part that is not there is reported, never written.
 *
 *   parts     in order. match: headings that belong there; same: headings that mean exactly
 *             the title and are replaced by it; wanted: reported when it is missing
 *             { rest: true } stands for everything that matches no part
 *   lead      heading for text that comes before the first heading
 *   cover, contents, breaks   defaults for the settings; breaks: chapters start a page */
import { newBlock, newSection, quote, readSections } from './draft.js';

const part = (title, match, options = {}) => ({ title, match, same: options.same || null, wanted: options.wanted !== false });
const REST = { rest: true };

export const PURPOSES = Object.fromEntries([
  {
    id: 'study', name: 'Study notes', use: 'Topics, key terms and a summary to revise from', theme: 'aesthetic', terms: true, revision: true,
    parts: [part('Overview', /^(overview|introduction|intro)\b/i, { wanted: false }), REST,
      part('Examples', /^(worked )?examples?\b/i, { wanted: false }),
      part('Practice questions', /^(practi[cs]e|exercises?|quiz|questions|test yourself)\b/i, { wanted: false }),
      part('Summary', /^(summary|recap|key takeaways?|takeaways?|in short|tl;?dr|conclusion|final thoughts)\b/i, { wanted: false })]
  },
  {
    id: 'research', name: 'Research paper', use: 'Abstract, method, findings and references', theme: 'academic', lead: 'Introduction', references: true,
    parts: [part('Abstract', /^(abstract|executive summary|summary|tl;?dr)\b/i, { same: /^(summary|executive summary|tl;?dr)$/i }),
      part('Introduction', /^(introduction|intro|background|overview|context)\b/i, { same: /^(intro|overview)$/i }),
      part('Methodology', /^(method|methods|methodology|approach|materials|data (collection|sources)|experimental)\b/i), REST,
      part('Findings', /^((key |main )?(findings|results)|evidence)\b/i),
      part('Discussion', /^(discussion|analysis|interpretation|implications|limitations)\b/i),
      part('Conclusion', /^(conclusions?|final thoughts|closing|concluding|takeaways?|key takeaways?)\b/i, { same: /^(conclusions|final thoughts)$/i }),
      part('References', /^(references|bibliography|sources|works cited|further reading|citations)\b/i)]
  },
  {
    id: 'business', name: 'Business report', use: 'Summary first, then findings and what to do', theme: 'professional',
    parts: [part('Executive summary', /^(executive summary|summary|tl;?dr|at a glance|key takeaways?)\b/i, { same: /^(summary|tl;?dr|at a glance)$/i }),
      part('Background', /^(background|context|introduction|intro|overview|situation)\b/i, { same: /^(context|intro|introduction)$/i }),
      part('Findings', /^((key |main )?(findings|results|insights)|data|market)\b/i), REST,
      part('Analysis', /^(analysis|discussion|swot|risks?|comparison|implications)\b/i),
      part('Recommendations', /^(recommend\w*|next steps|action (plan|items)|what to do|suggested)\b/i, { same: /^recommendation$/i }),
      part('Conclusion', /^(conclusions?|final thoughts|bottom line|closing)\b/i, { same: /^(conclusions|final thoughts|bottom line)$/i })]
  },
  {
    id: 'guide', name: 'Technical guide', use: 'What you need, the steps, then fixes', theme: 'technical', lead: 'Introduction', contents: true,
    parts: [part('Introduction', /^(introduction|intro|overview)\b/i, { same: /^(intro|overview)$/i }),
      part('Prerequisites', /^(prerequisites?|requirements?|before you (begin|start)|what you(’|')?ll need|setup requirements)\b/i, { same: /^(prerequisite|requirements?|before you (begin|start))$/i }), REST,
      part('Examples', /^((code |full |complete )?examples?|sample code)\b/i, { wanted: false }),
      part('Troubleshooting', /^(troubleshooting|common (errors?|issues?|problems?|mistakes?|pitfalls)|faq|debugging|if something goes wrong|pitfalls)\b/i),
      part('Next steps', /^(next steps|further reading|resources|conclusion|summary)\b/i, { wanted: false })]
  },
  {
    id: 'ebook', name: 'Ebook', use: 'A cover, contents and chapters', theme: 'ebook', lead: 'Introduction', cover: true, contents: true, breaks: true,
    parts: [part('Introduction', /^(introduction|intro|preface|foreword|overview)\b/i, { wanted: false }), REST,
      part('Conclusion', /^(conclusions?|final thoughts|epilogue|afterword|closing)\b/i, { wanted: false })]
  },
  {
    id: 'meeting', name: 'Meeting notes', use: 'Discussion, decisions and action items', theme: 'minimal',
    parts: [part('Meeting information', /^(meeting (information|info|details)|details|attendees|participants|agenda|date)\b/i, { same: /^(meeting (info|details)|details)$/i }),
      part('Discussion', /^(discussion|topics|notes|minutes|key points|updates?|summary|overview)\b/i, { same: /^(notes|minutes|topics|discussion points|key points)$/i }), REST,
      { ...part('Decisions', /^(key )?decisions?\b/i), lines: /^\**(?:decisions?|decided|agreed)\**\s*:/i },
      { ...part('Action items', /^(action (items?|points?|list)|actions?|next steps|to-?dos?|follow[- ]?ups?|tasks)\b/i, { same: /^(actions?|to-?dos?|next steps|tasks|follow[- ]?ups?)$/i }), lines: /^\**(?:actions?(?: items?)?|to-?do|next step|follow[- ]?up)\**\s*:/i }]
  },
  {
    id: 'proposal', name: 'Project proposal', use: 'The problem, the plan and the outcome', theme: 'professional',
    parts: [part('Problem statement', /^((the )?problem|challenge|need|background|context)\b/i, { same: /^((the )?problem|(the )?challenge)$/i }),
      part('Objectives', /^(objectives?|goals?|aims?|success criteria)\b/i, { same: /^(objective|goals?|aims?)$/i }),
      part('Proposed solution', /^((the |our )?(proposed )?solution|proposal|approach|concept|product)\b/i, { same: /^((the |our )?solution|approach|proposal)$/i }),
      part('Scope', /^(scope|deliverables?|in scope|out of scope|features|mvp)\b/i), REST,
      part('Implementation plan', /^(implementation|timeline|roadmap|milestones?|plan|phases?|schedule|budget|resources|team|next steps)\b/i, { same: /^(implementation|timeline|roadmap|plan|schedule)$/i }),
      part('Expected outcomes', /^((expected )?(outcomes?|results|impact|benefits)|conclusion|success metrics|roi)\b/i, { same: /^((expected )?(outcome|results)|outcomes|benefits|impact)$/i })]
  },
  {
    id: 'cheatsheet', name: 'Cheat sheet', use: 'Formulas, tables and short explanations', theme: 'technical', formulas: true, condense: true, compact: true,
    parts: [REST, part('Remember', /^(tips?|remember|common mistakes|pitfalls|notes?|summary|key takeaways?)\b/i, { wanted: false })]
  }
].map((entry) => [entry.id, entry]));

const plain = (text) => text.replace(/[*_`]+/g, '').trim();
/* "2. **Results** 📊" -> "Results" */
const bare = (heading) => plain(heading).replace(/^(?:[^\p{L}\p{N}]+|\d+(?:\.\d+)*[.):]?\s+|(?:step|part|section|chapter)\s+\d+\s*[.:)–—-]\s*)+/iu, '').replace(/[^\p{L}\p{N})?!]+$/u, '');
/* "Results of the trial" is a part called Results; "Sources to avoid" is not a list of sources. */
const belongs = ({ match }, heading) => {
  const found = match && match.exec(bare(heading));
  if (!found) return false;
  const rest = bare(heading).slice(found[0].length);
  return /^\s*(?:$|[:–—(&,/-]|(?:of|and|for|in|from|with)\b)/i.test(rest) || (/^intro/i.test(found[0]) && /^\s+to\b/i.test(rest));
};
const same = (a, b) => bare(a).toLowerCase() === bare(b).toLowerCase();
/* Nested sections -> { heading, blocks, children }; loose text before the first heading is `lead`. */
function outline(sections) {
  const root = { level: 0, children: [], blocks: [] };
  const open = [root];
  for (const section of sections) {
    const blocks = section.blocks.filter((block) => block.type !== 'rule'); // headings separate the parts now
    if (!section.level) { root.blocks.push(...blocks); continue; }
    while (open[open.length - 1].level >= section.level) open.pop();
    const node = { level: section.level, heading: section.heading, blocks, children: [] };
    open[open.length - 1].children.push(node);
    open.push(node);
  }
  return root;
}

/* One entry per answer, with the question that led to it. */
function readChapters(messages) {
  const chapters = [];
  let question = null;
  let part = null;
  const unanswered = () => {
    if (!question) return;
    if (part) part.chapters++;
    chapters.push({ part, question, title: null, lead: [newBlock(quote(question), 'quote')], nodes: [], unanswered: true });
    question = null;
  };
  for (const { role, text } of messages) {
    if (role === 'part') { unanswered(); part = { title: text, chapters: 0 }; continue; }
    if (role === 'user') { question = question ? `${question}\n\n${text}` : text; continue; }
    const tree = outline(readSections(text));
    const chapter = { question, title: null, lead: tree.blocks, nodes: tree.children, part };
    if (part) part.chapters++;
    if (!chapter.lead.length && tree.children.length === 1 && tree.children[0].children.length) { // one heading over everything is a title
      const [only] = tree.children;
      Object.assign(chapter, { title: only.heading, lead: only.blocks, nodes: only.children });
    }
    chapters.push(chapter);
    question = null;
  }
  unanswered();
  return chapters;
}

const ABBREVIATION = /(?:\b(?:e\.g|i\.e|etc|vs|dr|mr|mrs|ms|fig|eq|no|approx|cf|al)|\b\p{Lu})\.$/iu;

/* The first sentence of a paragraph, word for word; null if it only leads into something else. */
export function firstSentence(source) {
  const text = source.replace(/\s*\n\s*/g, ' ').trim();
  if (/^(?:\$\$|\\\[)/.test(text)) return null;
  let end = text.length;
  for (const stop of text.matchAll(/[.!?](?:["”’)*_]*)(?=\s+["“‘(*_$\\[]*[\p{Lu}\p{N}])/gu)) {
    const upTo = text.slice(0, stop.index + stop[0].length);
    const balanced = (mark) => (upTo.split(mark).length - 1) % 2 === 0;
    if (ABBREVIATION.test(upTo) || !balanced(/\$(?!\d[\d,.]*(?:\s|$))/) || !balanced('`') || !balanced('**')) continue;
    end = upTo.length;
    break;
  }
  const sentence = text.slice(0, end);
  return !/[.!?]["”’)*_]*$/.test(sentence) || /\$\$|\\\[/.test(sentence) ? null : sentence;
}

const paragraphsOf = (node) => node.blocks.filter((block) => block.type === 'paragraph');
const every = (nodes) => nodes.flatMap((node) => [node, ...every(node.children)]);

const TERM = /^(?:[-*+]\s+|\d+[.)]\s+)?\*\*([^*\n]{2,60}?):?\*\*\s*(?::|–|—|\bis\b|\bare\b|\bmeans\b|\brefers to\b)\s*\S/i;
const NOT_TERM = /^(?:step|note|example|tip|warning|important|remember|caution|question|answer|phase|day|week|\d)/i;

/* Lines that define a bold term, word for word. */
function findTerms(blocks) {
  const found = new Map();
  for (const block of blocks) {
    const lines = block.type === 'list' ? block.source.split('\n').filter((line) => /^\S/.test(line)) : block.type === 'paragraph' ? [block.source.replace(/\s*\n\s*/g, ' ')] : [];
    for (const line of lines) {
      const term = TERM.exec(line);
      if (term && !NOT_TERM.test(term[1]) && !/:$/.test(line.trim()) && !found.has(term[1].toLowerCase())) found.set(term[1].toLowerCase(), line.replace(/^(?:[-*+]|\d+[.)])\s+/, '').trim());
    }
  }
  return [...found.values()];
}

/* Moves list items and paragraphs such as "Decision: …" out of blocks. */
function takeLines(node, pattern) {
  const taken = [];
  node.blocks = node.blocks.flatMap((block) => {
    if (block.type === 'paragraph' && pattern.test(block.source)) { taken.push(`- ${block.source.replace(/\s*\n\s*/g, ' ')}`); return []; }
    if (block.type !== 'list') return [block];
    const items = block.source.split(/\n(?=(?:[-*+]|\d+[.)])\s)/);
    const kept = items.filter((item) => !pattern.test(item.replace(/^(?:[-*+]|\d+[.)])\s+(?:\[[ xX]\]\s+)?/, '')));
    if (kept.length === items.length) return [block];
    taken.push(...items.filter((item) => !kept.includes(item)).map((item) => item.replace(/^\d+[.)]/, '-')));
    return kept.length ? [{ ...block, source: kept.join('\n') }] : [];
  });
  return taken;
}

const LINK = /(?<!!)\[([^\]\n]+)\]\((https?:\/\/(?:[^\s()]|\([^\s()]*\))+)\)/g;
const BARE_LINK = /(?<![(\]<"'\w])https?:\/\/[^\s<>)\]]*[^\s<>)\].,;:!?'"]/g;

function findLinks(blocks) {
  const found = new Map();
  for (const { type, source } of blocks) {
    if (type === 'code') continue;
    for (const [, label, url] of source.matchAll(LINK)) if (!found.has(url)) found.set(url, plain(label));
    for (const [url] of source.replace(LINK, '').matchAll(BARE_LINK)) if (!found.has(url)) found.set(url, '');
  }
  return [...found].map(([url, label]) => (label && label !== url ? `${label}. ${url}` : url));
}

const EQUATION = /^(?:\$\$([\s\S]+)\$\$|\\\[([\s\S]+)\\\])[.,;]?$/;

/* conversation -> a draft organised as `purpose` asks. Nothing in it is new text except headings
   from the list above, and `notices` say what was left out, repeated or shortened. */
export function arrange(conversation, purpose) {
  const notices = [];
  const chapters = readChapters(conversation.messages);
  const several = chapters.length > 1;
  // a conversation with one answer is a chapter; one with more has its chapters below its title
  for (const chapter of chapters) {
    if (!chapter.part) continue;
    if (chapter.part.chapters === 1) { chapter.title = chapter.part.title; chapter.part = null; }
  }
  let { title } = conversation;
  if (!several && chapters[0] && chapters[0].title) title = plain(chapters[0].title);

  let numbered = 0;
  let headed = 0;
  let quoted = 0;
  let dropped = 0;
  for (const chapter of chapters) {
    const { question } = chapter;
    if (!question) continue;
    numbered++;
    const short = !question.trim().includes('\n') && question.trim().length <= 110;
    const opening = question.trim().split(/\n|(?<=[.!?:])\s/)[0].replace(/[\s:,;.]+$/, '');
    const heading = short ? question.trim() : opening.length > 8 && opening.length <= 150 && !/^[`>|$\\#]/.test(opening) ? opening : `Question ${numbered}`;
    if (chapter.unanswered) { chapter.title ||= heading; if (chapter.title === question.trim()) chapter.lead = []; continue; }
    if (several && !chapter.title) { chapter.title = heading; if (short) { headed++; continue; } }
    if (short) dropped++;
    else { chapter.lead = [newBlock(quote(question), 'quote'), ...chapter.lead]; quoted++; }
  }
  if (several) chapters.forEach((chapter, i) => { chapter.title ||= i ? `Part ${i + 1}` : (chapter.lead.length || chapter.nodes.length ? title : null); });
  if (headed) notices.push('Your questions became headings.');
  if (dropped) notices.push(dropped === 1 ? 'Your question itself is left out.' : `${dropped} of your questions are left out.`);
  if (quoted) notices.push('Your longer questions are kept as quotes.');

  // put what matches a part aside, and leave the rest where it was
  const parts = purpose.parts.map((entry) => ({ ...entry, found: [], taken: [] }));
  for (const chapter of chapters) {
    chapter.nodes = chapter.nodes.filter((node) => {
      const home = parts.find((entry) => belongs(entry, node.heading));
      if (home) home.found.push({ node, chapter });
      return !home;
    });
    for (const entry of parts.filter(({ lines }) => lines)) {
      const lead = { blocks: chapter.lead };
      entry.taken.push(...takeLines(lead, entry.lines));
      chapter.lead = lead.blocks;
      for (const node of every(chapter.nodes)) entry.taken.push(...takeLines(node, entry.lines));
      for (const other of parts) if (other.match && !other.lines) for (const { node } of other.found) for (const inner of every([node])) entry.taken.push(...takeLines(inner, entry.lines));
    }
  }

  const sections = [];
  const topics = [];
  let shortened = 0;
  const condense = (blocks) => (!purpose.condense ? blocks : blocks.map((block) => {
    if (block.type !== 'paragraph' || block.source.length <= 160) return block;
    const sentence = firstSentence(block.source);
    if (!sentence || sentence.length >= block.source.replace(/\s*\n\s*/g, ' ').trim().length) return block;
    shortened++;
    return { ...block, source: sentence };
  }));
  const add = (level, heading, blocks) => { if (heading || blocks.length) sections.push(newSection({ level: heading ? Math.min(level, 6) : 0, heading: heading || '', blocks: condense(blocks) })); };
  const emit = (node, level, heading = node.heading) => {
    add(level, heading, node.blocks);
    node.children.forEach((child) => emit(child, level + 1));
  };

  for (const entry of parts) {
    if (entry.rest) {
      let part = null;
      const introduced = parts.some(({ title: name, found }) => name === purpose.lead && found.length);
      for (const chapter of chapters) {
        if (!chapter.lead.length && !chapter.nodes.length && !chapter.unanswered) continue;
        if (several) {
          if (chapter.part && chapter.part !== part) { part = chapter.part; add(1, part.title, []); }
          add(chapter.part ? 2 : 1, chapter.title, chapter.lead);
          if (chapter.title && !chapter.nodes.length) topics.push({ heading: chapter.title, node: { blocks: chapter.lead, children: chapter.nodes } });
        } else if (chapter.lead.length) {
          const lead = purpose.lead && !introduced && chapter.nodes.length ? purpose.lead : null;
          const section = newSection({ level: lead ? 1 : 0, heading: lead || '', blocks: condense(chapter.lead) });
          if (lead) sections.push(section); else sections.unshift(section); // text without a heading would belong to the part before it
        }
        for (const node of chapter.nodes) {
          emit(node, chapter.part ? 3 : several ? 2 : 1);
          topics.push({ heading: node.heading, node });
        }
      }
      continue;
    }
    const { found, taken } = entry;
    if (!found.length && !taken.length) continue;
    if (found.length === 1) {
      const [{ node }] = found;
      emit(node, 1, entry.same && entry.same.test(bare(node.heading)) ? entry.title : node.heading);
    } else {
      if (found.length || taken.length) add(1, entry.title, []);
      for (const { node, chapter } of found) {
        if (same(node.heading, entry.title) && !(several && chapter.title)) sections[sections.length - 1].blocks.push(...node.blocks);
        else emit({ ...node, children: [] }, 2, several && chapter.title && entry.same && entry.same.test(bare(node.heading)) ? chapter.title : node.heading);
        node.children.forEach((child) => emit(child, 3));
      }
    }
    if (taken.length) sections[sections.length - 1].blocks.push(newBlock(taken.join('\n'), 'list'));
  }

  const all = sections.flatMap((section) => section.blocks);
  if (purpose.terms) {
    const terms = findTerms(all);
    if (terms.length > 1) { add(1, 'Key terms', [newBlock(terms.map((term) => `- ${term}`).join('\n'), 'list')]); notices.push('Key terms repeats the definitions, word for word.'); }
  }
  if (purpose.revision && topics.length > 1 && !parts.some(({ title: name, found }) => name === 'Summary' && found.length)) {
    const lines = topics.map(({ heading, node }) => {
      const sentence = [node, ...every(node.children)].flatMap(paragraphsOf).map((block) => firstSentence(block.source)).find(Boolean);
      return sentence && `- **${plain(heading).replace(/[.:]$/, '')}${/[?!]$/.test(plain(heading)) ? '' : ':'}** ${sentence}`;
    }).filter(Boolean);
    if (lines.length > 1) { add(1, 'Revision summary', [newBlock(lines.join('\n'), 'list')]); notices.push('The revision summary repeats the first sentence of each topic, word for word.'); }
  }
  if (purpose.formulas) {
    const rows = [];
    let topic = '';
    for (const section of sections) {
      if (section.heading) topic = plain(section.heading);
      for (const { type, source } of section.blocks) {
        const tex = type === 'math' && EQUATION.exec(source.trim());
        const body = tex && (tex[1] || tex[2]).trim().replace(/\s*\n\s*/g, ' ');
        if (body && !/\\begin|\\\\|\\tag/.test(body) && body.length < 120) rows.push(`| ${(topic || title).replace(/\|/g, '\\|')} | \\(${body}\\) |`);
      }
    }
    if (rows.length > 1) { sections.unshift(newSection({ heading: 'Formulas', blocks: [newBlock(['| Topic | Formula |', '|---|---|', ...rows].join('\n'), 'table')] })); notices.push('The formulas are also collected in a table at the start.'); }
  }
  if (purpose.references && !parts.some(({ title: name, found }) => name === 'References' && found.length)) {
    const links = findLinks(all);
    if (links.length) { add(1, 'References', [newBlock(links.map((link, i) => `${i + 1}. ${link}`).join('\n'), 'list')]); notices.push('References lists the links in the conversation. Exportly has not checked them.'); }
  }
  if (shortened) notices.push(`${shortened} ${shortened === 1 ? 'paragraph was' : 'paragraphs were'} cut to the first sentence.`);

  const missing = parts.filter((entry) => entry.wanted && !entry.found.length && !entry.taken.length
    && !sections.some((section) => section.level === 1 && section.heading === entry.title)).map((entry) => entry.title);
  return { title, kind: purpose.name, structured: true, notices, missing, sections };
}
