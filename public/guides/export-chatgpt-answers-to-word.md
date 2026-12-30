# How to export ChatGPT answers to Word

Updated 30 December 2026

For a paragraph or two, copy and paste is fine. For an answer with tables, code or equations, a finished .docx file saves you the repairs. This guide covers both.

## Why pasted answers look wrong

ChatGPT writes in Markdown, a way to mark up plain text. Two asterisks around a word mean bold, and a line that starts with two number signs is a heading. The chat window shows the result. What reaches Word depends on how you copy.

- **The copy button** under an answer keeps the structure. Some programs show it as formatted text, others as the raw symbols.
- **Selecting with the mouse** takes what is on screen, including its fonts and colours, and may take buttons and labels too.

## Paste it cleanly

1. Click the copy button under the answer.
2. In Word, right-click where the text should go and choose Merge Formatting. The text takes the font of your document.
3. If you see asterisks and number signs, undo. Select the answer with the mouse, copy it, and paste again.

## Repair what is left

### Headings

Click in each heading and choose Heading 1 or Heading 2 on the Home tab. Bold text looks like a heading, but Word cannot put it in a table of contents.

### Tables that arrive as text

If a table comes in as lines with vertical bars, delete the line of dashes. Select the rest, then choose Insert, Table, Convert Text to Table, and enter | as the separator. Delete the empty columns at the sides.

### Code

Set it in a fixed-width font such as Consolas and turn off the spelling check for it. Otherwise Word may underline half of it and change straight quotes to curly ones, which breaks the code when somebody copies it.

### Equations

Raw code such as `\frac{a}{b}` is LaTeX. Word can read it: [see the steps](https://exportly.pages.dev/guides/export-equations-from-chatgpt).

## Or start with a Word file

The converter at the top of this page takes a share link or the copied text and returns a .docx file. [What each part becomes in Word](https://exportly.pages.dev/chatgpt-to-word) is on its own page. Headings use Word’s styles, tables are tables, and equations can be edited in Word. It pays off when an answer is longer than a page, or when you want several answers in one file.

Picture: First page of a Word document made from a ChatGPT answer, with a heading, an equation, a table and code

A Word file from Exportly, opened in LibreOffice

## Before you send it

- Search for “As an AI”, “Certainly” and “Would you like me to”. Such lines are easy to miss.
- Check that numbered lists did not start again at 1 halfway through.
- Open the file on another computer if the layout matters. A missing font changes the pages.

## Related

- [ChatGPT to Word](https://exportly.pages.dev/chatgpt-to-word): A .docx file you can edit, with real equations
- [How to export mathematical equations from ChatGPT](https://exportly.pages.dev/guides/export-equations-from-chatgpt): LaTeX into Word, Google Docs and PDF
- [How to turn AI conversations into professional reports](https://exportly.pages.dev/guides/ai-conversations-to-reports): Lead with the decision, check the figures

This page: https://exportly.pages.dev/guides/export-chatgpt-answers-to-word
