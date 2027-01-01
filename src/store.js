/* Small choices kept in this browser only: settings, favourites, recently used tools. The last edited document is in keep.js.
 * Storage can be full, switched off or edited by hand, so nothing may depend on it. */
export function load(key, fallback) {
  try {
    const value = JSON.parse(localStorage.getItem(`exportly:${key}`));
    return value && typeof value === 'object' && Array.isArray(value) === Array.isArray(fallback) ? value : fallback;
  } catch (err) { return fallback; }
}
export function save(key, value) {
  try { localStorage.setItem(`exportly:${key}`, JSON.stringify(value)); } catch (err) { /* it works without */ }
}
