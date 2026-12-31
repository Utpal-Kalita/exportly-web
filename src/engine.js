/* The heavy part: mathematics, code colouring and page layout. The page loads it when somebody
 * starts to use the tool, so that visitors who only read do not wait for it. */
export { buildModel, imageSources } from './document/model.js';
export { renderHtml } from './formats/html.js';
export { layOut, paintPage } from './formats/pages.js';
