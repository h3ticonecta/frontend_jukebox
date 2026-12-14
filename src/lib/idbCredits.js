const DB_NAME = 'jukebox_persist';
const DB_VERSION = 1;
const STORE = 'credits';

function openDb() {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB indisponível'));
      return;
    }
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE)) {
        db.createObjectStore(STORE);
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function requestToPromise(request) {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export async function idbGetCreditsBalance(maquinaKey) {
  if (!maquinaKey) return null;
  try {
    const db = await openDb();
    try {
      const tx = db.transaction(STORE, 'readonly');
      const value = await requestToPromise(tx.objectStore(STORE).get(String(maquinaKey)));
      const n = Number(value);
      return Number.isFinite(n) && n >= 0 ? n : null;
    } finally {
      db.close();
    }
  } catch {
    return null;
  }
}

export async function idbSetCreditsBalance(maquinaKey, balance) {
  if (!maquinaKey) return;
  const value = Math.max(0, Math.round(Number(balance) || 0));
  try {
    const db = await openDb();
    try {
      const tx = db.transaction(STORE, 'readwrite');
      tx.objectStore(STORE).put(value, String(maquinaKey));
      await new Promise((resolve, reject) => {
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
    } finally {
      db.close();
    }
  } catch {
    // quota / modo privado
  }
}