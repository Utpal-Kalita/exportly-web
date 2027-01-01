/* What the pages say about the site itself. Change something here and run npm run build. */
export const ORIGIN = 'https://exportly.pages.dev'; // canonical addresses, sitemap and shared links; no slash at the end

/* The public address for questions, in the footer, the privacy policy, the terms and the files for agents. */
export const CONTACT = 'utpaltech2003@gmail.com';

/* The codes search engines give you to prove the site is yours (README, "Search engines"). Empty: left out. */
export const VERIFY = { google: 'tDailXP8DGHd_4DSSyQVz7QCvU7VuWuJ8rtGdKT6fDY', bing: '' };

/* The token of Cloudflare Web Analytics: page views and loading times, without cookies. Empty: nothing is
 * loaded. With a token, the build adds the script, allows it in the security policy and says so in the privacy policy. */
export const ANALYTICS = '26f53b415405415b94ec0ff382ec0526';

/* Old or alternative addresses -> the page. */
export const REDIRECTS = {
  '/chatgpt-to-docx': '/chatgpt-to-word', // the same thing under another name
  '/chatgpt-to-ebook': '/ai-to-ebook',
  '/blog': '/guides',
  '/resources': '/guides'
};
