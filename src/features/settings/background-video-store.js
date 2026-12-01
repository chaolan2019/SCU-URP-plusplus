/**
 * @file 自定义背景本地视频的 IndexedDB 存储层。
 *
 * 本地视频体积通常在数 MB 到数十 MB，直接存 GM 存储会 Base64 膨胀并拖慢每次页面启动；
 * 改由浏览器原生 IndexedDB 存原始 Blob，同源下所有页面共享且读取不阻塞主线程。
 */

export const VIDEO_IDB_KEY = 'idb://custom-video';
export const VIDEO_MAX_BYTES = 50 * 1024 * 1024;

const DB_NAME = 'urppp_bg_media';
const STORE_NAME = 'videos';
const RECORD_KEY = 'custom-video';

export function isVideoStorageSupported() {
  try {
    return typeof indexedDB !== 'undefined' && indexedDB !== null && typeof indexedDB.open === 'function';
  } catch (_) {
    return false;
  }
}

function openMediaDb() {
  return new Promise((resolve, reject) => {
    if (!isVideoStorageSupported()) {
      reject(new Error('idb-unsupported'));
      return;
    }
    let request;
    try {
      request = indexedDB.open(DB_NAME, 1);
    } catch (error) {
      reject(error);
      return;
    }
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error('idb-open-failed'));
  });
}

function runStoreOp(mode, handler) {
  return openMediaDb().then((db) => new Promise((resolve, reject) => {
    let settled = false;
    const finish = (fn, val) => {
      if (settled) return;
      settled = true;
      try { db.close(); } catch (_) { /* ignore */ }
      fn(val);
    };
    try {
      const tx = db.transaction(STORE_NAME, mode);
      const store = tx.objectStore(STORE_NAME);
      const req = handler(store);
      let result;
      if (req) {
        req.onsuccess = () => { result = req.result; };
        req.onerror = () => finish(reject, req.error || new Error('idb-request-failed'));
      }
      tx.oncomplete = () => finish(resolve, result);
      tx.onerror = () => finish(reject, tx.error || new Error('idb-tx-failed'));
      tx.onabort = () => finish(reject, tx.error || new Error('idb-tx-aborted'));
    } catch (error) {
      finish(reject, error);
    }
  }));
}

export function saveLocalVideoBlob(blob) {
  if (!blob) return Promise.reject(new Error('invalid-video'));
  return runStoreOp('readwrite', (store) => store.put(blob, RECORD_KEY)).then(() => undefined);
}

export function loadLocalVideoBlob() {
  if (!isVideoStorageSupported()) return Promise.resolve(null);
  return runStoreOp('readonly', (store) => store.get(RECORD_KEY))
    .then((result) => (result && typeof result.size === 'number' ? result : null))
    .catch(() => null);
}

export function clearLocalVideoBlob() {
  if (!isVideoStorageSupported()) return Promise.resolve();
  return runStoreOp('readwrite', (store) => store.delete(RECORD_KEY))
    .then(() => undefined)
    .catch(() => undefined);
}
