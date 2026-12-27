import {
  BUILTIN_PERSONAS,
  DEFAULT_API_CONFIG,
  DEFAULT_BODY_TAGS,
  DEFAULT_TTS_CONFIG,
  DEFAULT_WEATHER_CONFIG,
} from '../data/presets';
import { getTodayKey } from '../utils/date';

const STORAGE_KEY = 'evening_diary_app_v1';

export function createEmptyEntry(dateKey = getTodayKey(), theme = 'minimal') {
  return {
    date: dateKey,
    statusValue: theme === 'prts' ? 96 : 70,
    statusMax: theme === 'prts' ? 135 : 100,
    steps: '',
    sleepHours: '',
    bodyTags: [],
    diary: '',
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

export function loadState() {
  const defaults = createDefaultState();
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return defaults;

    const merged = {
      ...defaults,
      ...parsed,
      apiConfig: {
        ...DEFAULT_API_CONFIG,
        ...(parsed.apiConfig || {}),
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

    return merged;
  } catch {
    return defaults;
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
