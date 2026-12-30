/* Writes every HTML page, sitemap.xml, robots.txt and the web app manifest from site/. Run by build.mjs. */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { catalogue, llms, skill, toMarkdown } from '../site/agents.mjs';
import { ANALYTICS, CONTACT, ORIGIN, VERIFY } from '../site/config.mjs';
import { GUIDES } from '../site/guides.mjs';
import { LANDING } from '../site/landing.mjs';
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
  description: 'Turns conversations with ChatGPT, Gemini and Claude into PDF, Word and Markdown documents.',
  applicationCategory: 'BusinessApplication', operatingSystem: 'Any', browserRequirements: 'Requires JavaScript',
  isAccessibleForFree: true, offers: { '@type': 'Offer', price: 0, priceCurrency: 'USD' },
  featureList: ['Import from ChatGPT and Gemini share links', 'Import from copied text and data exports', 'Export to PDF, Word and Markdown', 'Six document styles', 'Editing before export'],
  image: `${ORIGIN}/assets/site/social/exportly.jpg`, publisher: { '@id': ORGANIZATION['@id'] }
};
const crumbs = (...steps) => ({ '@type': 'BreadcrumbList', itemListElement: steps.map(([name, path], i) => ({ '@type': 'ListItem', position: i + 1, name, item: ORIGIN + path })) });
const data = (...graph) => `<script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', '@graph': graph }).replace(/</g, '\\u003c')}</script>`;

/* ---- the frame of every page ---- */

const TOOL_POLICY = "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; font-src 'self'; img-src 'self' blob: data:; connect-src 'self' https:; frame-src 'self'; manifest-src 'self'; base-uri 'self'; form-action 'none'";
const TEXT_POLICY = "default-src 'none'; script-src 'self'; style-src 'self'; font-src 'self'; img-src 'self'; connect-src 'self'; manifest-src 'self'; base-uri 'self'; form-action 'none'";
const allowAnalytics = (policy) => (ANALYTICS ? policy.replace("script-src 'self'", "script-src 'self' https://static.cloudflareinsights.com").replace("connect-src 'self'", "connect-src 'self' https://cloudflareinsights.com") : policy);

const markdownOf = (path) => `${path === '/' ? '/index' : path}.md`;

function head({ path, script, title, description, social, type = 'website', index = true, tool = false, structured = '', updated }) {
  const address = ORIGIN + path;
  const image = `${ORIGIN}/assets/site/social/${social}.jpg`;
  const shared = title.replace(/ \| Exportly$/, '');
  return `<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="${allowAnalytics(tool ? TOOL_POLICY : TEXT_POLICY)}">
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
<script type="module" src="/assets/site/menu.js"></script>${tool ? '\n<script type="module" src="/assets/app/app.js"></script>' : ''}${script ? `\n<script type="module" src="${script}"></script>` : ''}${ANALYTICS ? `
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
    <a href="${to}#how">How it works</a>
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
    <nav aria-label="Uses">${LANDING.map(link).join('')}</nav>
    <nav aria-label="Product"><a href="${to}#styles">Styles</a><a href="${to}#template-gallery">Templates</a><a href="${to}#features">Features</a><a href="/guides">Guides</a></nav>
    <nav aria-label="About"><a href="/privacy">Privacy policy</a><a href="/terms">Terms of service</a><a href="/contact">Contact us</a></nav>
    <p>Exportly is independent and not affiliated with OpenAI, Anthropic or Google. ChatGPT is a trademark of OpenAI, Claude of Anthropic and Gemini of Google.</p>
  </div>
</footer>`;
};

const PAGES = [...LANDING, ...GUIDES.map((guide) => ({ ...guide, name: guide.heading }))];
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
function toolPage({ path, heading, lede, pictures = [], preset = {}, about, home = false, opening = '', className = '', intro, ...meta }) {
  const attributes = Object.entries(preset).map(([key, value]) => ` data-${key}="${value}"`).join('');
  return `<!doctype html>
<html lang="en" data-plan="free">
${head({ path, tool: true, ...meta })}
<body${className}${attributes}>
<a class="skip" href="#tool">Skip to the export tool</a>
${header(home)}

<main>${opening}
<div class="dark">
<div id="tool" class="hero wrap" data-step="import">
  <div class="intro">
    ${intro || `<h1>${heading}</h1>
    <p class="lede">${lede}</p>`}
  </div>

${site('import.html')}

${pictures.length ? `  <div class="fan${pictures.length === 1 ? ' one' : ''}" aria-hidden="true">
${pictures.map((name) => `    ${img(`${name}.webp`, '', '(max-width: 1020px) 46vw, 480px', 'first')}`).join('\n')}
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
  const uses = `<section class="related wrap" id="uses">
  <h2>Made for what you need</h2>
  <ul>${LANDING.map((page) => `
    <li>${link(page)}<span>${page.use}</span></li>`).join('')}
  </ul>
</section>`;
  const html = {
    'index.html': toolPage({
      path: '/', home: true, social: 'exportly',
      title: 'AI conversation to PDF, Word and Markdown | Exportly',
      description: 'Turn ChatGPT, Gemini and Claude conversations into well-designed PDF and Word documents. Free, without an account, and made in your browser.',
      heading: 'Your AI chats, beautifully documented.',
      lede: 'Paste a ChatGPT or Gemini link, or text copied from Claude. Download a PDF, a Word document or Markdown. Free, with no account.',
      pictures: ['styles/technical', 'styles/professional', 'styles/aesthetic'],
      structured: data(WEBSITE, ORGANIZATION, APP),
      about: `\n${site('home.html').replace('{{uses}}', uses)}`
    }),
    ...Object.fromEntries(LANDING.map((page) => [`${slug(page.path)}.html`, toolPage({
      ...page, social: slug(page.path), about: page.body + related(page.related),
      structured: data({ '@type': 'WebPage', '@id': ORIGIN + page.path, url: ORIGIN + page.path, name: page.heading, description: page.description, inLanguage: 'en', isPartOf: { '@id': WEBSITE['@id'] }, about: { '@id': APP['@id'] } }, WEBSITE, ORGANIZATION, APP)
    })])),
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
  const listed = ['/', ...LANDING.map(({ path }) => path), '/guides', ...GUIDES.map(({ path }) => path), '/contact', '/privacy', '/terms'];
  const changed = (path) => GUIDES.find((guide) => guide.path === path)?.updated;
  return {
    ...html,
    ...Object.fromEntries(Object.entries(html).filter(([name]) => name !== '404.html').map(([name, page]) => [name.replace(/html$/, 'md'), markdown(page)])),
    'llms.txt': llms(LANDING, GUIDES),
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
  { name: 'exportly', heading: 'Your AI chats, beautifully documented.', pictures: ['styles/technical', 'styles/professional', 'styles/aesthetic'] },
  ...LANDING.map(({ path, heading, pictures }) => ({ name: slug(path), heading, pictures })),
  { name: 'guides', heading: 'Guides to saving and reusing AI conversations', pictures: ['styles/minimal'] },
  ...GUIDES.map(({ path, heading, related: [first] }) => ({ name: slug(path), heading, pictures: LANDING.find((page) => page.path === first)?.pictures.slice(-1) || ['styles/minimal'] }))
];

export const publicFile = (name) => fileURLToPath(new URL(`../public/${name}`, import.meta.url));
