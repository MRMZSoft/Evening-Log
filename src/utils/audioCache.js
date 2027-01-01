// IndexedDB 本地音频与播报稿缓存

const DB_NAME = 'evening_diary_media_v1';
const DB_VERSION = 2;
const STORE_NAME = 'broadcast_audio';
export const CAPSULE_STORE_NAME = 'time_capsules';

let cachedMediaDbPromise = null;

export function openDb() {
  if (cachedMediaDbPromise) return cachedMediaDbPromise;

  cachedMediaDbPromise = new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      cachedMediaDbPromise = null;
      reject(new Error('当前环境不支持 IndexedDB'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(CAPSULE_STORE_NAME)) {
        db.createObjectStore(CAPSULE_STORE_NAME, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => {
      const db = req.result;
      db.onversionchange = () => {
        try {
          db.close();
        } catch {
          // ignore
        }
        cachedMediaDbPromise = null;
      };
      db.onclose = () => {
        cachedMediaDbPromise = null;
      };
      resolve(db);
    };
    req.onerror = () => {
      cachedMediaDbPromise = null;
      reject(req.error || new Error('IndexedDB 打开失败'));
    };
  });

  return cachedMediaDbPromise;
}

export async function saveCachedAudio(item) {
  try {
    const db = await openDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put({
        id: item.id,
        blob: item.blob,
        mimeType: item.mimeType || item.blob?.type || 'audio/mpeg',
        size: item.blob?.size || 0,
        text: item.text || '',
        provider: item.provider || 'cloud',
        voiceId: item.voiceId || '',
        createdAt: item.createdAt || new Date().toISOString(),
      });
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => reject(tx.error);
    });
  } catch (err) {
    console.warn('saveCachedAudio failed:', err);
    return false;
  }
}

// 校验缓存音频的 provider / voiceId / text 元数据是否与当前请求匹配，避免切换音色或文本变更后误播旧音频
export function isCachedAudioMetaValid(record, expectedMeta = null) {
  if (!record || !record.blob || record.blob.size === 0) return false;
  if (!expectedMeta || typeof expectedMeta !== 'object') return true;
  if (
    expectedMeta.text !== undefined &&
    String(record.text || '').trim() !== String(expectedMeta.text || '').trim()
  ) {
    return false;
  }
  if (
    expectedMeta.provider !== undefined &&
    expectedMeta.provider !== '' &&
    String(record.provider || '') !== String(expectedMeta.provider)
  ) {
    return false;
  }
  if (
    expectedMeta.voiceId !== undefined &&
    expectedMeta.voiceId !== '' &&
    String(record.voiceId || '') !== String(expectedMeta.voiceId)
  ) {
    return false;
  }
  return true;
}

export async function getCachedAudio(id, expectedMeta = null) {
  if (!id) return null;
  try {
    const db = await openDb();
    const record = await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(id);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => reject(req.error);
    });
    if (!isCachedAudioMetaValid(record, expectedMeta)) {
      return null;
    }
    return record;
  } catch {
    return null;
  }
}

export async function listCachedAudioIds() {
  try {
    const db = await openDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).getAllKeys();
      req.onsuccess = () => resolve(req.result || []);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return [];
  }
}

export async function getAudioCacheStats() {
  try {
    const db = await openDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).getAll();
      req.onsuccess = () => {
        const list = req.result || [];
        const totalBytes = list.reduce((sum, item) => sum + (item.size || item.blob?.size || 0), 0);
        resolve({ count: list.length, totalBytes });
      };
      req.onerror = () => reject(req.error);
    });
  } catch {
    return { count: 0, totalBytes: 0 };
  }
}

export async function pruneCachedAudio(keepIds = []) {
  try {
    const keepSet = new Set(keepIds);
    const db = await openDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const keysReq = store.getAllKeys();
      keysReq.onsuccess = () => {
        const allKeys = keysReq.result || [];
        allKeys.forEach((k) => {
          if (!keepSet.has(k)) {
            store.delete(k);
          }
        });
      };
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    return false;
  }
}

export async function deleteCachedAudio(id) {
  if (!id) return false;
  try {
    const db = await openDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(id);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    return false;
  }
}

export async function clearAudioCache() {
  try {
    const db = await openDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).clear();
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    return false;
  }
}

export function formatBytes(bytes) {
  if (!bytes || bytes <= 0) return '0 KB';
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
