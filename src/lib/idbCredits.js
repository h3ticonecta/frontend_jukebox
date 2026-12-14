const DB_NAME = 'jukebox_persist';
const DB_VERSION = 2;
const STORE = 'credits';
const STORE_SESSION = 'session';
const SNAPSHOT_KEY = '__snapshot__';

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
      if (!db.objectStoreNames.contains(STORE_SESSION)) {
        db.createObjectStore(STORE_SESSION);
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

export async function idbGetCreditsBalanceMax(maquinaKeys) {
  const keys = Array.isArray(maquinaKeys) ? maquinaKeys.filter(Boolean) : [];
  let max = null;
  for (const key of keys) {
    const value = await idbGetCreditsBalance(key);
    if (value == null) continue;
    max = max == null ? value : Math.max(max, value);
  }
  return max;
}

export async function idbSetCreditsBalanceAll(maquinaKeys, balance) {
  const keys = [...new Set((maquinaKeys || []).filter(Boolean).map(String))];
  if (keys.length === 0) return;
  const value = Math.max(0, Math.round(Number(balance) || 0));
  try {
    const db = await openDb();
    try {
      const tx = db.transaction(STORE, 'readwrite');
      const store = tx.objectStore(STORE);
      for (const key of keys) {
        store.put(value, key);
      }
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

export async function idbGetCreditsSnapshot() {
  try {
    const db = await openDb();
    try {
      const tx = db.transaction(STORE, 'readonly');
      const raw = await requestToPromise(tx.objectStore(STORE).get(SNAPSHOT_KEY));
      if (!raw || typeof raw !== 'object') return null;
      const balance = Number(raw.balance);
      if (!Number.isFinite(balance) || balance < 0) return null;
      return {
        id: raw.id != null && raw.id !== '' ? String(raw.id) : null,
        usuario: raw.usuario ? String(raw.usuario) : null,
        balance,
      };
    } finally {
      db.close();
    }
  } catch {
    return null;
  }
}

export async function idbGetPlaybackSession(machineKey) {
  if (!machineKey) return null;
  try {
    const db = await openDb();
    try {
      const tx = db.transaction(STORE_SESSION, 'readonly');
      const raw = await requestToPromise(tx.objectStore(STORE_SESSION).get(String(machineKey)));
      if (!raw || typeof raw !== 'object') return null;
      const queue = Array.isArray(raw.queue) ? raw.queue : [];
      const currentSong =
        raw.currentSong && typeof raw.currentSong === 'object' ? raw.currentSong : null;
      return { queue, currentSong };
    } finally {
      db.close();
    }
  } catch {
    return null;
  }
}

export async function idbSetPlaybackSession(machineKey, { queue, currentSong }) {
  if (!machineKey) return;
  const items = Array.isArray(queue) ? queue : [];
  try {
    const db = await openDb();
    try {
      const tx = db.transaction(STORE_SESSION, 'readwrite');
      tx.objectStore(STORE_SESSION).put(
        {
          queue: items,
          currentSong: currentSong && typeof currentSong === 'object' ? currentSong : null,
          at: Date.now(),
        },
        String(machineKey)
      );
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

export async function idbSetCreditsSnapshot({ id, usuario, balance }) {
  const value = Math.max(0, Math.round(Number(balance) || 0));
  try {
    const db = await openDb();
    try {
      const tx = db.transaction(STORE, 'readwrite');
      tx.objectStore(STORE).put(
        {
          id: id != null && id !== '' ? String(id) : null,
          usuario: usuario ? String(usuario) : null,
          balance: value,
          at: Date.now(),
        },
        SNAPSHOT_KEY
      );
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