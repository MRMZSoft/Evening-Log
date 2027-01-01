// IndexedDB 核心数据存储：将日记正文、播报记录、头像等大体积数据从 localStorage 拆出
// 独立数据库 evening_diary_data_v1，与媒体缓存库（evening_diary_media_v1）解耦

import { CURRENT_SCHEMA_VERSION } from './schema';

export const DATA_DB_NAME = 'evening_diary_data_v1';
const DATA_DB_VERSION = 1;
const STORE_ENTRIES = 'entries';
const STORE_BROADCASTS = 'broadcasts';
const STORE_AVATARS = 'avatars';
const STORE_META = 'meta';

let cachedDbPromise = null;

export function isDataStoreSupported() {
  return typeof indexedDB !== 'undefined';
}

function isQuotaError(err) {
  if (!err) return false;
  return (
    err.name === 'QuotaExceededError' ||
    err.code === 22 ||
    err.code === 1014 ||
    /quota/i.test(String(err.message || ''))
  );
}

function openDataDb() {
  if (!isDataStoreSupported()) {
    return Promise.reject(new Error('当前环境不支持 IndexedDB'));
  }
  if (cachedDbPromise) return cachedDbPromise;

  cachedDbPromise = new Promise((resolve, reject) => {
    let settled = false;
    const req = indexedDB.open(DATA_DB_NAME, DATA_DB_VERSION);

    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_ENTRIES)) {
        db.createObjectStore(STORE_ENTRIES, { keyPath: 'date' });
      }
      if (!db.objectStoreNames.contains(STORE_BROADCASTS)) {
        db.createObjectStore(STORE_BROADCASTS, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_AVATARS)) {
        db.createObjectStore(STORE_AVATARS, { keyPath: 'personaId' });
      }
      if (!db.objectStoreNames.contains(STORE_META)) {
        db.createObjectStore(STORE_META, { keyPath: 'key' });
      }
    };

    req.onblocked = () => {
      if (!settled) {
        settled = true;
        cachedDbPromise = null;
        reject(new Error('IndexedDB 被其他标签页阻塞'));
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
        cachedDbPromise = null;
      };
      db.onclose = () => {
        cachedDbPromise = null;
      };
      if (!settled) {
        settled = true;
        resolve(db);
      }
    };

    req.onerror = () => {
      if (!settled) {
        settled = true;
        cachedDbPromise = null;
        reject(req.error || new Error('IndexedDB 打开失败'));
      }
    };
  });

  return cachedDbPromise;
}

export async function closeDataDb() {
  if (!cachedDbPromise) return;
  try {
    const db = await cachedDbPromise;
    db.close();
  } catch {
    // ignore
  } finally {
    cachedDbPromise = null;
  }
}

function readAllFromStore(store) {
  return new Promise((resolve, reject) => {
    const req = store.getAll();
    req.onsuccess = () => resolve(req.result || []);
    req.onerror = () => reject(req.error || new Error('读取 IndexedDB 失败'));
  });
}

// 读取全部大体积数据（日记、播报、头像与 schema 元信息）
export async function loadHeavyStateFromIdb() {
  try {
    const db = await openDataDb();
    const tx = db.transaction(
      [STORE_ENTRIES, STORE_BROADCASTS, STORE_AVATARS, STORE_META],
      'readonly'
    );

    const [entryRows, broadcastRows, avatarRows, metaRows] = await Promise.all([
      readAllFromStore(tx.objectStore(STORE_ENTRIES)),
      readAllFromStore(tx.objectStore(STORE_BROADCASTS)),
      readAllFromStore(tx.objectStore(STORE_AVATARS)),
      readAllFromStore(tx.objectStore(STORE_META)),
    ]);

    const entries = {};
    for (const row of entryRows) {
      if (row && row.date) {
        entries[row.date] = row;
      }
    }

    // 还原播报列表顺序：优先按写入时的 sortOrder，兼容缺省字段按 createdAt 倒序
    const broadcasts = [...broadcastRows]
      .sort((a, b) => {
        const ao = Number.isFinite(a?.sortOrder) ? a.sortOrder : Number.MAX_SAFE_INTEGER;
        const bo = Number.isFinite(b?.sortOrder) ? b.sortOrder : Number.MAX_SAFE_INTEGER;
        if (ao !== bo) return ao - bo;
        const at = Date.parse(a?.createdAt || '') || 0;
        const bt = Date.parse(b?.createdAt || '') || 0;
        return bt - at;
      })
      .map((row) => {
        const copy = { ...row };
        delete copy.sortOrder;
        return copy;
      });

    const avatars = {};
    for (const row of avatarRows) {
      if (row && row.personaId && typeof row.dataUrl === 'string') {
        avatars[row.personaId] = row.dataUrl;
      }
    }

    const meta = {};
    for (const row of metaRows) {
      if (row && row.key) meta[row.key] = row;
    }

    const hasData =
      entryRows.length > 0 ||
      broadcastRows.length > 0 ||
      avatarRows.length > 0 ||
      Boolean(meta.schema);

    return {
      ok: true,
      hasData,
      entries,
      broadcasts,
      avatars,
      meta,
    };
  } catch (err) {
    console.warn('loadHeavyStateFromIdb failed:', err);
    return {
      ok: false,
      hasData: false,
      entries: {},
      broadcasts: [],
      avatars: {},
      meta: {},
      error: err?.message || 'IndexedDB 读取失败',
    };
  }
}

// 原子事务全量同步（迁移、备份恢复与兜底同步）
export async function saveHeavyStateToIdb({
  entries = {},
  broadcasts = [],
  avatars = {},
  schemaVersion = CURRENT_SCHEMA_VERSION,
} = {}) {
  try {
    const db = await openDataDb();
    return await new Promise((resolve) => {
      const tx = db.transaction(
        [STORE_ENTRIES, STORE_BROADCASTS, STORE_AVATARS, STORE_META],
        'readwrite'
      );

      const entryStore = tx.objectStore(STORE_ENTRIES);
      const broadcastStore = tx.objectStore(STORE_BROADCASTS);
      const avatarStore = tx.objectStore(STORE_AVATARS);
      const metaStore = tx.objectStore(STORE_META);

      entryStore.clear();
      for (const entry of Object.values(entries || {})) {
        if (entry && entry.date) {
          entryStore.put(entry);
        }
      }

      broadcastStore.clear();
      (broadcasts || []).forEach((item, idx) => {
        if (item && item.id) {
          broadcastStore.put({ ...item, sortOrder: idx });
        }
      });

      avatarStore.clear();
      for (const [personaId, dataUrl] of Object.entries(avatars || {})) {
        if (personaId && typeof dataUrl === 'string' && dataUrl) {
          avatarStore.put({ personaId, dataUrl });
        }
      }

      metaStore.put({
        key: 'schema',
        schemaVersion,
        updatedAt: Date.now(),
      });

      tx.oncomplete = () => resolve({ ok: true, quotaExceeded: false, error: null });
      tx.onerror = () =>
        resolve({
          ok: false,
          quotaExceeded: isQuotaError(tx.error),
          error: tx.error?.message || 'IndexedDB 写入失败',
        });
      tx.onabort = () =>
        resolve({
          ok: false,
          quotaExceeded: isQuotaError(tx.error),
          error: tx.error?.message || 'IndexedDB 事务中止',
        });
    });
  } catch (err) {
    return {
      ok: false,
      quotaExceeded: isQuotaError(err),
      error: err?.message || 'IndexedDB 写入失败',
    };
  }
}

export async function saveSingleEntryToIdb(entry) {
  if (!entry || !entry.date) {
    return { ok: false, quotaExceeded: false, error: '无效的日记记录' };
  }
  try {
    const db = await openDataDb();
    return await new Promise((resolve) => {
      const tx = db.transaction([STORE_ENTRIES, STORE_META], 'readwrite');
      tx.objectStore(STORE_ENTRIES).put(entry);
      tx.objectStore(STORE_META).put({
        key: 'schema',
        schemaVersion: CURRENT_SCHEMA_VERSION,
        updatedAt: Date.now(),
      });
      tx.oncomplete = () => resolve({ ok: true, quotaExceeded: false, error: null });
      tx.onerror = () =>
        resolve({
          ok: false,
          quotaExceeded: isQuotaError(tx.error),
          error: tx.error?.message || '日记写入 IndexedDB 失败',
        });
      tx.onabort = () =>
        resolve({
          ok: false,
          quotaExceeded: isQuotaError(tx.error),
          error: tx.error?.message || '日记写入事务中止',
        });
    });
  } catch (err) {
    return {
      ok: false,
      quotaExceeded: isQuotaError(err),
      error: err?.message || '日记写入 IndexedDB 失败',
    };
  }
}

export async function deleteSingleEntryFromIdb(dateKey) {
  if (!dateKey) return { ok: true, error: null };
  try {
    const db = await openDataDb();
    return await new Promise((resolve) => {
      const tx = db.transaction(STORE_ENTRIES, 'readwrite');
      tx.objectStore(STORE_ENTRIES).delete(dateKey);
      tx.oncomplete = () => resolve({ ok: true, error: null });
      tx.onerror = () =>
        resolve({ ok: false, error: tx.error?.message || '删除日记失败' });
      tx.onabort = () =>
        resolve({ ok: false, error: tx.error?.message || '删除事务中止' });
    });
  } catch (err) {
    return { ok: false, error: err?.message || '删除日记失败' };
  }
}

export async function saveBroadcastsToIdb(broadcasts = []) {
  try {
    const db = await openDataDb();
    return await new Promise((resolve) => {
      const tx = db.transaction(STORE_BROADCASTS, 'readwrite');
      const store = tx.objectStore(STORE_BROADCASTS);
      store.clear();
      (broadcasts || []).forEach((item, idx) => {
        if (item && item.id) {
          store.put({ ...item, sortOrder: idx });
        }
      });
      tx.oncomplete = () => resolve({ ok: true, quotaExceeded: false, error: null });
      tx.onerror = () =>
        resolve({
          ok: false,
          quotaExceeded: isQuotaError(tx.error),
          error: tx.error?.message || '播报记录写入失败',
        });
      tx.onabort = () =>
        resolve({
          ok: false,
          quotaExceeded: isQuotaError(tx.error),
          error: tx.error?.message || '播报记录事务中止',
        });
    });
  } catch (err) {
    return {
      ok: false,
      quotaExceeded: isQuotaError(err),
      error: err?.message || '播报记录写入失败',
    };
  }
}

export async function saveAvatarsToIdb(avatars = {}) {
  try {
    const db = await openDataDb();
    return await new Promise((resolve) => {
      const tx = db.transaction(STORE_AVATARS, 'readwrite');
      const store = tx.objectStore(STORE_AVATARS);
      store.clear();
      for (const [personaId, dataUrl] of Object.entries(avatars || {})) {
        if (personaId && typeof dataUrl === 'string' && dataUrl) {
          store.put({ personaId, dataUrl });
        }
      }
      tx.oncomplete = () => resolve({ ok: true, quotaExceeded: false, error: null });
      tx.onerror = () =>
        resolve({
          ok: false,
          quotaExceeded: isQuotaError(tx.error),
          error: tx.error?.message || '头像写入失败',
        });
      tx.onabort = () =>
        resolve({
          ok: false,
          quotaExceeded: isQuotaError(tx.error),
          error: tx.error?.message || '头像事务中止',
        });
    });
  } catch (err) {
    return {
      ok: false,
      quotaExceeded: isQuotaError(err),
      error: err?.message || '头像写入失败',
    };
  }
}

export async function clearHeavyDataStore() {
  if (!isDataStoreSupported()) return true;
  try {
    const db = await openDataDb();
    return await new Promise((resolve) => {
      const tx = db.transaction(
        [STORE_ENTRIES, STORE_BROADCASTS, STORE_AVATARS, STORE_META],
        'readwrite'
      );
      tx.objectStore(STORE_ENTRIES).clear();
      tx.objectStore(STORE_BROADCASTS).clear();
      tx.objectStore(STORE_AVATARS).clear();
      tx.objectStore(STORE_META).clear();
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
      tx.onabort = () => resolve(false);
    });
  } catch {
    return false;
  }
}

// 崩溃/异常抢救导出时尽力拉取 IndexedDB 中的正文与播报快照
export async function dumpHeavyDataForRescue() {
  if (!isDataStoreSupported()) return null;
  const res = await loadHeavyStateFromIdb();
  if (!res.ok) return null;
  return {
    entries: res.entries,
    broadcasts: res.broadcasts,
    avatars: res.avatars,
    meta: res.meta,
  };
}
