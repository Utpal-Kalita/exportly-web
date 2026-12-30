/* The document styles, shared by the preview, the PDF and the Word file.
 * Sizes are points, colours hex without '#'. Nothing depends on colour alone, so black and
 * white prints lose nothing.
 *
 *   accent    title and headings; font.display sets them in another face
 *   question  how a person's message is set apart: 'panel' | 'rules' | 'edge' | 'plain'
 *   table     'grid' (all lines) | 'rules' (horizontal only) | 'soft' (no lines, every second row tinted)
 *   head      table header: 'tint' | 'fill' (dark, white text) | 'plain'
 *   code      'tint' | 'frame' (outlined, with a bar naming the language)
 *   band      a colour across the page behind the title, or the whole page of a cover
 *   panel     the colour behind a question, `note` behind a quote; without a note, quotes have a line
 *   attribution  size of the "Made with Exportly" line in the PDF footer, set in the `soft` colour
 *   prose     'spaced' | 'justified' | 'indented' (paragraphs run on, as in a book) */
const page = (width, height, top, bottom, side) => ({ width, height, top, bottom, side, content: width - 2 * side });
const a4 = (top, side) => page(595.28, 841.89, top, 71, side);

/* The line in the footer of PDFs. It is part of the page, never of the document's content. */
export const ATTRIBUTION = { text: 'Made with Exportly', url: 'https://exportly.pages.dev' };

const BASE = {
  font: { text: 'public-sans', mono: 'jetbrains-mono' },
  titleSpace: 0, titleGap: 34, track: -0.012, centred: false, headRule: false, radius: 3,
  question: 'panel', table: 'grid', head: 'tint', code: 'tint', prose: 'spaced',
  attribution: 7.25, band: null, note: null
};
const theme = (settings) => ({ ...BASE, panel: settings.tint, ...settings, font: { ...BASE.font, ...settings.font } });

export const THEMES = Object.fromEntries([
  theme({
    id: 'aesthetic', name: 'Aesthetic', use: 'Soft colours and generous type, for things you want to share',
    page: a4(74, 76), font: { text: 'figtree', display: 'bricolage-grotesque' },
    size: { title: 38, h1: 21, h2: 16, h3: 12.5, h4: 11, body: 11, small: 9, code: 8.75, table: 9.75 },
    leading: { title: 1.06, heading: 1.2, body: 1.6, code: 1.55, table: 1.42 },
    titleSpace: 22, titleGap: 34, track: -0.022, radius: 12, attribution: 7.5,
    ink: '30222B', soft: '6B5963', line: 'F6D5DB', tint: 'F6F3F8', accent: '86204A', link: '9B2553',
    band: 'F9DCE1', panel: 'E5EFE2', note: 'FDF2CF',
    syntax: { keyword: '9B2553', string: '35674A', number: '85500A', comment: '75666F', title: '45508F' },
    table: 'soft'
  }),
  theme({
    id: 'minimal', name: 'Minimal', use: 'Black, white and space',
    page: a4(76, 88),
    size: { title: 25, h1: 17, h2: 14, h3: 11.5, h4: 10.5, body: 10.5, small: 9, code: 8.75, table: 9.25 },
    leading: { title: 1.2, heading: 1.3, body: 1.6, code: 1.52, table: 1.42 },
    track: -0.018,
    ink: '1B1B1A', soft: '5C5B58', line: 'DAD9D6', tint: 'F5F5F4', accent: '1B1B1A', link: '1B1B1A',
    syntax: { keyword: '1B1B1A', string: '55534F', number: '1B1B1A', comment: '73716C', title: '1B1B1A' },
    question: 'plain', table: 'rules', head: 'plain'
  }),
  theme({
    id: 'professional', name: 'Professional', use: 'Reports for clients and colleagues',
    page: a4(70, 72), font: { text: 'source-sans-3' },
    size: { title: 28, h1: 18.5, h2: 15, h3: 12.5, h4: 11.5, body: 11, small: 9.5, code: 8.75, table: 10 },
    leading: { title: 1.14, heading: 1.25, body: 1.48, code: 1.5, table: 1.35 },
    headRule: true, titleGap: 26, radius: 0,
    ink: '1C222B', soft: '505B69', line: 'C3CAD3', tint: 'EFF2F6', accent: '16365F', link: '1D5296',
    syntax: { keyword: '16365F', string: '1B6440', number: '8A4306', comment: '5F6873', title: '1D5296' },
    question: 'edge', head: 'fill'
  }),
  theme({
    id: 'technical', name: 'Technical', use: 'Tutorials, notes and lots of code',
    page: a4(64, 60), font: { text: 'ibm-plex-sans', display: 'jetbrains-mono' },
    size: { title: 20, h1: 15, h2: 12.5, h3: 10.75, h4: 9.5, body: 10, small: 8.75, code: 8.75, table: 9 },
    leading: { title: 1.3, heading: 1.35, body: 1.52, code: 1.55, table: 1.38 },
    ink: '16191D', soft: '4C545E', line: 'C5CBD2', tint: 'F1F3F5', accent: '16191D', link: '1A4F9C',
    syntax: { keyword: '8A1C4A', string: '1B6440', number: '8A4306', comment: '5F6873', title: '1A4F9C' },
    track: -0.03, code: 'frame'
  }),
  theme({
    id: 'academic', name: 'Academic', use: 'Papers, coursework and proofs',
    page: a4(76, 92), font: { text: 'stix-two-text' },
    size: { title: 21, h1: 15, h2: 13, h3: 11.5, h4: 11, body: 11, small: 9.5, code: 8.25, table: 9.75 },
    leading: { title: 1.25, heading: 1.3, body: 1.42, code: 1.48, table: 1.32 },
    attribution: 7.75, centred: true, titleSpace: 18, titleGap: 30, track: 0, radius: 0,
    ink: '161616', soft: '505050', line: 'C9C9C9', tint: 'F5F5F5', accent: '161616', link: '1F3F77',
    syntax: { keyword: '161616', string: '4A4A4A', number: '161616', comment: '666666', title: '1F3F77' },
    question: 'rules', table: 'rules', head: 'plain', prose: 'justified'
  }),
  theme({
    id: 'ebook', name: 'Ebook', use: 'Long reads, on a smaller page',
    page: page(498.9, 708.66, 68, 66, 62), font: { text: 'source-serif-4' },
    size: { title: 30, h1: 19, h2: 15, h3: 12, h4: 11, body: 11, small: 9, code: 7.75, table: 9.25 },
    leading: { title: 1.12, heading: 1.22, body: 1.54, code: 1.5, table: 1.38 },
    titleSpace: 44, titleGap: 36,
    ink: '241F1B', soft: '615850', line: 'D3CABD', tint: 'F7F3EB', accent: '241F1B', link: '7C2D1C',
    syntax: { keyword: '241F1B', string: '7C2D1C', number: '6B4A00', comment: '6B645C', title: '27506B' },
    question: 'rules', table: 'rules', head: 'plain', prose: 'indented'
  })
].map((entry) => [entry.id, entry]));

/* Family names as Word shows them, what it falls back to, and its natural line height.
 * `headings`: only the bold is here, so it cannot set a whole text. */
export const FAMILIES = {
  'public-sans': { name: 'Public Sans', alt: 'Arial', family: 'swiss', line: 1.175 },
  figtree: { name: 'Figtree', alt: 'Arial', family: 'swiss', line: 1.2 },
  'bricolage-grotesque': { name: 'Bricolage Grotesque', alt: 'Arial', family: 'swiss', line: 1.2, headings: true },
  'source-sans-3': { name: 'Source Sans 3', alt: 'Calibri', family: 'swiss', line: 1.424 },
  'ibm-plex-sans': { name: 'IBM Plex Sans', alt: 'Arial', family: 'swiss', line: 1.3 },
  'stix-two-text': { name: 'STIX Two Text', alt: 'Times New Roman', family: 'roman', line: 1.25 },
  'source-serif-4': { name: 'Source Serif 4', alt: 'Georgia', family: 'roman', line: 1.371 },
  'jetbrains-mono': { name: 'JetBrains Mono', alt: 'Consolas', family: 'modern', line: 1.32 }
};
