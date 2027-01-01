import {
  BUILTIN_PERSONAS,
  DEFAULT_API_CONFIG,
  DEFAULT_BODY_TAGS,
  DEFAULT_TTS_CONFIG,
  DEFAULT_WEATHER_CONFIG,
} from '../data/presets';
import { getTodayKey } from '../utils/date';
import { createDefaultAchievements } from './achievementEngine';
import { CURRENT_SCHEMA_VERSION, migrateAndValidateState } from './schema';
import { clearHeavyDataStore, dumpHeavyDataForRescue } from './dataStore';

export { CURRENT_SCHEMA_VERSION };
export const STORAGE_KEY = 'evening_diary_app_v1';
export const DRAFT_STORAGE_KEY = 'evening_diary_draft_v1';
export const QUOTE_CACHE_KEY = 'evening_diary_daily_quote_v1';
const CORRUPTED_BACKUP_PREFIX = 'evening_diary_corrupted_backup_';

export function createEmptyEntry(dateKey = getTodayKey(), theme = 'minimal') {
  return {
    date: dateKey,
    statusValue: theme === 'prts' ? 96 : 70,
    statusMax: theme === 'prts' ? 135 : 100,
    steps: '',
    sleepHours: '',
    bodyTags: [],
    diary: '',
    fragments: [],
    dailySong: { title: '', artist: '', count: 0 },
    keywords: [],
    summary: '',
    updatedAt: null,
  };
}

export function createDefaultState() {
  return {
    version: CURRENT_SCHEMA_VERSION,
    idbMigrated: false,
    theme: 'minimal',
    onboardingCompleted: false,
    userName: '',
    restTime: '23:00',
    activePersonaId: 'radio-minimal',
    customPersonas: [],
    avatars: {},
    customBodyTags: [],
    allBodyTags: DEFAULT_BODY_TAGS,
    apiConfig: { ...DEFAULT_API_CONFIG },
    weatherConfig: { ...DEFAULT_WEATHER_CONFIG },
    ttsConfig: { ...DEFAULT_TTS_CONFIG },
    ambientConfig: {
      enabled: false,
      type: 'rain', // 'rain' | 'bridge' | 'radio' | 'rhodes-bgm'
      volume: 0.2,
      timerMinutes: 0, // 0 | 5 | 15 | 30
    },
    easterEggUnlocked: false,
    flipToMuteEnabled: true,
    quoteConfig: {
      mode: 'auto', // 'auto' (极简联网 / PRTS本地) | 'online' | 'local'
      customQuotes: [],
    },
    morningPushConfig: {
      enabled: false,
      time: '07:30',
      lastScheduledAt: null,
      lastPreview: '',
    },
    chargeInviteConfig: {
      enabled: false,
    },
    capsules: [],
    achievements: createDefaultAchievements(),
    deviceInsights: {
      usageStats: null,
      songsData: null,
    },
    entries: {},
    broadcasts: [],
    schedules: [],
    anniversaries: [],
    ttsRate: 0.95,
    ttsVoiceURI: '',
  };
}

export function hasInlineHeavyData(parsed) {
  if (!parsed || typeof parsed !== 'object') return false;
  const hasEntries =
    parsed.entries &&
    typeof parsed.entries === 'object' &&
    !Array.isArray(parsed.entries) &&
    Object.keys(parsed.entries).length > 0;
  const hasBroadcasts = Array.isArray(parsed.broadcasts) && parsed.broadcasts.length > 0;
  const hasAvatars =
    parsed.avatars &&
    typeof parsed.avatars === 'object' &&
    !Array.isArray(parsed.avatars) &&
    Object.keys(parsed.avatars).length > 0;
  return Boolean(hasEntries || hasBroadcasts || hasAvatars);
}

// 剥离大体积字段（entries / broadcasts / avatars），仅将轻量偏好写入 localStorage
// 同时保留 theme 字段，保证 index.html 启动脚本零闪烁加载暗色主题
export function splitLightPrefsForLocalStorage(state) {
  if (!state || typeof state !== 'object') return createDefaultState();
  return {
    ...state,
    version: CURRENT_SCHEMA_VERSION,
    idbMigrated: true,
    entries: {},
    broadcasts: [],
    avatars: {},
  };
}

export function loadInitialState() {
  const defaults = createDefaultState();
  let raw = null;
  try {
    raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return {
        state: defaults,
        corrupted: false,
        corruptedBackupKey: null,
        corruptedError: null,
        needsIdbMigration: false,
        hasIdbMigratedFlag: false,
        validationWarnings: [],
      };
    }
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      throw new Error('本地状态格式异常（非 JSON 对象）');
    }

    const { state: merged, warnings } = migrateAndValidateState(parsed, defaults, {
      forBackup: false,
    });

    const inlineHeavy = hasInlineHeavyData(parsed);
    const hasFlag = Boolean(parsed.idbMigrated);

    return {
      state: merged,
      corrupted: false,
      corruptedBackupKey: null,
      corruptedError: null,
      needsIdbMigration: inlineHeavy || !hasFlag,
      hasIdbMigratedFlag: hasFlag,
      validationWarnings: warnings,
    };
  } catch (err) {
    let backupKey = null;
    if (raw) {
      backupKey = `${CORRUPTED_BACKUP_PREFIX}${Date.now()}`;
      try {
        localStorage.setItem(backupKey, raw);
      } catch {
        // Quota may be full; keep original STORAGE_KEY untouched by blocking overwrite in App
        backupKey = STORAGE_KEY;
      }
    }
    console.warn('Failed to parse persisted state:', err);
    return {
      state: defaults,
      corrupted: Boolean(raw),
      corruptedBackupKey: backupKey,
      corruptedError: err?.message || '数据解析失败',
      needsIdbMigration: false,
      hasIdbMigratedFlag: false,
      validationWarnings: [],
    };
  }
}

export function loadState() {
  return loadInitialState().state;
}

export function loadDraftEntry() {
  try {
    const raw = localStorage.getItem(DRAFT_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || !parsed.date || !parsed.entry) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function saveDraftEntry(dateKey, entry) {
  if (!dateKey || !entry) return false;
  try {
    localStorage.setItem(
      DRAFT_STORAGE_KEY,
      JSON.stringify({
        date: dateKey,
        entry,
        savedAt: Date.now(),
      })
    );
    return true;
  } catch {
    return false;
  }
}

export function clearDraftEntry() {
  try {
    localStorage.removeItem(DRAFT_STORAGE_KEY);
  } catch {
    // ignore
  }
}

export async function exportRawLocalStorageBackup(corruptedBackupKey = null) {
  try {
    let indexedDbData = null;
    try {
      indexedDbData = await dumpHeavyDataForRescue();
    } catch {
      indexedDbData = null;
    }
    const payload = {
      exportedAt: new Date().toISOString(),
      rawMainState: localStorage.getItem(STORAGE_KEY),
      rawDraft: localStorage.getItem(DRAFT_STORAGE_KEY),
      rawCorruptedBackup:
        corruptedBackupKey && corruptedBackupKey !== STORAGE_KEY
          ? localStorage.getItem(corruptedBackupKey)
          : null,
      indexedDbData,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `evening-diary-raw-rescue-${getTodayKey()}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    return true;
  } catch {
    return false;
  }
}

export function clearCorruptedBackup(backupKey) {
  if (!backupKey || backupKey === STORAGE_KEY) return;
  try {
    localStorage.removeItem(backupKey);
  } catch {
    // ignore
  }
}

export function saveState(state, { lightOnly = false } = {}) {
  try {
    const payload = lightOnly ? splitLightPrefsForLocalStorage(state) : state;
    localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    return { ok: true, quotaExceeded: false, error: null };
  } catch (err) {
    const quotaExceeded =
      err?.name === 'QuotaExceededError' ||
      err?.code === 22 ||
      err?.code === 1014;
    console.warn('Failed to persist state to localStorage:', err);
    return {
      ok: false,
      quotaExceeded,
      error: err?.message || 'localStorage 写入失败',
    };
  }
}

export function clearAllStorage() {
  try {
    localStorage.removeItem(STORAGE_KEY);
    localStorage.removeItem(DRAFT_STORAGE_KEY);
    localStorage.removeItem(QUOTE_CACHE_KEY);
  } catch {
    // ignore
  }
  return clearHeavyDataStore();
}

export function getAllPersonas(customPersonas = []) {
  return [...BUILTIN_PERSONAS, ...(Array.isArray(customPersonas) ? customPersonas : [])];
}

export function scaleStatusValue(value, fromMax, toMax) {
  if (fromMax === toMax) return Math.min(toMax, Math.max(0, Math.round(value)));
  const ratio = Math.min(1, Math.max(0, Number(value) / (fromMax || 100)));
  return Math.round(ratio * toMax);
}
