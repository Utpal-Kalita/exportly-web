import { buildDoc, toMarkdown, toPdf, toDocx, jsonError, slugName } from '../_lib/convert.js';

export async function onRequestPost({ request }) {
  let body;
  try {
    body = await request.json();
  } catch (err) {
    return jsonError('Send JSON.');
  }
  try {
    const doc = await buildDoc(body);
    const format = String(body.format || 'md').toLowerCase();
    const filename = slugName(doc.title);
    const file = (blobBody, type, ext) => new Response(blobBody, {
      headers: {
        'content-type': type,
        'content-disposition': `attachment; filename="${filename}.${ext}"`,
        'x-filename': `${filename}.${ext}`,
        'cache-control': 'no-store'
      }
    });
    if (format === 'md') return file(toMarkdown(doc), 'text/markdown; charset=utf-8', 'md');
    if (format === 'pdf') return file(toPdf(doc), 'application/pdf', 'pdf');
    if (format === 'docx') return file(toDocx(doc), 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'docx');
    return jsonError('Unknown format. Use md, pdf or docx.');
  } catch (err) {
    return jsonError(err.message || 'Something went wrong.', err.status || 500);
  }
}

export async function onRequest({ request }) {
  if (request.method === 'POST') return onRequestPost({ request });
  return jsonError('Use POST.', 405);
}
