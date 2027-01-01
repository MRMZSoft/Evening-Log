import {
  BUILTIN_PERSONAS,
  DEFAULT_API_CONFIG,
  DEFAULT_BODY_TAGS,
  DEFAULT_TTS_CONFIG,
  DEFAULT_WEATHER_CONFIG,
} from '../data/presets';
import { getTodayKey } from '../utils/date';
import { createDefaultAchievements, normalizeAchievements } from './achievementEngine';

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
    version: 2,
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

export function loadInitialState() {
  const defaults = createDefaultState();
  let raw = null;
  try {
    raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return { state: defaults, corrupted: false, corruptedBackupKey: null, corruptedError: null };
    }
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      throw new Error('本地状态格式异常（非 JSON 对象）');
    }

    const rawApi = parsed.apiConfig || {};
    const migratedApi =
      !rawApi.apiKey?.trim() &&
      rawApi.model === 'deepseek-chat' &&
      (!rawApi.baseUrl || rawApi.baseUrl === DEFAULT_API_CONFIG.baseUrl)
        ? { ...rawApi, model: DEFAULT_API_CONFIG.model }
        : rawApi;
    const inferredProvider =
      migratedApi.provider ||
      (!migratedApi.baseUrl || String(migratedApi.baseUrl).includes('api.deepseek.com')
        ? 'deepseek'
        : String(migratedApi.baseUrl).includes('api.openai.com')
          ? 'openai'
          : String(migratedApi.baseUrl).includes('siliconflow')
            ? 'siliconflow'
            : String(migratedApi.baseUrl).includes('bigmodel.cn')
              ? 'zhipu'
              : 'custom');
    const mergedKeysByProvider = {
      ...(migratedApi.keysByProvider && typeof migratedApi.keysByProvider === 'object'
        ? migratedApi.keysByProvider
        : {}),
    };
    if (migratedApi.apiKey?.trim() && !mergedKeysByProvider[inferredProvider]) {
      mergedKeysByProvider[inferredProvider] = migratedApi.apiKey;
    }

    const merged = {
      ...defaults,
      ...parsed,
      apiConfig: {
        ...DEFAULT_API_CONFIG,
        ...migratedApi,
        provider: inferredProvider,
        keysByProvider: mergedKeysByProvider,
      },
      weatherConfig: {
        ...DEFAULT_WEATHER_CONFIG,
        ...(parsed.weatherConfig || {}),
      },
      ttsConfig: {
        ...DEFAULT_TTS_CONFIG,
        ...(parsed.ttsConfig || {}),
      },
      ambientConfig: {
        ...defaults.ambientConfig,
        ...(parsed.ambientConfig || {}),
        type:
          parsed.ambientConfig?.type === 'bgm-secret-channel'
            ? 'rain'
            : parsed.ambientConfig?.type || defaults.ambientConfig.type,
        // 浏览器刷新后音频无法自动播放，始终以关闭状态启动，避免开关显示开启却无声
        enabled: false,
      },
      customPersonas: Array.isArray(parsed.customPersonas) ? parsed.customPersonas : [],
      customBodyTags: Array.isArray(parsed.customBodyTags) ? parsed.customBodyTags : [],
      entries: parsed.entries && typeof parsed.entries === 'object' ? parsed.entries : {},
      broadcasts: Array.isArray(parsed.broadcasts) ? parsed.broadcasts : [],
      schedules: Array.isArray(parsed.schedules) ? parsed.schedules : [],
      anniversaries: Array.isArray(parsed.anniversaries) ? parsed.anniversaries : [],
      easterEggUnlocked: Boolean(parsed.easterEggUnlocked),
      flipToMuteEnabled: parsed.flipToMuteEnabled !== false,
      quoteConfig: {
        ...defaults.quoteConfig,
        ...(parsed.quoteConfig || {}),
        customQuotes: Array.isArray(parsed.quoteConfig?.customQuotes)
          ? parsed.quoteConfig.customQuotes
          : [],
      },
      morningPushConfig: {
        ...defaults.morningPushConfig,
        ...(parsed.morningPushConfig || {}),
      },
      chargeInviteConfig: {
        ...defaults.chargeInviteConfig,
        ...(parsed.chargeInviteConfig || {}),
      },
      capsules: Array.isArray(parsed.capsules) ? parsed.capsules : [],
      achievements: normalizeAchievements(parsed.achievements),
      deviceInsights: {
        usageStats: parsed.deviceInsights?.usageStats || null,
        songsData: parsed.deviceInsights?.songsData || null,
      },
    };

    // Ensure activePersonaId still points to a valid persona
    const allIds = new Set([
      ...BUILTIN_PERSONAS.map((p) => p.id),
      ...merged.customPersonas.map((p) => p.id),
    ]);
    if (!allIds.has(merged.activePersonaId)) {
      merged.activePersonaId = BUILTIN_PERSONAS[0].id;
    }

    return { state: merged, corrupted: false, corruptedBackupKey: null, corruptedError: null };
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

export function exportRawLocalStorageBackup(corruptedBackupKey = null) {
  try {
    const payload = {
      exportedAt: new Date().toISOString(),
      rawMainState: localStorage.getItem(STORAGE_KEY),
      rawDraft: localStorage.getItem(DRAFT_STORAGE_KEY),
      rawCorruptedBackup:
        corruptedBackupKey && corruptedBackupKey !== STORAGE_KEY
          ? localStorage.getItem(corruptedBackupKey)
          : null,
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

export function saveState(state) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    return { ok: true, quotaExceeded: false };
  } catch (err) {
    const quotaExceeded =
      err?.name === 'QuotaExceededError' ||
      err?.code === 22 ||
      err?.code === 1014;
    console.warn('Failed to persist state to localStorage:', err);
    return { ok: false, quotaExceeded };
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
}

export function getAllPersonas(customPersonas = []) {
  return [...BUILTIN_PERSONAS, ...(Array.isArray(customPersonas) ? customPersonas : [])];
}

export function scaleStatusValue(value, fromMax, toMax) {
  if (fromMax === toMax) return Math.min(toMax, Math.max(0, Math.round(value)));
  const ratio = Math.min(1, Math.max(0, Number(value) / (fromMax || 100)));
  return Math.round(ratio * toMax);
}
