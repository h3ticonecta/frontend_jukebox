import {
  idbGetCreditsBalanceMax,
  idbGetCreditsSnapshot,
  idbGetPlaybackSession,
  idbSetCreditsBalanceAll,
  idbSetCreditsSnapshot,
  idbSetPlaybackSession,
} from './idbCredits';

const KEYS = {
  TOKEN: 'jukebox_maquina_token',
  INFO: 'jukebox_maquina_info',
  CREDITS: 'jukebox_credits_balance',
  CREDITS_BY_MAQUINA: 'jukebox_credits_by_maquina',
  VOLUME: 'jukebox_volume_percent',
  LAST_GENRE: 'jukebox_last_genre_path',
  LAST_ALBUM: 'jukebox_last_album_path',
  NEEDS_SYNC: 'jukebox_needs_sync',
  LIBRARY_FETCHED_AT: 'jukebox_library_fetched_at',
};

const PERSISTENT_KEYS = {
  QUEUE: 'jukebox_session_queue',
  CURRENT_SONG: 'jukebox_session_current_song',
  RESUME_PLAYBACK: 'jukebox_should_resume_playback',
};

const ADMIN_KEYS = {
  TOKEN: 'jukebox_admin_token',
  USER: 'jukebox_admin_user',
};

const LEGACY_SESSION_KEYS = {
  QUEUE: 'jukebox_session_queue',
  CURRENT_SONG: 'jukebox_session_current_song',
};

export function getMaquinaToken() {
  const token = localStorage.getItem(KEYS.TOKEN);
  if (!token || token === 'undefined' || token === 'null') {
    return null;
  }
  return token;
}

export function setMaquinaSession({ token, ...info }) {
  if (!token || token === 'undefined' || token === 'null') {
    throw new Error('Token da máquina não recebido do servidor.');
  }
  localStorage.setItem(KEYS.TOKEN, token);
  localStorage.setItem(KEYS.INFO, JSON.stringify(info));
}

export function getMaquinaInfo() {
  const raw = localStorage.getItem(KEYS.INFO);
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

export function clearMaquinaSession() {
  localStorage.removeItem(KEYS.TOKEN);
  localStorage.removeItem(KEYS.INFO);
  localStorage.removeItem(KEYS.LAST_GENRE);
  localStorage.removeItem(KEYS.LAST_ALBUM);
  localStorage.removeItem(KEYS.NEEDS_SYNC);
  localStorage.removeItem(KEYS.LIBRARY_FETCHED_AT);
  localStorage.removeItem(PERSISTENT_KEYS.QUEUE);
  localStorage.removeItem(PERSISTENT_KEYS.CURRENT_SONG);
  localStorage.removeItem(PERSISTENT_KEYS.RESUME_PLAYBACK);
  sessionStorage.removeItem(LEGACY_SESSION_KEYS.QUEUE);
  sessionStorage.removeItem(LEGACY_SESSION_KEYS.CURRENT_SONG);
}

export function getAdminToken() {
  const token = localStorage.getItem(ADMIN_KEYS.TOKEN);
  if (!token || token === 'undefined' || token === 'null') {
    return null;
  }
  return token;
}

export function setAdminSession({ token, username }) {
  if (!token || token === 'undefined' || token === 'null') {
    throw new Error('Token do administrador não recebido do servidor.');
  }
  localStorage.setItem(ADMIN_KEYS.TOKEN, token);
  localStorage.setItem(ADMIN_KEYS.USER, username || '');
}

export function getAdminUsername() {
  return localStorage.getItem(ADMIN_KEYS.USER) || '';
}

export function clearAdminSession() {
  localStorage.removeItem(ADMIN_KEYS.TOKEN);
  localStorage.removeItem(ADMIN_KEYS.USER);
}

export function getMaquinaTeclas() {
  return getMaquinaInfo()?.teclas || [];
}

export function getMaquinaConfigUpdatedAt() {
  const value = getMaquinaInfo()?.config_updated_at;
  return value == null || value === '' ? null : String(value);
}

export function getComportamentoVolume() {
  return getMaquinaInfo()?.comportamento_volume || null;
}

export function updateComportamentoVolume(comportamento_volume) {
  patchMaquinaInfo({ comportamento_volume });
}

export function updateMaquinaTeclas(teclas) {
  const token = getMaquinaToken();
  const info = getMaquinaInfo() || {};
  if (!token) return;
  setMaquinaSession({ token, ...info, teclas });
}

export function patchMaquinaInfo(patch) {
  const token = getMaquinaToken();
  const info = getMaquinaInfo() || {};
  if (!token || !patch) return;
  setMaquinaSession({ token, ...info, ...patch });
}

export function updateMaquinaVolumeConfig(comportamento_volume) {
  const token = getMaquinaToken();
  if (!token) return;
  const info = getMaquinaInfo() || {};
  setMaquinaSession({ token, ...info, comportamento_volume });
}

export function resolveMaquinaCreditsKey() {
  const info = getMaquinaInfo();
  if (info?.id != null && info.id !== '') return String(info.id);
  if (info?.usuario) return `u:${info.usuario}`;
  return null;
}

/** Chaves onde o saldo desta máquina pode ter sido gravado (id, usuário, default). */
export function listMaquinaCreditKeys() {
  const info = getMaquinaInfo();
  const keys = [];
  if (info?.id != null && info.id !== '') keys.push(String(info.id));
  if (info?.usuario) keys.push(`u:${info.usuario}`);
  keys.push('default');
  return [...new Set(keys)];
}

function snapshotMatchesMachine(snap) {
  if (!snap) return false;
  const info = getMaquinaInfo();
  if (snap.id && info?.id != null && String(info.id) === snap.id) return true;
  if (snap.usuario && info?.usuario && snap.usuario === info.usuario) return true;
  return false;
}

function readLocalCreditsMax() {
  const map = readCreditsByMaquinaMap();
  const keys = listMaquinaCreditKeys();
  let max = null;
  for (const key of keys) {
    if (map[key] == null) continue;
    const n = Number(map[key]);
    if (!Number.isFinite(n) || n < 0) continue;
    max = max == null ? n : Math.max(max, n);
  }
  const legacy = readLegacyCreditsBalance();
  if (legacy != null) {
    max = max == null ? legacy : Math.max(max, legacy);
  }
  return max ?? 0;
}

function persistCreditsToIdb(balance) {
  const keys = listMaquinaCreditKeys();
  const info = getMaquinaInfo();
  void idbSetCreditsBalanceAll(keys, balance);
  void idbSetCreditsSnapshot({
    id: info?.id,
    usuario: info?.usuario,
    balance,
  });
}

function readCreditsByMaquinaMap() {
  const raw = localStorage.getItem(KEYS.CREDITS_BY_MAQUINA);
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function writeCreditsByMaquinaMap(map) {
  localStorage.setItem(KEYS.CREDITS_BY_MAQUINA, JSON.stringify(map));
}

function readLegacyCreditsBalance() {
  const raw = localStorage.getItem(KEYS.CREDITS);
  const value = Number(raw);
  return Number.isFinite(value) ? value : null;
}

/** Saldo persistido (localStorage por máquina + legado global). */
export function getCreditsBalance() {
  return readLocalCreditsMax();
}

export function setCreditsBalance(balance) {
  const value = Math.max(0, Math.round(Number(balance) || 0));
  const keys = listMaquinaCreditKeys();
  const map = readCreditsByMaquinaMap();
  for (const key of keys) {
    map[key] = value;
  }
  writeCreditsByMaquinaMap(map);
  localStorage.setItem(KEYS.CREDITS, String(value));
  persistCreditsToIdb(value);
}

export function addCredits(amount) {
  const next = getCreditsBalance() + amount;
  setCreditsBalance(next);
  return next;
}

export function deductCredits(amount) {
  const next = Math.max(0, getCreditsBalance() - amount);
  setCreditsBalance(next);
  return next;
}

/**
 * Após boot / login: reconcilia localStorage e IndexedDB (reinício da máquina).
 * Usa o maior saldo válido e grava nos dois lugares.
 */
export async function hydrateCreditsBalance() {
  const keys = listMaquinaCreditKeys();
  const fromLocal = readLocalCreditsMax();
  let fromIdb = await idbGetCreditsBalanceMax(keys);
  const snap = await idbGetCreditsSnapshot();
  if (snapshotMatchesMachine(snap)) {
    fromIdb = fromIdb == null ? snap.balance : Math.max(fromIdb, snap.balance);
  }
  const merged = Math.max(fromLocal, fromIdb ?? 0);

  const current = getCreditsBalance();
  if (merged !== current) {
    setCreditsBalance(merged);
  } else if (merged > 0) {
    persistCreditsToIdb(merged);
  }

  return merged;
}

/** Garante cópia no IndexedDB antes de fechar o app (kiosk). */
export function flushCreditsPersistence() {
  persistCreditsToIdb(getCreditsBalance());
}

/** Pede ao Chromium que não descarte IndexedDB/localStorage (quiosque). */
export function requestCreditsStoragePersist() {
  if (typeof navigator === 'undefined' || !navigator.storage?.persist) return;
  void navigator.storage.persist().catch(() => {});
}

/** Fração 0–1 por passo das teclas de volume (5%). */
export const VOLUME_STEP_DELTA = 0.05;

export const DEFAULT_VOLUME_PERCENT = 75;

export function getVolumePercent() {
  const raw = localStorage.getItem(KEYS.VOLUME);
  const value = Number(raw);
  return Number.isFinite(value)
    ? Math.min(100, Math.max(0, value))
    : DEFAULT_VOLUME_PERCENT;
}

export function setVolumePercent(percent) {
  localStorage.setItem(KEYS.VOLUME, String(Math.max(0, Math.min(100, percent))));
}

export function getLastGenrePath() {
  return localStorage.getItem(KEYS.LAST_GENRE) || null;
}

export function setLastGenrePath(path) {
  if (!path) {
    localStorage.removeItem(KEYS.LAST_GENRE);
    return;
  }
  localStorage.setItem(KEYS.LAST_GENRE, path);
}

export function getLastAlbumPath() {
  return localStorage.getItem(KEYS.LAST_ALBUM) || null;
}

export function setLastAlbumPath(path) {
  if (!path) {
    localStorage.removeItem(KEYS.LAST_ALBUM);
    return;
  }
  localStorage.setItem(KEYS.LAST_ALBUM, path);
}

export function getStoredNeedsSync() {
  return localStorage.getItem(KEYS.NEEDS_SYNC) === 'true';
}

export function setStoredNeedsSync(value) {
  localStorage.setItem(KEYS.NEEDS_SYNC, value ? 'true' : 'false');
  localStorage.setItem(KEYS.LIBRARY_FETCHED_AT, String(Date.now()));
}

export function getLibraryFetchedAt() {
  const raw = localStorage.getItem(KEYS.LIBRARY_FETCHED_AT);
  const value = Number(raw);
  return Number.isFinite(value) ? value : null;
}

function readJson(storage, key) {
  const raw = storage.getItem(key);
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

function migrateSessionKeyToLocal(key) {
  const legacy = readJson(sessionStorage, key);
  if (legacy == null) return;
  if (!localStorage.getItem(key)) {
    localStorage.setItem(key, JSON.stringify(legacy));
  }
  sessionStorage.removeItem(key);
}

function trackIdentity(track) {
  return track?.id || track?.key || null;
}

/** Cada linha da fila tem id estável — permite a mesma música várias vezes. */
export function normalizePersistedQueue(queue) {
  if (!Array.isArray(queue)) return [];
  return queue.map((item, index) => {
    if (!item || typeof item !== 'object') return item;
    if (item.queueEntryId) return item;
    const base = trackIdentity(item) || 'track';
    return { ...item, queueEntryId: `${base}-slot-${index}` };
  });
}

export function ensureQueueEntryId(track, index = 0) {
  if (!track || typeof track !== 'object') return track;
  if (track.queueEntryId) return track;
  const base = trackIdentity(track) || 'track';
  return {
    ...track,
    queueEntryId: `${base}-${Date.now().toString(36)}-${index}`,
  };
}

export function queueItemsMatch(a, b) {
  if (!a || !b) return false;
  if (a.queueEntryId && b.queueEntryId) return a.queueEntryId === b.queueEntryId;
  const idA = trackIdentity(a);
  const idB = trackIdentity(b);
  // Uma das pontas sem queueEntryId (ex.: currentSong do player vs fila[0])
  if (idA && idB && idA === idB && (!a.queueEntryId || !b.queueEntryId)) return true;
  return a === b;
}

export function removeFirstQueueMatch(items, target) {
  let removed = false;
  return items.filter((item) => {
    if (removed) return true;
    if (queueItemsMatch(item, target)) {
      removed = true;
      return false;
    }
    if (!target.queueEntryId && !item.queueEntryId && target.id && item.id === target.id) {
      removed = true;
      return false;
    }
    return true;
  });
}

export function promoteQueueItemToFront(items, track) {
  const playing = { ...track, playbackStarted: true };
  let idx = track.queueEntryId
    ? items.findIndex((item) => item.queueEntryId === track.queueEntryId)
    : -1;
  if (idx < 0 && track.queueEntryId) {
    return [playing, ...items];
  }
  if (idx < 0 && track.id) {
    idx = items.findIndex((item) => item.id === track.id && !item.queueEntryId);
    if (idx < 0) {
      idx = items.findIndex((item) => item.id === track.id);
    }
  }
  if (idx < 0) return [playing, ...items];
  const next = [...items];
  next[idx] = { ...next[idx], ...playing };
  const [head] = next.splice(idx, 1);
  return [head, ...next];
}

export function getSessionQueue() {
  migrateSessionKeyToLocal(PERSISTENT_KEYS.QUEUE);
  const data = readJson(localStorage, PERSISTENT_KEYS.QUEUE);
  return normalizePersistedQueue(Array.isArray(data) ? data : []);
}

function resolvePlaybackMachineKey() {
  return resolveMaquinaCreditsKey() || 'default';
}

function persistPlaybackSessionToIdb() {
  const key = resolvePlaybackMachineKey();
  void idbSetPlaybackSession(key, {
    queue: getSessionQueue(),
    currentSong: getSessionCurrentSong(),
  });
}

/** Garante faixa em reprodução na posição 0 quando há `currentSong` salvo. */
export function reconcileQueueWithCurrent(queue, savedCurrent) {
  let items = normalizePersistedQueue(Array.isArray(queue) ? queue : []);
  if (!savedCurrent?.media_url) {
    return items;
  }

  let existingIndex = -1;
  if (savedCurrent.queueEntryId) {
    existingIndex = items.findIndex((item) => item.queueEntryId === savedCurrent.queueEntryId);
  }
  if (existingIndex === -1) {
    const currentId = trackIdentity(savedCurrent);
    existingIndex = items.findIndex((item) => trackIdentity(item) === currentId);
  }

  if (existingIndex === -1) {
    items = [{ ...savedCurrent, playbackStarted: true }, ...items];
  } else if (existingIndex > 0) {
    const next = [...items];
    const [current] = next.splice(existingIndex, 1);
    items = [{ ...current, playbackStarted: true }, ...next];
  } else {
    items = [{ ...items[0], ...savedCurrent, playbackStarted: true }, ...items.slice(1)];
  }

  return items;
}

/** Fila persistida com a faixa em reprodução sempre na posição 0 (se existir). */
export function getPersistedQueue() {
  const reconciled = reconcileQueueWithCurrent(getSessionQueue(), getSessionCurrentSong());
  setSessionQueue(reconciled);
  return reconciled;
}

export function setSessionQueue(queue) {
  const items = normalizePersistedQueue(queue || []);
  localStorage.setItem(PERSISTENT_KEYS.QUEUE, JSON.stringify(items));
  setShouldResumePlayback(items.length > 0);
  persistPlaybackSessionToIdb();
}

/**
 * Após boot: se o localStorage perdeu itens da fila, restaura do IndexedDB.
 */
export async function hydrateSessionQueue() {
  const key = resolvePlaybackMachineKey();
  const localQueue = getSessionQueue();
  const localCurrent = getSessionCurrentSong();
  const remote = await idbGetPlaybackSession(key);

  let queue = localQueue;
  if (remote?.queue?.length > localQueue.length) {
    queue = normalizePersistedQueue(remote.queue);
    localStorage.setItem(PERSISTENT_KEYS.QUEUE, JSON.stringify(queue));
    setShouldResumePlayback(queue.length > 0);
  }

  let current = localCurrent;
  if (remote?.currentSong?.media_url) {
    if (!localCurrent?.media_url || queue.length > localQueue.length) {
      current = remote.currentSong;
      setSessionCurrentSong(current);
    }
  }

  const reconciled = reconcileQueueWithCurrent(queue, current);
  setSessionQueue(reconciled);
  return reconciled;
}

/** Garante fila + faixa atual no IndexedDB (quiosque). */
export function flushPlaybackPersistence() {
  persistPlaybackSessionToIdb();
}

export function getSessionCurrentSong() {
  migrateSessionKeyToLocal(PERSISTENT_KEYS.CURRENT_SONG);
  const data = readJson(localStorage, PERSISTENT_KEYS.CURRENT_SONG);
  return data && typeof data === 'object' ? data : null;
}

export function setSessionCurrentSong(song) {
  if (!song) {
    localStorage.removeItem(PERSISTENT_KEYS.CURRENT_SONG);
    persistPlaybackSessionToIdb();
    return;
  }
  localStorage.setItem(PERSISTENT_KEYS.CURRENT_SONG, JSON.stringify(song));
  persistPlaybackSessionToIdb();
}

export function shouldResumePlayback() {
  return localStorage.getItem(PERSISTENT_KEYS.RESUME_PLAYBACK) === 'true';
}

export function setShouldResumePlayback(value) {
  if (value) {
    localStorage.setItem(PERSISTENT_KEYS.RESUME_PLAYBACK, 'true');
    return;
  }
  localStorage.removeItem(PERSISTENT_KEYS.RESUME_PLAYBACK);
}
