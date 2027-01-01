/* The last edited document, kept on this device so that a reload or a closed tab does not lose it.
 * One document, in this browser only, for a week. Nothing here may be needed: storage can be off or full. */
const DAYS = 7;
const VERSION = 1;

let database;
const open = () => database ||= new Promise((resolve, reject) => {
  const request = indexedDB.open('exportly', 1);
  request.onupgradeneeded = () => request.result.createObjectStore('work');
  request.onsuccess = () => resolve(request.result);
  request.onerror = () => reject(request.error);
}).catch((err) => { database = null; throw err; });

let queue = Promise.resolve(); // one after the other, so that a late save cannot undo a deletion
const run = (mode, action) => {
  const result = queue.then(open).then((db) => new Promise((resolve, reject) => {
    const change = db.transaction('work', mode);
    const request = action(change.objectStore('work'));
    change.oncomplete = () => resolve(request.result);
    change.onerror = change.onabort = () => reject(change.error);
  }));
  queue = result.catch(() => {});
  return result;
};

export const keepWork = (work) => run('readwrite', (store) => store.put({ ...work, version: VERSION }, 'last'));
export const dropWork = () => run('readwrite', (store) => store.delete('last'));
export async function keptWork() {
  const work = await run('readonly', (store) => store.get('last'));
  if (!work) return null;
  if (work.version === VERSION && Date.now() - work.at < DAYS * 864e5) return work;
  await dropWork();
  return null;
}
