import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, BookOpen, CalendarClock, Download, PenLine, Radio, Settings } from 'lucide-react';
import { ThemeToggle } from './components/ThemeToggle';
import { RhodesMark } from './components/RhodesMark';
import { OnboardingWizard } from './components/OnboardingWizard';
import { RecordView } from './components/RecordView';
import { BroadcastView } from './components/BroadcastView';
import { ScheduleView } from './components/ScheduleView';
import { HistoryView } from './components/HistoryView';
import { SettingsView } from './components/SettingsView';
import { DEFAULT_BODY_TAGS } from './data/presets';
import { getTodayKey } from './utils/date';
import { buildScheduleContext } from './utils/calendarEvents';
import { enrichEntryMemory } from './utils/memory';
import { clearAudioCache, pruneCachedAudio } from './utils/audioCache';
import {
  cancelMorningNotification,
  scheduleTomorrowMorningNotification,
} from './services/morningNotification';
import { CapsuleDrawer } from './components/CapsuleDrawer';
import { fetchWeather, isWeatherCacheFresh } from './services/weatherApi';
import { generateAutoDiaryWithApi } from './services/broadcastApi';
import { buildAutoDiaryFacts, generateLocalAutoDiary } from './utils/autoDiary';
import { clearAllCapsuleAudio, getDueCapsules } from './utils/capsuleStore';
import {
  checkMediaPermission,
  checkUsagePermission,
  clearNativeDeviceData,
  exitNativeApp,
  getTodaySongs,
  getTodayUsageStats,
  isDeviceInsightsAvailable,
  markBroadcastGenerated,
  onNativeBackButton,
  onOpenTabRequest,
  syncChargeInviteConfig,
} from './services/deviceInsights';
import { useAmbientAudio } from './hooks/useAmbientAudio';
import { useBackHandler } from './hooks/useBackHandler';
import {
  attachWebBackBridge,
  BACK_PRIORITY,
  dispatchBackNavigation,
} from './utils/backNavigation';
import {
  clearAllStorage,
  clearCorruptedBackup,
  clearDraftEntry,
  createDefaultState,
  createEmptyEntry,
  exportRawLocalStorageBackup,
  getAllPersonas,
  loadDraftEntry,
  loadInitialState,
  saveDraftEntry,
  saveState,
  scaleStatusValue,
} from './utils/storage';

const NAV_ITEMS = [
  { id: 'record', label: '记录', prts: '作战记录', code: 'LOG', icon: PenLine },
  { id: 'schedule', label: '日程', prts: '行动排期', code: 'OPS', icon: CalendarClock },
  { id: 'broadcast', label: '播报', prts: '通讯广播', code: 'COM', icon: Radio },
  { id: 'history', label: '历史', prts: '档案库', code: 'ARC', icon: BookOpen },
  { id: 'settings', label: '设置', prts: '终端设定', code: 'CFG', icon: Settings },
];

function buildInitialDraft(initialState, today) {
  const targetMax = initialState.theme === 'prts' ? 135 : 100;
  const existing = initialState.entries?.[today];
  const savedDraft = loadDraftEntry();

  if (savedDraft && savedDraft.date === today && savedDraft.entry) {
    const existingUpdatedAt = existing?.updatedAt ? Date.parse(existing.updatedAt) : 0;
    const draftSavedAt = Number(savedDraft.savedAt) || 0;
    if (!existing || (draftSavedAt > 0 && draftSavedAt > existingUpdatedAt)) {
      return {
        entry: {
          ...createEmptyEntry(today, initialState.theme),
          ...savedDraft.entry,
          date: today,
          statusValue: scaleStatusValue(
            savedDraft.entry.statusValue,
            savedDraft.entry.statusMax || 100,
            targetMax
          ),
          statusMax: targetMax,
        },
        restored: true,
      };
    }
  }

  if (existing) {
    return {
      entry: {
        ...existing,
        statusValue: scaleStatusValue(existing.statusValue, existing.statusMax || 100, targetMax),
        statusMax: targetMax,
      },
      restored: false,
    };
  }

  return { entry: createEmptyEntry(today, initialState.theme), restored: false };
}

export default function App() {
  const [initialBoot] = useState(() => {
    const boot = loadInitialState();
    const today = getTodayKey();
    const draftInit = buildInitialDraft(boot.state, today);
    return { ...boot, today, draftInit };
  });

  const [state, setState] = useState(initialBoot.state);
  const [corruptedState, setCorruptedState] = useState(() => ({
    active: initialBoot.corrupted,
    backupKey: initialBoot.corruptedBackupKey,
    error: initialBoot.corruptedError,
    exported: false,
  }));
  const [tabStack, setTabStack] = useState(['record']);
  const activeTab = tabStack[tabStack.length - 1];
  const [cameFromHistory, setCameFromHistory] = useState(false);
  const lastBackAtRef = useRef(0);
  const exitToastTimerRef = useRef(null);
  const [exitToastVisible, setExitToastVisible] = useState(false);

  const navigateTab = useCallback((nextTab, { keepHistoryOrigin = false } = {}) => {
    if (nextTab === 'record' && !keepHistoryOrigin) {
      setCameFromHistory(false);
    }
    setTabStack((prev) => {
      const current = prev[prev.length - 1];
      if (current === nextTab) return prev;
      if (nextTab === 'record') return ['record'];
      const filtered = prev.filter((t) => t !== nextTab);
      return [...filtered, nextTab];
    });
  }, []);

  const popTab = useCallback(() => {
    setTabStack((prev) => (prev.length > 1 ? prev.slice(0, -1) : prev));
  }, []);

  const [todayKey, setTodayKey] = useState(initialBoot.today);
  const [editingDate, setEditingDate] = useState(initialBoot.today);
  const [draftEntry, setDraftEntry] = useState(initialBoot.draftInit.entry);
  const [draftRestored, setDraftRestored] = useState(initialBoot.draftInit.restored);
  const draftDirtyRef = useRef(false);
  const [savedFlash, setSavedFlash] = useState(false);
  const [openAnniversaryFlag, setOpenAnniversaryFlag] = useState(false);
  const [isVoiceActive, setIsVoiceActive] = useState(false);
  const [storageWarning, setStorageWarning] = useState(false);
  const [zeroInputLoading, setZeroInputLoading] = useState(false);
  const [autoBroadcastSignal, setAutoBroadcastSignal] = useState(0);
  const [stopAudioSignal, setStopAudioSignal] = useState(0);
  const [capsuleDrawerOpen, setCapsuleDrawerOpen] = useState(false);

  // Lift ambient audio to App so it keeps playing smoothly across tab switches
  const handleAmbientTimerEnd = useCallback(() => {
    setState((prev) => ({
      ...prev,
      ambientConfig: { ...prev.ambientConfig, enabled: false },
    }));
  }, []);

  const ambient = useAmbientAudio({
    enabled: Boolean(state.ambientConfig?.enabled),
    type: state.ambientConfig?.type || 'rain',
    volume: state.ambientConfig?.volume ?? 0.2,
    timerMinutes: state.ambientConfig?.timerMinutes ?? 0,
    isVoiceActive,
    onTimerEnd: handleAmbientTimerEnd,
  });

  // Automatically detect midnight / next-day resume so draft & daily broadcast always roll over
  useEffect(() => {
    const checkDateRollover = () => {
      const current = getTodayKey();
      if (current !== todayKey) {
        const wasOnPreviousToday = editingDate === todayKey;
        setTodayKey(current);
        if (wasOnPreviousToday) {
          draftDirtyRef.current = false;
          const draftInit = buildInitialDraft(state, current);
          setEditingDate(current);
          setDraftEntry((prev) => (prev.date === current ? prev : draftInit.entry));
          setDraftRestored(draftInit.restored);
        }
      }
    };

    const timer = setInterval(checkDateRollover, 60 * 1000);
    window.addEventListener('focus', checkDateRollover);
    document.addEventListener('visibilitychange', checkDateRollover);
    return () => {
      clearInterval(timer);
      window.removeEventListener('focus', checkDateRollover);
      document.removeEventListener('visibilitychange', checkDateRollover);
    };
  }, [todayKey, editingDate, state.entries, state.theme]);

  // Sync theme attribute and browser theme-color meta tag
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', state.theme);
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) {
      meta.setAttribute('content', state.theme === 'prts' ? '#141516' : '#101113');
    }
  }, [state.theme]);

  // Persist state to localStorage with quota error notice (blocked while corrupted state awaits user action)
  useEffect(() => {
    if (corruptedState.active) return;
    const res = saveState(state);
    if (res && res.ok) {
      setStorageWarning(false);
    } else if (res && res.quotaExceeded) {
      setStorageWarning(true);
    }
  }, [state, corruptedState.active]);

  // Debounced auto-save for unsaved diary draft so mobile background kills never wipe in-progress text
  useEffect(() => {
    if (corruptedState.active || !draftDirtyRef.current) return undefined;
    const timer = setTimeout(() => {
      saveDraftEntry(editingDate, draftEntry);
    }, 500);
    return () => clearTimeout(timer);
  }, [draftEntry, editingDate, corruptedState.active]);

  const personas = useMemo(
    () => getAllPersonas(state.customPersonas),
    [state.customPersonas]
  );

  const activePersona = useMemo(
    () => personas.find((p) => p.id === state.activePersonaId) || personas[0],
    [personas, state.activePersonaId]
  );

  const bodyTagsPool = useMemo(() => {
    const merged = [...DEFAULT_BODY_TAGS, ...(state.customBodyTags || [])];
    return Array.from(new Set(merged));
  }, [state.customBodyTags]);

  const todayUncompletedTasks = useMemo(
    () => buildScheduleContext(new Date(), state.schedules || []).todayUncompleted,
    [state.schedules, todayKey]
  );

  // ===== 语音时光胶囊 =====
  const dueCapsules = useMemo(
    () => getDueCapsules(state.capsules || [], todayKey),
    [state.capsules, todayKey]
  );

  const handleAddCapsule = (capsule) =>
    setState((prev) => ({ ...prev, capsules: [capsule, ...(prev.capsules || [])] }));

  const handleMarkCapsuleOpened = (id) =>
    setState((prev) => ({
      ...prev,
      capsules: (prev.capsules || []).map((c) =>
        c.id === id && !c.openedAt ? { ...c, openedAt: new Date().toISOString() } : c
      ),
    }));

  const handleDeleteCapsule = (id) =>
    setState((prev) => ({
      ...prev,
      capsules: (prev.capsules || []).filter((c) => c.id !== id),
    }));

  const handleAddSchedule = (item) => {
    setState((prev) => ({
      ...prev,
      schedules: [item, ...(prev.schedules || [])],
    }));
  };

  const handleToggleSchedule = (id) => {
    setState((prev) => ({
      ...prev,
      schedules: (prev.schedules || []).map((s) =>
        s.id === id ? { ...s, completed: !s.completed } : s
      ),
    }));
  };

  const handleDeleteSchedule = (id) => {
    setState((prev) => ({
      ...prev,
      schedules: (prev.schedules || []).filter((s) => s.id !== id),
    }));
  };

  const handleAddAnniversary = (item) => {
    setState((prev) => ({
      ...prev,
      anniversaries: [item, ...(prev.anniversaries || [])],
    }));
  };

  const handleDeleteAnniversary = (id) => {
    setState((prev) => ({
      ...prev,
      anniversaries: (prev.anniversaries || []).filter((a) => a.id !== id),
    }));
  };

  const handleOpenAnniversaries = () => {
    setOpenAnniversaryFlag(true);
    navigateTab('schedule');
  };

  const handleSyncInsights = useCallback(({ usageStats, songsData }) => {
    setState((prev) => ({
      ...prev,
      deviceInsights: {
        usageStats: usageStats ?? prev.deviceInsights?.usageStats ?? null,
        songsData: songsData ?? prev.deviceInsights?.songsData ?? null,
      },
    }));

    // Auto-fill today's Daily Song if the user hasn't manually overwritten it
    const topSong = songsData?.topSong;
    if (topSong?.title) {
      setDraftEntry((prev) => {
        if (prev.date !== getTodayKey()) return prev;
        if (prev.dailySong?.title && prev.dailySong.autoFilled === false) return prev;
        return {
          ...prev,
          dailySong: {
            title: topSong.title,
            artist: topSong.artist || '',
            count: topSong.count || 1,
            autoFilled: true,
          },
        };
      });
    }
  }, []);

  // Silently sync native Android usage stats & listened songs on launch / foreground resume
  useEffect(() => {
    if (!isDeviceInsightsAvailable()) return undefined;
    const syncSilently = async () => {
      try {
        const [uPerm, mPerm] = await Promise.all([
          checkUsagePermission(),
          checkMediaPermission(),
        ]);
        const [stats, songs] = await Promise.all([
          uPerm?.granted ? getTodayUsageStats() : Promise.resolve(null),
          mPerm?.granted ? getTodaySongs() : Promise.resolve(null),
        ]);
        if (stats || songs) {
          handleSyncInsights({ usageStats: stats, songsData: songs });
        }
      } catch {
        // ignore safely
      }
    };
    syncSilently();
    const onVisible = () => {
      if (document.visibilityState === 'visible') syncSilently();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [handleSyncInsights]);

  // 同步“晚间充电邀请”配置到原生层（仅 Android）
  useEffect(() => {
    if (!isDeviceInsightsAvailable()) return;
    syncChargeInviteConfig({
      enabled: Boolean(state.chargeInviteConfig?.enabled),
      restTime: state.restTime,
      theme: state.theme,
      userName: state.userName,
    });
  }, [state.chargeInviteConfig?.enabled, state.restTime, state.theme, state.userName]);

  // 告知原生层今晚是否已生成播报，避免重复邀请
  const latestBroadcastAt = state.broadcasts?.[0]?.createdAt;
  useEffect(() => {
    if (!latestBroadcastAt) return;
    const ts = Date.parse(latestBroadcastAt);
    if (!Number.isNaN(ts)) markBroadcastGenerated(ts);
  }, [latestBroadcastAt]);

  // 点击原生通知后直接打开播报页
  useEffect(() => {
    return onOpenTabRequest((tab) => {
      if (tab === 'broadcast') navigateTab('broadcast');
    });
  }, [navigateTab]);

  // 统一接入系统返回键/手势：Android 原生走 OnBackPressedCallback，Web/PWA 走 History 哨兵
  useEffect(() => {
    if (isDeviceInsightsAvailable()) {
      return onNativeBackButton(() => {
        const { handled } = dispatchBackNavigation();
        if (handled) return;

        const now = Date.now();
        if (now - lastBackAtRef.current < 2000) {
          if (exitToastTimerRef.current) {
            clearTimeout(exitToastTimerRef.current);
            exitToastTimerRef.current = null;
          }
          setExitToastVisible(false);
          exitNativeApp();
          return;
        }
        lastBackAtRef.current = now;
        setExitToastVisible(true);
        if (exitToastTimerRef.current) clearTimeout(exitToastTimerRef.current);
        exitToastTimerRef.current = setTimeout(() => {
          setExitToastVisible(false);
          exitToastTimerRef.current = null;
        }, 2000);
      });
    }

    return attachWebBackBridge();
  }, []);

  useEffect(
    () => () => {
      if (exitToastTimerRef.current) clearTimeout(exitToastTimerRef.current);
    },
    []
  );

  const handleScheduleMorningPush = useCallback(
    async (overrides = {}) => {
      const cfg = state.morningPushConfig || {};
      const enabled =
        typeof overrides.enabled === 'boolean' ? overrides.enabled : Boolean(cfg.enabled);
      const time = overrides.time || cfg.time || '07:30';
      const weather =
        overrides.weather !== undefined ? overrides.weather : state.weatherConfig?.cached || null;

      const res = await scheduleTomorrowMorningNotification({
        enabled,
        time,
        weather,
        schedules: state.schedules || [],
        theme: state.theme,
        persona: activePersona,
        userName: state.userName,
      });

      if (res?.ok && !res.skipped) {
        setState((prev) => ({
          ...prev,
          morningPushConfig: {
            ...prev.morningPushConfig,
            lastScheduledAt: res.scheduledAt || new Date().toISOString(),
            lastPreview: res.body || '',
          },
        }));
      }
      return res;
    },
    [
      state.morningPushConfig,
      state.weatherConfig?.cached,
      state.schedules,
      state.theme,
      activePersona,
      state.userName,
    ]
  );

  const handleSetTheme = (nextTheme) => {
    setState((prev) => ({ ...prev, theme: nextTheme }));
    setDraftEntry((prev) => {
      const targetMax = nextTheme === 'prts' ? 135 : 100;
      const currentMax = prev.statusMax || (state.theme === 'prts' ? 135 : 100);
      return {
        ...prev,
        statusValue: scaleStatusValue(prev.statusValue, currentMax, targetMax),
        statusMax: targetMax,
      };
    });
  };

  const handleToggleTheme = () => {
    handleSetTheme(state.theme === 'prts' ? 'minimal' : 'prts');
  };

  const handleUpdateDraft = (patch) => {
    draftDirtyRef.current = true;
    setDraftEntry((prev) => ({ ...prev, ...patch }));
  };

  const handleDiscardDraft = () => {
    draftDirtyRef.current = false;
    clearDraftEntry();
    setDraftRestored(false);
    const existing = state.entries[editingDate];
    const targetMax = state.theme === 'prts' ? 135 : 100;
    setDraftEntry(
      existing
        ? {
            ...existing,
            statusValue: scaleStatusValue(existing.statusValue, existing.statusMax || 100, targetMax),
            statusMax: targetMax,
          }
        : createEmptyEntry(editingDate, state.theme)
    );
  };

  const handleSaveEntry = () => {
    const max = state.theme === 'prts' ? 135 : 100;
    const baseEntry = {
      ...draftEntry,
      date: editingDate,
      statusValue: Math.min(max, Math.max(0, Number(draftEntry.statusValue) || 0)),
      statusMax: max,
      updatedAt: new Date().toISOString(),
    };
    const finalized = enrichEntryMemory(baseEntry);
    draftDirtyRef.current = false;
    clearDraftEntry();
    setDraftRestored(false);
    setDraftEntry(finalized);
    setState((prev) => ({
      ...prev,
      entries: {
        ...prev.entries,
        [editingDate]: finalized,
      },
    }));
    setSavedFlash(true);
    setTimeout(() => setSavedFlash(false), 1800);
  };

  const handleCommitEntry = useCallback(
    (entryToCommit) => {
      const max = state.theme === 'prts' ? 135 : 100;
      const targetDate = entryToCommit?.date || editingDate;
      const baseEntry = {
        ...entryToCommit,
        date: targetDate,
        statusValue: Math.min(max, Math.max(0, Number(entryToCommit?.statusValue) || 0)),
        statusMax: max,
        updatedAt: new Date().toISOString(),
      };
      const finalized = enrichEntryMemory(baseEntry);
      if (targetDate === editingDate) {
        draftDirtyRef.current = false;
        clearDraftEntry();
        setDraftRestored(false);
      }
      setDraftEntry((prev) => (prev.date === targetDate ? finalized : prev));
      setState((prev) => ({
        ...prev,
        entries: {
          ...prev.entries,
          [targetDate]: finalized,
        },
      }));
      return finalized;
    },
    [state.theme, editingDate]
  );

  // 零输入·自动生成今日简报：汇总自动采集数据 -> DeepSeek 写今日回顾 -> 归档 -> 触发晚间播报
  const handleZeroInputBriefing = async () => {
    if (zeroInputLoading) return;
    setZeroInputLoading(true);
    try {
      const today = getTodayKey();
      const baseEntry =
        editingDate === today
          ? draftEntry
          : state.entries[today] || createEmptyEntry(today, state.theme);

      let usage = state.deviceInsights?.usageStats || null;
      let songsData = state.deviceInsights?.songsData || null;
      if (isDeviceInsightsAvailable()) {
        try {
          const [u, s] = await Promise.all([getTodayUsageStats(), getTodaySongs()]);
          if (u?.granted) usage = u;
          if (s?.granted) songsData = s;
          handleSyncInsights({ usageStats: usage, songsData });
        } catch {
          // 原生读取失败时使用已缓存数据
        }
      }
      const song = baseEntry.dailySong?.title?.trim()
        ? baseEntry.dailySong
        : songsData?.topSong || null;

      let weather = state.weatherConfig?.cached || null;
      const wc = state.weatherConfig;
      if (wc?.city?.trim() && !isWeatherCacheFresh(wc.cached, wc.city, wc.provider)) {
        try {
          weather = await fetchWeather(wc, { timeoutMs: 3500 });
          const fresh = weather;
          setState((prev) => ({
            ...prev,
            weatherConfig: { ...prev.weatherConfig, cached: fresh },
          }));
        } catch {
          // 天气失败时沿用缓存
        }
      }

      const todaySchedules = (state.schedules || []).filter((s) => s.date === today);
      const factsInput = {
        entry: baseEntry,
        usageStats: usage,
        dailySong: song,
        weather,
        todaySchedules,
        theme: state.theme,
      };
      const factsText = buildAutoDiaryFacts(factsInput);

      let recap = '';
      if (state.apiConfig?.apiKey?.trim()) {
        try {
          recap = await generateAutoDiaryWithApi({
            apiConfig: state.apiConfig,
            factsText,
            userName: state.userName,
            theme: state.theme,
          });
        } catch {
          // 模型失败时回退本地模板
        }
      }
      if (!recap) recap = generateLocalAutoDiary(factsInput);

      // 重复点击零输入简报时，替换掉上一次自动生成的段落，避免多次叠加【自动回顾】
      const manual = baseEntry.autoGenerated
        ? ''
        : (baseEntry.diary || '').replace(/\n*\s*【自动回顾】[\s\S]*$/, '').trim();
      const nextEntry = {
        ...baseEntry,
        date: today,
        diary: manual ? `${manual}\n\n【自动回顾】${recap}` : recap,
        autoGenerated: !manual,
        dailySong: song
          ? {
              title: song.title || '',
              artist: song.artist || '',
              count: song.count || 0,
              autoFilled: true,
            }
          : baseEntry.dailySong,
      };

      setEditingDate(today);
      setDraftEntry(nextEntry);
      handleCommitEntry(nextEntry);
      navigateTab('broadcast');
      setAutoBroadcastSignal((n) => n + 1);
    } finally {
      setZeroInputLoading(false);
    }
  };

  const handleUpdateEntryMemory = (dateKey, { keywords, summary }) => {
    setDraftEntry((prev) =>
      prev.date === dateKey
        ? { ...prev, keywords: keywords || prev.keywords, summary: summary || prev.summary }
        : prev
    );
    setState((prev) => {
      const existing = prev.entries[dateKey];
      if (!existing) return prev;
      return {
        ...prev,
        entries: {
          ...prev.entries,
          [dateKey]: {
            ...existing,
            keywords: keywords || existing.keywords,
            summary: summary || existing.summary,
          },
        },
      };
    });
  };

  const handleAddBodyTag = (tag) => {
    setState((prev) => {
      const next = Array.from(new Set([...(prev.customBodyTags || []), tag]));
      return { ...prev, customBodyTags: next };
    });
  };

  const handleSelectHistoryEntry = (dateKey) => {
    const existing = state.entries[dateKey];
    if (existing) {
      const targetMax = state.theme === 'prts' ? 135 : 100;
      draftDirtyRef.current = false;
      setDraftRestored(false);
      setCameFromHistory(true);
      setEditingDate(dateKey);
      setDraftEntry({
        ...existing,
        statusValue: scaleStatusValue(existing.statusValue, existing.statusMax || 100, targetMax),
        statusMax: targetMax,
      });
      navigateTab('record', { keepHistoryOrigin: true });
    }
  };

  const handleBackToToday = useCallback(() => {
    const today = getTodayKey();
    draftDirtyRef.current = false;
    setCameFromHistory(false);
    const draftInit = buildInitialDraft(state, today);
    setEditingDate(today);
    setDraftEntry(draftInit.entry);
    setDraftRestored(draftInit.restored);
  }, [state]);

  const handleBackFromPastDate = useCallback(() => {
    const returnToHistory = cameFromHistory;
    handleBackToToday();
    if (returnToHistory) {
      navigateTab('history');
    }
  }, [cameFromHistory, handleBackToToday, navigateTab]);

  const isMainShellActive = state.onboardingCompleted && !corruptedState.active;
  const isEditingPastDate = isMainShellActive && activeTab === 'record' && editingDate !== todayKey;

  useBackHandler(isEditingPastDate, handleBackFromPastDate, {
    priority: BACK_PRIORITY.SUBVIEW,
    depth: cameFromHistory ? 2 : 1,
  });

  useBackHandler(isMainShellActive && tabStack.length > 1, popTab, {
    priority: BACK_PRIORITY.TAB,
    depth: Math.max(0, tabStack.length - 1),
  });

  const handleDeleteEntry = (dateKey) => {
    setState((prev) => {
      const copy = { ...prev.entries };
      delete copy[dateKey];
      return { ...prev, entries: copy };
    });
    if (dateKey === editingDate) {
      draftDirtyRef.current = false;
      clearDraftEntry();
      setDraftRestored(false);
      setDraftEntry(createEmptyEntry(dateKey, state.theme));
    }
  };

  const handleAddPersonas = (list) => {
    setState((prev) => ({
      ...prev,
      customPersonas: [...list, ...prev.customPersonas],
    }));
  };

  const handleDeletePersona = (id) => {
    setState((prev) => {
      const nextCustom = prev.customPersonas.filter((p) => p.id !== id);
      const nextActive = prev.activePersonaId === id ? 'radio-minimal' : prev.activePersonaId;
      return {
        ...prev,
        customPersonas: nextCustom,
        activePersonaId: nextActive,
      };
    });
  };

  const handleSetAvatar = (personaId, dataUrl) => {
    setState((prev) => {
      const next = { ...(prev.avatars || {}) };
      if (dataUrl) next[personaId] = dataUrl;
      else delete next[personaId];
      return { ...prev, avatars: next };
    });
  };

  const handleAddBroadcast = (record) => {
    setState((prev) => {
      const next = [record, ...prev.broadcasts].slice(0, 30);
      // Automatically prune orphaned IndexedDB audio blobs outside the kept 30 records
      pruneCachedAudio(next.map((b) => b.id));
      return {
        ...prev,
        broadcasts: next,
      };
    });
  };

  const handleRestoreBackup = (normalizedState) => {
    draftDirtyRef.current = false;
    clearDraftEntry();
    setDraftRestored(false);
    setStopAudioSignal((n) => n + 1);
    setState((prev) => ({
      ...normalizedState,
      capsules: normalizedState.capsules?.length ? normalizedState.capsules : prev.capsules || [],
    }));
    const today = getTodayKey();
    const existing = normalizedState.entries?.[today];
    const targetMax = normalizedState.theme === 'prts' ? 135 : 100;
    setEditingDate(today);
    setDraftEntry(
      existing
        ? {
            ...existing,
            statusValue: scaleStatusValue(
              existing.statusValue,
              existing.statusMax || 100,
              targetMax
            ),
            statusMax: targetMax,
          }
        : createEmptyEntry(today, normalizedState.theme)
    );
  };

  const handleResetAll = () => {
    draftDirtyRef.current = false;
    setDraftRestored(false);
    setStorageWarning(false);
    setStopAudioSignal((n) => n + 1);
    clearAllStorage();
    clearAudioCache();
    clearAllCapsuleAudio();
    cancelMorningNotification();
    clearNativeDeviceData();
    const fresh = createDefaultState();
    setState(fresh);
    const today = getTodayKey();
    setEditingDate(today);
    setDraftEntry(createEmptyEntry(today, fresh.theme));
    setCapsuleDrawerOpen(false);
    navigateTab('record');
  };

  // Always feed TODAY's entry to BroadcastView so viewing/editing a past archived diary
  // never accidentally mixes last week's text with today's weather & tomorrow's schedule.
  const broadcastEntry = useMemo(() => {
    if (editingDate === todayKey) return draftEntry;
    const existing = state.entries[todayKey];
    const targetMax = state.theme === 'prts' ? 135 : 100;
    if (existing) {
      return {
        ...existing,
        statusValue: scaleStatusValue(existing.statusValue, existing.statusMax || 100, targetMax),
        statusMax: targetMax,
      };
    }
    return createEmptyEntry(todayKey, state.theme);
  }, [editingDate, todayKey, draftEntry, state.entries, state.theme]);

  const exitToastNode = exitToastVisible ? (
    <div
      role="status"
      aria-live="polite"
      className="pointer-events-none fixed bottom-24 left-1/2 z-[60] -translate-x-1/2 whitespace-nowrap rounded-full border border-line bg-card-elevated/95 px-4 py-2 text-xs text-ink shadow-lg backdrop-blur-md animate-soft-in"
    >
      {state.theme === 'prts' ? '再按一次返回退出终端' : '再按一次返回退出应用'}
    </div>
  ) : null;

  if (corruptedState.active) {
    return (
      <div className="app-shell flex min-h-[100dvh] flex-col items-center justify-center px-5 py-10">
        {exitToastNode}
        <div className="surface-card w-full space-y-4 p-5 text-xs">
          <div className="flex items-start gap-3">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-danger" />
            <div className="space-y-1">
              <h1 className="text-base font-semibold text-ink">检测到本地存储数据异常</h1>
              <p className="leading-relaxed text-ink-secondary">
                为了防止覆盖你的历史日记，应用已暂停自动写入并保留了原始数据副本。建议先导出原始数据，再选择初始化。
              </p>
            </div>
          </div>

          {corruptedState.error && (
            <div className="rounded-xl bg-card-elevated px-3 py-2 font-mono text-[11px] leading-relaxed text-ink-muted break-all">
              {corruptedState.error}
            </div>
          )}

          {corruptedState.exported && (
            <div className="rounded-lg bg-ok/10 px-3 py-2 text-ok">
              已导出原始损坏数据文件，请妥善保存以便后续修复。
            </div>
          )}

          <div className="space-y-2 pt-1">
            <button
              type="button"
              onClick={() => {
                const ok = exportRawLocalStorageBackup(corruptedState.backupKey);
                if (ok) {
                  setCorruptedState((prev) => ({ ...prev, exported: true }));
                }
              }}
              className="theme-btn-primary flex w-full items-center justify-center gap-2 py-2.5 text-xs"
            >
              <Download className="h-3.5 w-3.5" />
              <span>导出原始损坏数据</span>
            </button>
            <button
              type="button"
              onClick={() => {
                clearCorruptedBackup(corruptedState.backupKey);
                setCorruptedState({ active: false, backupKey: null, error: null, exported: false });
              }}
              className="theme-btn-ghost w-full py-2.5 text-xs text-danger"
            >
              忽略并初始化为默认状态
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (!state.onboardingCompleted) {
    return (
      <div>
        {exitToastNode}
        <OnboardingWizard
          theme={state.theme}
          userName={state.userName}
          restTime={state.restTime}
          activePersonaId={state.activePersonaId}
          personas={personas}
          apiConfig={state.apiConfig}
          deviceInsights={state.deviceInsights}
          onSyncInsights={handleSyncInsights}
          onChangeTheme={handleSetTheme}
          onChangeUserName={(userName) => setState((prev) => ({ ...prev, userName }))}
          onChangeRestTime={(restTime) => setState((prev) => ({ ...prev, restTime }))}
          onChangePersona={(activePersonaId) =>
            setState((prev) => ({ ...prev, activePersonaId }))
          }
          onChangeApiConfig={(patch) =>
            setState((prev) => ({
              ...prev,
              apiConfig: { ...prev.apiConfig, ...patch },
            }))
          }
          onComplete={() => setState((prev) => ({ ...prev, onboardingCompleted: true }))}
        />
      </div>
    );
  }

  const isPrts = state.theme === 'prts';

  return (
    <div className="app-shell flex flex-col">
      {storageWarning && (
        <div className="flex flex-wrap items-center justify-between gap-2 bg-danger/15 px-4 py-2 text-[11px] text-danger">
          <span>本地存储空间不足，当前改动可能未保存，建议立即导出备份。</span>
          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => exportRawLocalStorageBackup()}
              className="font-medium underline"
            >
              导出备份
            </button>
            <button
              type="button"
              onClick={() => setStorageWarning(false)}
              className="underline opacity-80"
            >
              知道了
            </button>
          </div>
        </div>
      )}
      {draftRestored && activeTab === 'record' && (
        <div className="flex flex-wrap items-center justify-between gap-2 bg-accent-soft px-4 py-2 text-[11px] text-accent">
          <span>已自动恢复上次未保存的草稿。</span>
          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={handleDiscardDraft}
              className="underline opacity-85 hover:opacity-100"
            >
              丢弃草稿
            </button>
            <button
              type="button"
              onClick={() => setDraftRestored(false)}
              className="font-medium underline"
            >
              知道了
            </button>
          </div>
        </div>
      )}
      {/* Sticky Minimal Top Header */}
      <header className="sticky top-0 z-20 bg-bg/85 backdrop-blur-md">
        <div className="flex items-center justify-between px-5 py-3.5">
          <div className="flex items-center gap-2">
            {isPrts ? (
              <>
                <RhodesMark size={28} />
                <div className="leading-tight">
                  <div className="meta-label text-xs font-bold tracking-widest text-ink">
                    RHODES ISLAND<span className="mx-1 text-accent">//</span>PRTS
                  </div>
                  <div className="flex items-center gap-1.5 text-[10px] text-ink-muted">
                    <span className="prts-online" />
                    罗德岛终端 · 已连接
                  </div>
                </div>
              </>
            ) : (
              <span className="text-sm font-medium tracking-wide text-ink">晚间简报</span>
            )}
          </div>

          <ThemeToggle theme={state.theme} onToggle={handleToggleTheme} compact />
        </div>
        {isPrts && <div className="prts-stripe w-full" />}
      </header>

      {/* Main Content */}
      <main className="flex-1">
        {activeTab === 'record' && (
          <RecordView
            theme={state.theme}
            userName={state.userName}
            restTime={state.restTime}
            entry={draftEntry}
            bodyTagsPool={bodyTagsPool}
            anniversaries={state.anniversaries || []}
            todayUncompletedTasks={todayUncompletedTasks}
            quoteConfig={state.quoteConfig}
            deviceInsights={state.deviceInsights}
            dueCapsules={dueCapsules}
            capsuleCount={(state.capsules || []).length}
            zeroInputLoading={zeroInputLoading}
            onZeroInputBriefing={handleZeroInputBriefing}
            onOpenCapsules={() => setCapsuleDrawerOpen(true)}
            onUpdateEntry={handleUpdateDraft}
            onSaveEntry={handleSaveEntry}
            onAddBodyTag={handleAddBodyTag}
            onToggleSchedule={handleToggleSchedule}
            onGoSchedule={() => navigateTab('schedule')}
            onOpenAnniversaries={handleOpenAnniversaries}
            onGoBroadcast={() => navigateTab('broadcast')}
            onBackToToday={handleBackToToday}
            savedFlash={savedFlash}
          />
        )}

        {activeTab === 'schedule' && (
          <ScheduleView
            theme={state.theme}
            schedules={state.schedules || []}
            anniversaries={state.anniversaries || []}
            onAddSchedule={handleAddSchedule}
            onToggleSchedule={handleToggleSchedule}
            onDeleteSchedule={handleDeleteSchedule}
            onAddAnniversary={handleAddAnniversary}
            onDeleteAnniversary={handleDeleteAnniversary}
            initialOpenAnniversary={openAnniversaryFlag}
            onConsumedOpenAnniversary={() => setOpenAnniversaryFlag(false)}
          />
        )}

        {/* Keep BroadcastView mounted while hidden so switching tabs never interrupts voice or drops an in-flight API generation */}
        <div className={activeTab === 'broadcast' ? 'block' : 'hidden'}>
          <BroadcastView
            theme={state.theme}
            userName={state.userName}
            restTime={state.restTime}
            entry={broadcastEntry}
            allEntries={state.entries}
            schedules={state.schedules || []}
            anniversaries={state.anniversaries || []}
            activePersona={activePersona}
            avatars={state.avatars || {}}
            apiConfig={state.apiConfig}
            weatherConfig={state.weatherConfig}
            ttsConfig={state.ttsConfig}
            ambientConfig={state.ambientConfig}
            ambient={ambient}
            dueCapsules={dueCapsules}
            autoGenerateSignal={autoBroadcastSignal}
            stopAudioSignal={stopAudioSignal}
            deviceInsights={state.deviceInsights}
            flipToMuteEnabled={state.flipToMuteEnabled !== false}
            easterEggUnlocked={Boolean(state.easterEggUnlocked)}
            broadcasts={state.broadcasts}
            ttsRate={state.ttsRate}
            ttsVoiceURI={state.ttsVoiceURI}
            onVoiceActiveChange={setIsVoiceActive}
            onChangeTtsRate={(ttsRate) => setState((prev) => ({ ...prev, ttsRate }))}
            onChangeTtsVoiceURI={(ttsVoiceURI) => setState((prev) => ({ ...prev, ttsVoiceURI }))}
            onChangeWeatherCache={(cached) =>
              setState((prev) => ({
                ...prev,
                weatherConfig: { ...prev.weatherConfig, cached },
              }))
            }
            onChangeAmbientConfig={(patch) =>
              setState((prev) => ({
                ...prev,
                ambientConfig: { ...prev.ambientConfig, ...patch },
              }))
            }
            onCommitEntry={handleCommitEntry}
            onUpdateEntryMemory={handleUpdateEntryMemory}
            onScheduleMorningPush={handleScheduleMorningPush}
            onSyncInsights={handleSyncInsights}
            onToggleSchedule={handleToggleSchedule}
            onGoSchedule={() => navigateTab('schedule')}
            onOpenCapsules={() => setCapsuleDrawerOpen(true)}
            onAddBroadcast={handleAddBroadcast}
            onGoSettings={() => navigateTab('settings')}
          />
        </div>

        {activeTab === 'history' && (
          <HistoryView
            theme={state.theme}
            entries={state.entries}
            onSelectEntry={handleSelectHistoryEntry}
            onDeleteEntry={handleDeleteEntry}
          />
        )}

        {activeTab === 'settings' && (
          <SettingsView
            state={state}
            personas={personas}
            activePersona={activePersona}
            onChangeTheme={handleSetTheme}
            onChangeUserName={(userName) => setState((prev) => ({ ...prev, userName }))}
            onChangeRestTime={(restTime) => setState((prev) => ({ ...prev, restTime }))}
            onSelectPersona={(activePersonaId) =>
              setState((prev) => ({ ...prev, activePersonaId }))
            }
            onAddPersonas={handleAddPersonas}
            onDeletePersona={handleDeletePersona}
            onSetAvatar={handleSetAvatar}
            onChangeApiConfig={(patch) =>
              setState((prev) => ({
                ...prev,
                apiConfig: { ...prev.apiConfig, ...patch },
              }))
            }
            onChangeWeatherConfig={(patch) =>
              setState((prev) => ({
                ...prev,
                weatherConfig: { ...prev.weatherConfig, ...patch },
              }))
            }
            onChangeTtsConfig={(patch) =>
              setState((prev) => ({
                ...prev,
                ttsConfig: { ...prev.ttsConfig, ...patch },
              }))
            }
            onChangeTtsRate={(ttsRate) => setState((prev) => ({ ...prev, ttsRate }))}
            onChangeFlipToMute={(flipToMuteEnabled) =>
              setState((prev) => ({ ...prev, flipToMuteEnabled }))
            }
            onChangeQuoteConfig={(patch) =>
              setState((prev) => ({
                ...prev,
                quoteConfig: { ...prev.quoteConfig, ...patch },
              }))
            }
            onChangeMorningPushConfig={(patch) =>
              setState((prev) => ({
                ...prev,
                morningPushConfig: { ...prev.morningPushConfig, ...patch },
              }))
            }
            onScheduleMorningPush={handleScheduleMorningPush}
            onSyncInsights={handleSyncInsights}
            onChangeChargeInviteConfig={(patch) =>
              setState((prev) => ({
                ...prev,
                chargeInviteConfig: { ...prev.chargeInviteConfig, ...patch },
              }))
            }
            onRestoreBackup={handleRestoreBackup}
            onOpenAnniversaries={handleOpenAnniversaries}
            onUnlockEasterEgg={() =>
              setState((prev) => ({ ...prev, easterEggUnlocked: true }))
            }
            onPauseAmbientForAbout={() =>
              setState((prev) => ({
                ...prev,
                ambientConfig: { ...prev.ambientConfig, enabled: false },
              }))
            }
            onRestartOnboarding={() =>
              setState((prev) => ({ ...prev, onboardingCompleted: false }))
            }
            onResetAll={handleResetAll}
          />
        )}
      </main>

      <CapsuleDrawer
        open={capsuleDrawerOpen}
        onClose={() => setCapsuleDrawerOpen(false)}
        theme={state.theme}
        todayKey={todayKey}
        capsules={state.capsules || []}
        onAddCapsule={handleAddCapsule}
        onMarkOpened={handleMarkCapsuleOpened}
        onDeleteCapsule={handleDeleteCapsule}
        onPauseAmbient={() =>
          setState((prev) => ({
            ...prev,
            ambientConfig: { ...prev.ambientConfig, enabled: false },
          }))
        }
      />

      {/* Fixed Bottom Navigation (Mobile-first) */}
      <nav
        className={`bottom-safe-nav fixed bottom-0 left-1/2 z-30 w-full max-w-[480px] -translate-x-1/2 bg-bg/92 px-3 pt-2 backdrop-blur-md ${
          isPrts ? 'border-t border-line' : 'border-t border-white/[0.04]'
        }`}
      >
        <div className="grid grid-cols-5 gap-0.5">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => navigateTab(item.id)}
                className={`relative flex flex-col items-center justify-center gap-1 py-2 text-[11px] transition-colors ${
                  active ? 'text-accent' : 'text-ink-muted hover:text-ink-secondary'
                }`}
              >
                {active && isPrts && (
                  <span className="absolute top-0 h-[2px] w-8 bg-accent" />
                )}
                <Icon className="h-[18px] w-[18px]" strokeWidth={active ? 2.2 : 1.75} />
                <span className={isPrts ? 'meta-label text-[10px]' : 'font-medium'}>
                  {isPrts ? item.prts : item.label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>
      {exitToastNode}
    </div>
  );
}
