import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { BookOpen, CalendarClock, PenLine, Radio, Settings } from 'lucide-react';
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
import { scheduleTomorrowMorningNotification } from './services/morningNotification';
import { CapsuleDrawer } from './components/CapsuleDrawer';
import { fetchWeather, isWeatherCacheFresh } from './services/weatherApi';
import { generateAutoDiaryWithApi } from './services/broadcastApi';
import { buildAutoDiaryFacts, generateLocalAutoDiary } from './utils/autoDiary';
import { clearAllCapsuleAudio, getDueCapsules } from './utils/capsuleStore';
import {
  checkMediaPermission,
  checkUsagePermission,
  getTodaySongs,
  getTodayUsageStats,
  isDeviceInsightsAvailable,
  markBroadcastGenerated,
  onOpenTabRequest,
  syncChargeInviteConfig,
} from './services/deviceInsights';
import { useAmbientAudio } from './hooks/useAmbientAudio';
import {
  clearAllStorage,
  createDefaultState,
  createEmptyEntry,
  getAllPersonas,
  loadState,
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

export default function App() {
  const [state, setState] = useState(() => loadState());
  const [activeTab, setActiveTab] = useState('record');
  const [todayKey, setTodayKey] = useState(() => getTodayKey());
  const [editingDate, setEditingDate] = useState(() => getTodayKey());
  const [draftEntry, setDraftEntry] = useState(() => {
    const initial = loadState();
    const today = getTodayKey();
    const existing = initial.entries[today];
    if (existing) {
      const targetMax = initial.theme === 'prts' ? 135 : 100;
      return {
        ...existing,
        statusValue: scaleStatusValue(existing.statusValue, existing.statusMax || 100, targetMax),
        statusMax: targetMax,
      };
    }
    return createEmptyEntry(today, initial.theme);
  });
  const [savedFlash, setSavedFlash] = useState(false);
  const [openAnniversaryFlag, setOpenAnniversaryFlag] = useState(false);
  const [isVoiceActive, setIsVoiceActive] = useState(false);
  const [storageWarning, setStorageWarning] = useState(false);
  const [zeroInputLoading, setZeroInputLoading] = useState(false);
  const [autoBroadcastSignal, setAutoBroadcastSignal] = useState(0);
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
          setEditingDate(current);
          setDraftEntry((prev) => {
            if (prev.date === current) return prev;
            const existing = state.entries[current];
            const targetMax = state.theme === 'prts' ? 135 : 100;
            return existing
              ? {
                  ...existing,
                  statusValue: scaleStatusValue(
                    existing.statusValue,
                    existing.statusMax || 100,
                    targetMax
                  ),
                  statusMax: targetMax,
                }
              : createEmptyEntry(current, state.theme);
          });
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

  // Persist state to localStorage with quota error notice
  useEffect(() => {
    const res = saveState(state);
    if (res && res.quotaExceeded) {
      setStorageWarning(true);
    }
  }, [state]);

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
    setActiveTab('schedule');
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
      if (tab === 'broadcast') setActiveTab('broadcast');
    });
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
    setDraftEntry((prev) => ({ ...prev, ...patch }));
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
      setActiveTab('broadcast');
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
      setEditingDate(dateKey);
      setDraftEntry({
        ...existing,
        statusValue: scaleStatusValue(existing.statusValue, existing.statusMax || 100, targetMax),
        statusMax: targetMax,
      });
      setActiveTab('record');
    }
  };

  const handleBackToToday = () => {
    const today = getTodayKey();
    const existing = state.entries[today];
    const targetMax = state.theme === 'prts' ? 135 : 100;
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
        : createEmptyEntry(today, state.theme)
    );
  };

  const handleDeleteEntry = (dateKey) => {
    setState((prev) => {
      const copy = { ...prev.entries };
      delete copy[dateKey];
      return { ...prev, entries: copy };
    });
    if (dateKey === editingDate) {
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
    clearAllStorage();
    clearAudioCache();
    clearAllCapsuleAudio();
    const fresh = createDefaultState();
    setState(fresh);
    const today = getTodayKey();
    setEditingDate(today);
    setDraftEntry(createEmptyEntry(today, fresh.theme));
    setActiveTab('record');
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

  if (!state.onboardingCompleted) {
    return (
      <div>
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
        <div className="flex items-center justify-between gap-2 bg-danger/15 px-4 py-2 text-[11px] text-danger">
          <span>本地存储空间已接近上限，建议导出备份或删减部分自定义头像。</span>
          <button
            type="button"
            onClick={() => setStorageWarning(false)}
            className="shrink-0 underline"
          >
            知道了
          </button>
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
              <span className="text-sm font-medium tracking-wide text-ink">晚间记录</span>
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
            onGoSchedule={() => setActiveTab('schedule')}
            onOpenAnniversaries={handleOpenAnniversaries}
            onGoBroadcast={() => setActiveTab('broadcast')}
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
            onGoSchedule={() => setActiveTab('schedule')}
            onOpenCapsules={() => setCapsuleDrawerOpen(true)}
            onAddBroadcast={handleAddBroadcast}
            onGoSettings={() => setActiveTab('settings')}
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
                onClick={() => setActiveTab(item.id)}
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
    </div>
  );
}
