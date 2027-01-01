import { CAPSULE_STORE_NAME, openDb } from './audioCache';
import { diffDateKeys, formatDateKeyFromDate } from './calendarEvents';

// 语音时光胶囊：音频 Blob 存 IndexedDB，元数据（标题/日期/状态）存 localStorage 状态树

export async function saveCapsuleAudio(id, blob, mimeType) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(CAPSULE_STORE_NAME, 'readwrite');
    tx.objectStore(CAPSULE_STORE_NAME).put({
      id,
      blob,
      mimeType: mimeType || blob?.type || 'audio/webm',
      size: blob?.size || 0,
      createdAt: new Date().toISOString(),
    });
    tx.oncomplete = () => resolve(true);
    tx.onerror = () => reject(tx.error || new Error('写入 IndexedDB 失败'));
  });
}

export async function getCapsuleAudio(id) {
  try {
    const db = await openDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(CAPSULE_STORE_NAME, 'readonly');
      const req = tx.objectStore(CAPSULE_STORE_NAME).get(id);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return null;
  }
}

export async function deleteCapsuleAudio(id) {
  try {
    const db = await openDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(CAPSULE_STORE_NAME, 'readwrite');
      tx.objectStore(CAPSULE_STORE_NAME).delete(id);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    return false;
  }
}

export async function pruneCapsuleAudio(keepIds = []) {
  try {
    const keepSet = new Set(keepIds);
    const db = await openDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(CAPSULE_STORE_NAME, 'readwrite');
      const store = tx.objectStore(CAPSULE_STORE_NAME);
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

export async function clearAllCapsuleAudio() {
  try {
    const db = await openDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(CAPSULE_STORE_NAME, 'readwrite');
      tx.objectStore(CAPSULE_STORE_NAME).clear();
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    return false;
  }
}

// 距离解封还有几天（<=0 表示已可拆封）
export function daysUntilUnlock(capsule, todayKey) {
  return diffDateKeys(todayKey, capsule?.unlockDate);
}

export function isCapsuleLocked(capsule, todayKey) {
  return daysUntilUnlock(capsule, todayKey) > 0;
}

// 已到期且尚未拆封
export function getDueCapsules(capsules = [], todayKey) {
  return (capsules || [])
    .filter((c) => c && !c.openedAt && !isCapsuleLocked(c, todayKey))
    .sort((a, b) => String(a.unlockDate).localeCompare(String(b.unlockDate)));
}

export function addMonthsToKey(baseKey, months) {
  const [y, m, d] = String(baseKey).split('-').map(Number);
  const target = new Date(y, m - 1 + months, 1);
  const lastDay = new Date(target.getFullYear(), target.getMonth() + 1, 0).getDate();
  target.setDate(Math.min(d, lastDay));
  return formatDateKeyFromDate(target);
}

export function formatCapsuleDuration(sec) {
  const s = Math.max(0, Math.round(Number(sec) || 0));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return m > 0 ? `${m}:${String(r).padStart(2, '0')}` : `0:${String(r).padStart(2, '0')}`;
}

export function formatCapsulesForPrompt(capsules = []) {
  if (!Array.isArray(capsules) || capsules.length === 0) return '';
  return capsules
    .map((c) => `- 「${c.title || '未命名胶囊'}」（录制于 ${c.recordedDate || String(c.recordedAt || '').slice(0, 10)}，今日已可拆封）`)
    .join('\n');
}
