/* The pages about one use of Exportly. Each has the working tool at the top, set up for that use.
 * Add a page only if it can say something the others do not; a different keyword is not a reason.
 *
 *   {{img path | alt | sizes}}   a picture from public/assets/site, with its size filled in */
import { table } from './table.mjs';

export const steps = (heading, items) => `
<section class="how wrap">
  <h2>${heading}</h2>
  <ol>${items.map(([title, text]) => `
    <li><h3>${title}</h3><p>${text}</p></li>`).join('')}
  </ol>
</section>`;
export const faq = (items) => `
<section class="faq wrap" id="faq">
  <h2>Questions</h2>
  <div>${items.map(([question, answer]) => `
    <details><summary>${question}</summary><p>${answer}</p></details>`).join('')}
  </div>
</section>`;

export const LANDING = [
  {
    path: '/chatgpt-to-pdf', name: 'ChatGPT to PDF', use: 'A PDF with real pages from a share link',
    title: 'ChatGPT to PDF converter: free, no extension | Exportly',
    description: 'Convert a ChatGPT conversation to a clean PDF. Paste the share link, choose one of six styles and download. Equations, code and tables stay intact.',
    heading: 'Convert a ChatGPT conversation to PDF',
    lede: 'Paste the share link and download a PDF with proper pages, not a printout of the chat window. Free, with no account and no browser extension.',
    preset: { format: 'pdf', style: 'professional' },
    pictures: ['styles/technical', 'styles/aesthetic', 'styles/professional'],
    related: ['/chatgpt-to-word', '/ai-study-notes', '/guides/save-chatgpt-conversation-as-pdf', '/guides/export-equations-from-chatgpt'],
    body: `
<section class="split wrap">
  <div class="sheets">
    {{img previews/chatgpt-conversation-pdf-page-1.webp | First page of a PDF made from a ChatGPT conversation, with a title, an equation, a table and code | (max-width: 720px) 45vw, 300px}}
    {{img previews/chatgpt-conversation-pdf-page-2.webp | Second page of the same PDF, with a quote, a numbered list and an equation | (max-width: 720px) 45vw, 300px}}
  </div>
  <div>
    <h2>A document, not a screenshot</h2>
    <p>These are two pages of a PDF from Exportly. The text can be selected and searched, links work, and the bookmarks follow the headings.</p>
    <p>A table that runs onto the next page repeats its column headings. Long lines of code wrap at the margin. Each question is set apart from its answer, so a reader can follow who said what.</p>
    <p>The preview shows the pages exactly as they will be in the PDF.</p>
  </div>
</section>
<section class="split text wrap">
  <h2>How it differs from printing the chat</h2>
  <div>
    <p>Your browser can also save a chat as a PDF: choose Print, then Save as PDF. That needs no other site, and it is enough when you only want a record.</p>
    ${table(['', 'Printing the page', 'Exportly'], [
      ['Look', 'The chat window, as it is on screen', 'A document in one of six styles'],
      ['Page breaks', 'Where the paper ends', 'Headings stay with their text'],
      ['Long chats', 'Scroll through first, so that everything is loaded', 'The whole shared conversation'],
      ['Changes', 'None', 'Edit text, or leave sections out'],
      ['Needs', 'Nothing else', 'A share link, or the copied text']
    ])}
    <p>The guide <a href="/guides/save-chatgpt-conversation-as-pdf">How to save a ChatGPT conversation as a PDF</a> compares all the ways, including ChatGPT’s own.</p>
  </div>
</section>${steps('From chat to PDF in three steps', [
      ['Copy the link', 'Open the conversation in ChatGPT, choose Share and copy the link.'],
      ['Import it', 'Paste the link at the top of this page and choose Import conversation. The pages appear at once.'],
      ['Export the PDF', 'Pick a style, change the title if you like, and choose Export PDF.']
    ])}${faq([
      ['Can I convert a single answer?', 'Yes. Use the copy button under the answer in ChatGPT, then paste it under Pasted text. Headings, tables and equations come with it.'],
      ['Who can see my conversation?', 'A share link is public to anyone who has it. Our server reads the conversation through it and does not keep it. When you have your PDF, you can delete the link in ChatGPT under Settings, Data controls. Text you paste never leaves your browser.'],
      ['Which paper sizes are there?', 'A4, Letter and Legal, upright or landscape. You find them under Page settings after the import.'],
      ['Is there a watermark?', 'No. Each page has a small “Made with Exportly” line in the footer, beside the page number.'],
      ['Why is a picture missing?', 'Pictures from the web are included. Those you uploaded or ChatGPT generated are not in the shared conversation. The PDF marks the place where each one was.']
    ])}`
  },
  {
    path: '/chatgpt-to-word', name: 'ChatGPT to Word', use: 'A .docx file you can edit, with real equations',
    title: 'ChatGPT to Word (DOCX): keep tables and equations | Exportly',
    description: 'Export ChatGPT answers to an editable Word document. Headings, tables, code and equations arrive as real Word content that you can change.',
    heading: 'Export ChatGPT to Word',
    lede: 'Get a .docx file with real headings, tables and equations, instead of repairing pasted text. Free, with no account.',
    preset: { format: 'docx', style: 'professional' },
    pictures: ['previews/chatgpt-answer-in-word-document'],
    related: ['/chatgpt-to-pdf', '/ai-document-generator', '/guides/export-chatgpt-answers-to-word', '/guides/export-equations-from-chatgpt'],
    body: `
<section class="split text wrap">
  <h2>What each part becomes in Word</h2>
  <div>
    <p>Text pasted from a chat often arrives with stray symbols and flat formatting. Exportly builds the Word file part by part, so each one is what Word expects.</p>
    ${table(['In the chat', 'In the Word file'], [
      ['Headings', 'Word’s own heading styles. They show in the navigation pane, and Word can build a table of contents from them.'],
      ['Equations', 'Word equations. Click one to change it.'],
      ['Tables', 'Word tables. The heading row repeats on each page.'],
      ['Code', 'Text in a fixed-width font, with its colours and indentation.'],
      ['Lists', 'Real numbered and bulleted lists, including nested ones.'],
      ['Links', 'Links that work.'],
      ['Pictures', 'PNG, JPEG and GIF. Word’s format does not include WebP, so the document says where one was.']
    ])}
  </div>
</section>
<section class="split wrap">
  <figure>{{img proof/maths.webp | Fractions, roots, an integral and a matrix, typeset from ChatGPT’s LaTeX | (max-width: 1020px) 100vw, 640px}}</figure>
  <div>
    <h2>Equations stay equations</h2>
    <p>ChatGPT writes mathematics as LaTeX. Copied into Word, it often stays as raw code such as <code>\\frac{a}{b}</code>.</p>
    <p>Exportly turns it into Word’s own equation format. If one cannot be converted, the document keeps its LaTeX code and Exportly tells you, so nothing is dropped.</p>
  </div>
</section>
<section class="split text wrap">
  <h2>Change the look in one place</h2>
  <div>
    <p>All text in the file uses named styles. To give every heading your own font, change the style Heading 1 once instead of formatting each heading by hand. This also makes it easy to move the text into a template from your school or company.</p>
    <p>Word decides on its own page breaks, so they can differ slightly from the preview here. If the pages must look the same everywhere, <a href="/chatgpt-to-pdf">export a PDF</a> as well.</p>
  </div>
</section>${steps('From an answer to a Word file', [
      ['Bring in the text', 'Paste a share link, or copy one answer and use Pasted text.'],
      ['Check it', 'Choose Edit document to correct the text or leave out sections you do not need.'],
      ['Export Word', 'Word is already selected on this page. Choose Export Word, then Download.']
    ])}${faq([
      ['Is DOCX the same as a Word document?', 'Yes. .docx is the format Word has used since 2007.'],
      ['Does it open in Google Docs or LibreOffice?', 'The file follows the standard .docx format, and we check the layout in LibreOffice. Google Docs opens .docx files too, but it may replace fonts and change spacing.'],
      ['Can I put several chats into one Word file?', 'Yes. Import the first, then choose Add another conversation. Each gets its own heading, and you can change the order.'],
      ['Does Exportly add its name to the file?', 'No. Word files have no such line.'],
      ['Is my text uploaded?', 'Pasted text is not. The Word file is built in your browser. Only a share link is read through our server, which does not keep the conversation.']
    ])}`
  },
  {
    path: '/ai-to-pdf', name: 'Gemini and Claude to PDF', use: 'Every assistant, alone or together',
    title: 'AI to PDF: save Gemini, Claude and ChatGPT chats | Exportly',
    description: 'Save conversations from Gemini, Claude, ChatGPT and other AI assistants as a PDF. See what works for each one, and combine several in one document.',
    heading: 'Save any AI conversation as a PDF',
    lede: 'Paste a link from Gemini or ChatGPT, or the text from Claude or any other assistant. You can combine several in one document. Free, with no account.',
    preset: { format: 'pdf', style: 'minimal' },
    pictures: ['previews/gemini-and-claude-answers-in-one-pdf'],
    related: ['/chatgpt-to-pdf', '/chatgpt-to-word', '/guides/save-ai-conversations', '/guides/organise-ai-research-notes'],
    body: `
<section class="split text wrap">
  <h2>What works with each assistant</h2>
  <div>
    ${table(['', 'Share link', 'Copied text', 'Data export'], [
      ['ChatGPT', 'Yes', 'Yes', 'Yes, .zip or .json'],
      ['Gemini', 'Yes', 'Yes', 'No'],
      ['Claude', 'No', 'Yes', 'Yes, .zip or .json'],
      ['Others', 'No', 'Yes', 'No']
    ], { narrow: true })}
    <p>A data export holds all your conversations. Choose the file under File, then search for the ones you want. It is read on your device and not uploaded.</p>
  </div>
</section>
<section class="columns wrap">
  <div>
    <h2>Gemini</h2>
    <p>Choose Share conversation, create the public link and paste it above. For one answer, the copy button is enough.</p>
    <p>Google <a href="https://support.google.com/gemini/answer/13743730">deletes public Gemini links after six months</a> unless you change that. A PDF does not run out.</p>
  </div>
  <div>
    <h2>Claude</h2>
    <p>Claude does not let other sites read its share links, so Exportly cannot open them. Use the copy button under an answer and paste it under Pasted text.</p>
    <p>For whole conversations, <a href="https://support.claude.com/en/articles/9450526-export-your-claude-data">ask Claude for your data</a> on the web or in the desktop app, under Settings, Privacy. Then choose the file here.</p>
  </div>
  <div>
    <h2>Other assistants</h2>
    <p>Copilot, Perplexity, Mistral and the rest work as copied text. If the assistant has a copy button, use it: it usually keeps headings, tables and code, which a mouse selection can lose.</p>
    <p>To keep both sides of a chat, write “You:” and “Assistant:” on lines of their own above each part.</p>
  </div>
</section>
<section class="split wrap">
  <div class="sheets one">{{img previews/gemini-and-claude-answers-in-one-pdf.webp | A PDF page with an answer from Gemini followed by an answer from Claude to the same question, each with its name | (max-width: 720px) 80vw, 420px}}</div>
  <div>
    <h2>Compare answers in one document</h2>
    <p>Ask two assistants the same question, import one answer and choose Add another conversation for the next. Each conversation gets a heading, and each answer keeps the name of the assistant that wrote it.</p>
    <p>You can move conversations up and down. If the same long answer is in two of them, it appears once and Exportly tells you.</p>
  </div>
</section>${faq([
      ['Do I need to give Exportly my password?', 'No. It never asks for an account with any assistant. It reads only what you share, paste or choose.'],
      ['Can Exportly open a private chat?', 'No. The address of a chat in your own account only works for you. Create a share link, or copy the text.'],
      ['Which formats besides PDF?', 'Word and Markdown. Markdown is the best choice for note apps such as Obsidian.'],
      ['Are equations and code kept?', 'Yes, for every assistant that writes them as LaTeX and Markdown. ChatGPT, Gemini and Claude do.']
    ])}`
  },
  {
    path: '/ai-study-notes', name: 'AI study notes', use: 'Key terms, topics and a revision summary',
    title: 'AI study notes: turn ChatGPT answers into notes | Exportly',
    description: 'Turn ChatGPT, Gemini or Claude answers into study notes with topics, key terms and a revision summary, or into a cheat sheet. Free PDF or Word file.',
    heading: 'Turn AI answers into study notes',
    lede: 'Exportly sorts a conversation into topics, key terms and a summary to revise from, using only the words that are in it. Free, with no account.',
    preset: { format: 'pdf', style: 'aesthetic', purpose: 'study' },
    pictures: ['templates/cheatsheet-statistics', 'templates/study-photosynthesis'],
    related: ['/chatgpt-to-pdf', '/ai-to-ebook', '/guides/chatgpt-answers-into-study-notes', '/guides/export-equations-from-chatgpt'],
    body: `
<section class="split wrap">
  <div class="sheets one">{{img templates/study-photosynthesis.webp | Study notes on photosynthesis with a reaction equation, a table of the two stages and a list of key terms | (max-width: 720px) 80vw, 420px}}</div>
  <div>
    <h2>How the notes are put together</h2>
    <dl>
      <div><dt>Topics</dt><dd>Your questions become headings, with the answer below. An overview moves to the front.</dd></div>
      <div><dt>Key terms</dt><dd>Lines that define a word in bold are collected in one list.</dd></div>
      <div><dt>Practice questions and summary</dt><dd>If the conversation has them, they go to the end.</dd></div>
      <div><dt>Revision summary</dt><dd>If it has no summary, the first sentence of each topic is repeated in a list.</dd></div>
    </dl>
    <p>No AI rewrites anything. This follows fixed rules in your browser, so the notes say what the answers said.</p>
  </div>
</section>
<section class="split text wrap">
  <h2>Ask for answers that make good notes</h2>
  <div>
    <p>The notes can only be as clear as the answers. This request gives Exportly something to sort:</p>
    <blockquote>
      <p>Explain [topic] for a first-year student. Use a heading for each idea. Define every technical term in bold, like this: <strong>Osmosis</strong> is … Give one worked example. End with five practice questions and a short summary.</p>
    </blockquote>
    <p>Ask follow-up questions in the same chat. Each one becomes a topic of its own.</p>
  </div>
</section>
<section class="split wrap">
  <div>
    <h2>Or a cheat sheet</h2>
    <p>Choose Cheat sheet under Document type for the days before an exam. Formulas are collected in a table at the start, long paragraphs are cut to their first sentence, and smaller margins fit more on a page. Exportly tells you how many paragraphs it cut.</p>
    <p>Check first whether your exam allows one.</p>
  </div>
  <div class="sheets one">{{img templates/cheatsheet-statistics.webp | A statistics cheat sheet with a table of formulas, a table of tests and a short piece of Python | (max-width: 720px) 80vw, 420px}}</div>
</section>
<section class="split text wrap">
  <h2>Check before you learn it</h2>
  <div>
    <p>AI assistants can be wrong and still sound certain. Compare definitions, dates and formulas with your textbook or lecture notes. Use Edit document to correct a mistake, so that you do not revise from it later.</p>
  </div>
</section>${faq([
      ['Can I make notes from several chats?', 'Yes. Import one, then choose Add another conversation. Each chat becomes a part of the notes.'],
      ['Can I add my own notes?', 'Yes. Edit document lets you add text and sections, and move them.'],
      ['Can I print them?', 'Yes. Choose A4 or Letter under Page settings. The styles Minimal and Academic use the least ink.'],
      ['Do the notes work in Obsidian or Notion?', 'Export them as Markdown. Both can import it.']
    ])}`
  },
  {
    path: '/ai-document-generator', name: 'AI document generator', use: 'Reports, proposals, papers and guides',
    title: 'AI document generator for reports and proposals | Exportly',
    description: 'Turn what ChatGPT, Gemini or Claude wrote into a finished report, proposal, research paper, guide or meeting notes. Edit it, then export PDF or Word.',
    heading: 'Make a finished document from an AI conversation',
    lede: 'Your assistant writes the draft. Exportly puts it in the order of a report, proposal, paper or guide and sets the pages. Free, with no account.',
    preset: { format: 'pdf', style: 'professional', purpose: 'business' },
    pictures: ['templates/meeting-weekly', 'templates/research-sleep', 'templates/business-quarter'],
    related: ['/chatgpt-to-word', '/ai-study-notes', '/guides/ai-conversations-to-reports', '/guides/organise-ai-research-notes'],
    body: `
<section class="documents wrap">
  <h2>What you can make</h2>
  <div class="row" tabindex="0" role="group" aria-label="Documents">
    <figure>{{img templates/business-quarter.webp | A quarterly business report with a summary, a table of revenue by region and recommendations | (max-width: 720px) 70vw, 290px}}<figcaption><h3>Business report</h3><p>Summary first, then background, findings, analysis and recommendations.</p></figcaption></figure>
    <figure>{{img templates/proposal-garden.webp | A project proposal with a problem statement, objectives, a solution and an implementation plan | (max-width: 720px) 70vw, 290px}}<figcaption><h3>Project proposal</h3><p>Problem, objectives, solution, scope, plan and expected outcomes.</p></figcaption></figure>
    <figure>{{img templates/research-sleep.webp | A short research paper with an abstract, methodology, an equation and a table of findings | (max-width: 720px) 70vw, 290px}}<figcaption><h3>Research paper</h3><p>Abstract, method, findings, discussion and a list of the links that were cited.</p></figcaption></figure>
    <figure>{{img templates/guide-server.webp | A technical guide with contents, prerequisites, numbered steps and commands | (max-width: 720px) 70vw, 290px}}<figcaption><h3>Technical guide</h3><p>Contents, requirements, steps in order and troubleshooting.</p></figcaption></figure>
  </div>
  <p>There are also types for meeting notes, study notes, ebooks and cheat sheets. Each has <a href="/#template-gallery">a template you can open and fill in</a>.</p>
</section>
<section class="split text wrap">
  <h2>What it does, and what it does not</h2>
  <div>
    <p>Many document generators write text for you. Exportly does not. It works with text you already have, by fixed rules, in your browser.</p>
    <ul>
      <li>It finds the parts of a document by their headings and puts them in order.</li>
      <li>It adjusts headings, so “TL;DR” becomes “Executive summary”.</li>
      <li>It tells you which parts are missing. It never invents a conclusion or a source.</li>
      <li>It lets you edit everything and go back to the original.</li>
    </ul>
  </div>
</section>
<section class="split text wrap">
  <h2>Headings to ask your assistant for</h2>
  <div>
    <p>Add the headings to your request, and the draft will fit the document type.</p>
    ${table(['Document', 'Ask for these headings'], [
      ['Business report', 'Executive summary, Background, Findings, Analysis, Recommendations, Conclusion'],
      ['Project proposal', 'Problem statement, Objectives, Proposed solution, Scope, Implementation plan, Expected outcomes'],
      ['Research paper', 'Abstract, Introduction, Methodology, Findings, Discussion, Conclusion, References'],
      ['Technical guide', 'Introduction, Prerequisites, one heading per step, Troubleshooting'],
      ['Meeting notes', 'Meeting information, Discussion, Decisions, Action items']
    ])}
  </div>
</section>${steps('From a draft to a document', [
      ['Import the draft', 'Paste a share link from ChatGPT or Gemini, or copy the text from any assistant.'],
      ['Choose the type', 'This page starts with Business report. Choose Change to pick another.'],
      ['Edit and export', 'Correct the facts and wording, pick a style, and export PDF or Word.']
    ])}${faq([
      ['Does Exportly use AI?', 'No. It arranges and sets text that an AI assistant, or you, wrote.'],
      ['Can I use my company’s template?', 'Export Word. The file uses Word’s own heading styles, so you can copy it into your template or change the styles once.'],
      ['Are the references checked?', 'No. AI assistants sometimes cite sources that do not exist. Open every link before you hand the document on.'],
      ['Who owns the document?', 'Exportly claims no rights to your text. Your assistant’s terms say what you may do with what it wrote.']
    ])}`
  },
  {
    path: '/ai-to-ebook', name: 'AI to ebook', use: 'A cover, contents and chapters',
    title: 'AI to ebook: turn AI answers into a book | Exportly',
    description: 'Turn answers from ChatGPT, Gemini or Claude into an ebook with a cover, contents and chapters. Edit it, then download a PDF or Word file for free.',
    heading: 'Turn AI answers into an ebook',
    lede: 'Exportly makes a cover, a contents page and a chapter from each answer. Edit it, then download a PDF or a Word file. Free, with no account.',
    preset: { format: 'pdf', style: 'ebook', purpose: 'ebook' },
    pictures: ['previews/ebook-chapter-page', 'previews/ebook-contents-page', 'previews/ebook-cover-page'],
    related: ['/ai-document-generator', '/chatgpt-to-word', '/guides/chatgpt-conversation-to-ebook', '/ai-study-notes'],
    body: `
<section class="documents wrap">
  <h2>What the book contains</h2>
  <div class="row three" tabindex="0" role="group" aria-label="Pages of an ebook">
    <figure>{{img previews/ebook-cover-page.webp | Ebook cover with the title Writing every day | (max-width: 720px) 70vw, 390px}}<figcaption><h3>A cover</h3><p>The title of your book, which you can change before you export.</p></figcaption></figure>
    <figure>{{img previews/ebook-contents-page.webp | Contents page listing chapters and sections with their page numbers | (max-width: 720px) 70vw, 390px}}<figcaption><h3>Contents</h3><p>Chapters and sections with page numbers. In the PDF you can click them.</p></figcaption></figure>
    <figure>{{img previews/ebook-chapter-page.webp | First page of the chapter Starting small, with two sections | (max-width: 720px) 70vw, 390px}}<figcaption><h3>Chapters</h3><p>Each one starts on a new page, on a smaller sheet that is easy to read on a tablet.</p></figcaption></figure>
  </div>
</section>
<section class="split text wrap">
  <h2>Build it from several chats</h2>
  <div>
    <p>Chapters can come from ChatGPT, Gemini and Claude alike. A long chat drifts, so it is easier to write each chapter in a chat of its own and put the book together here.</p>
    <ol>
      <li>Import the first chapter from its link or as text.</li>
      <li>Choose Add another conversation for each of the others.</li>
      <li>Use Up and Down to put them in order.</li>
      <li>Open Edit document to rename chapters, cut repetition and write an introduction.</li>
    </ol>
    <p>Your questions turn into chapter headings, so rename those that sound like chat. The guide <a href="/guides/chatgpt-conversation-to-ebook">How to turn ChatGPT conversations into an ebook</a> covers the writing itself.</p>
  </div>
</section>
<section class="split text wrap">
  <h2>Before you publish it</h2>
  <div>
    <p>Read the whole book once as a stranger would. Check every fact and quotation, because an assistant can make them up. Take out phrases that only make sense in a chat, such as “as mentioned above”.</p>
    <p>Shops have rules about AI. Amazon, for example, asks you to tell it about AI-generated text when you publish a Kindle book.</p>
  </div>
</section>${faq([
      ['Can I get an EPUB file?', 'Not from Exportly. Download the Word file and convert it with a program such as Calibre, or upload the Word file to a shop that accepts it.'],
      ['How long can the book be?', 'Up to 3 million characters, which is far more than a long novel. Very long books take a while to set.'],
      ['Can I add a cover picture?', 'Not yet. The cover shows the title. You can add a picture in the Word file.'],
      ['Can I use another style?', 'Yes. All six styles work with a cover, contents and chapters.']
    ])}`
  },
  {
    path: '/markdown-to-pdf', name: 'Markdown to PDF', use: 'A PDF or Word file from Markdown text or an .md file',
    title: 'Markdown to PDF: equations, tables and code | Exportly',
    description: 'Convert Markdown to a PDF or Word file with real pages. Tables, LaTeX equations, code colours and task lists work. Free, and made in your browser.',
    heading: 'Convert Markdown to PDF',
    lede: 'Paste Markdown or open an .md file, choose a style and download a PDF with proper pages. Free, with no account.',
    preset: { format: 'pdf', style: 'technical', import: 'text', details: 'none' },
    pictures: ['styles/academic', 'styles/minimal', 'styles/technical'],
    related: ['/chatgpt-to-pdf', '/chatgpt-to-word', '/word-counter', '/guides/export-equations-from-chatgpt'],
    body: `${steps('How to turn Markdown into a PDF', [
      ['Add the Markdown', 'Paste it, or choose an .md file. The first heading becomes the title of the document.'],
      ['Set the pages', 'Choose one of six styles. Under Page settings you find paper, font, text size, margins, header and page numbers.'],
      ['Download it', 'Export a PDF. The same document can also be a Word file.']])}
<section class="split text wrap">
  <h2>What Markdown it understands</h2>
  <div>
    <p>The Markdown that GitHub and most note apps use:</p>
    ${table(['You write', 'You get'], [
      ['<code># Title</code> to <code>###### Title</code>', 'Headings, PDF bookmarks and a table of contents if you want one'],
      ['<code>- item</code>, <code>1. item</code>, <code>- [x] done</code>', 'Lists inside lists, and task lists with boxes'],
      ['<code>| a | b |</code>', 'Tables that repeat their headings on the next page'],
      ['<code>\`\`\`python</code>', 'Code with colours for its language'],
      ['<code>$E = mc^2$</code> and <code>$$ ... $$</code>', 'Typeset equations, in Word as equations you can edit'],
      ['<code>![text](https://...)</code>', 'Pictures from the web, if their site allows it'],
      ['<code>&gt; quote</code>, <code>**bold**</code>, <code>[link](...)</code>', 'Quotes, emphasis and links that work in the PDF']])}
  </div>
</section>
<section class="split text wrap">
  <h2>What does not come along</h2>
  <div>
    <p>HTML inside the Markdown is not run, for safety. Pictures that are files on your computer, such as <code>![](images/plan.png)</code>, cannot be read from the text alone, so the document marks their place. The settings block between two <code>---</code> lines at the top of some files is left out, except for the title in it.</p>
  </div>
</section>${faq([
      ['Is my file uploaded?', 'No. The Markdown is read and the PDF is made in your browser. If the text links to pictures on the web, your browser loads them from there.'],
      ['Can I make a Word file instead?', 'Yes. Choose Word as the format. Headings, lists, tables and equations are real Word elements, so you can go on editing.'],
      ['How do I start a new page?', 'Turn on “Start each main section on a new page” under Page settings. Every top-level section then begins on its own page.'],
      ['Can I use my own CSS?', 'No. The document has one of six styles, and you can change the font, text size, margins and paper.'],
      ['Does the PDF have a watermark?', 'There is no watermark over the page. A small “Made with Exportly” line is in the footer beside the page number. Word files do not have it.']])}`
  }
];
