import React, { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { RecordView } from '@/pages/RecordView';
import { BroadcastView } from '@/pages/BroadcastView';
import { AchievementToast } from '@/components/ui/AchievementToast';
import { SubtleScrollIndicator } from '@/components/ui/SubtleScrollIndicator';
import {
  AppStatusBanners,
  CorruptedStateView,
  DesktopSidebar,
  ExitToast,
  MobileBottomNav,
  MobileTopHeader,
} from '@/components/layout/AppChrome';
import { DEFAULT_BODY_TAGS } from './data/presets';
import { getTodayKey, parseDateKey } from './utils/date';
import { buildScheduleContext } from './utils/calendarEvents';
import { enrichEntryMemory } from './utils/memory';
import { clearAudioCache, pruneCachedAudio } from './utils/audioCache';
import {
  cancelMorningNotification,
  scheduleTomorrowMorningNotification,
} from './services/morningNotification';
import { fetchWeather, isWeatherCacheFresh } from './services/weatherApi';
import { generateAutoDiaryWithApi } from './services/broadcastApi';
import { buildAutoDiaryFacts, generateLocalAutoDiary } from './utils/autoDiary';
import { clearAllCapsuleAudio, getDueCapsules, pruneCapsuleAudio } from './utils/capsuleStore';
import {
  addCheckInDate,
  evaluateAchievements,
  isLateNightNow,
  normalizeAchievements,
} from './utils/achievementEngine';
import {
  clearNativeDeviceData,
  getTodaySongs,
  getTodayUsageStats,
  isDeviceInsightsAvailable,
} from './services/deviceInsights';
import { AudioProvider } from './contexts/AudioContext';
import { useBackHandler } from './hooks/useBackHandler';
import { useVirtualKeyboardOpen } from './hooks/useVirtualKeyboardOpen';
import { useElasticOverscroll } from './hooks/useElasticOverscroll';
import { useAchievementToasts } from './hooks/useAchievementToasts';
import { useMedalDevActions } from './hooks/useMedalDevActions';
import { useNativeBridgeSync } from './hooks/useNativeBridgeSync';
import { BACK_PRIORITY } from './utils/backNavigation';
import {
  attachBroadcastForDate,
  buildInitialDraft,
  mergeHeavyRecords,
  toBroadcastSnapshot,
} from './utils/appStateHelpers';
import {
  clearAllStorage,
  clearCorruptedBackup,
  clearDraftEntry,
  createDefaultState,
  createEmptyEntry,
  exportRawLocalStorageBackup,
  getAllPersonas,
  loadInitialState,
  QUOTE_CACHE_KEY,
  saveDraftEntry,
  saveState,
  scaleStatusValue,
} from './utils/storage';
import {
  deleteSingleEntryFromIdb,
  isDataStoreSupported,
  loadHeavyStateFromIdb,
  saveAvatarsToIdb,
  saveBroadcastsToIdb,
  saveHeavyStateToIdb,
  saveSingleEntryToIdb,
} from './utils/dataStore';
import { CURRENT_SCHEMA_VERSION } from './utils/schema';

const OnboardingWizard = lazy(() =>
  import('@/pages/OnboardingWizard').then((m) => ({ default: m.OnboardingWizard }))
);
const ScheduleView = lazy(() =>
  import('@/pages/ScheduleView').then((m) => ({ default: m.ScheduleView }))
);
const HistoryView = lazy(() =>
  import('@/pages/HistoryView').then((m) => ({ default: m.HistoryView }))
);
const SettingsView = lazy(() =>
  import('@/pages/SettingsView').then((m) => ({ default: m.SettingsView }))
);
const DevLabView = lazy(() =>
  import('@/pages/DevLabView').then((m) => ({ default: m.DevLabView }))
);
const CapsuleDrawer = lazy(() =>
  import('@/components/features/CapsuleDrawer').then((m) => ({ default: m.CapsuleDrawer }))
);
const MedalInspectModal = lazy(() =>
  import('@/components/features/MedalShowcase').then((m) => ({ default: m.MedalInspectModal }))
);

export default function App() {
  const [initialBoot] = useState(() => {
    const boot = loadInitialState();
    const today = getTodayKey();
    const draftInit = buildInitialDraft(boot.state, today);
    return { ...boot, today, draftInit };
  });

  const [state, setState] = useState(initialBoot.state);
  const stateRef = useRef(state);
  stateRef.current = state;

  const [corruptedState, setCorruptedState] = useState(() => ({
    active: initialBoot.corrupted,
    backupKey: initialBoot.corruptedBackupKey,
    error: initialBoot.corruptedError,
    exported: false,
  }));
  const [tabStack, setTabStack] = useState(['record']);
  const activeTab = tabStack[tabStack.length - 1];
  const [cameFromHistory, setCameFromHistory] = useState(false);
  const [medalDevOpen, setMedalDevOpen] = useState(false);

  const navigateTab = useCallback((nextTab, { keepHistoryOrigin = false } = {}) => {
    setMedalDevOpen(false);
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
  const editingDateRef = useRef(editingDate);
  editingDateRef.current = editingDate;

  const [draftEntry, setDraftEntry] = useState(initialBoot.draftInit.entry);
  const [draftRestored, setDraftRestored] = useState(initialBoot.draftInit.restored);
  const draftDirtyRef = useRef(false);
  const [savedFlash, setSavedFlash] = useState(false);
  const savedFlashTimerRef = useRef(null);
  const [saveError, setSaveError] = useState('');
  const [openAnniversaryFlag, setOpenAnniversaryFlag] = useState(false);
  const [storageWarning, setStorageWarning] = useState('');
  const [storageMode, setStorageMode] = useState(() =>
    isDataStoreSupported() ? 'hydrating' : 'localStorage-fallback'
  );
  const storageModeRef = useRef(storageMode);
  storageModeRef.current = storageMode;
  const hydrationPromiseRef = useRef(Promise.resolve());
  const [zeroInputLoading, setZeroInputLoading] = useState(false);
  const [autoBroadcastSignal, setAutoBroadcastSignal] = useState(0);
  const [stopAudioSignal, setStopAudioSignal] = useState(0);
  const [capsuleDrawerOpen, setCapsuleDrawerOpen] = useState(false);
  const [capsuleDrawerMounted, setCapsuleDrawerMounted] = useState(false);
  const [devInspectTarget, setDevInspectTarget] = useState(null);
  const [quickNoteFocusSignal, setQuickNoteFocusSignal] = useState(0);
  const [widgetQuote, setWidgetQuote] = useState(() => {
    try {
      const raw = localStorage.getItem(QUOTE_CACHE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed?.quote?.text) return parsed.quote.text;
      }
    } catch {
      // ignore
    }
    return '';
  });

  const openCapsuleDrawer = useCallback(() => {
    setCapsuleDrawerMounted(true);
    setCapsuleDrawerOpen(true);
  }, []);

  const { currentToast, enqueueAchievementToasts } = useAchievementToasts();

  useEffect(
    () => () => {
      if (savedFlashTimerRef.current) clearTimeout(savedFlashTimerRef.current);
    },
    []
  );

  // 启动时完成 IndexedDB 异步加载与旧版 localStorage -> IndexedDB 无损迁移
  useEffect(() => {
    if (corruptedState.active) return undefined;
    let cancelled = false;

    const runHydration = async () => {
      if (!isDataStoreSupported()) {
        if (!cancelled) {
          storageModeRef.current = 'localStorage-fallback';
          setStorageMode('localStorage-fallback');
          setState((prev) => {
            if (prev.achievements?.backfilledV1) return prev;
            const { achievements } = evaluateAchievements(prev, { silent: true });
            return { ...prev, achievements };
          });
        }
        return;
      }

      const idbRes = await loadHeavyStateFromIdb();
      if (cancelled) return;

      if (initialBoot.needsIdbMigration) {
        const merged = mergeHeavyRecords(
          idbRes.ok && idbRes.hasData ? idbRes : null,
          initialBoot.state
        );
        const writeRes = await saveHeavyStateToIdb({
          entries: merged.entries,
          broadcasts: merged.broadcasts,
          avatars: merged.avatars,
          schemaVersion: CURRENT_SCHEMA_VERSION,
        });
        if (cancelled) return;

        if (writeRes.ok) {
          const nextBase = {
            ...stateRef.current,
            version: CURRENT_SCHEMA_VERSION,
            idbMigrated: true,
            entries: merged.entries,
            broadcasts: merged.broadcasts,
            avatars: merged.avatars,
          };
          const finalState = nextBase.achievements?.backfilledV1
            ? nextBase
            : {
                ...nextBase,
                achievements: evaluateAchievements(nextBase, { silent: true }).achievements,
              };
          // 仅在 IndexedDB 确认提交后再收缩 localStorage 为轻量配置
          saveState(finalState, { lightOnly: true });
          stateRef.current = finalState;
          storageModeRef.current = 'idb';
          setState(finalState);
          setStorageMode('idb');
          if (!draftDirtyRef.current) {
            const draftInit = buildInitialDraft(finalState, getTodayKey());
            setDraftEntry(draftInit.entry);
            setDraftRestored(draftInit.restored);
          }
        } else {
          // 迁移写入失败时完整保留旧 localStorage 数据，绝不丢失
          storageModeRef.current = 'localStorage-fallback';
          setStorageMode('localStorage-fallback');
          setStorageWarning(
            writeRes.quotaExceeded
              ? '存储空间不足，暂保留兼容存储模式，建议导出备份并清理空间。'
              : 'IndexedDB 暂不可用，已自动保留兼容存储模式。'
          );
          setState((prev) => {
            if (prev.achievements?.backfilledV1) return prev;
            const { achievements } = evaluateAchievements(prev, { silent: true });
            return { ...prev, achievements };
          });
        }
        return;
      }

      if (idbRes.ok) {
        const merged = mergeHeavyRecords(idbRes, stateRef.current);
        const nextBase = {
          ...stateRef.current,
          version: CURRENT_SCHEMA_VERSION,
          idbMigrated: true,
          entries: merged.entries,
          broadcasts: merged.broadcasts,
          avatars: merged.avatars,
        };
        const finalState = nextBase.achievements?.backfilledV1
          ? nextBase
          : {
              ...nextBase,
              achievements: evaluateAchievements(nextBase, { silent: true }).achievements,
            };
        stateRef.current = finalState;
        storageModeRef.current = 'idb';
        setState(finalState);
        setStorageMode('idb');
        if (!draftDirtyRef.current) {
          const draftInit = buildInitialDraft(finalState, getTodayKey());
          setDraftEntry(draftInit.entry);
          setDraftRestored(draftInit.restored);
        }
      } else {
        storageModeRef.current = 'localStorage-fallback';
        setStorageMode('localStorage-fallback');
        setStorageWarning('IndexedDB 读取受限，已切换至兼容存储模式，建议定期导出备份。');
      }
    };

    hydrationPromiseRef.current = runHydration();
    return () => {
      cancelled = true;
    };
  }, [corruptedState.active, initialBoot]);

  // Callback passed to AudioProvider when sleep timer finishes or another channel pauses ambient
  const handleAmbientTimerEnd = useCallback(() => {
    setState((prev) => ({
      ...prev,
      ambientConfig: { ...prev.ambientConfig, enabled: false },
    }));
  }, []);

  // Automatically detect midnight / next-day resume so draft & daily broadcast always roll over
  useEffect(() => {
    const checkDateRollover = () => {
      const current = getTodayKey();
      if (current !== todayKey) {
        const wasOnPreviousToday = editingDate === todayKey;
        setTodayKey(current);
        if (wasOnPreviousToday) {
          draftDirtyRef.current = false;
          const draftInit = buildInitialDraft(stateRef.current, current);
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
  }, [todayKey, editingDate]);

  // Sync theme attribute and browser theme-color meta tag
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', state.theme);
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) {
      meta.setAttribute('content', state.theme === 'prts' ? '#141516' : '#101113');
    }
  }, [state.theme]);

  // Persist lightweight prefs (or full fallback) to localStorage once hydration finishes
  useEffect(() => {
    if (corruptedState.active || storageMode === 'hydrating') return;
    const res = saveState(state, { lightOnly: storageMode === 'idb' });
    if (res && !res.ok) {
      setStorageWarning(
        res.quotaExceeded
          ? '本地存储空间不足，部分配置可能未保存，建议立即导出备份。'
          : `本地配置持久化失败：${res.error || '存储受限'}`
      );
    }
  }, [state, corruptedState.active, storageMode]);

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
    () => buildScheduleContext(parseDateKey(todayKey), state.schedules || []).todayUncompleted,
    [state.schedules, todayKey]
  );

  // ===== 语音时光胶囊 =====
  const dueCapsules = useMemo(
    () => getDueCapsules(state.capsules || [], todayKey),
    [state.capsules, todayKey]
  );

  const handleAddCapsule = (capsule) =>
    setState((prev) => {
      const nextState = { ...prev, capsules: [capsule, ...(prev.capsules || [])] };
      const { achievements, events } = evaluateAchievements(nextState, { currentEntry: draftEntry });
      enqueueAchievementToasts(events);
      return { ...nextState, achievements };
    });

  const handleMarkCapsuleOpened = (id) =>
    setState((prev) => {
      const nextState = {
        ...prev,
        capsules: (prev.capsules || []).map((c) =>
          c.id === id && !c.openedAt ? { ...c, openedAt: new Date().toISOString() } : c
        ),
      };
      const { achievements, events } = evaluateAchievements(nextState, { currentEntry: draftEntry });
      enqueueAchievementToasts(events);
      return { ...nextState, achievements };
    });

  const handleManualCheckIn = useCallback(() => {
    const today = getTodayKey();
    setState((prev) => {
      const checked = addCheckInDate(prev.achievements, today);
      const nextState = { ...prev, achievements: checked };
      const { achievements, events } = evaluateAchievements(nextState, { currentEntry: draftEntry });
      enqueueAchievementToasts(events);
      return { ...nextState, achievements };
    });
  }, [draftEntry, enqueueAchievementToasts]);

  const persistIdbWhenReady = useCallback((taskFn, onFailure) => {
    const run = async () => {
      if (storageModeRef.current === 'hydrating') {
        await hydrationPromiseRef.current;
      }
      if (storageModeRef.current !== 'idb') return;
      const res = await taskFn();
      if (res && !res.ok && onFailure) {
        onFailure(res);
      }
    };
    run();
  }, []);

  const handleFragmentsChange = useCallback(
    (nextFragments, { added = false } = {}) => {
      const today = getTodayKey();
      const targetDate = editingDate || today;
      const lateHit = added && isLateNightNow();
      const curExisting = stateRef.current.entries?.[targetDate];
      const updatedSavedEntry = curExisting
        ? {
            ...curExisting,
            fragments: nextFragments,
            updatedAt: new Date().toISOString(),
          }
        : null;
      if (updatedSavedEntry) {
        stateRef.current = {
          ...stateRef.current,
          entries: { ...stateRef.current.entries, [targetDate]: updatedSavedEntry },
        };
      }

      setState((prev) => {
        const existingEntry = prev.entries[targetDate];
        const nextEntryForDate = existingEntry
          ? {
              ...existingEntry,
              fragments: nextFragments,
              updatedAt: updatedSavedEntry?.updatedAt || new Date().toISOString(),
            }
          : null;
        const nextEntries = nextEntryForDate
          ? {
              ...prev.entries,
              [targetDate]: nextEntryForDate,
            }
          : prev.entries;

        if (!added) {
          return nextEntryForDate ? { ...prev, entries: nextEntries } : prev;
        }

        const prevAch = normalizeAchievements(prev.achievements);
        const withCheckIn = addCheckInDate(prevAch, today);
        const fragCount = Array.isArray(nextFragments) ? nextFragments.length : 0;
        const nextState = {
          ...prev,
          entries: nextEntries,
          achievements: {
            ...withCheckIn,
            stats: {
              ...withCheckIn.stats,
              totalFragments: (withCheckIn.stats.totalFragments || 0) + 1,
              maxDailyFragments: Math.max(withCheckIn.stats.maxDailyFragments || 0, fragCount),
              lateNightCount: (withCheckIn.stats.lateNightCount || 0) + (lateHit ? 1 : 0),
            },
          },
        };
        const { achievements, events } = evaluateAchievements(nextState, {
          currentEntry: { ...draftEntry, fragments: nextFragments },
        });
        enqueueAchievementToasts(events);
        return { ...nextState, achievements };
      });
      if (updatedSavedEntry) {
        persistIdbWhenReady(
          () => saveSingleEntryToIdb(updatedSavedEntry),
          (res) =>
            setStorageWarning(
              res.quotaExceeded
                ? '本地存储空间不足，碎片速记可能未写入磁盘，建议立即导出备份。'
                : `碎片速记持久化失败：${res.error || '存储受限'}`
            )
        );
      }
    },
    [editingDate, draftEntry, enqueueAchievementToasts, persistIdbWhenReady]
  );

  const handleMedalDevAction = useMedalDevActions({
    draftEntry,
    theme: state.theme,
    setState,
    enqueueAchievementToasts,
  });

  const handleBroadcastListened = useCallback(() => {
    const lateHit = isLateNightNow();
    setState((prev) => {
      const prevAch = normalizeAchievements(prev.achievements);
      const nextState = {
        ...prev,
        achievements: {
          ...prevAch,
          stats: {
            ...prevAch.stats,
            broadcastListenCount: (prevAch.stats.broadcastListenCount || 0) + 1,
            lateNightCount: (prevAch.stats.lateNightCount || 0) + (lateHit ? 1 : 0),
          },
        },
      };
      const { achievements, events } = evaluateAchievements(nextState, { currentEntry: draftEntry });
      enqueueAchievementToasts(events);
      return { ...nextState, achievements };
    });
  }, [draftEntry, enqueueAchievementToasts]);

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
        anniversaries: state.anniversaries || [],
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
      state.anniversaries,
      state.theme,
      activePersona,
      state.userName,
    ]
  );

  const { exitToastVisible } = useNativeBridgeSync({
    state,
    stateRef,
    corruptedActive: corruptedState.active,
    editingDate,
    editingDateRef,
    todayKey,
    draftEntry,
    draftDirtyRef,
    widgetQuote,
    setState,
    setCameFromHistory,
    setEditingDate,
    setDraftEntry,
    setDraftRestored,
    setQuickNoteFocusSignal,
    navigateTab,
    handleSyncInsights,
    handleScheduleMorningPush,
    enqueueAchievementToasts,
  });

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
    if (saveError) setSaveError('');
    const stamped =
      patch && Object.prototype.hasOwnProperty.call(patch, 'statusValue')
        ? { ...patch, sanityUpdatedAt: Date.now() }
        : patch;
    setDraftEntry((prev) => ({ ...prev, ...stamped }));
  };

  const handleDiscardDraft = () => {
    draftDirtyRef.current = false;
    clearDraftEntry();
    setDraftRestored(false);
    setSaveError('');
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

  const handleSaveEntry = async () => {
    if (storageModeRef.current === 'hydrating') {
      await hydrationPromiseRef.current;
    }

    const prev = stateRef.current;
    const max = prev.theme === 'prts' ? 135 : 100;
    const lateHit = isLateNightNow();
    const baseEntry = attachBroadcastForDate(
      {
        ...draftEntry,
        date: editingDate,
        statusValue: Math.min(max, Math.max(0, Number(draftEntry.statusValue) || 0)),
        statusMax: max,
        updatedAt: new Date().toISOString(),
      },
      prev.broadcasts,
      editingDate
    );
    const finalized = enrichEntryMemory(baseEntry);
    const attachedFinal = attachBroadcastForDate(finalized, prev.broadcasts, editingDate);

    const prevAch = normalizeAchievements(prev.achievements);
    const withCheckIn = addCheckInDate(prevAch, editingDate);
    const candidateState = {
      ...prev,
      entries: {
        ...prev.entries,
        [editingDate]: attachedFinal,
      },
      achievements: {
        ...withCheckIn,
        stats: {
          ...withCheckIn.stats,
          lateNightCount: (withCheckIn.stats.lateNightCount || 0) + (lateHit ? 1 : 0),
        },
      },
    };
    const { achievements, events } = evaluateAchievements(candidateState, {
      currentEntry: attachedFinal,
    });
    const nextState = { ...candidateState, achievements };

    // 显式等待持久化确认：写入失败时绝不显示“已保存 / 已归档”，并保留草稿
    let persistOk = false;
    let errMsg = '';
    if (storageModeRef.current === 'idb') {
      const idbRes = await saveSingleEntryToIdb(attachedFinal);
      const prefRes = idbRes.ok ? saveState(nextState, { lightOnly: true }) : { ok: true };
      if (idbRes.ok && prefRes.ok) {
        persistOk = true;
      } else {
        const quota = Boolean(idbRes.quotaExceeded || prefRes.quotaExceeded);
        errMsg = quota
          ? '本地存储空间不足，保存失败，请导出备份后清理空间'
          : `保存失败（${idbRes.error || prefRes.error || '存储写入受限'}），内容已保留在编辑框`;
      }
    } else {
      const lsRes = saveState(nextState, { lightOnly: false });
      if (lsRes.ok) {
        persistOk = true;
      } else {
        errMsg = lsRes.quotaExceeded
          ? '本地存储空间不足，保存失败，请导出备份后清理空间'
          : `保存失败（${lsRes.error || '存储写入受限'}），内容已保留在编辑框`;
      }
    }

    if (!persistOk) {
      setSavedFlash(false);
      setSaveError(errMsg);
      setStorageWarning(errMsg);
      return false;
    }

    draftDirtyRef.current = false;
    clearDraftEntry();
    setDraftRestored(false);
    setSaveError('');
    setStorageWarning('');
    setDraftEntry(attachedFinal);
    stateRef.current = nextState;
    setState(nextState);
    enqueueAchievementToasts(events);
    setSavedFlash(true);
    if (savedFlashTimerRef.current) clearTimeout(savedFlashTimerRef.current);
    savedFlashTimerRef.current = setTimeout(() => {
      setSavedFlash(false);
      savedFlashTimerRef.current = null;
    }, 1800);
    return true;
  };

  const handleCommitEntry = useCallback(
    (entryToCommit) => {
      const curState = stateRef.current;
      const max = curState.theme === 'prts' ? 135 : 100;
      const targetDate = entryToCommit?.date || editingDate;
      const baseEntry = attachBroadcastForDate(
        {
          ...entryToCommit,
          date: targetDate,
          statusValue: Math.min(max, Math.max(0, Number(entryToCommit?.statusValue) || 0)),
          statusMax: max,
          updatedAt: new Date().toISOString(),
        },
        curState.broadcasts,
        targetDate
      );
      const finalized = enrichEntryMemory(baseEntry);
      const committedEntry = attachBroadcastForDate(finalized, curState.broadcasts, targetDate);
      stateRef.current = {
        ...curState,
        entries: {
          ...curState.entries,
          [targetDate]: committedEntry,
        },
      };
      if (targetDate === editingDate) {
        draftDirtyRef.current = false;
        clearDraftEntry();
        setDraftRestored(false);
        setSaveError('');
      }
      setDraftEntry((prev) => (prev.date === targetDate ? committedEntry : prev));
      setState((prev) => {
        const withCheckIn = addCheckInDate(prev.achievements, targetDate);
        const latestAttached = attachBroadcastForDate(finalized, prev.broadcasts, targetDate);
        const nextState = {
          ...prev,
          entries: {
            ...prev.entries,
            [targetDate]: latestAttached,
          },
          achievements: withCheckIn,
        };
        const { achievements, events } = evaluateAchievements(nextState, {
          currentEntry: latestAttached,
        });
        enqueueAchievementToasts(events);
        return { ...nextState, achievements };
      });
      persistIdbWhenReady(
        () => saveSingleEntryToIdb(committedEntry),
        (res) =>
          setStorageWarning(
            res.quotaExceeded
              ? '本地存储空间不足，归档写入失败，请立即导出备份。'
              : `归档写入失败：${res.error || '存储受限'}`
          )
      );
      return committedEntry;
    },
    [editingDate, enqueueAchievementToasts, persistIdbWhenReady]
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
    const curExisting = stateRef.current.entries?.[dateKey];
    const updatedEntry = curExisting
      ? {
          ...curExisting,
          keywords: keywords || curExisting.keywords,
          summary: summary || curExisting.summary,
        }
      : null;
    if (updatedEntry) {
      stateRef.current = {
        ...stateRef.current,
        entries: { ...stateRef.current.entries, [dateKey]: updatedEntry },
      };
    }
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
    if (updatedEntry) {
      persistIdbWhenReady(() => saveSingleEntryToIdb(updatedEntry));
    }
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
  const virtualKeyboardOpen = useVirtualKeyboardOpen();
  const mainContentRef = useRef(null);

  useElasticOverscroll({
    contentRef: mainContentRef,
    enabled: isMainShellActive,
  });

  useBackHandler(isEditingPastDate, handleBackFromPastDate, {
    priority: BACK_PRIORITY.SUBVIEW,
    depth: cameFromHistory ? 2 : 1,
  });

  useBackHandler(isMainShellActive && tabStack.length > 1, popTab, {
    priority: BACK_PRIORITY.TAB,
    depth: Math.max(0, tabStack.length - 1),
  });

  const handleDeleteEntry = (dateKey) => {
    const nextRefEntries = { ...(stateRef.current.entries || {}) };
    delete nextRefEntries[dateKey];
    stateRef.current = { ...stateRef.current, entries: nextRefEntries };
    setState((prev) => {
      const copy = { ...prev.entries };
      delete copy[dateKey];
      return { ...prev, entries: copy };
    });
    persistIdbWhenReady(() => deleteSingleEntryFromIdb(dateKey));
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
    const nextAvatars = { ...(stateRef.current.avatars || {}) };
    if (dataUrl) nextAvatars[personaId] = dataUrl;
    else delete nextAvatars[personaId];
    stateRef.current = { ...stateRef.current, avatars: nextAvatars };

    setState((prev) => {
      const next = { ...(prev.avatars || {}) };
      if (dataUrl) next[personaId] = dataUrl;
      else delete next[personaId];
      return { ...prev, avatars: next };
    });
    persistIdbWhenReady(
      () => saveAvatarsToIdb(nextAvatars),
      (res) =>
        setStorageWarning(
          res.quotaExceeded
            ? '本地存储空间不足，头像可能未保存，建议更换更小的图片。'
            : `头像保存失败：${res.error || '存储受限'}`
        )
    );
  };

  const handleAddBroadcast = (record) => {
    const snapshot = toBroadcastSnapshot(record);
    if (snapshot && record?.date) {
      setDraftEntry((prev) =>
        prev.date === record.date ? { ...prev, savedBroadcast: snapshot } : prev
      );
    }
    const curState = stateRef.current;
    const nextBroadcasts = [record, ...(curState.broadcasts || [])].slice(0, 30);
    const curEntryForDate = record?.date ? curState.entries?.[record.date] : null;
    const updatedDateEntry =
      snapshot && record?.date
        ? {
            ...(curEntryForDate || createEmptyEntry(record.date, curState.theme)),
            savedBroadcast: snapshot,
            updatedAt: curEntryForDate?.updatedAt || record.createdAt || new Date().toISOString(),
          }
        : null;
    stateRef.current = {
      ...curState,
      broadcasts: nextBroadcasts,
      ...(updatedDateEntry && record?.date
        ? { entries: { ...curState.entries, [record.date]: updatedDateEntry } }
        : {}),
    };

    setState((prev) => {
      const next = [record, ...prev.broadcasts].slice(0, 30);
      // Automatically prune orphaned IndexedDB audio blobs outside the kept 30 records
      pruneCachedAudio(next.map((b) => b.id));
      const existingEntry = record?.date ? prev.entries[record.date] : null;
      let nextEntries = prev.entries;
      if (snapshot && record?.date) {
        const baseEntry = existingEntry || createEmptyEntry(record.date, prev.theme);
        nextEntries = {
          ...prev.entries,
          [record.date]: {
            ...baseEntry,
            savedBroadcast: snapshot,
            updatedAt: baseEntry.updatedAt || record.createdAt || new Date().toISOString(),
          },
        };
      }
      const withCheckIn = addCheckInDate(prev.achievements, record?.date || getTodayKey());
      const nextState = {
        ...prev,
        entries: nextEntries,
        broadcasts: next,
        achievements: withCheckIn,
      };
      const { achievements, events } = evaluateAchievements(nextState, {
        currentEntry: nextEntries[record?.date] || draftEntry,
      });
      enqueueAchievementToasts(events);
      return {
        ...nextState,
        achievements,
      };
    });
    persistIdbWhenReady(
      async () => {
        const ops = [saveBroadcastsToIdb(nextBroadcasts)];
        if (updatedDateEntry) ops.push(saveSingleEntryToIdb(updatedDateEntry));
        const results = await Promise.all(ops);
        return results.find((r) => r && !r.ok) || { ok: true };
      },
      (failed) =>
        setStorageWarning(
          failed.quotaExceeded
            ? '本地存储空间不足，播报记录可能未写入磁盘，建议导出备份。'
            : `播报持久化失败：${failed.error || '存储受限'}`
        )
    );
  };

  const handleRestoreBackup = async (normalizedState, { keepLocalCapsules = false } = {}) => {
    if (storageModeRef.current === 'hydrating') {
      await hydrationPromiseRef.current;
    }

    const prev = stateRef.current;
    let nextCapsules = Array.isArray(normalizedState.capsules) ? normalizedState.capsules : [];
    if (keepLocalCapsules) {
      const localList = Array.isArray(prev.capsules) ? prev.capsules : [];
      const mergedMap = new Map();
      for (const c of nextCapsules) {
        if (c?.id) mergedMap.set(c.id, c);
      }
      for (const c of localList) {
        if (c?.id) mergedMap.set(c.id, c);
      }
      nextCapsules = Array.from(mergedMap.values());
    }

    const merged = {
      ...normalizedState,
      version: CURRENT_SCHEMA_VERSION,
      idbMigrated: storageModeRef.current === 'idb',
      capsules: nextCapsules,
    };
    const { achievements } = evaluateAchievements(merged, { silent: true });
    const nextState = { ...merged, achievements };

    // 先持久化再切状态，确保备份恢复原子落盘
    if (storageModeRef.current === 'idb') {
      const idbRes = await saveHeavyStateToIdb({
        entries: nextState.entries,
        broadcasts: nextState.broadcasts,
        avatars: nextState.avatars,
        schemaVersion: CURRENT_SCHEMA_VERSION,
      });
      if (!idbRes.ok) {
        const msg = idbRes.quotaExceeded
          ? '存储空间不足，无法写入备份数据，请清理空间后重试'
          : `备份写入 IndexedDB 失败：${idbRes.error || '存储受限'}`;
        setStorageWarning(msg);
        return { ok: false, error: msg };
      }
      const prefRes = saveState(nextState, { lightOnly: true });
      if (!prefRes.ok) {
        const msg = `配置写入失败：${prefRes.error || '存储受限'}`;
        setStorageWarning(msg);
        return { ok: false, error: msg };
      }
    } else {
      const lsRes = saveState(nextState, { lightOnly: false });
      if (!lsRes.ok) {
        const msg = lsRes.quotaExceeded
          ? '本地存储空间不足，无法写入完整备份'
          : `备份写入失败：${lsRes.error || '存储受限'}`;
        setStorageWarning(msg);
        return { ok: false, error: msg };
      }
    }

    // 重置旧 TTS 音频缓存避免同 ID 播报命中旧音色，未勾选保留本机胶囊时同步清理孤儿胶囊录音
    await clearAudioCache();
    if (!keepLocalCapsules) {
      await pruneCapsuleAudio(nextCapsules.map((c) => c.id));
    }

    draftDirtyRef.current = false;
    clearDraftEntry();
    setDraftRestored(false);
    setSaveError('');
    setStorageWarning('');
    setStopAudioSignal((n) => n + 1);
    stateRef.current = nextState;
    setState(nextState);

    const today = getTodayKey();
    const existing = nextState.entries?.[today];
    const targetMax = nextState.theme === 'prts' ? 135 : 100;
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
        : createEmptyEntry(today, nextState.theme)
    );
    return { ok: true, error: null };
  };

  const handleResetAll = async () => {
    draftDirtyRef.current = false;
    setDraftRestored(false);
    setSaveError('');
    setStorageWarning('');
    setStopAudioSignal((n) => n + 1);
    await Promise.allSettled([
      Promise.resolve(clearAllStorage()),
      clearAudioCache(),
      clearAllCapsuleAudio(),
      cancelMorningNotification(),
    ]);
    clearNativeDeviceData();
    const fresh = {
      ...createDefaultState(),
      idbMigrated: storageModeRef.current === 'idb',
    };
    stateRef.current = fresh;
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

  if (corruptedState.active) {
    return (
      <CorruptedStateView
        corruptedState={corruptedState}
        exitToastVisible={exitToastVisible}
        theme={state.theme}
        onExportRaw={async () => {
          const ok = await exportRawLocalStorageBackup(corruptedState.backupKey);
          if (ok) {
            setCorruptedState((prev) => ({ ...prev, exported: true }));
          }
        }}
        onResetCorrupted={() => {
          clearCorruptedBackup(corruptedState.backupKey);
          setCorruptedState({ active: false, backupKey: null, error: null, exported: false });
        }}
      />
    );
  }

  if (!state.onboardingCompleted) {
    return (
      <div>
        <SubtleScrollIndicator className="fixed bottom-[calc(4.75rem+var(--safe-bottom))] right-[4px] top-[calc(var(--safe-top)+4.25rem)] md:bottom-3 md:top-3" />
        <ExitToast visible={exitToastVisible} theme={state.theme} />
        <Suspense fallback={null}>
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
        </Suspense>
      </div>
    );
  }

  const isPrts = state.theme === 'prts';
  const cloudTtsReady =
    state.ttsConfig?.engine === 'cloud' && Boolean(state.ttsConfig?.apiKey?.trim());

  return (
    <AudioProvider
      ttsRate={state.ttsRate}
      ttsVoiceURI={state.ttsVoiceURI}
      cloudTtsReady={cloudTtsReady}
      ambientConfig={state.ambientConfig}
      onDisableAmbient={handleAmbientTimerEnd}
      onBroadcastListened={handleBroadcastListened}
    >
      <div className="app-shell flex flex-col md:flex-row">
        <AchievementToast toast={currentToast} theme={state.theme} />

        <DesktopSidebar
          theme={state.theme}
          activeTab={activeTab}
          onNavigateTab={navigateTab}
          onToggleTheme={handleToggleTheme}
          onSelectTheme={handleSetTheme}
        />

        <div className="flex min-w-0 flex-1 flex-col md:pt-[var(--safe-top)]">
          {isPrts && <div className="prts-stripe hidden w-full md:block" />}

          <MobileTopHeader
            theme={state.theme}
            onToggleTheme={handleToggleTheme}
            onSelectTheme={handleSetTheme}
          />

          <AppStatusBanners
            storageWarning={storageWarning}
            draftRestored={draftRestored}
            activeTab={activeTab}
            onExportBackup={() => exportRawLocalStorageBackup()}
            onDismissWarning={() => setStorageWarning('')}
            onDiscardDraft={handleDiscardDraft}
            onDismissDraftRestored={() => setDraftRestored(false)}
          />

          <main
            ref={mainContentRef}
            className="mx-auto w-full max-w-[680px] flex-1 md:max-w-[65rem] md:px-3 md:pt-3 lg:px-8 lg:pt-5"
          >
            {medalDevOpen && (
              <Suspense fallback={null}>
                <DevLabView
                  theme={state.theme}
                  achievements={state.achievements}
                  onDevAction={handleMedalDevAction}
                  onInspectMedal={setDevInspectTarget}
                  onBack={() => setMedalDevOpen(false)}
                />
              </Suspense>
            )}

            {!medalDevOpen && activeTab === 'record' && (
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
                achievements={state.achievements}
                zeroInputLoading={zeroInputLoading}
                onZeroInputBriefing={handleZeroInputBriefing}
                onOpenCapsules={openCapsuleDrawer}
                onManualCheckIn={handleManualCheckIn}
                onFragmentsChange={handleFragmentsChange}
                onQuoteChange={setWidgetQuote}
                quickNoteFocusSignal={quickNoteFocusSignal}
                onConsumedQuickNoteFocus={() => setQuickNoteFocusSignal(0)}
                onUpdateEntry={handleUpdateDraft}
                onSaveEntry={handleSaveEntry}
                onAddBodyTag={handleAddBodyTag}
                onToggleSchedule={handleToggleSchedule}
                onGoSchedule={() => navigateTab('schedule')}
                onOpenAnniversaries={handleOpenAnniversaries}
                onGoBroadcast={() => navigateTab('broadcast')}
                onBackToToday={handleBackToToday}
                savedFlash={savedFlash}
                saveError={saveError}
              />
            )}

            {!medalDevOpen && activeTab === 'schedule' && (
              <Suspense fallback={null}>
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
              </Suspense>
            )}

            {/* Keep BroadcastView mounted while hidden so switching tabs never interrupts voice or drops an in-flight API generation */}
            <div className={!medalDevOpen && activeTab === 'broadcast' ? 'block' : 'hidden'}>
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
                dueCapsules={dueCapsules}
                autoGenerateSignal={autoBroadcastSignal}
                stopAudioSignal={stopAudioSignal}
                deviceInsights={state.deviceInsights}
                flipToMuteEnabled={state.flipToMuteEnabled !== false}
                easterEggUnlocked={Boolean(state.easterEggUnlocked)}
                achievements={state.achievements}
                broadcasts={state.broadcasts}
                ttsRate={state.ttsRate}
                ttsVoiceURI={state.ttsVoiceURI}
                onChangeTtsRate={(ttsRate) => setState((prev) => ({ ...prev, ttsRate }))}
                onChangeTtsVoiceURI={(ttsVoiceURI) =>
                  setState((prev) => ({ ...prev, ttsVoiceURI }))
                }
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
                onOpenCapsules={openCapsuleDrawer}
                onAddBroadcast={handleAddBroadcast}
                onGoSettings={() => navigateTab('settings')}
              />
            </div>

            {!medalDevOpen && activeTab === 'history' && (
              <Suspense fallback={null}>
                <HistoryView
                  theme={state.theme}
                  entries={state.entries}
                  broadcasts={state.broadcasts}
                  achievements={state.achievements}
                  onManualCheckIn={handleManualCheckIn}
                  onSelectEntry={handleSelectHistoryEntry}
                  onDeleteEntry={handleDeleteEntry}
                />
              </Suspense>
            )}

            {!medalDevOpen && activeTab === 'settings' && (
              <Suspense fallback={null}>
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
                    setState((prev) => {
                      const prevAch = normalizeAchievements(prev.achievements);
                      const nextState = {
                        ...prev,
                        easterEggUnlocked: true,
                        achievements: {
                          ...prevAch,
                          stats: { ...prevAch.stats, aboutEasterEgg: true },
                        },
                      };
                      const { achievements, events } = evaluateAchievements(nextState, {
                        currentEntry: draftEntry,
                      });
                      enqueueAchievementToasts(events);
                      return { ...nextState, achievements };
                    })
                  }
                  onPauseAmbientForAbout={() =>
                    setState((prev) => ({
                      ...prev,
                      ambientConfig: { ...prev.ambientConfig, enabled: false },
                    }))
                  }
                  onOpenMedalDevLab={() => setMedalDevOpen(true)}
                  onRestartOnboarding={() =>
                    setState((prev) => ({ ...prev, onboardingCompleted: false }))
                  }
                  onResetAll={handleResetAll}
                />
              </Suspense>
            )}
          </main>
        </div>

        {capsuleDrawerMounted && (
          <Suspense fallback={null}>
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
          </Suspense>
        )}

        {devInspectTarget && (
          <Suspense fallback={null}>
            <MedalInspectModal
              medal={devInspectTarget.medal}
              record={devInspectTarget.record}
              stats={state.achievements?.stats || {}}
              medals={state.achievements?.medals || {}}
              theme={state.theme}
              onClose={() => setDevInspectTarget(null)}
            />
          </Suspense>
        )}

        <MobileBottomNav
          theme={state.theme}
          activeTab={activeTab}
          virtualKeyboardOpen={virtualKeyboardOpen}
          onNavigateTab={navigateTab}
        />

        <SubtleScrollIndicator className="fixed bottom-[calc(4.75rem+var(--safe-bottom))] right-[4px] top-[calc(var(--safe-top)+4.25rem)] md:bottom-3 md:top-3" />
        <ExitToast visible={exitToastVisible} theme={state.theme} />
      </div>
    </AudioProvider>
  );
}
