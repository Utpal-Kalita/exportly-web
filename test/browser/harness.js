/* Bundled by tools/sample.mjs: the export pipeline without the site around it. */
import { buildModel, imageSources } from '../../src/document/model.js';
import { draftMessages, originalDraft } from '../../src/document/draft.js';
import { PURPOSES, arrange } from '../../src/document/purposes.js';
import { DEFAULTS, applySettings, pageOptions } from '../../src/document/settings.js';
import { THEMES } from '../../src/document/themes.js';
import { FORMATS } from '../../src/formats/index.js';
import { layOut, paintPage } from '../../src/formats/pages.js';
import { TEMPLATES, templateDraft } from '../../src/templates.js';
import { loadImages } from '../../src/load-images.js';

const loadAsset = async (path) => new Uint8Array(await (await fetch('/assets/doc/' + path)).arrayBuffer());
const encode = async (blob) => {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let binary = '';
  for (let i = 0; i < bytes.length; i += 32768) binary += String.fromCharCode(...bytes.subarray(i, i + 32768));
  return btoa(binary);
};
let images = null;

/* formatId: a format, 'webp' for the first page as the preview paints it, or 'crop' for its text alone. */
window.exportOne = async (conversation, themeId, formatId, setup = {}) => {
  const details = { ...conversation, exportedAt: new Date('2026-12-30T12:00:00Z'), theme: THEMES[themeId] };
  images ||= setup.template ? new Map() : await loadImages(imageSources(buildModel(details)), { direct: false });
  const purpose = PURPOSES[setup.purpose];
  const settings = { ...DEFAULTS, ...setup.settings };
  const template = TEMPLATES.find(({ id }) => id === setup.template);
  const draft = template ? templateDraft(template) : purpose ? arrange(conversation, purpose) : originalDraft(conversation);
  const model = buildModel({ ...details, images, title: draft.title, ...(template ? { source: '' } : {}), kind: draft.kind, notices: [...conversation.notices, ...draft.notices], messages: draftMessages(draft, settings), theme: applySettings(THEMES[themeId], settings, purpose), options: pageOptions(settings, purpose) });
  const laid = await layOut(model);
  const right = laid.doc.querySelector('main').getBoundingClientRect().right;
  const overflow = [...laid.doc.querySelectorAll('main *')].filter((el) => el.getBoundingClientRect().width && el.getBoundingClientRect().right > right + 1.5 && !el.closest('.katex')).map((el) => el.outerHTML.slice(0, 80));
  const started = performance.now();
  let result;
  if (formatId === 'webp') {
    const canvas = document.createElement('canvas');
    await paintPage(canvas, model, laid, setup.page || 0, setup.width || 720);
    result = { blob: await new Promise((resolve) => { canvas.toBlob(resolve, 'image/webp', 0.86); }) };
  } else if (formatId === 'crop') {
    const scale = 2.6;
    const full = document.createElement('canvas');
    paintPage(full, model, laid, 0, model.theme.page.width * scale);
    const parts = [...laid.doc.querySelector('main').children].map((el) => el.getBoundingClientRect());
    const main = { top: parts[0].top, height: parts[parts.length - 1].bottom - parts[0].top };
    const body = laid.doc.body.getBoundingClientRect();
    const top = (main.top - body.top) * 0.75;
    const pad = 26;
    const { side, content } = model.theme.page;
    const canvas = Object.assign(document.createElement('canvas'), { width: (content + pad * 2) * scale, height: (main.height * 0.75 + pad * 2) * scale });
    const context = canvas.getContext('2d');
    context.fillStyle = '#fff';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(full, (side - pad) * scale, (top - 4) * scale, canvas.width, canvas.height - (pad - 4) * scale, 0, (pad - 4) * scale, canvas.width, canvas.height - (pad - 4) * scale);
    result = { blob: await new Promise((resolve) => { canvas.toBlob(resolve, 'image/webp', 0.9); }) };
  } else result = await FORMATS.find((format) => format.id === formatId).render(model, { laid, loadAsset, onProgress() {} });
  const facts = { ms: Math.round(performance.now() - started), pages: laid.pages.length, lost: laid.lost, notes: result.notes, overflow, notices: model.notices };
  laid.dispose();
  return { base64: await encode(result.blob), ...facts };
};
