/* The web address in what somebody typed or pasted, with https:// added if they left it out; '' if there is none. */
export function addressIn(text) {
  const found = /(?:https?:\/\/)?(?:[a-z0-9-]+\.)+[a-z]{2,}\/[^\s<>"']*/i.exec(String(text || ''));
  if (!found) return '';
  const address = found[0].replace(/[).,;:!?\]]+$/, '');
  return /^https?:/i.test(address) ? address : `https://${address}`;
}
