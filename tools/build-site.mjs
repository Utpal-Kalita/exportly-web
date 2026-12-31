/* Writes every HTML page, sitemap.xml, robots.txt and the web app manifest from site/. Run by build.mjs. */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { catalogue, llms, skill, toMarkdown } from '../site/agents.mjs';
import { ANALYTICS, CONTACT, ORIGIN, VERIFY } from '../site/config.mjs';
import { GUIDES } from '../site/guides.mjs';
import { LANDING, faq, steps } from '../site/landing.mjs';
import { CATEGORIES, TOOLS } from '../site/tools.mjs';
import { inspectImage } from '../src/images.js';

const site = (name) => readFileSync(new URL(`../site/${name}`, import.meta.url), 'utf8').trimEnd();
const picture = (path) => new URL(`../public/assets/site/${path}`, import.meta.url);
const escape = (text) => text.replace(/&(?!\w+;)/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');

/* {{img path | alt | sizes | first}} -> an <img> with its real size, a smaller version for phones and lazy loading */
function img(path, alt = '', sizes = '', when = '') {
  const { width, height } = inspectImage(readFileSync(picture(path)));
  const small = path.replace(/\.webp$/, '-320.webp');
  let set = '';
  if (sizes && width > 320) try { readFileSync(picture(small)); set = ` srcset="/assets/site/${small} 320w, /assets/site/${path} ${width}w" sizes="${sizes}"`; } catch (err) { /* there is only one size */ }
  return `<img src="/assets/site/${path}"${set} alt="${escape(alt)}" width="${width}" height="${height}"${when === 'first' ? '' : ' loading="lazy"'} decoding="async">`;
}
const fill = (html) => html.replaceAll('{{address}}', CONTACT).replaceAll('{{contact}}', `<a href="mailto:${CONTACT}">${CONTACT}</a>`).replace(/\{\{img ([^}]+)\}\}/g, (_, given) => img(...given.split('|').map((part) => part.trim())));

/* ---- structured data: only what the page itself says ---- */

const ORGANIZATION = { '@type': 'Organization', '@id': `${ORIGIN}/#organization`, name: 'Exportly', url: `${ORIGIN}/`, logo: `${ORIGIN}/assets/site/icon-512.png`, contactPoint: { '@type': 'ContactPoint', contactType: 'customer support', email: CONTACT } };
const WEBSITE = { '@type': 'WebSite', '@id': `${ORIGIN}/#website`, name: 'Exportly', url: `${ORIGIN}/`, inLanguage: 'en', publisher: { '@id': ORGANIZATION['@id'] } };
const APP = {
  '@type': ['SoftwareApplication', 'WebApplication'], '@id': `${ORIGIN}/#app`, name: 'Exportly', url: `${ORIGIN}/`,
  description: 'Free tools that turn ideas and AI conversations into useful documents.',
  applicationCategory: 'BusinessApplication', operatingSystem: 'Any', browserRequirements: 'Requires JavaScript',
  isAccessibleForFree: true, offers: { '@type': 'Offer', price: 0, priceCurrency: 'USD' },
  featureList: ['Import from ChatGPT and Gemini share links', 'Import from copied text and data exports', 'Export to PDF, Word and Markdown', 'Six document styles', 'Editing before export'],
  image: `${ORIGIN}/assets/site/social/exportly.jpg`, publisher: { '@id': ORGANIZATION['@id'] }
};
const crumbs = (...steps) => ({ '@type': 'BreadcrumbList', itemListElement: steps.map(([name, path], i) => ({ '@type': 'ListItem', position: i + 1, name, item: ORIGIN + path })) });
const data = (...graph) => `<script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', '@graph': graph }).replace(/</g, '\\u003c')}</script>`;

/* ---- the frame of every page ---- */

const TOOL_POLICY = "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; font-src 'self'; img-src 'self' blob: data:; connect-src 'self' https:; frame-src 'self'; manifest-src 'self'; base-uri 'self'; form-action 'none'";
const TEXT_POLICY = "default-src 'none'; script-src 'self'; style-src 'self'; font-src 'self'; img-src 'self'; connect-src 'self'; worker-src 'self'; manifest-src 'self'; base-uri 'self'; form-action 'none'";
const allowAnalytics = (policy) => (ANALYTICS ? policy.replace("script-src 'self'", "script-src 'self' https://static.cloudflareinsights.com").replace("connect-src 'self'", "connect-src 'self' https://cloudflareinsights.com") : policy);

const markdownOf = (path) => `${path === '/' ? '/index' : path}.md`;

function head({ path, script, title, description, social, type = 'website', index = true, tool = false, blob = false, scripts = [], structured = '', updated }) {
  const address = ORIGIN + path;
  const image = `${ORIGIN}/assets/site/social/${social}.jpg`;
  const shared = title.replace(/ \| Exportly$/, '');
  return `<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="${allowAnalytics(tool ? TOOL_POLICY : blob ? TEXT_POLICY.replace("img-src 'self'", "img-src 'self' blob:") : TEXT_POLICY)}">
<title>${escape(title)}</title>
${index ? `<meta name="description" content="${escape(description)}">
<meta name="robots" content="index,follow,max-image-preview:large">
<link rel="canonical" href="${address}">
<link rel="alternate" type="text/markdown" href="${markdownOf(path)}">
<meta property="og:type" content="${type}">
<meta property="og:site_name" content="Exportly">
<meta property="og:locale" content="en">
<meta property="og:url" content="${address}">
<meta property="og:title" content="${escape(shared)}">
<meta property="og:description" content="${escape(description)}">
<meta property="og:image" content="${image}">
<meta property="og:image:type" content="image/jpeg">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="${escape(`Exportly: ${shared}`)}">${updated ? `
<meta property="article:modified_time" content="${updated}">` : ''}
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${escape(shared)}">
<meta name="twitter:description" content="${escape(description)}">
<meta name="twitter:image" content="${image}">` : '<meta name="robots" content="noindex">'}
<meta name="theme-color" content="#131517">
<link rel="icon" href="/favicon.ico" sizes="48x48">
<link rel="icon" href="/assets/site/mark.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="/assets/site/icon-180.png">
<link rel="manifest" href="/site.webmanifest">
<link rel="ai-catalog" href="/.well-known/ai-catalog.json">
<link rel="preload" href="/assets/site/instrument-sans-latin-600-normal.woff2" as="font" type="font/woff2" crossorigin>
<link rel="preload" href="/assets/site/instrument-sans-latin-400-normal.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="/assets/site/site.css">
<script type="module" src="/assets/site/menu.js"></script>${tool ? '\n<script type="module" src="/assets/app/app.js"></script>' : ''}${[script, ...scripts].filter(Boolean).map((src) => `\n<script type="module" src="${src}"></script>`).join('')}${ANALYTICS ? `
<script type="module" src="https://static.cloudflareinsights.com/beacon.min.js" data-cf-beacon='${JSON.stringify({ token: ANALYTICS })}'></script>` : ''}${path === '/' && VERIFY.google ? `
<meta name="google-site-verification" content="${escape(VERIFY.google)}">` : ''}${path === '/' && VERIFY.bing ? `
<meta name="msvalidate.01" content="${escape(VERIFY.bing)}">` : ''}${structured ? `\n${structured}` : ''}
</head>`;
}

const BRAND = '<a class="brand" href="/"><img src="/assets/site/mark.svg" alt="" width="30" height="30">Exportly</a>';
const SHIELD = '<svg viewBox="0 0 16 16" width="15" height="15" aria-hidden="true"><path d="M8 1.2 2.8 3.1v4.2c0 3.3 2.1 6 5.2 7.5 3.1-1.5 5.2-4.2 5.2-7.5V3.1z" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"/></svg>';
const header = (home) => {
  const to = home ? '' : '/';
  return `<div class="dark">
<header class="nav wrap">
  ${BRAND}
  <button type="button" class="plain" id="menu" aria-expanded="false" aria-controls="site-nav">Menu</button>
  <nav id="site-nav" aria-label="Main">
    <a href="/tools">All tools</a>
    <a href="${to}#template-gallery">Templates</a>
    <a href="/guides">Guides</a>
    <a href="${to}#faq">FAQ</a>
  </nav>
  <a class="private" href="${home ? '#privacy' : '/privacy'}">${SHIELD}Made in your browser</a>
</header>
</div>`;
};
const link = ({ path, name }) => `<a href="${path}">${name}</a>`;
const footer = (home) => {
  const to = home ? '' : '/';
  return `<footer class="dark">
  <div class="wrap">
    ${BRAND}
    <nav aria-label="Tools">${TOOLS.filter(({ pick }) => pick).map(link).join('')}<a href="/tools">All tools</a></nav>
    <nav aria-label="Product"><a href="${to}#styles">Styles</a><a href="${to}#template-gallery">Templates</a><a href="${to}#how">How it works</a><a href="/guides">Guides</a></nav>
    <nav aria-label="About"><a href="/privacy">Privacy policy</a><a href="/terms">Terms of service</a><a href="/contact">Contact us</a></nav>
    <p>Exportly is independent and not affiliated with OpenAI, Anthropic or Google. ChatGPT is a trademark of OpenAI, Claude of Anthropic and Gemini of Google.</p>
  </div>
</footer>`;
};

/* ---- lists of tools ---- */

const STAR = '<svg viewBox="0 0 20 20" width="20" height="20" aria-hidden="true"><path d="m10 2.6 2.3 4.7 5.2.8-3.8 3.6.9 5.2-4.6-2.4-4.6 2.4.9-5.2L2.5 8.1l5.2-.8z" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/></svg>';
const toolItem = (tool, { star = true, hidden = false } = {}) => `
      <li data-words="${escape(tool.words)}"${hidden ? ' hidden' : ''}><a href="${tool.path}">${tool.name}</a>${tool.fresh ? ' <em>New</em>' : ''}<span>${tool.use}</span>${star ? `<button type="button" data-star="${tool.path}" aria-pressed="false" aria-label="Save ${tool.name}">${STAR}</button>` : ''}</li>`;
const quick = () => `
<form id="quick" role="search">
  <div class="quick-field"><label for="quick-search">Find a tool</label>
  <input id="quick-search" type="search" placeholder="Try “Word” or “JSON”" autocomplete="off" spellcheck="false">
  <p>Or <a href="#tool">import a conversation</a> right away.</p></div>
  <div class="quick-list">
    <h2 id="quick-heading" aria-live="polite">Start with one of these</h2>
    <ul>${TOOLS.map((tool) => toolItem(tool, { star: false, hidden: !tool.pick })).join('')}
    </ul>
    <p id="quick-none" hidden>We do not have that yet. <a href="/contact">Tell us what you need</a>.</p>
  </div>
</form>`;
const directory = (search, level = 'h3') => `
<div id="directory">${search ? `
  <div class="filters">
    <div><label class="hidden" for="directory-search">Search the tools</label><input id="directory-search" type="search" placeholder="Search the tools" autocomplete="off" spellcheck="false"></div>
    <div role="group" aria-label="Category"><button type="button" data-category="" aria-pressed="true">All</button>${Object.entries(CATEGORIES).map(([id, [name]]) => `<button type="button" data-category="${id}" aria-pressed="false">${name}</button>`).join('')}</div>
    <p id="directory-count" role="status">${TOOLS.length} tools</p>
  </div>` : ''}
  <section id="yours" class="tool-group" aria-labelledby="yours-title" hidden>
    <div><${level} id="yours-title">Your tools</${level}><p>Saved and recently used. Only this browser knows them.</p><button type="button" class="plain" id="forget">Clear this list</button></div>
    <ul></ul>
  </section>${Object.entries(CATEGORIES).map(([id, [name, text]]) => `
  <section class="tool-group" data-group="${id}" aria-labelledby="group-${id}">
    <div><${level} id="group-${id}">${name}</${level}><p>${text}</p></div>
    <ul>${TOOLS.filter(({ category }) => category === id).map((tool) => toolItem(tool)).join('')}
    </ul>
  </section>`).join('')}${search ? `
  <p id="directory-none" hidden>We do not have that yet. <a href="/contact">Tell us what you need</a>, and it may be next.</p>` : ''}
</div>`;
/* Above a tool: where it belongs, and what a visitor can do with the page itself. */
const toolBar = ({ path, name }) => `<div class="tool-bar wrap">
  <nav class="crumbs" aria-label="Breadcrumb"><span><a href="/">Exportly</a> / </span><a href="/tools">Tools</a> / ${name}</nav>
  <div data-actions="${path}"><button type="button" class="plain" aria-pressed="false">Save</button><button type="button" class="plain" aria-live="polite">Copy link</button></div>
</div>`;

const PAGES = [...TOOLS, ...GUIDES.map((guide) => ({ ...guide, name: guide.heading }))];
const related = (paths) => `
<section class="related wrap">
  <h2>Related</h2>
  <ul>${paths.map((path) => {
    const page = PAGES.find((entry) => entry.path === path);
    if (!page) throw new Error(`There is no page ${path}`);
    return `
    <li>${link(page)}<span>${page.use}</span></li>`;
  }).join('')}
  </ul>
</section>`;

/* A page with the tool on it. */
function toolPage({ path, heading, lede, pictures = [], preset = {}, about, home = false, opening = '', className = '', intro, bar = '', form = (html) => html, ...meta }) {
  const attributes = Object.entries(preset).map(([key, value]) => ` data-${key}="${value}"`).join('');
  return `<!doctype html>
<html lang="en" data-plan="free">
${head({ path, tool: true, ...meta })}
<body${className}${attributes}>
<a class="skip" href="#tool">Skip to the export tool</a>
${header(home)}

<main>${opening}
<div class="dark">
${bar}<div id="tool" class="hero wrap" data-step="import">
  <div class="intro">
    ${intro || `<h1>${heading}</h1>
    <p class="lede">${lede}</p>`}
  </div>

${form(site('import.html'))}

${pictures.length ? `  <div class="fan${pictures.length === 1 ? ' one' : ''}" aria-hidden="true">
${pictures.map((name) => `    ${img(`${name}.webp`, '', '(max-width: 1020px) 46vw, 480px', home ? '' : 'first')}`).join('\n')}
  </div>
` : ''}
${site('workspace.html')}
</div>
</div>

<div id="about">${fill(about)}
</div>
</main>

${footer(home)}

${site('dialogs.html')}
</body>
</html>
`;
}

/* A page of text. */
const textPage = ({ main, className = 'legal', ...meta }) => `<!doctype html>
<html lang="en">
${head(meta)}
<body>
<a class="skip" href="#text">Skip to the text</a>
${header(false)}
<main id="text">
<div class="wrap ${className}">
${fill(main)}
</div>${meta.after || ''}
</main>
${footer(false)}
</body>
</html>
`;

/* The import form for Markdown: text first, and words that fit. */
function markdownForm(html) {
  const swap = (from, to) => { if (!html.includes(from)) throw new Error(`site/import.html has no ${from}`); html = html.replace(from, to); };
  const tab = (id) => new RegExp(`\\n      <button type="button" role="tab" id="tab-${id}"[^\\n]*`).exec(html)[0];
  const share = tab('link');
  swap(share, '');
  swap(tab('file'), tab('file') + share.replace('aria-selected="true"', 'aria-selected="false" tabindex="-1"'));
  swap('id="tab-text" aria-controls="panel-text" aria-selected="false" tabindex="-1">Pasted text', 'id="tab-text" aria-controls="panel-text" aria-selected="true">Markdown');
  swap('aria-labelledby="tab-link">', 'aria-labelledby="tab-link" hidden>');
  swap('aria-labelledby="tab-text" hidden>', 'aria-labelledby="tab-text">');
  swap('for="text">Conversation or answer', 'for="text">Markdown');
  swap(/placeholder="Paste an answer[^"]*"/.exec(html)[0], 'placeholder="Paste or type Markdown here. Start with a line like: # My title"');
  swap('The data export from ChatGPT or Claude (.zip or .json), or any .md or .txt file. It is read on your device.', 'An .md or .txt file. It is read on your device.');
  swap('aria-label="Import a conversation"', 'aria-label="Add Markdown"');
  swap('Import conversation</button>', 'Make the document</button>');
  return html;
}

/* A small tool: the interface, how to use it, what is worth knowing, questions and related tools. */
const utilityPage = (tool) => `<!doctype html>
<html lang="en" data-plan="free">
${head({
    ...tool, social: slug(tool.path), script: '/assets/app/tool.js',
    structured: data({
      '@type': 'WebApplication', '@id': `${ORIGIN}${tool.path}#app`, name: tool.heading, url: ORIGIN + tool.path, description: tool.description, applicationCategory: 'UtilitiesApplication',
      operatingSystem: 'Any', browserRequirements: 'Requires JavaScript', isAccessibleForFree: true, offers: { '@type': 'Offer', price: 0, priceCurrency: 'USD' }, publisher: { '@id': ORGANIZATION['@id'] }
    }, toolCrumbs(tool), ORGANIZATION)
  })}
<body class="utility">
<a class="skip" href="#utility">Skip to the tool</a>
${header(false)}
<main>
${toolBar(tool)}
<div id="opening" class="wrap">
  <h1>${tool.heading}</h1>
  <p class="lede">${tool.lede}</p>
</div>
<noscript><p class="wrap">This tool works in your browser, so it needs JavaScript. Turn it on in your browser settings, then reload this page.</p></noscript>
<section id="utility" class="wrap" data-tool="${tool.ui}"${tool.ui.startsWith('pdf-') ? ' data-files' : ''} aria-label="${tool.name}">${tool.page}
</section>
<div id="about">${steps(...tool.steps)}${tool.body}${faq(tool.faq)}${related(tool.related)}
</div>
</main>
${footer(false)}
</body>
</html>
`;
const toolCrumbs = ({ path, name }) => crumbs(['Exportly', '/'], ['Tools', '/tools'], [name, path]);

const day = (date) => new Date(`${date}T12:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
const slug = (path) => path.split('/').pop();

/* A guide: the answer, then the converter, then the rest. An import puts the document in place of the article. */
function guidePage(guide) {
  const { path, heading, description, updated, preset, tool: [title, text] } = guide;
  const cut = guide.body.indexOf('</p>') + 4; // the first paragraph is the short answer
  return toolPage({
    ...guide, type: 'article', social: slug(path), className: ' class="guide"',
    structured: data(
      { '@type': 'Article', headline: heading, description, datePublished: guide.published || updated, dateModified: updated, inLanguage: 'en', image: `${ORIGIN}/assets/site/social/${slug(path)}.jpg`, mainEntityOfPage: ORIGIN + path, author: { '@id': ORGANIZATION['@id'] }, publisher: { '@id': ORGANIZATION['@id'] } },
      crumbs(['Exportly', '/'], ['Guides', '/guides'], [heading, path]), ORGANIZATION),
    opening: `
<div id="opening" class="wrap article">
<nav class="crumbs" aria-label="Breadcrumb"><a href="/">Exportly</a> / <a href="/guides">Guides</a></nav>
<h1>${heading}</h1>
<p class="date">Updated <time datetime="${updated}">${day(updated)}</time></p>${guide.body.slice(0, cut)}
</div>
`,
    intro: `<h2>${title}</h2>
    <p>${text}</p>`,
    about: `
<div class="wrap article">${guide.body.slice(cut)}
</div>${related(guide.related)}`
  });
}

/* The text of a page without its frame and the tool. */
function markdown(page) {
  const [, lede = ''] = page.match(/<p class="lede">([\s\S]*?)<\/p>/) || [];
  const [, about] = page.match(/<div id="about">([\s\S]*)<\/div>\s*<\/main>/) || [];
  const [, h1] = page.match(/<h1>([\s\S]*?)<\/h1>/);
  const [, address] = page.match(/<link rel="canonical" href="([^"]+)">/);
  const [, opening] = page.match(/<div id="opening"[^>]*>([\s\S]*?)<\/div>/) || [];
  const main = about ? `${opening ? opening.replace(/<nav[\s\S]*?<\/nav>/, '') : `<h1>${h1}</h1><p>${lede}</p>`}${about.replace(/<fieldset[\s\S]*?<\/fieldset>/g, '')}` : page.match(/<main id="text">([\s\S]*)<\/main>/)[1].replace(/<nav class="crumbs"[\s\S]*?<\/nav>/, '');
  return `${toMarkdown(main)}\nThis page: ${address}\n`;
}

export function pages() {
  const html = {
    'index.html': toolPage({
      path: '/', home: true, social: 'exportly', className: ' class="home"', scripts: ['/assets/app/directory.js'],
      title: 'Free document tools for AI conversations | Exportly',
      description: 'Free tools that turn your ideas and AI conversations into useful documents: ChatGPT to PDF and Word, Markdown to PDF, study notes, counters and JSON.',
      pictures: ['styles/technical', 'styles/professional', 'styles/aesthetic'],
      structured: data(WEBSITE, ORGANIZATION, APP),
      opening: `
<div id="opening" class="wrap"><div>
  <h1>Free tools to turn your ideas and AI conversations into useful documents</h1>
  <p class="lede">Make a PDF from a chat, study notes from an answer or a clean file from Markdown. Free, with no account, and made in your browser.</p>
</div>${quick()}
</div>
`,
      intro: `<h2>Your AI chats, beautifully documented</h2>
    <p class="lede">Paste a ChatGPT or Gemini link, or text copied from Claude. Choose a style, edit the text and download a PDF, Word or Markdown file.</p>`,
      about: `\n${site('home.html').replace('{{directory}}', () => directory(false))}`
    }),
    'tools.html': `<!doctype html>
<html lang="en">
${head({
    path: '/tools', social: 'tools', script: '/assets/app/directory.js', title: 'All free tools: documents, AI, text and data | Exportly',
    description: 'Every Exportly tool in one place: export AI chats to PDF and Word, convert Markdown, make study notes, count words and check JSON. Free, without an account.',
    structured: data(crumbs(['Exportly', '/'], ['Tools', '/tools']), { '@type': 'ItemList', name: 'Exportly tools', numberOfItems: TOOLS.length, itemListElement: TOOLS.map(({ path, name }, i) => ({ '@type': 'ListItem', position: i + 1, name, url: ORIGIN + path })) })
  })}
<body class="directory">
<a class="skip" href="#directory">Skip to the tools</a>
${header(false)}
<main id="text">
<div class="wrap">
<nav class="crumbs" aria-label="Breadcrumb"><a href="/">Exportly</a> / Tools</nav>
<h1>All tools</h1>
<p class="lede">They are free, need no account and make your files in your browser.</p>
${directory(true, 'h2')}
</div>
</main>
${footer(false)}
</body>
</html>
`,
    ...Object.fromEntries(LANDING.map((page) => [`${slug(page.path)}.html`, toolPage({
      ...page, social: slug(page.path), about: page.body + related(page.related), bar: `${toolBar(page)}\n`, form: page.preset.import === 'text' ? markdownForm : undefined,
      structured: data({ '@type': 'WebPage', '@id': ORIGIN + page.path, url: ORIGIN + page.path, name: page.heading, description: page.description, inLanguage: 'en', isPartOf: { '@id': WEBSITE['@id'] }, about: { '@id': APP['@id'] } }, toolCrumbs(page), WEBSITE, ORGANIZATION, APP)
    })])),
    ...Object.fromEntries(TOOLS.filter(({ ui }) => ui).map((tool) => [`${slug(tool.path)}.html`, utilityPage(tool)])),
    'guides.html': textPage({
      path: '/guides', social: 'guides', title: 'Guides: save and reuse AI conversations | Exportly',
      description: 'Practical guides to saving, organising and reusing what ChatGPT, Gemini and Claude write: PDF, Word, equations, study notes, reports and ebooks.',
      structured: data(crumbs(['Exportly', '/'], ['Guides', '/guides'])), className: 'guides',
      main: `<nav class="crumbs" aria-label="Breadcrumb"><a href="/">Exportly</a> / Guides</nav>
<h1>Guides</h1>
<p>How to save what AI assistants write, and make something useful of it.</p>
<ul>${GUIDES.map(({ path, heading, description }) => `
<li><h2><a href="${path}">${heading}</a></h2><p>${description}</p></li>`).join('')}
</ul>`
    }),
    ...Object.fromEntries(GUIDES.map((guide) => [`guides/${slug(guide.path)}.html`, guidePage(guide)])),
    'contact.html': textPage({
      path: '/contact', social: 'exportly', script: '/assets/site/contact.js', title: 'Contact and feedback | Exportly',
      description: 'Ask a question about Exportly, report a problem with an import or export, or send feedback. Use the form or write an email.', main: site('contact.html')
    }),
    'privacy.html': textPage({
      path: '/privacy', social: 'exportly', title: 'Privacy policy | Exportly', description: 'What Exportly does with your conversations: what stays in your browser, what passes through the server, and what other companies receive.',
      main: ANALYTICS ? site('privacy.html').replace('no accounts, no analytics and no cookies', 'no accounts and no cookies').replace('</ul>\n<h2>Share links', '<li>Cloudflare Web Analytics counts page views and loading times, without cookies. It receives the address of the page, the site you came from, and your browser and country. It never receives your conversations or documents.</li>\n</ul>\n<h2>Share links') : site('privacy.html')
    }),
    'terms.html': textPage({ path: '/terms', social: 'exportly', title: 'Terms of service | Exportly', description: 'The terms for using Exportly, a free tool that turns conversations with AI assistants into documents.', main: site('terms.html') }),
    '404.html': textPage({
      path: '/404', index: false, title: 'Page not found | Exportly',
      main: `<h1>Page not found</h1>
<p>There is nothing at this address. It may have been typed or copied incorrectly.</p>
<p><a class="primary" href="/">Go to Exportly</a></p>`
    })
  };
  const listed = ['/', '/tools', ...TOOLS.map(({ path }) => path), '/guides', ...GUIDES.map(({ path }) => path), '/contact', '/privacy', '/terms'];
  const changed = (path) => GUIDES.find((guide) => guide.path === path)?.updated;
  return {
    ...html,
    ...Object.fromEntries(Object.entries(html).filter(([name]) => name !== '404.html').map(([name, page]) => [name.replace(/html$/, 'md'), markdown(page)])),
    'llms.txt': llms(TOOLS, GUIDES),
    'skill.md': skill(LANDING),
    '.well-known/ai-catalog.json': catalogue(),
    'sitemap.xml': `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${listed.map((path) => `  <url><loc>${ORIGIN}${path}</loc>${changed(path) ? `<lastmod>${changed(path)}</lastmod>` : ''}</url>`).join('\n')}
</urlset>
`,
    'robots.txt': `User-agent: *
Allow: /
Disallow: /api/

# For AI assistants: ${ORIGIN}/llms.txt
Sitemap: ${ORIGIN}/sitemap.xml
`,
    'site.webmanifest': `${JSON.stringify({
      name: 'Exportly', short_name: 'Exportly', description: APP.description, start_url: '/', display: 'browser', background_color: '#131517', theme_color: '#131517',
      icons: [192, 512].map((size) => ({ src: `/assets/site/icon-${size}.png`, sizes: `${size}x${size}`, type: 'image/png' }))
    }, null, 2)}\n`
  };
}

export const SOCIAL = [
  { name: 'exportly', heading: 'Free tools to turn ideas and AI chats into documents', pictures: ['styles/technical', 'styles/professional', 'styles/aesthetic'] },
  ...LANDING.map(({ path, heading, pictures }) => ({ name: slug(path), heading, pictures })),
  { name: 'tools', heading: 'All free tools: documents, AI, text and data', pictures: ['styles/minimal'] },
  ...TOOLS.filter(({ ui }) => ui).map(({ path, heading, use }) => ({ name: slug(path), heading, text: use, pictures: [] })),
  { name: 'guides', heading: 'Guides to saving and reusing AI conversations', pictures: ['styles/minimal'] },
  ...GUIDES.map(({ path, heading, related: [first] }) => ({ name: slug(path), heading, pictures: LANDING.find((page) => page.path === first)?.pictures.slice(-1) || ['styles/minimal'] }))
];

export const publicFile = (name) => fileURLToPath(new URL(`../public/${name}`, import.meta.url));
