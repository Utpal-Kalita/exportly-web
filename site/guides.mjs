/* The guides. Written by hand, each to answer one question properly. `updated` is the day the text last changed. */
import { table } from './table.mjs';


export const GUIDES = [
  {
    path: '/guides/save-chatgpt-conversation-as-pdf', updated: '2026-12-30',
    preset: { format: 'pdf', style: 'professional' },
    tool: ['Convert your chat to PDF here', 'Paste the share link, or copy an answer and use Pasted text. The PDF is made in your browser.'],
    title: 'How to save a ChatGPT conversation as a PDF | Exportly',
    heading: 'How to save a ChatGPT conversation as a PDF',
    description: 'Five ways to save a ChatGPT conversation as a PDF, from printing the page to a full data export, with what each one keeps and when to use it.',
    use: 'Five ways compared, including ChatGPT’s own',
    related: ['/chatgpt-to-pdf', '/guides/save-ai-conversations', '/guides/export-chatgpt-answers-to-word'],
    body: `
<p class="answer">For a quick record, print the page and choose Save as PDF. For a document you want to read again or give to someone, convert the share link, which you can do on this page. For everything you ever asked, use ChatGPT’s data export.</p>
<h2>Convert a chat step by step</h2>
<ol>
<li>Open the conversation in ChatGPT and choose Share. Create the link and copy it.</li>
<li>Paste it into the field above and choose Import conversation.</li>
<li>Look through the pages. Change the title, pick a style, and use Edit document to leave out parts you do not need.</li>
<li>Choose Export PDF, then Download.</li>
</ol>
<figure>{{img previews/chatgpt-chat-in-exportly-before-pdf-export.webp | A ChatGPT conversation in Exportly: the pages on the left, the title, document type, style and format on the right | (max-width: 760px) 100vw, 720px}}<figcaption>After the import: the pages on the left, your choices on the right</figcaption></figure>
<p>The result is laid out as a document: a title, page numbers, table headings that repeat, and equations that are typeset.</p>
<p>A share link can be opened by anyone who has it. For a chat with private details, do not make one. Use the copy button under the answer and paste the text under Pasted text instead. If you did make a link, you can delete it afterwards: in ChatGPT, open Settings, then Data controls, then Shared links.</p>
<h2>All five ways compared</h2>
${table(['Way', 'Good for', 'Weak point'], [
  ['Convert the share link', 'A document to read, print or hand in', 'The link is public while it exists'],
  ['Print the page', 'A quick record of one chat', 'Looks like the chat window'],
  ['Deep research download', 'Reports from deep research', 'Only for those reports'],
  ['Copy to a word processor', 'A single answer you want to rewrite', 'Formatting needs repair'],
  ['Data export', 'A backup of every chat', 'Can take days, and is not a PDF']
])}
<h2>Print the page</h2>
<ol>
<li>Open the conversation in a browser on a computer.</li>
<li>Scroll from the top to the bottom, so that all messages are loaded.</li>
<li>Press Ctrl+P, or Cmd+P on a Mac.</li>
<li>Choose Save as PDF as the printer, and save.</li>
</ol>
<p>Look through the preview before you save. Wide tables and long lines of code can be cut off at the edge, and a page can end in the middle of an equation. Landscape paper or a smaller scale often helps.</p>
<h2>Download a deep research report</h2>
<p>Reports from ChatGPT’s deep research have a download of their own. OpenAI’s <a href="https://help.openai.com/en/articles/10500283-deep-research-in-chatgpt">help page</a> lists PDF, Word and Markdown. If your chat is such a report, start there. Ordinary chats do not have this.</p>
<h2>Copy into Word or Google Docs</h2>
<p>Use the copy button under an answer, paste it into your word processor and save as PDF from there. This makes sense when you plan to rewrite the text anyway. Expect to fix equations and tables. <a href="/guides/export-chatgpt-answers-to-word">Another guide</a> shows how.</p>
<h2>Export all your data</h2>
<p>In Settings, open Data controls and choose Export data. OpenAI <a href="https://help.openai.com/en/articles/7260999-exporting-your-chatgpt-history-and-data">says</a> it can take up to seven days, and the download link works for 24 hours. You get a ZIP file with all your chats, not a PDF for each.</p>
<p>To make a PDF of one of them, choose that ZIP file under File at the top of this page and pick the conversation.</p>
<h2>What gets lost</h2>
<p>Pictures are the usual gap. A shared chat does not contain the files you uploaded or the pictures ChatGPT made. If one matters, save it separately while you still have the chat open.</p>`
  },
  {
    path: '/guides/export-chatgpt-answers-to-word', updated: '2026-12-30',
    preset: { format: 'docx', style: 'professional' },
    tool: ['Get the answer as a Word file', 'Paste a share link or the copied text. You get a .docx file with real headings, tables and equations.'],
    title: 'How to export ChatGPT answers to Word | Exportly',
    heading: 'How to export ChatGPT answers to Word',
    description: 'Paste ChatGPT answers into Word without stray symbols. How to fix headings, tables, code and equations by hand, and when to use a .docx file instead.',
    use: 'Fix pasted text by hand, or skip that step',
    related: ['/chatgpt-to-word', '/guides/export-equations-from-chatgpt', '/guides/ai-conversations-to-reports'],
    body: `
<p class="answer">For a paragraph or two, copy and paste is fine. For an answer with tables, code or equations, a finished .docx file saves you the repairs. This guide covers both.</p>
<h2>Why pasted answers look wrong</h2>
<p>ChatGPT writes in Markdown, a way to mark up plain text. Two asterisks around a word mean bold, and a line that starts with two number signs is a heading. The chat window shows the result. What reaches Word depends on how you copy.</p>
<ul>
<li><strong>The copy button</strong> under an answer keeps the structure. Some programs show it as formatted text, others as the raw symbols.</li>
<li><strong>Selecting with the mouse</strong> takes what is on screen, including its fonts and colours, and may take buttons and labels too.</li>
</ul>
<h2>Paste it cleanly</h2>
<ol>
<li>Click the copy button under the answer.</li>
<li>In Word, right-click where the text should go and choose Merge Formatting. The text takes the font of your document.</li>
<li>If you see asterisks and number signs, undo. Select the answer with the mouse, copy it, and paste again.</li>
</ol>
<h2>Repair what is left</h2>
<h3>Headings</h3>
<p>Click in each heading and choose Heading 1 or Heading 2 on the Home tab. Bold text looks like a heading, but Word cannot put it in a table of contents.</p>
<h3>Tables that arrive as text</h3>
<p>If a table comes in as lines with vertical bars, delete the line of dashes. Select the rest, then choose Insert, Table, Convert Text to Table, and enter | as the separator. Delete the empty columns at the sides.</p>
<h3>Code</h3>
<p>Set it in a fixed-width font such as Consolas and turn off the spelling check for it. Otherwise Word may underline half of it and change straight quotes to curly ones, which breaks the code when somebody copies it.</p>
<h3>Equations</h3>
<p>Raw code such as <code>\\frac{a}{b}</code> is LaTeX. Word can read it: <a href="/guides/export-equations-from-chatgpt">see the steps</a>.</p>
<h2>Or start with a Word file</h2>
<p>The converter at the top of this page takes a share link or the copied text and returns a .docx file. <a href="/chatgpt-to-word">What each part becomes in Word</a> is on its own page. Headings use Word’s styles, tables are tables, and equations can be edited in Word. It pays off when an answer is longer than a page, or when you want several answers in one file.</p>
<figure>{{img previews/chatgpt-answer-in-word-document.webp | First page of a Word document made from a ChatGPT answer, with a heading, an equation, a table and code | (max-width: 760px) 100vw, 720px}}<figcaption>A Word file from Exportly, opened in LibreOffice</figcaption></figure>
<h2>Before you send it</h2>
<ul>
<li>Search for “As an AI”, “Certainly” and “Would you like me to”. Such lines are easy to miss.</li>
<li>Check that numbered lists did not start again at 1 halfway through.</li>
<li>Open the file on another computer if the layout matters. A missing font changes the pages.</li>
</ul>`
  },
  {
    path: '/guides/chatgpt-answers-into-study-notes', updated: '2026-12-30',
    preset: { format: 'pdf', style: 'aesthetic', purpose: 'study' },
    tool: ['Turn your chat into study notes', 'Paste the share link or the text of your chat. The parts are sorted into topics, key terms and a summary.'],
    title: 'How to turn ChatGPT answers into study notes | Exportly',
    heading: 'How to turn ChatGPT answers into study notes',
    description: 'A simple method for study notes from ChatGPT: ask in a structure you can revise from, check the facts, cut the text, and test yourself with it.',
    use: 'A method you can revise from',
    related: ['/ai-study-notes', '/guides/organise-ai-research-notes', '/guides/export-equations-from-chatgpt'],
    body: `
<p class="answer">Ask one topic at a time in a fixed structure, check the answer against your course, cut it down in your own words, and leave questions you can test yourself with. Saving the chat as it is feels productive, but you will hardly read it again.</p>
<h2>1. Ask in a structure</h2>
<p>Start a new chat for each topic of your course and give it the level and the limits:</p>
<blockquote><p>I am revising [topic] for a first-year [subject] exam. Explain it under headings, one idea each. Define every technical term in bold. Give one worked example with all steps. End with five practice questions, without answers.</p></blockquote>
<p>Paste the learning goals from your syllabus if you have them. Otherwise the answer covers what is usually taught, not what you will be asked.</p>
<h2>2. Check it against your course</h2>
<p>An assistant can get a sign, a date or a definition wrong and sound just as sure. Compare three things with your textbook or slides: definitions, formulas and the notation. Your teacher may use another symbol for the same thing, and notes in the wrong notation confuse you later.</p>
<h2>3. Cut it down</h2>
<p>Answers from an assistant are wordy. For each heading, keep:</p>
<ul>
<li>the definition,</li>
<li>one sentence on why it matters or how it works,</li>
<li>one example,</li>
<li>the mistake you would make.</li>
</ul>
<p>Write the last one yourself. Shortening the text is not a chore on the way to the notes. Deciding what matters is a good part of the learning.</p>
<h2>4. Turn it into questions</h2>
<p>Recalling something from memory helps you keep it far more than reading it again. Put the practice questions at the end of the notes, and answer them on paper before you look up. Then ask the assistant for the answers and compare.</p>
<h2>5. Make it a document</h2>
<p>Notes that stay in a chat get buried. You can copy them into a notebook app, or paste the chat into the field at the top of this page. <a href="/ai-study-notes">Exportly’s study notes</a> put the topics in order, collect the bold definitions in a list of key terms, and move the practice questions and summary to the end. They use only words from the chat, so do the checking and cutting there or in the editor.</p>
<figure>{{img templates/study-photosynthesis.webp | Study notes on photosynthesis with topics, an equation, a table and key terms | (max-width: 760px) 100vw, 720px}}<figcaption>One topic as study notes, from the example in Exportly</figcaption></figure>
<h2>A plan for one topic</h2>
${table(['When', 'What', 'Time'], [
  ['Day 1', 'Ask, check and cut', '40 minutes'],
  ['Day 2', 'Answer the questions from memory', '10 minutes'],
  ['Day 5', 'Answer them again, and mark what you missed', '10 minutes'],
  ['Before the exam', 'Only the marked parts', '5 minutes']
])}
<p>The exact days matter less than coming back more than once.</p>
<h2>A word on honesty</h2>
<p>Notes for yourself are rarely a problem. Handing in text from an assistant may be. Check the rules of your course before you use any of it in an assignment.</p>`
  },
  {
    path: '/guides/chatgpt-conversation-to-ebook', updated: '2026-12-30',
    preset: { format: 'pdf', style: 'ebook', purpose: 'ebook' },
    tool: ['Set your chapters as a book', 'Paste the first chapter here. You can add the others after the import.'],
    title: 'How to turn ChatGPT conversations into an ebook | Exportly',
    heading: 'How to turn ChatGPT conversations into an ebook',
    description: 'Plan an ebook with ChatGPT, write it chapter by chapter, edit out the repetition and check the facts, then make a PDF, Word or EPUB file from it.',
    use: 'From an outline to a finished file',
    related: ['/ai-to-ebook', '/guides/ai-conversations-to-reports', '/ai-document-generator'],
    body: `
<p class="answer">Write the outline yourself, use one chat for each chapter, edit the whole text by hand, and only then think about the file. Most of the work is editing. A long chat with a cover on top is not yet a book.</p>
<h2>1. Decide what the reader can do afterwards</h2>
<p>Finish this sentence: “After this book, the reader can …”. If you cannot, the assistant cannot either, and you get a general text that says a little about everything.</p>
<h2>2. Write the outline</h2>
<p>List six to ten chapters, each with one sentence on what it adds. Ask ChatGPT to criticise the list instead of writing it: what is missing, what overlaps, what comes too early. You know your readers. It does not.</p>
<h2>3. Use one chat for each chapter</h2>
<p>In a very long chat, early details fade and the text starts to repeat itself. For every chapter, open a new chat and paste in:</p>
<ul>
<li>the outline, so that it knows what other chapters cover,</li>
<li>who the reader is and what they already know,</li>
<li>a page of your own writing as an example of the tone,</li>
<li>your notes, stories and figures for this chapter.</li>
</ul>
<p>The last point decides whether the book is worth reading. Without your own material, anybody could get the same text for free.</p>
<h2>4. Edit it as one text</h2>
<p>Put the chapters together and read them in order. Look for these:</p>
<ul>
<li>The same example in two chapters.</li>
<li>Openings such as “In today’s world” and endings that repeat the chapter.</li>
<li>Lists where a paragraph would explain more.</li>
<li>Different words for the same thing.</li>
<li>Facts, quotations and studies. Find the source of each one, or take it out.</li>
</ul>
<h2>5. Choose the file</h2>
${table(['File', 'Use it for'], [
  ['PDF', 'Sending it to readers or selling it on your own site. Every page looks the same everywhere.'],
  ['Word', 'An editor, a proofreader, or a shop that takes manuscripts.'],
  ['EPUB', 'Ebook readers. The text adapts to the screen.']
])}
<p><a href="/ai-to-ebook">Exportly</a> makes the PDF and the Word file: it combines several chats, starts each chapter on a new page and adds a cover and contents. It does not make EPUB. For that, convert the Word file with a program such as Calibre, and check the result on a reader.</p>
<figure>{{img previews/ebook-chapter-page.webp | First page of an ebook chapter with two sections, in the Ebook style | (max-width: 760px) 100vw, 720px}}<figcaption>A chapter page in the Ebook style</figcaption></figure>
<h2>6. Check the rules</h2>
<p>Read the terms of your assistant on what you may do with its text. In some countries, text that a machine wrote alone may have no copyright protection, which is one more reason to put in your own work. Shops may also ask: Amazon wants to know about AI-generated text when you publish a Kindle book.</p>`
  },
  {
    path: '/guides/save-ai-conversations', updated: '2026-12-30',
    preset: { format: 'pdf', style: 'minimal' },
    tool: ['Save a chat now', 'Paste a share link or copied text, or open the ZIP file of your data export under File.'],
    title: 'How to save AI conversations for later | Exportly',
    heading: 'How to save AI conversations for future reference',
    description: 'Chats and share links can disappear. How to back up ChatGPT, Claude and Gemini conversations, which format to keep, and how to find them again.',
    use: 'Backups for ChatGPT, Claude and Gemini',
    related: ['/ai-to-pdf', '/guides/organise-ai-research-notes', '/guides/save-chatgpt-conversation-as-pdf'],
    body: `
<p class="answer">Keep the few chats that matter as PDF or Markdown files in your own folders, and ask each service for a full export once in a while. Do not rely on share links or on the chat history alone.</p>
<h2>What can go wrong</h2>
<ul>
<li>You delete a chat, or lose access to the account. OpenAI <a href="https://help.openai.com/en/articles/7260999-exporting-your-chatgpt-history-and-data">says</a> an export cannot bring back deleted chats.</li>
<li>A share link stops working. Google <a href="https://support.google.com/gemini/answer/13743730">deletes public Gemini links after six months</a> by default.</li>
<li>You change jobs, and the chats stay in the company’s account.</li>
</ul>
<h2>Save single chats that matter</h2>
<p>Do it when the chat is finished and you still know why it was useful. Ask yourself whether you would look for it again in a year. For most chats the answer is no, and that is fine.</p>
${table(['Format', 'Keep it for'], [
  ['PDF', 'Reading, printing and sending. It looks the same in ten years.'],
  ['Markdown', 'Note apps, searching and reuse. It is plain text, so any program can open it.'],
  ['Word', 'Text you will go on working with.']
])}
<p><a href="/ai-to-pdf">Exportly</a> makes all three from a ChatGPT or Gemini link, or from copied text. If you are not sure, keep a PDF to read and a Markdown file to search.</p>
<h2>Back up everything</h2>
<h3>ChatGPT</h3>
<p>Settings, Data controls, Export data. The export can take up to seven days to arrive, and its link works for 24 hours. Business and Enterprise accounts may not have this option.</p>
<h3>Claude</h3>
<p>Settings, Privacy, Export data, on the web or in the desktop app. The mobile apps do not offer it. The link also expires after 24 hours. The export <a href="https://support.claude.com/en/articles/9450526-export-your-claude-data">leaves out</a> files you uploaded and the contents of artifacts, so save those one by one.</p>
<h3>Gemini</h3>
<p>Go to Google Takeout and <a href="https://support.google.com/gemini/answer/16920332">select your Gemini data</a>. It comes as an archive.</p>
<p>These exports are made for computers, not for reading. Exportly opens the ones from ChatGPT and Claude: choose the ZIP file, search for a chat and make a document from it. That happens on your device.</p>
<h2>Find it again</h2>
<p>Name files by date and question, for example <code>2026-12-30 lease or buy a car.pdf</code>. They sort themselves, and the question is what you will remember. Add one line at the top with what you decided.</p>
<h2>Keep private things private</h2>
<p>A saved chat can contain more about you than you expect. Read through it before you put it in a shared folder. When you no longer need a share link, delete it.</p>`
  },
  {
    path: '/guides/organise-ai-research-notes', updated: '2026-12-30',
    preset: { format: 'md', style: 'minimal' },
    tool: ['Save an answer as Markdown', 'Paste a share link or the copied answer, and get a file for Obsidian, Notion or another note app.'],
    title: 'How to organise AI-generated research notes | Exportly',
    heading: 'How to organise AI-generated research notes',
    description: 'A system for research notes from ChatGPT, Claude and Gemini: separate claims from sources, mark what you have checked, and keep one note per question.',
    use: 'Separate what you know from what you were told',
    related: ['/ai-document-generator', '/guides/ai-conversations-to-reports', '/ai-to-pdf'],
    body: `
<p class="answer">Keep one note for each question, not for each chat. Mark every claim as checked or unchecked, and store the source next to it. An assistant’s answer is a lead to follow, never a source to cite.</p>
<h2>One note per question</h2>
<p>Chats follow the order in which you thought of things. A month later you will look for an answer, not for a Tuesday. Give each note a question as its title, such as “Does a shorter week reduce sick leave?”, and collect there what several chats and papers say about it.</p>
<h2>Four parts for every note</h2>
${table(['Part', 'What goes in'], [
  ['Answer so far', 'Two or three sentences in your own words. Rewrite them when you learn more.'],
  ['Evidence', 'Claims with their source and a mark: checked or not checked.'],
  ['Open questions', 'What you still need to find out.'],
  ['Trail', 'The assistant, the date and the request you used.']
])}
<h2>Check claims in this order</h2>
<ol>
<li><strong>Does the source exist?</strong> Search for the exact title. Assistants sometimes produce references that look real and are not.</li>
<li><strong>Does it say that?</strong> Open it and find the passage. A real paper can be cited for something it does not claim.</li>
<li><strong>Is it still true?</strong> Look at the date, and for newer work that cites it.</li>
</ol>
<p>Delete claims that fail. If you keep them “for later”, they find their way into your text.</p>
<h2>Compare assistants with care</h2>
<p>Asking ChatGPT, Gemini and Claude the same question shows you where they differ, and those are the points to check first. It is not a vote. They learned from much of the same text, so three equal answers can be wrong together.</p>
<p>To read answers side by side, <a href="/ai-to-pdf">import them into one document</a>. Each keeps the name of its assistant.</p>
<h2>Where to keep the notes</h2>
<p>Use what you already open every day. A folder of Word files works. Note apps such as Obsidian and Notion can import Markdown, which Exportly also makes. For papers, use a reference manager such as Zotero, and put only its citation in the note.</p>
<h2>From notes to a paper</h2>
<p>When the answers at the top of your notes fit together, you have an outline. Exportly’s <a href="/ai-document-generator">research paper type</a> puts text with headings in the usual order and tells you which parts are missing. It lists the links it finds as references, but it does not check them. That part stays with you.</p>
<p>Many journals and universities ask you to say how you used AI. The trail in your notes gives you the details.</p>`
  },
  {
    path: '/guides/export-equations-from-chatgpt', updated: '2026-12-30',
    preset: { format: 'docx', style: 'academic' },
    tool: ['Convert the equations in your chat', 'Paste a share link, or the text from the copy button. You get a Word file in which you can edit each equation.'],
    title: 'How to export equations from ChatGPT to Word or PDF | Exportly',
    heading: 'How to export mathematical equations from ChatGPT',
    description: 'Get equations from ChatGPT into Word, Google Docs, LaTeX or a PDF without broken symbols. Includes the Word steps for LaTeX and a list of common errors.',
    use: 'LaTeX into Word, Google Docs and PDF',
    related: ['/chatgpt-to-word', '/chatgpt-to-pdf', '/guides/export-chatgpt-answers-to-word'],
    body: `
<p class="answer">ChatGPT writes equations as LaTeX code. Copy the code, not the picture of it on screen. Word can turn it into an equation with Alt+= and Convert. For a whole page of mathematics, export a document that does this for you.</p>
<h2>Get the LaTeX code</h2>
<p>Use the copy button under the answer. In the copied text, equations stand between marks such as <code>$</code>, <code>$$</code>, <code>\\(</code> or <code>\\[</code>. If you only see the finished equation, ask: “Give me the LaTeX for each equation in a code block.”</p>
<p>Do not select an equation on screen with the mouse. Fractions and exponents often fall apart, and <em>x</em>² arrives as x2.</p>
<h2>One equation into Word</h2>
<ol>
<li>Press Alt+= to insert an equation. On a Mac it is Control+=.</li>
<li>On the Equation tab, choose LaTeX.</li>
<li>Paste the code without the dollar signs or brackets around it.</li>
<li>Choose Convert, then Professional.</li>
</ol>
<p>Try it with the quadratic formula:</p>
<pre><code>x = \\frac{-b \\pm \\sqrt{b^2-4ac}}{2a}</code></pre>
<p>Microsoft <a href="https://support.microsoft.com/en-us/office/linear-format-equations-using-unicodemath-and-latex-in-word-2e00618d-b1fd-49d8-8cb4-8d17f25754f8">lists what Word understands</a>.</p>
<h2>Many equations at once</h2>
<p>With ten or more equations, doing this by hand gets slow, and it is easy to miss one. <a href="/chatgpt-to-word">Exportly’s Word export</a> converts all of them into equations you can edit. <a href="/chatgpt-to-pdf">The PDF export</a> typesets them.</p>
<figure>{{img proof/maths.webp | A Gaussian integral, a rotation matrix, a standard deviation and the quadratic formula, typeset by Exportly | (max-width: 760px) 100vw, 720px}}<figcaption>Equations from a page exported with Exportly</figcaption></figure>
<h2>Google Docs</h2>
<p>Google Docs has its own equation editor, but at the time of writing it does not take in a whole LaTeX equation. Either type short equations there, or insert them as pictures. If the document is mostly mathematics, make a PDF or a Word file instead.</p>
<h2>A LaTeX document</h2>
<p>Paste the code straight in. Most equations need the package <code>amsmath</code>, and chemical formulas written with <code>\\ce{}</code> need <code>mhchem</code>.</p>
<h2>When something looks wrong</h2>
${table(['What you see', 'Why', 'What to do'], [
  ['Dollar signs around the text', 'They mark LaTeX and are not part of it', 'Remove them before you paste into Word'],
  ['x2 instead of x²', 'Copied from the screen', 'Use the copy button'],
  ['Square brackets around an equation', 'The backslash in \\[ was lost', 'Copy again with the copy button'],
  ['A matrix in one line', 'The program does not know \\begin{bmatrix}', 'Insert a matrix in Word, or use an export'],
  ['Red code in the document', 'A mistake in the LaTeX', 'Ask ChatGPT to correct that equation']
])}
<h2>Check the mathematics too</h2>
<p>An equation can be typeset perfectly and still be wrong. Put in simple numbers, or compare it with a textbook, before you build on it.</p>`
  },
  {
    path: '/guides/ai-conversations-to-reports', updated: '2026-12-30',
    preset: { format: 'pdf', style: 'professional', purpose: 'business' },
    tool: ['Put your chat in the order of a report', 'Paste a share link or the copied text. The summary goes first, and you see which parts are missing.'],
    title: 'How to turn AI conversations into reports | Exportly',
    heading: 'How to turn AI conversations into professional reports',
    description: 'Turn a ChatGPT, Claude or Gemini chat into a report people act on: lead with the decision, cut chat phrases, check the figures and lay it out well.',
    use: 'Lead with the decision, check the figures',
    related: ['/ai-document-generator', '/chatgpt-to-word', '/guides/organise-ai-research-notes'],
    body: `
<p class="answer">A chat follows your questions. A report follows the reader’s: what should I do, why, and what does it cost? Put the recommendation first, keep only what supports it, and check every number yourself.</p>
<h2>1. Name the reader and the decision</h2>
<p>Write one line before you start: “This report helps [person] decide [what] by [date].” Everything that does not serve that line can go. That is usually half of the chat.</p>
<h2>2. Put it in the right order</h2>
${table(['Part', 'Question it answers'], [
  ['Executive summary', 'What do you recommend, and what does it cost or bring?'],
  ['Background', 'Why are we looking at this now?'],
  ['Findings', 'What did you find out?'],
  ['Analysis', 'What does it mean for us?'],
  ['Recommendations', 'Who does what, by when?']
])}
<p>You can ask the assistant to sort its own answers under these headings. Say that it must not add anything that is not in the chat, and compare the result with the original.</p>
<h2>3. Take out the chat</h2>
<ul>
<li>Remove greetings, offers of help and “as mentioned earlier”.</li>
<li>Turn vague words into figures. “Significantly faster” means nothing until you write “two days instead of five”.</li>
<li>Use a table when you compare more than two things in more than two ways.</li>
<li>Give every table and figure a sentence that says what to see in it.</li>
</ul>
<h2>4. Check every number</h2>
<p>Go through the report and mark each figure, name and date. For each one, find where it came from. If the answer is “the assistant said so”, look it up or take it out. Add up the totals again. One wrong sum on page two costs you the reader’s trust in the rest.</p>
<h2>5. Mind what you paste</h2>
<p>Before you put customer data or internal figures into an assistant, ask what your company allows. The same goes for share links, because anyone who has one can open it.</p>
<h2>6. Lay it out</h2>
<p>A report needs a title, page numbers, headings that can be scanned and tables that do not break. In Word, use heading styles and one font. Or paste the chat at the top of this page. <a href="/ai-document-generator">Exportly’s document generator</a> starts with the type Business report: it puts the summary first, sorts the parts by their headings and tells you which are missing. Export Word if colleagues will edit it, and PDF if it is final.</p>
<figure>{{img templates/business-quarter.webp | Quarterly report with an executive summary, background, a table of findings and recommendations | (max-width: 760px) 100vw, 720px}}<figcaption>A business report, from the example in Exportly</figcaption></figure>
<h2>The last look</h2>
<p>Read only the headings and the summary. If somebody could decide from those alone, the report is done.</p>`
  }
];
