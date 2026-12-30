# How to export mathematical equations from ChatGPT

Updated 30 December 2026

ChatGPT writes equations as LaTeX code. Copy the code, not the picture of it on screen. Word can turn it into an equation with Alt+= and Convert. For a whole page of mathematics, export a document that does this for you.

## Get the LaTeX code

Use the copy button under the answer. In the copied text, equations stand between marks such as `$`, `$$`, `\(` or `\[`. If you only see the finished equation, ask: “Give me the LaTeX for each equation in a code block.”

Do not select an equation on screen with the mouse. Fractions and exponents often fall apart, and *x*² arrives as x2.

## One equation into Word

1. Press Alt+= to insert an equation. On a Mac it is Control+=.
2. On the Equation tab, choose LaTeX.
3. Paste the code without the dollar signs or brackets around it.
4. Choose Convert, then Professional.

Try it with the quadratic formula:

```
x = \frac{-b \pm \sqrt{b^2-4ac}}{2a}
```

Microsoft [lists what Word understands](https://support.microsoft.com/en-us/office/linear-format-equations-using-unicodemath-and-latex-in-word-2e00618d-b1fd-49d8-8cb4-8d17f25754f8).

## Many equations at once

With ten or more equations, doing this by hand gets slow, and it is easy to miss one. [Exportly’s Word export](https://exportly.pages.dev/chatgpt-to-word) converts all of them into equations you can edit. [The PDF export](https://exportly.pages.dev/chatgpt-to-pdf) typesets them.

Picture: A Gaussian integral, a rotation matrix, a standard deviation and the quadratic formula, typeset by Exportly

Equations from a page exported with Exportly

## Google Docs

Google Docs has its own equation editor, but at the time of writing it does not take in a whole LaTeX equation. Either type short equations there, or insert them as pictures. If the document is mostly mathematics, make a PDF or a Word file instead.

## A LaTeX document

Paste the code straight in. Most equations need the package `amsmath`, and chemical formulas written with `\ce{}` need `mhchem`.

## When something looks wrong

| What you see | Why | What to do |
| --- | --- | --- |
| Dollar signs around the text | They mark LaTeX and are not part of it | Remove them before you paste into Word |
| x2 instead of x² | Copied from the screen | Use the copy button |
| Square brackets around an equation | The backslash in \[ was lost | Copy again with the copy button |
| A matrix in one line | The program does not know \begin{bmatrix} | Insert a matrix in Word, or use an export |
| Red code in the document | A mistake in the LaTeX | Ask ChatGPT to correct that equation |

## Check the mathematics too

An equation can be typeset perfectly and still be wrong. Put in simple numbers, or compare it with a textbook, before you build on it.

## Related

- [ChatGPT to Word](https://exportly.pages.dev/chatgpt-to-word): A .docx file you can edit, with real equations
- [ChatGPT to PDF](https://exportly.pages.dev/chatgpt-to-pdf): A PDF with real pages from a share link
- [How to export ChatGPT answers to Word](https://exportly.pages.dev/guides/export-chatgpt-answers-to-word): Fix pasted text by hand, or skip that step

This page: https://exportly.pages.dev/guides/export-equations-from-chatgpt
