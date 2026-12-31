# JSON validator

Find out whether JSON is valid, and if not, what to change and where. Free, with no account.

## How to check JSON

1. Paste it or open a file: It is checked against the JSON standard, RFC 8259, while you type.
2. Read the message: It names the line and column and says what is missing or not allowed.
3. Go to the place: The button selects it in your text. Correct it, and the check runs again.

## The errors people meet most

**A comma after the last item**

`[1, 2, ]` is fine in JavaScript and Python, but not in JSON.

**Single quotes**

Names and text need double quotes: `{"name": "Ada"}`.

**Words from Python**

`True`, `False` and `None` are written `true`, `false` and `null`.

**Curly quotes**

Word processors and some chat apps replace straight quotes by curly ones when you copy code.

**Comments**

JSON has none. Some programs accept them in settings files, but other programs will refuse the file.

## Questions

### Why is a repeated name only a warning?

The standard says names should be unique, but does not forbid it. Most programs keep the last one and lose the others, so it is nearly always a mistake.

### Does it check a JSON Schema?

No. It checks whether the text is valid JSON, not whether it has the fields your program expects.

### Why does it show one error at a time?

After the first error, everything that follows is a guess. Correct it and you see the next one, if there is one.

### Is my data uploaded?

No. It is checked in your browser and never sent.

## Related

- [JSON formatter](https://exportly.pages.dev/json-formatter): Indent, sort or shorten JSON
- [Word counter](https://exportly.pages.dev/word-counter): Words, sentences and reading time
- [Character counter](https://exportly.pages.dev/character-counter): Characters, bytes and what still fits in a post

This page: https://exportly.pages.dev/json-validator
