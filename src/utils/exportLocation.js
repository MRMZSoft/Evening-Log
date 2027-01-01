import {
  clearBackupDirectory,
  getBackupDirectory,
  isDeviceInsightsAvailable,
  pickBackupDirectory,
  saveBackupFileNative,
} from '@/services/deviceInsights';

const EXPORT_DB_NAME = 'evening_diary_export_v1';
const EXPORT_DB_VERSION = 1;
const EXPORT_STORE_NAME = 'handles';
const BACKUP_DIR_KEY = 'backup_dir';

function openExportDb() {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('当前环境不支持 IndexedDB'));
      return;
    }
    const req = indexedDB.open(EXPORT_DB_NAME, EXPORT_DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(EXPORT_STORE_NAME)) {
        db.createObjectStore(EXPORT_STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('打开导出配置存储失败'));
  });
}

async function readWebDirHandle() {
  try {
    const db = await openExportDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(EXPORT_STORE_NAME, 'readonly');
      const req = tx.objectStore(EXPORT_STORE_NAME).get(BACKUP_DIR_KEY);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return null;
  }
}

async function writeWebDirHandle(handle) {
  const db = await openExportDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(EXPORT_STORE_NAME, 'readwrite');
    tx.objectStore(EXPORT_STORE_NAME).put(handle, BACKUP_DIR_KEY);
    tx.oncomplete = () => resolve(true);
    tx.onerror = () => reject(tx.error || new Error('保存导出目录失败'));
  });
}

async function deleteWebDirHandle() {
  try {
    const db = await openExportDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(EXPORT_STORE_NAME, 'readwrite');
      tx.objectStore(EXPORT_STORE_NAME).delete(BACKUP_DIR_KEY);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    return false;
  }
}

function browserDownload(content, filename, mimeType) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function getExportLocationCapabilities() {
  if (isDeviceInsightsAvailable()) {
    return { mode: 'android-saf', canPickFolder: true };
  }
  if (typeof window !== 'undefined' && typeof window.showDirectoryPicker === 'function') {
    return { mode: 'web-fs', canPickFolder: true };
  }
  return { mode: 'download', canPickFolder: false };
}

export async function getSavedExportLocation() {
  const caps = getExportLocationCapabilities();
  if (caps.mode === 'android-saf') {
    const res = await getBackupDirectory();
    if (res?.uri) {
      return {
        configured: true,
        displayName: res.displayName || '已选文件夹',
        mode: 'android-saf',
      };
    }
    return { configured: false, displayName: '', mode: 'android-saf' };
  }

  if (caps.mode === 'web-fs') {
    const handle = await readWebDirHandle();
    if (handle?.name) {
      return {
        configured: true,
        displayName: handle.name,
        mode: 'web-fs',
      };
    }
    return { configured: false, displayName: '', mode: 'web-fs' };
  }

  return { configured: false, displayName: '', mode: 'download' };
}

export async function pickExportLocation() {
  const caps = getExportLocationCapabilities();
  if (caps.mode === 'android-saf') {
    const res = await pickBackupDirectory();
    if (res?.cancelled) {
      return { cancelled: true, configured: false, displayName: '', mode: 'android-saf' };
    }
    return {
      cancelled: false,
      configured: Boolean(res?.uri),
      displayName: res?.displayName || '已选文件夹',
      mode: 'android-saf',
    };
  }

  if (caps.mode === 'web-fs') {
    try {
      const handle = await window.showDirectoryPicker({
        id: 'evening-log-backup',
        mode: 'readwrite',
      });
      await writeWebDirHandle(handle);
      return {
        cancelled: false,
        configured: true,
        displayName: handle.name,
        mode: 'web-fs',
      };
    } catch (err) {
      if (err?.name === 'AbortError') {
        return { cancelled: true, configured: false, displayName: '', mode: 'web-fs' };
      }
      throw new Error(err?.message || '无法访问所选文件夹', { cause: err });
    }
  }

  return {
    cancelled: true,
    configured: false,
    displayName: '',
    mode: 'download',
    unsupported: true,
  };
}

export async function clearExportLocation() {
  const caps = getExportLocationCapabilities();
  if (caps.mode === 'android-saf') {
    await clearBackupDirectory();
  } else if (caps.mode === 'web-fs') {
    await deleteWebDirHandle();
  }
  return { configured: false, displayName: '', mode: caps.mode };
}

export async function writeExportFile({ content, filename, mimeType }) {
  const caps = getExportLocationCapabilities();

  if (caps.mode === 'android-saf') {
    const res = await saveBackupFileNative({ filename, content, mimeType });
    if (res?.cancelled) {
      return { ok: false, cancelled: true, method: 'android-picker', locationLabel: '' };
    }
    if (res?.saved) {
      return {
        ok: true,
        cancelled: false,
        method: res.method || 'android-saf',
        filename: res.filename || filename,
        locationLabel: res.locationLabel || '所选位置',
      };
    }
    throw new Error('保存文件失败');
  }

  if (caps.mode === 'web-fs') {
    const handle = await readWebDirHandle();
    if (handle) {
      try {
        let perm = await handle.queryPermission?.({ mode: 'readwrite' });
        if (perm !== 'granted') {
          perm = await handle.requestPermission?.({ mode: 'readwrite' });
        }
        if (perm === 'granted') {
          const fileHandle = await handle.getFileHandle(filename, { create: true });
          const writable = await fileHandle.createWritable();
          await writable.write(content);
          await writable.close();
          return {
            ok: true,
            cancelled: false,
            method: 'web-fs',
            filename,
            locationLabel: handle.name,
          };
        }
      } catch {
        // 目录被移动/删除或权限拒绝，回退浏览器默认下载并提示
        browserDownload(content, filename, mimeType);
        return {
          ok: true,
          cancelled: false,
          fallback: true,
          method: 'download',
          filename,
          locationLabel: '浏览器默认下载（原文件夹不可用）',
        };
      }
    }
  }

  browserDownload(content, filename, mimeType);
  return {
    ok: true,
    cancelled: false,
    method: 'download',
    filename,
    locationLabel: '浏览器默认下载',
  };
}
