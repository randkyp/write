// Minimal IndexedDB key-value store for FileSystemFileHandles, which can be
// structured-cloned into IndexedDB but not serialised into localStorage.

let dbPromise;

function db() {
  dbPromise ??= new Promise((resolve, reject) => {
    const req = indexedDB.open('write', 1);
    req.onupgradeneeded = () => req.result.createObjectStore('handles');
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return dbPromise;
}

function run(mode, fn) {
  return db().then(
    (d) =>
      new Promise((resolve, reject) => {
        const tx = d.transaction('handles', mode);
        const req = fn(tx.objectStore('handles'));
        tx.oncomplete = () => resolve(req.result);
        tx.onerror = () => reject(tx.error);
      }),
  );
}

export const getHandle = (key) => run('readonly', (s) => s.get(key)).catch(() => undefined);
export const setHandle = (key, handle) =>
  run('readwrite', (s) => (handle ? s.put(handle, key) : s.delete(key))).catch(() => {});
