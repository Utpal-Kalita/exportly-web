# Convert Markdown to PDF

Paste Markdown or open an .md file, choose a style and download a PDF with proper pages. Free, with no account.

## How to turn Markdown into a PDF

1. Add the Markdown: Paste it, or choose an .md file. The first heading becomes the title of the document.
2. Set the pages: Choose one of six styles. Under Page settings you find paper, font, text size, margins, header and page numbers.
3. Download it: Export a PDF. The same document can also be a Word file.

## What Markdown it understands

The Markdown that GitHub and most note apps use:

| You write | You get |
| --- | --- |
| `# Title` to `###### Title` | Headings, PDF bookmarks and a table of contents if you want one |
| `- item`, `1. item`, `- [x] done` | Lists inside lists, and task lists with boxes |
| `| a | b |` | Tables that repeat their headings on the next page |
| ````python` | Code with colours for its language |
| `$E = mc^2$` and `$$ ... $$` | Typeset equations, in Word as equations you can edit |
| `![text](https://...)` | Pictures from the web, if their site allows it |
| `> quote`, `**bold**`, `[link](...)` | Quotes, emphasis and links that work in the PDF |

## What does not come along

HTML inside the Markdown is not run, for safety. Pictures that are files on your computer, such as `![](images/plan.png)`, cannot be read from the text alone, so the document marks their place. The settings block between two `---` lines at the top of some files is left out, except for the title in it.

## Questions

### Is my file uploaded?

No. The Markdown is read and the PDF is made in your browser. If the text links to pictures on the web, your browser loads them from there.

### Can I make a Word file instead?

Yes. Choose Word as the format. Headings, lists, tables and equations are real Word elements, so you can go on editing.

### How do I start a new page?

Turn on “Start each main section on a new page” under Page settings. Every top-level section then begins on its own page.

### Can I use my own CSS?

No. The document has one of six styles, and you can change the font, text size, margins and paper.

### Does the PDF have a watermark?

There is no watermark over the page. A small “Made with Exportly” line is in the footer beside the page number. Word files do not have it.

## Related

- [ChatGPT to PDF](https://exportly.pages.dev/chatgpt-to-pdf): A PDF with real pages from a share link
- [ChatGPT to Word](https://exportly.pages.dev/chatgpt-to-word): A .docx file you can edit, with real equations
- [Word counter](https://exportly.pages.dev/word-counter): Words, sentences and reading time
- [How to export mathematical equations from ChatGPT](https://exportly.pages.dev/guides/export-equations-from-chatgpt): LaTeX into Word, Google Docs and PDF

This page: https://exportly.pages.dev/markdown-to-pdf
