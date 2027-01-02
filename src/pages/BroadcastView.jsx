import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Brain,
  CalendarClock,
  Check,
  ChevronDown,
  CloudRain,
  Copy,
  Database,
  Hourglass,
  Loader2,
  Lock,
  Music,
  Pause,
  Play,
  Radio,
  RefreshCw,
  Settings,
  Ship,
  Sparkles,
  Square,
  Timer,
  Volume2,
  VolumeX,
  Waves,
} from 'lucide-react';
import { UNLOCKABLE_BGMS } from '@/data/medals';
import { isBgmUnlocked } from '@/utils/achievementEngine';
import {
  extractMemoryWithApi,
  generateBroadcastWithApi,
  generateLocalMockBroadcast,
} from '../services/broadcastApi';
import { fetchWeather, isWeatherCacheFresh } from '../services/weatherApi';
import { synthesizeCloudTts } from '../services/ttsService';
import {
  deleteCachedAudio,
  getCachedAudio,
  listCachedAudioIds,
  saveCachedAudio,
} from '../utils/audioCache';
import { buildMemoryContext, enrichEntryMemory } from '../utils/memory';
import {
  buildScheduleContext,
  getUpcomingCalendarEvents,
} from '../utils/calendarEvents';
import {
  formatMinutesCompact,
  getTodaySongs,
  getTodayUsageStats,
  isDeviceInsightsAvailable,
} from '../services/deviceInsights';
import { useAudioSession } from '../contexts/AudioContext';
import { useFlipToMute } from '../hooks/useFlipToMute';
import { useMediaSession } from '../hooks/useMediaSession';
import { hapticFlipMute, hapticTap } from '../utils/haptics';
import { Avatar } from '@/components/ui/Avatar';
import { Collapsible } from '@/components/ui/Collapsible';
import { TodayTasksPrompt } from '@/components/features/TodayTasksPrompt';
import { formatDateDisplay, formatTimeShort, getTodayKey, parseDateKey } from '@/utils/date';

const SPEED_PRESETS = [0.75, 0.9, 1.0, 1.15, 1.35];

const AMBIENT_OPTIONS = [
  { id: 'rain', label: '雨声', icon: CloudRain },
  { id: 'bridge', label: '舰桥引擎', icon: Ship },
  { id: 'radio', label: '电台底噪', icon: Radio },
];

const EASTER_EGG_AMBIENT = {
  id: 'rhodes-bgm',
  label: '罗德岛伴你前行',
  icon: Music,
};

const TIMER_OPTIONS = [
  { value: 0, label: '常开' },
  { value: 5, label: '5m' },
  { value: 15, label: '15m' },
  { value: 30, label: '30m' },
];

function formatCountdown(sec) {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function BroadcastView({
  theme,
  userName,
  restTime,
  entry,
  allEntries,
  schedules = [],
  anniversaries = [],
  activePersona,
  avatars = {},
  apiConfig,
  weatherConfig,
  ttsConfig,
  ambientConfig,
  deviceInsights,
  dueCapsules = [],
  autoGenerateSignal = 0,
  stopAudioSignal = 0,
  flipToMuteEnabled = true,
  easterEggUnlocked = false,
  achievements,
  broadcasts,
  ttsRate,
  ttsVoiceURI,
  onChangeTtsRate,
  onChangeTtsVoiceURI,
  onChangeWeatherCache,
  onChangeAmbientConfig,
  onCommitEntry,
  onUpdateEntryMemory,
  onScheduleMorningPush,
  onSyncInsights,
  onToggleSchedule,
  onGoSchedule,
  onOpenCapsules,
  onAddBroadcast,
  onGoSettings,
}) {
  const isPrts = theme === 'prts';
  const hasApiKey = Boolean(apiConfig?.apiKey?.trim());
  const cloudTtsReady =
    ttsConfig?.engine === 'cloud' && Boolean(ttsConfig?.apiKey?.trim());

  const { speech, ambient, activeOwner, beginSession, isSessionCurrent, stopAllAudio } =
    useAudioSession();
  const isBroadcastPlaying = activeOwner === 'broadcast' && speech.status === 'playing';
  const isBroadcastPaused = activeOwner === 'broadcast' && speech.status === 'paused';

  const [loading, setLoading] = useState(false);
  const [ttsLoading, setTtsLoading] = useState(false);
  const [error, setError] = useState('');
  const [ttsNotice, setTtsNotice] = useState('');
  const [copied, setCopied] = useState(false);
  const [selectedId, setSelectedId] = useState(broadcasts[0]?.id || null);
  const [cachedIds, setCachedIds] = useState(() => new Set());
  const [weatherLoading, setWeatherLoading] = useState(false);
  const [contextExpanded, setContextExpanded] = useState(false);
  const [ambientExpanded, setAmbientExpanded] = useState(false);
  const mockVariantRef = useRef(0);

  const activeBroadcast = useMemo(() => {
    if (selectedId) {
      const found = broadcasts.find((b) => b.id === selectedId);
      if (found) return found;
    }
    return broadcasts[0] || null;
  }, [broadcasts, selectedId]);

  const memoryContext = useMemo(
    () => buildMemoryContext(entry, allEntries),
    [entry, allEntries]
  );

  const calendarEvents = useMemo(
    () => getUpcomingCalendarEvents(parseDateKey(entry.date), anniversaries, 3, 7),
    [entry.date, anniversaries]
  );

  const scheduleContext = useMemo(
    () => buildScheduleContext(parseDateKey(entry.date), schedules),
    [entry.date, schedules]
  );

  // Fingerprint of current inputs so we can tell if displayed broadcast is stale
  const currentContextKey = useMemo(() => {
    return JSON.stringify([
      entry.date,
      activePersona?.id || '',
      entry.statusValue,
      entry.steps || '',
      entry.sleepHours || '',
      (entry.bodyTags || []).join(','),
      (entry.diary || '').trim(),
      (entry.fragments || []).map((f) => `${f.time}:${f.text}`).join('|'),
      entry.dailySong?.title || '',
      entry.dailySong?.artist || '',
      weatherConfig?.cached?.cityName || '',
      weatherConfig?.cached?.currentTemp ?? '',
      scheduleContext.tomorrowUncompleted.map((s) => `${s.id}:${s.time}`).join(','),
      scheduleContext.upcomingImportant.map((s) => s.id).join(','),
      calendarEvents.map((e) => e.id).join(','),
      dueCapsules.map((c) => c.id).join(','),
    ]);
  }, [
    entry.date,
    entry.statusValue,
    entry.steps,
    entry.sleepHours,
    entry.bodyTags,
    entry.diary,
    entry.fragments,
    entry.dailySong?.title,
    entry.dailySong?.artist,
    activePersona?.id,
    weatherConfig?.cached?.cityName,
    weatherConfig?.cached?.currentTemp,
    scheduleContext.tomorrowUncompleted,
    scheduleContext.upcomingImportant,
    calendarEvents,
    dueCapsules,
  ]);

  const isOutdatedBroadcast = useMemo(() => {
    if (!activeBroadcast) return false;
    if (activeBroadcast.date !== entry.date) return true;
    if (activeBroadcast.contextKey && activeBroadcast.contextKey !== currentContextKey) {
      return true;
    }
    return false;
  }, [activeBroadcast, entry.date, currentContextKey]);

  // Refresh IndexedDB cached audio badge list
  const refreshCachedIds = useCallback(async () => {
    const ids = await listCachedAudioIds();
    setCachedIds(new Set(ids));
  }, []);

  useEffect(() => {
    refreshCachedIds();
  }, [refreshCachedIds, broadcasts.length]);

  // Fast-timeout weather refresh (never blocks broadcast generation for >3.5s)
  const ensureWeather = useCallback(
    async (force = false, timeoutMs = 4500) => {
      const city = weatherConfig?.city?.trim();
      if (!city) return null;
      if (
        !force &&
        isWeatherCacheFresh(weatherConfig.cached, city, weatherConfig.provider)
      ) {
        return weatherConfig.cached;
      }
      setWeatherLoading(true);
      try {
        const fresh = await fetchWeather(weatherConfig, { timeoutMs });
        onChangeWeatherCache(fresh);
        onScheduleMorningPush?.({ weather: fresh });
        return fresh;
      } catch {
        return weatherConfig.cached || null;
      } finally {
        setWeatherLoading(false);
      }
    },
    [weatherConfig, onChangeWeatherCache, onScheduleMorningPush]
  );

  useEffect(() => {
    if (weatherConfig?.enabled && weatherConfig?.city?.trim()) {
      ensureWeather(false, 4500);
    }
  }, [weatherConfig?.enabled, weatherConfig?.city, weatherConfig?.provider]); // eslint-disable-line react-hooks/exhaustive-deps

  // Unified playback helper: sessionToken + AbortController + IndexedDB meta-verified cache -> cloud TTS -> native/browser fallback
  const playBroadcastRecord = async (record, { allowCloudSynth = false, rateOverride } = {}) => {
    if (!record) return;
    setTtsNotice('');
    const targetRate = rateOverride ?? ttsRate;
    const { token, signal } = beginSession('broadcast', {
      withAbort: allowCloudSynth && cloudTtsReady,
      stopSpeech: true,
    });

    const cacheMeta = cloudTtsReady
      ? {
          provider: ttsConfig?.provider || 'openai-compat',
          voiceId: String(ttsConfig?.voiceId || '').trim() || 'nova',
          text: record.text,
        }
      : { text: record.text };

    const cached = await getCachedAudio(record.id, cacheMeta);
    if (!isSessionCurrent(token)) return;

    if (cached?.blob) {
      const playRes = await speech.playAudioBlob(cached.blob, targetRate, { fadeInMs: 500 });
      if (!isSessionCurrent(token)) return;
      if (playRes.ok) {
        setTtsNotice('正在播放本地缓存音频（未消耗 TTS 额度）');
        return;
      }
      if (playRes.reason === 'autoplay-blocked') {
        setTtsNotice(playRes.message);
        return;
      }
      if (playRes.reason === 'corrupted') {
        await deleteCachedAudio(record.id);
        await refreshCachedIds();
        setTtsNotice('检测到本地音频缓存损坏，已自动清理并切换重试…');
      }
    }

    if (allowCloudSynth && cloudTtsReady) {
      setTtsLoading(true);
      try {
        const { blob, mimeType } = await synthesizeCloudTts({
          text: record.text,
          ttsConfig,
          rate: targetRate,
          signal,
        });
        if (!isSessionCurrent(token)) return;
        await saveCachedAudio({
          id: record.id,
          blob,
          mimeType,
          text: record.text,
          provider: ttsConfig.provider,
          voiceId: String(ttsConfig.voiceId || '').trim() || 'nova',
        });
        await refreshCachedIds();
        if (!isSessionCurrent(token)) return;
        const playRes = await speech.playAudioBlob(blob, targetRate, { fadeInMs: 500 });
        if (!isSessionCurrent(token)) return;
        if (playRes.ok) {
          setTtsNotice('云端语音已生成并缓存至本地 IndexedDB');
          return;
        }
        if (playRes.reason === 'autoplay-blocked') {
          setTtsNotice('云端语音已缓存，浏览器拦截了自动播放，请点击播放按钮收听');
          return;
        }
        setTtsNotice(`云端音频播放失败，已尝试切换本地语音（${playRes.message || '未知错误'}）`);
      } catch (err) {
        if (err?.name === 'AbortError' || !isSessionCurrent(token)) {
          return;
        }
        setTtsNotice(`云端 TTS 不可用，已切换本地语音兜底（${err?.message || '未知错误'}）`);
      } finally {
        if (isSessionCurrent(token)) {
          setTtsLoading(false);
        }
      }
    }

    if (!isSessionCurrent(token)) return;

    const localRes = await speech.speak(record.text, targetRate, ttsVoiceURI, { preRollMs: 500 });
    if (!isSessionCurrent(token)) return;
    if (!localRes?.ok && localRes?.reason !== 'cancelled') {
      setTtsNotice(localRes?.message || speech.engineInfo.guidance || '当前环境不支持本地朗读，可在设置中接入云端 TTS。');
    }
  };

  const handleGenerate = async (forceMock = false) => {
    if (loading || ttsLoading) return;
    hapticTap();
    setError('');
    setTtsNotice('');
    stopAllAudio({ keepAmbient: true });
    ambient?.ensureContext?.();

    // Immediately show loading feedback before any async weather or LLM calls
    setLoading(true);

    try {
      // Save & enrich today's entry (keywords + <=20 char summary) into localStorage immediately
      const enriched = onCommitEntry ? onCommitEntry(entry) : enrichEntryMemory(entry);

      // Cap weather wait to 3.5s so slow/blocked network never hangs broadcast updates
      const weather = weatherConfig?.city?.trim()
        ? await ensureWeather(false, 3500)
        : null;

      const updatedAllEntries = { ...allEntries, [enriched.date]: enriched };
      const memory = buildMemoryContext(enriched, updatedAllEntries);
      const latestCalendar = getUpcomingCalendarEvents(new Date(), anniversaries, 3, 7);
      const latestSchedule = buildScheduleContext(new Date(), schedules);

      // Fetch latest native device usage stats & songs on Android before composing broadcast
      let latestUsage = deviceInsights?.usageStats || null;
      let latestSong = enriched.dailySong?.title?.trim()
        ? enriched.dailySong
        : deviceInsights?.songsData?.topSong || null;

      if (isDeviceInsightsAvailable()) {
        const [u, s] = await Promise.all([getTodayUsageStats(), getTodaySongs()]);
        if (u?.granted) latestUsage = u;
        if (s?.topSong && !enriched.dailySong?.title?.trim()) {
          latestSong = s.topSong;
        }
        onSyncInsights?.({
          usageStats: u?.granted ? u : latestUsage,
          songsData: s?.granted ? s : deviceInsights?.songsData || null,
        });
      }

      if (forceMock || !hasApiKey) {
        const variant = mockVariantRef.current;
        mockVariantRef.current += 1;

        const text = generateLocalMockBroadcast({
          entry: enriched,
          persona: activePersona,
          userName,
          restTime,
          theme,
          weather,
          memory,
          calendarEvents: latestCalendar,
          scheduleContext: latestSchedule,
          usageStats: latestUsage,
          dailySong: latestSong,
          capsules: dueCapsules,
          variant,
        });
        const record = {
          id: `bc_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
          date: enriched.date,
          createdAt: new Date().toISOString(),
          personaId: activePersona.id,
          personaName: activePersona.name,
          model: 'local-mock',
          source: 'mock',
          text,
          contextKey: currentContextKey,
          weatherSummary: weather
            ? `${weather.cityName} ${weather.currentTemp}℃ ${weather.weatherText}`
            : '',
          keywords: enriched.keywords,
        };
        onAddBroadcast(record);
        setSelectedId(record.id);
        onScheduleMorningPush?.({ weather });
        setLoading(false);
        await playBroadcastRecord(record, { allowCloudSynth: cloudTtsReady });
        return;
      }

      const text = await generateBroadcastWithApi({
        apiConfig,
        entry: enriched,
        persona: activePersona,
        userName,
        restTime,
        theme,
        weather,
        memory,
        calendarEvents: latestCalendar,
        scheduleContext: latestSchedule,
        usageStats: latestUsage,
        dailySong: latestSong,
        capsules: dueCapsules,
      });

      const record = {
        id: `bc_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
        date: enriched.date,
        createdAt: new Date().toISOString(),
        personaId: activePersona.id,
        personaName: activePersona.name,
        model: apiConfig?.model?.trim() || 'deepseek-flash',
        source: 'api',
        text,
        contextKey: currentContextKey,
        weatherSummary: weather
          ? `${weather.cityName} ${weather.currentTemp}℃ ${weather.weatherText}`
          : '',
        keywords: enriched.keywords,
      };
      onAddBroadcast(record);
      setSelectedId(record.id);
      onScheduleMorningPush?.({ weather });

      // Background non-blocking upgrade of keywords & <=20 char summary via LLM
      extractMemoryWithApi({ apiConfig, entry: enriched }).then((llmMem) => {
        if (llmMem) {
          onUpdateEntryMemory(enriched.date, {
            keywords: llmMem.keywords.length ? llmMem.keywords : enriched.keywords,
            summary: llmMem.summary || enriched.summary,
          });
        }
      });

      setLoading(false);
      await playBroadcastRecord(record, { allowCloudSynth: cloudTtsReady });
    } catch (err) {
      setError(err?.message || '生成播报失败，请检查 API 配置或网络。');
      setLoading(false);
    }
  };

  // 零输入自动简报：由 App 在写入今日回顾后递增信号，这里自动触发一次播报生成
  const lastAutoSignalRef = useRef(autoGenerateSignal);
  useEffect(() => {
    if (!autoGenerateSignal || autoGenerateSignal === lastAutoSignalRef.current) return;
    lastAutoSignalRef.current = autoGenerateSignal;
    handleGenerate(false);
  }, [autoGenerateSignal]); // eslint-disable-line react-hooks/exhaustive-deps

  // 清空数据或恢复备份时强制停止正在播放的播报语音并刷新缓存徽标
  const lastStopSignalRef = useRef(stopAudioSignal);
  useEffect(() => {
    if (!stopAudioSignal || stopAudioSignal === lastStopSignalRef.current) return;
    lastStopSignalRef.current = stopAudioSignal;
    stopAllAudio({ keepAmbient: true });
    setTtsLoading(false);
    setTtsNotice('');
    setSelectedId(null);
    refreshCachedIds();
  }, [stopAudioSignal, stopAllAudio, refreshCachedIds]);

  const handlePlayToggle = async () => {
    if (!activeBroadcast) return;
    hapticTap();
    ambient?.ensureContext?.();
    if (isBroadcastPlaying || isBroadcastPaused) {
      speech.togglePause(activeBroadcast.text);
      return;
    }
    await playBroadcastRecord(activeBroadcast, { allowCloudSynth: cloudTtsReady });
  };

  const handleCopy = async () => {
    if (!activeBroadcast?.text) return;
    try {
      await navigator.clipboard.writeText(activeBroadcast.text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      // ignore
    }
  };

  const handleSpeedChange = (newRate) => {
    onChangeTtsRate(newRate);
    if (!isBroadcastPlaying) return;
    if (speech.playingSource === 'cloud') {
      speech.setPlaybackRate(newRate);
    } else if (activeBroadcast?.text) {
      speech.speak(activeBroadcast.text, newRate, ttsVoiceURI, { preRollMs: 120 });
    }
  };

  const handleVoiceChange = (newURI) => {
    onChangeTtsVoiceURI(newURI);
    if (isBroadcastPlaying && speech.playingSource === 'browser' && activeBroadcast?.text) {
      speech.speak(activeBroadcast.text, ttsRate, newURI, { preRollMs: 120 });
    }
  };

  const max = entry.statusMax || (isPrts ? 135 : 100);
  const statusLabel = isPrts ? '理智' : '状态';
  const weather = weatherConfig?.cached;
  const activeIsCached = activeBroadcast ? cachedIds.has(activeBroadcast.id) : false;
  const todayKey = getTodayKey();
  const ambientOn = Boolean(ambientConfig?.enabled);
  const isAnyAudioActive = speech.status === 'playing' || ambientOn;

  const handleFlipMute = useCallback(() => {
    if (speech.status === 'playing') {
      speech.fadeOutAndPause(650);
    }
    if (ambientOn) {
      onChangeAmbientConfig({ enabled: false });
    }
    hapticFlipMute();
    setTtsNotice('检测到手机倒扣放置，已平滑淡出并暂停播报与环境音');
  }, [speech, ambientOn, onChangeAmbientConfig]);

  useFlipToMute({
    enabled: Boolean(flipToMuteEnabled),
    isActive: isAnyAudioActive,
    holdMs: 1000,
    onFlipMute: handleFlipMute,
  });

  const handleMediaPlay = useCallback(() => {
    if (!activeBroadcast) return;
    ambient?.ensureContext?.();
    if (isBroadcastPaused) {
      speech.togglePause(activeBroadcast.text);
    } else if (!isBroadcastPlaying) {
      playBroadcastRecord(activeBroadcast, { allowCloudSynth: cloudTtsReady });
    }
  }, [activeBroadcast, ambient, speech, cloudTtsReady, isBroadcastPaused, isBroadcastPlaying]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleMediaPause = useCallback(() => {
    if (isBroadcastPlaying) {
      speech.togglePause(activeBroadcast?.text);
    }
  }, [speech, activeBroadcast?.text, isBroadcastPlaying]);

  useMediaSession({
    title: activeBroadcast
      ? `${activeBroadcast.date === todayKey ? '今晚播报' : `${activeBroadcast.date} 播报`}`
      : '晚间简报',
    artist: activeBroadcast?.personaName || activePersona?.name || '晚间简报',
    album: isPrts ? 'RHODES ISLAND // PRTS' : '晚间简报 · Evening Log',
    playbackState: isBroadcastPlaying
      ? 'playing'
      : isBroadcastPaused
        ? 'paused'
        : 'none',
    onPlay: activeBroadcast ? handleMediaPlay : null,
    onPause: activeBroadcast ? handleMediaPause : null,
    onStop: activeBroadcast ? () => stopAllAudio({ keepAmbient: true }) : null,
  });

  const currentAmbientLabel = (() => {
    const t = ambientConfig?.type || 'rain';
    if (t === EASTER_EGG_AMBIENT.id) return EASTER_EGG_AMBIENT.label;
    const unlockable = UNLOCKABLE_BGMS.find((b) => b.id === t);
    if (unlockable) return isPrts ? unlockable.title : unlockable.minimalTitle || unlockable.title;
    return AMBIENT_OPTIONS.find((o) => o.id === t)?.label || '雨声';
  })();

  const nearestAnniversary = calendarEvents.find((e) => e.kind === 'anniversary') || null;
  const contextSummaryParts = [
    `${statusLabel} ${entry.statusValue}/${max}`,
    weather ? `${weather.cityName} ${weather.currentTemp}℃` : null,
    nearestAnniversary
      ? nearestAnniversary.offsetDays === 0
        ? `今日纪念日 ${nearestAnniversary.name}`
        : `${nearestAnniversary.offsetDays}天后 ${nearestAnniversary.name}`
      : null,
    entry.fragments?.length > 0 ? `碎片 ${entry.fragments.length}条` : null,
    memoryContext.recent7.length > 0 ? `记忆 ${memoryContext.recent7.length}条` : null,
    scheduleContext.tomorrowUncompleted.length > 0
      ? `明日 ${scheduleContext.tomorrowUncompleted.length}项`
      : null,
    dueCapsules.length > 0 ? `胶囊 ${dueCapsules.length}个` : null,
  ].filter(Boolean);

  return (
    <div className="animate-soft-in view-safe-pb space-y-4 px-5 pt-2">
      {/* Compact Header */}
      <section className="flex items-center justify-between pt-1">
        <div className="flex items-baseline gap-2">
          <h1 className="text-[1.375rem] font-semibold tracking-tight text-ink">
            {isPrts ? '通讯广播' : '晚间播报'}
          </h1>
          {isPrts && <span className="meta-label text-[0.625rem] text-ink-muted">COM</span>}
        </div>
        <span className="metric-num text-[0.6875rem] text-ink-muted">
          {speech.engineInfo.primaryLabel}
        </span>
      </section>

      {/* Responsive Two-Column Layout on Landscape / Desktop: Script & Player left, Controls & History right */}
      <div className="flex flex-col gap-4 md:grid md:grid-cols-[minmax(0,1.3fr)_minmax(0,0.85fr)] md:grid-rows-[auto_auto_auto_1fr] md:gap-x-5 md:gap-y-4">
        {/* Compact Operator & Generate Bar + Collapsible Context */}
        <section className="surface-card overflow-hidden md:col-start-2 md:row-start-1">
          <div className="flex items-center justify-between gap-3 p-3.5 md:flex-col md:items-stretch lg:flex-row lg:items-center">
            <button
              type="button"
              onClick={onGoSettings}
              className="flex min-w-0 flex-1 items-center gap-3 text-left"
            >
              <Avatar
                src={avatars[activePersona.id]}
                name={activePersona.name}
                theme={theme}
                size={40}
              />
              <div className="min-w-0">
                <div className="truncate text-sm font-medium text-ink">
                  {activePersona.shortName || activePersona.name}
                </div>
                <div className="truncate text-[0.6875rem] text-ink-muted">点击切换风格</div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => handleGenerate(!hasApiKey)}
              disabled={loading || ttsLoading}
              className="theme-btn-primary inline-flex shrink-0 items-center justify-center gap-1.5 px-3.5 py-2 text-xs md:w-full lg:w-auto"
            >
            {loading || ttsLoading ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Sparkles className="h-3.5 w-3.5" />
            )}
            <span>
              {loading
                ? '撰写中…'
                : ttsLoading
                  ? '合成中…'
                  : !hasApiKey
                    ? '模拟播报'
                    : isOutdatedBroadcast
                      ? '更新播报'
                      : '生成播报'}
            </span>
          </button>
        </div>

        {/* Single-line collapsible context fusion bar */}
        <button
          type="button"
          onClick={() => setContextExpanded((v) => !v)}
          className="flex w-full items-center justify-between gap-2 border-t border-line-subtle px-3.5 py-2 text-left text-[0.6875rem] text-ink-muted transition-colors hover:text-ink-secondary"
        >
          <span className="truncate metric-num">{contextSummaryParts.join(' · ')}</span>
          <ChevronDown
            className={`h-3.5 w-3.5 shrink-0 transition-transform duration-200 ${
              contextExpanded ? 'rotate-180' : ''
            }`}
          />
        </button>

        <Collapsible open={contextExpanded}>
          <div className="space-y-3 border-t border-line-subtle bg-bg/35 px-3.5 py-3">
            <div className="grid grid-cols-3 gap-2">
              <div className="rounded-xl bg-card-elevated px-3 py-2">
                <div className="meta-label text-[0.625rem] text-ink-muted">{statusLabel}</div>
                <div className="metric-num mt-0.5 text-sm font-medium text-ink">
                  {entry.statusValue}/{max}
                </div>
              </div>
              <div className="rounded-xl bg-card-elevated px-3 py-2">
                <div className="meta-label text-[0.625rem] text-ink-muted">步数</div>
                <div className="metric-num mt-0.5 text-sm font-medium text-ink">
                  {entry.steps ? entry.steps : '--'}
                </div>
              </div>
              <div className="rounded-xl bg-card-elevated px-3 py-2">
                <div className="meta-label text-[0.625rem] text-ink-muted">睡眠</div>
                <div className="metric-num mt-0.5 text-sm font-medium text-ink">
                  {entry.sleepHours ? `${entry.sleepHours}h` : '--'}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1.5 text-[0.6875rem]">
              {weather ? (
                <button
                  type="button"
                  onClick={() => ensureWeather(true, 5500)}
                  className="inline-flex items-center gap-1 rounded-lg bg-accent-soft px-2 py-1 text-accent"
                  title="点击刷新天气"
                >
                  <CloudRain className="h-3 w-3" />
                  <span className="metric-num">
                    {weather.cityName} {weather.currentTemp}℃ {weather.weatherText}
                  </span>
                  {weatherLoading && <Loader2 className="h-2.5 w-2.5 animate-spin" />}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onGoSettings}
                  className="inline-flex items-center gap-1 rounded-lg bg-card-elevated px-2 py-1 text-ink-muted hover:text-ink"
                >
                  <CloudRain className="h-3 w-3" />
                  <span>配置天气</span>
                </button>
              )}

              <span className="inline-flex items-center gap-1 rounded-lg bg-card-elevated px-2 py-1 text-ink-secondary">
                <Brain className="h-3 w-3 text-accent" />
                <span>近7日 {memoryContext.recent7.length} 条</span>
              </span>

              {(scheduleContext.tomorrowUncompleted.length > 0 ||
                scheduleContext.upcomingImportant.length > 0 ||
                calendarEvents.length > 0) && (
                <button
                  type="button"
                  onClick={onGoSchedule}
                  className="inline-flex items-center gap-1 rounded-lg bg-card-elevated px-2 py-1 text-ink-secondary hover:text-ink"
                >
                  <CalendarClock className="h-3 w-3 text-accent" />
                  <span>
                    {calendarEvents.length > 0 ? calendarEvents[0].name : ''}
                    {calendarEvents.length > 0 && scheduleContext.tomorrowUncompleted.length > 0
                      ? ' · '
                      : ''}
                    {scheduleContext.tomorrowUncompleted.length > 0
                      ? `明日${scheduleContext.tomorrowUncompleted.length}项`
                      : ''}
                  </span>
                </button>
              )}

              {dueCapsules.length > 0 && (
                <button
                  type="button"
                  onClick={onOpenCapsules}
                  className="inline-flex items-center gap-1 rounded-lg bg-accent-soft px-2 py-1 text-accent"
                >
                  <Hourglass className="h-3 w-3" />
                  <span>胶囊 {dueCapsules.length} 个</span>
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-[0.6875rem] text-ink-muted">
              <span className="truncate">
                {entry.bodyTags.length > 0 ? entry.bodyTags.join(' · ') : '无标签'}
                {deviceInsights?.usageStats?.granted && deviceInsights.usageStats.totalMinutes > 0
                  ? ` · 屏幕 ${formatMinutesCompact(deviceInsights.usageStats.totalMinutes)}`
                  : ''}
                {(entry.dailySong?.title || deviceInsights?.songsData?.topSong?.title)
                  ? ` · ♪ ${String(entry.dailySong?.title || deviceInsights?.songsData?.topSong?.title || '').slice(0, 10)}`
                  : ''}
              </span>
              <span className="metric-num shrink-0">日记 {(entry.diary || '').trim().length} 字</span>
            </div>
          </div>
        </Collapsible>
      </section>

        {/* Primary Left Column on Wide: Notices + Broadcast Script & TTS Player */}
        <div className="space-y-4 md:col-start-1 md:row-start-1 md:row-span-4 md:self-start">
          {/* Compact No API Key strip */}
          {!hasApiKey && (
            <div className="flex items-center justify-between gap-2 rounded-2xl bg-card px-4 py-2.5 text-xs">
              <span className="text-ink-secondary">未配置模型 API，当前使用本地模拟</span>
              <button
                type="button"
                onClick={onGoSettings}
                className="inline-flex shrink-0 items-center gap-1 text-accent hover:underline"
              >
                <Settings className="h-3.5 w-3.5" />
                <span>去配置</span>
              </button>
            </div>
          )}

          {/* Error banner */}
          {error && (
            <div className="surface-card space-y-2.5 border-danger/40 p-4 text-xs">
              <div className="flex items-start gap-2 text-danger">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span className="leading-relaxed">{error}</span>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => handleGenerate(true)}
                  className="theme-btn-ghost px-3 py-1.5 text-[0.6875rem]"
                >
                  本地模拟测试
                </button>
                <button
                  type="button"
                  onClick={onGoSettings}
                  className="px-2 py-1.5 text-[0.6875rem] text-ink-muted hover:text-ink"
                >
                  检查设置
                </button>
              </div>
            </div>
          )}

          {/* Primary Centerpiece: Broadcast Script & TTS Player */}
          {activeBroadcast ? (
        <section className="surface-card space-y-4 p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span
                className={`meta-label rounded-md px-1.5 py-0.5 text-[0.625rem] ${
                  activeBroadcast.source === 'api'
                    ? 'bg-accent-soft text-accent'
                    : 'bg-card-elevated text-ink-secondary'
                }`}
              >
                {activeBroadcast.source === 'api' ? 'AI' : '模拟'}
              </span>
              {activeIsCached && (
                <span className="inline-flex items-center gap-1 rounded-md bg-ok/15 px-1.5 py-0.5 text-[0.625rem] text-ok">
                  <Database className="h-2.5 w-2.5" />
                  已缓存
                </span>
              )}
              <span className="text-xs text-ink-secondary">{activeBroadcast.personaName}</span>
            </div>
            <span className="metric-num text-[0.6875rem] text-ink-muted">
              {activeBroadcast.date === todayKey ? '今天' : activeBroadcast.date.slice(5)}{' '}
              {formatTimeShort(activeBroadcast.createdAt)} · {activeBroadcast.text.length}字
            </span>
          </div>

          {isOutdatedBroadcast && (
            <div className="flex items-center justify-between gap-2 rounded-xl bg-accent-soft px-3 py-2 text-[0.6875rem] text-accent">
              <span>
                {activeBroadcast.date !== entry.date ? '往日播报' : '记录有更新'}
              </span>
              <button
                type="button"
                onClick={() => handleGenerate(!hasApiKey)}
                disabled={loading || ttsLoading}
                className="shrink-0 font-medium underline underline-offset-2 disabled:opacity-45"
              >
                立即更新
              </button>
            </div>
          )}

          <p className="prts-serif whitespace-pre-wrap text-[0.9375rem] leading-[1.9] text-ink">
            {activeBroadcast.text}
          </p>

          {ttsNotice && (
            <div className="rounded-lg bg-card-elevated px-3 py-1.5 text-[0.6875rem] text-ink-secondary">
              {ttsNotice}
            </div>
          )}

          {/* TTS Player Controls */}
          <div className="space-y-3 rounded-xl bg-card-elevated p-3.5">
            {!speech.supported && !activeIsCached && !cloudTtsReady ? (
              <div className="flex items-start justify-between gap-2 text-xs text-ink-muted">
                <div className="flex items-start gap-2">
                  <VolumeX className="mt-0.5 h-4 w-4 shrink-0" />
                  <span className="leading-relaxed">
                    {speech.engineInfo.guidance || '当前环境不支持朗读，可在设置中接入云端 TTS。'}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={onGoSettings}
                  className="shrink-0 text-accent hover:underline"
                >
                  去设置
                </button>
              </div>
            ) : (
              <>
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handlePlayToggle}
                      disabled={ttsLoading}
                      className="theme-btn-primary flex h-10 w-10 items-center justify-center"
                      aria-label={isBroadcastPlaying ? '暂停朗读' : '播放朗读'}
                    >
                      {ttsLoading ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : isBroadcastPlaying ? (
                        <Pause className="h-4 w-4" />
                      ) : (
                        <Play className="h-4 w-4 translate-x-[1px]" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        stopAllAudio({ keepAmbient: true });
                        setTtsLoading(false);
                      }}
                      disabled={!isBroadcastPlaying && !isBroadcastPaused && !ttsLoading}
                      className="theme-btn-ghost flex h-10 w-10 items-center justify-center disabled:opacity-35"
                      aria-label="停止朗读"
                    >
                      <Square className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  {/* Subtle animated equalizer bars */}
                  <div className="flex h-6 flex-1 items-end justify-center gap-1 px-2">
                    {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => (
                      <span
                        key={i}
                        className={`w-1 rounded-full transition-colors ${
                          !isBroadcastPlaying && !isBroadcastPaused
                            ? 'h-1.5 bg-ink-muted/35'
                            : 'eq-bar h-5 bg-accent'
                        } ${isBroadcastPaused ? 'paused' : ''}`}
                        style={{ animationDelay: `${i * 0.11}s` }}
                      />
                    ))}
                  </div>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={handleCopy}
                      className="rounded-lg p-1.5 text-ink-muted hover:text-ink"
                      aria-label="复制文稿"
                      title="复制文稿"
                    >
                      {copied ? (
                        <Check className="h-3.5 w-3.5 text-ok" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleGenerate(!hasApiKey)}
                      disabled={loading || ttsLoading}
                      className="rounded-lg p-1.5 text-ink-muted hover:text-ink disabled:opacity-40"
                      aria-label="重新生成"
                      title="重新生成"
                    >
                      <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
                    </button>
                  </div>
                </div>

                {/* Speed presets */}
                <div className="flex items-center justify-between gap-1.5 pt-0.5">
                  <span className="inline-flex items-center gap-1 text-[0.625rem] text-ink-muted">
                    <Volume2 className="h-3 w-3 text-accent" />
                    语速
                  </span>
                  <div className="flex gap-1">
                    {SPEED_PRESETS.map((r) => {
                      const active = Math.abs(ttsRate - r) < 0.03;
                      return (
                        <button
                          key={r}
                          type="button"
                          onClick={() => handleSpeedChange(r)}
                          className={`metric-num rounded-lg px-2 py-1 text-[0.625rem] transition-colors ${
                            active
                              ? 'bg-accent font-medium text-accent-ink'
                              : 'bg-card text-ink-secondary hover:text-ink'
                          }`}
                        >
                          {r.toFixed(r === 1 ? 1 : 2)}x
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Browser Voice selector */}
                {speech.voices.length > 0 && speech.playingSource !== 'cloud' && (
                  <div className="flex items-center gap-2 pt-0.5">
                    <span className="shrink-0 text-[0.625rem] text-ink-muted">音色</span>
                    <select
                      value={ttsVoiceURI}
                      onChange={(e) => handleVoiceChange(e.target.value)}
                      className="surface-control min-w-0 flex-1 px-2.5 py-1.5 text-[0.6875rem]"
                    >
                      <option value="">自动选择中文音色</option>
                      {speech.voices.map((v) => (
                        <option key={v.voiceURI} value={v.voiceURI}>
                          {v.name} ({v.lang})
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </>
            )}
          </div>
        </section>
      ) : (
        <section className="surface-card flex flex-col items-center justify-center gap-3 px-6 py-10 text-center">
          <Radio className="h-7 w-7 text-accent/80" />
          <div className="text-sm font-medium text-ink">
            {isPrts ? '等待生成今晚简报' : '还没有今晚的播报'}
          </div>
          <button
            type="button"
            onClick={() => handleGenerate(!hasApiKey)}
            disabled={loading || ttsLoading}
            className="theme-btn-primary mt-1 inline-flex items-center gap-1.5 px-4 py-2 text-xs"
          >
            {loading ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Sparkles className="h-3.5 w-3.5" />
            )}
            <span>{hasApiKey ? '生成今晚播报' : '试听本地模拟播报'}</span>
          </button>
        </section>
      )}
        </div>

        {/* Compact Collapsible Ambient Sound Bar */}
        <section className="surface-card overflow-hidden md:col-start-2 md:row-start-2">
        <div className="flex items-center justify-between gap-3 px-4 py-3">
          <button
            type="button"
            onClick={() => setAmbientExpanded((v) => !v)}
            className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
          >
            <Waves className={`h-4 w-4 shrink-0 ${ambientOn ? 'text-accent' : 'text-ink-muted'}`} />
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5 text-xs font-medium text-ink">
                <span>助眠环境音</span>
                <span className="truncate text-[0.6875rem] font-normal text-ink-muted">
                  · {currentAmbientLabel}
                  {ambientOn
                    ? ambient?.isDucking
                      ? ' · 避让中'
                      : ambient?.remainingSec > 0
                        ? ` · ${formatCountdown(ambient.remainingSec)}`
                        : ` · ${Math.round(Math.min(0.6, ambientConfig?.volume ?? 0.2) * 100)}%`
                    : ''}
                </span>
              </div>
            </div>
            <ChevronDown
              className={`h-3.5 w-3.5 shrink-0 text-ink-muted transition-transform duration-200 ${
                ambientExpanded ? 'rotate-180' : ''
              }`}
            />
          </button>

          <button
            type="button"
            role="switch"
            aria-checked={ambientOn}
            onClick={() => {
              ambient?.ensureContext?.();
              onChangeAmbientConfig({ enabled: !ambientOn });
            }}
            className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border transition-colors ${
              ambientOn
                ? 'border-accent bg-accent'
                : 'border-line-strong bg-card-elevated'
            }`}
            aria-label={ambientOn ? '关闭环境音' : '开启环境音'}
          >
            <span
              className={`pointer-events-none block h-4 w-4 rounded-full shadow-sm transition-transform duration-200 ${
                ambientOn
                  ? 'translate-x-[1.4375rem] bg-accent-ink'
                  : 'translate-x-[0.1875rem] bg-ink-secondary'
              }`}
            />
          </button>
        </div>

        <Collapsible open={ambientExpanded}>
          <div className="space-y-3 border-t border-line-subtle px-4 pb-4 pt-3">
            <div className="grid grid-cols-3 gap-2">
              {AMBIENT_OPTIONS.map((opt) => {
                const Icon = opt.icon;
                const active = (ambientConfig?.type || 'rain') === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      ambient?.ensureContext?.();
                      onChangeAmbientConfig({ type: opt.id, enabled: true });
                    }}
                    className={`flex items-center justify-center gap-1 rounded-xl px-2 py-2 text-[0.6875rem] transition-colors ${
                      active && ambientOn
                        ? 'bg-accent-soft font-medium text-accent ring-1 ring-accent/45'
                        : active
                          ? 'bg-card-elevated text-ink ring-1 ring-line-subtle'
                          : 'bg-bg/40 text-ink-muted hover:text-ink-secondary'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5 shrink-0" />
                    <span className="whitespace-nowrap">{opt.label}</span>
                  </button>
                );
              })}
            </div>

            {easterEggUnlocked && (
              <button
                type="button"
                onClick={() => {
                  ambient?.ensureContext?.();
                  onChangeAmbientConfig({ type: EASTER_EGG_AMBIENT.id, enabled: true });
                }}
                className={`flex w-full items-center justify-between rounded-xl px-3 py-2 text-xs transition-colors ${
                  (ambientConfig?.type || 'rain') === EASTER_EGG_AMBIENT.id && ambientOn
                    ? 'bg-accent-soft font-medium text-accent ring-1 ring-accent/45'
                    : (ambientConfig?.type || 'rain') === EASTER_EGG_AMBIENT.id
                      ? 'bg-card-elevated text-ink ring-1 ring-line-subtle'
                      : 'bg-bg/40 text-ink-secondary hover:text-ink'
                }`}
              >
                <span className="inline-flex items-center gap-2">
                  <Music className="h-3.5 w-3.5 shrink-0 text-accent" />
                  <span>{EASTER_EGG_AMBIENT.label}</span>
                </span>
                <span className="meta-label text-[0.5625rem] text-accent">SPECIAL</span>
              </button>
            )}

            {/* Unlockable Medal BGMs / Soundscapes */}
            <div className="space-y-1.5 border-t border-line-subtle pt-2.5">
              <div className="meta-label text-[0.5625rem] text-ink-muted">
                {isPrts ? 'UNLOCKABLE SOUNDSCAPES // 蚀刻章声景' : '解锁专属声景'}
              </div>
              {UNLOCKABLE_BGMS.map((bgm) => {
                const unlocked = isBgmUnlocked(bgm.id, achievements, easterEggUnlocked);
                const active = (ambientConfig?.type || 'rain') === bgm.id;
                const label = isPrts ? bgm.title : bgm.minimalTitle || bgm.title;
                const prog = bgm.progressText(achievements?.stats || {});

                if (unlocked) {
                  return (
                    <button
                      key={bgm.id}
                      type="button"
                      onClick={() => {
                        ambient?.ensureContext?.();
                        onChangeAmbientConfig({ type: bgm.id, enabled: true });
                      }}
                      className={`flex w-full items-center justify-between rounded-xl px-3 py-2 text-xs transition-colors ${
                        active && ambientOn
                          ? 'bg-accent-soft font-medium text-accent ring-1 ring-accent/45'
                          : active
                            ? 'bg-card-elevated text-ink ring-1 ring-line-subtle'
                            : 'bg-bg/40 text-ink-secondary hover:text-ink'
                      }`}
                    >
                      <span className="inline-flex min-w-0 items-center gap-2">
                        <Music className="h-3.5 w-3.5 shrink-0" style={{ color: isPrts ? bgm.accent : undefined }} />
                        <span className="truncate">{label}</span>
                      </span>
                      <span className="meta-label shrink-0 text-[0.5625rem] text-accent">
                        {active && ambientOn ? 'PLAYING' : 'BGM'}
                      </span>
                    </button>
                  );
                }

                return (
                  <div
                    key={bgm.id}
                    className="flex items-center justify-between gap-2 rounded-xl bg-bg/30 px-3 py-2 opacity-55"
                    title={bgm.unlockHint}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 text-[0.6875rem] text-ink-muted">
                        <Lock className="h-3 w-3 shrink-0" />
                        <span className="truncate">
                          {bgm.hiddenHint ? 'ENCRYPTED // ???' : label}
                        </span>
                      </div>
                      <div className="truncate pl-4 text-[0.5625rem] text-ink-muted">
                        {bgm.unlockHint}
                      </div>
                    </div>
                    <span className="metric-num shrink-0 text-[0.5625rem] text-ink-muted">
                      {prog}
                    </span>
                  </div>
                );
              })}
            </div>

            <div className="space-y-2">
              <div className="flex items-center gap-3">
                <span className="shrink-0 text-[0.625rem] text-ink-muted">音量</span>
                <input
                  type="range"
                  min={0.02}
                  max={0.6}
                  step={0.02}
                  value={Math.min(0.6, ambientConfig?.volume ?? 0.2)}
                  style={{
                    '--progress': `${((Math.min(0.6, ambientConfig?.volume ?? 0.2) - 0.02) / 0.58) * 100}%`,
                  }}
                  onChange={(e) => onChangeAmbientConfig({ volume: Number(e.target.value) })}
                  className="app-slider flex-1"
                  aria-label="环境音音量"
                />
                <span className="metric-num w-9 text-right text-[0.625rem] text-ink-secondary">
                  {Math.round(Math.min(0.6, ambientConfig?.volume ?? 0.2) * 100)}%
                </span>
              </div>

              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1 text-[0.625rem] text-ink-muted">
                  <Timer className="h-3 w-3" />
                  定时关闭
                </span>
                <div className="flex gap-1">
                  {TIMER_OPTIONS.map((t) => {
                    const active = (ambientConfig?.timerMinutes ?? 0) === t.value;
                    return (
                      <button
                        key={t.value}
                        type="button"
                        onClick={() => onChangeAmbientConfig({ timerMinutes: t.value })}
                        className={`metric-num rounded-lg px-2 py-1 text-[0.625rem] transition-colors ${
                          active
                            ? 'bg-accent font-medium text-accent-ink'
                            : 'bg-card-elevated text-ink-secondary hover:text-ink'
                        }`}
                      >
                        {t.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        </Collapsible>
      </section>

        {/* Secondary Right Stack: Pending Tasks & Recent Broadcasts */}
        <div className="space-y-4 md:col-start-2 md:row-start-3">
          <TodayTasksPrompt
            theme={theme}
            tasks={scheduleContext.todayUncompleted}
            onToggleComplete={onToggleSchedule}
            onGoSchedule={onGoSchedule}
          />

          {/* Recent Broadcasts */}
          {broadcasts.length > 1 && (
            <section className="space-y-2 pt-1">
              <div className="px-1 text-[0.6875rem] text-ink-muted">最近播报</div>
              <div className="space-y-2">
                {broadcasts.slice(0, 6).map((b) => {
                  const selected = activeBroadcast?.id === b.id;
                  const isCached = cachedIds.has(b.id);
                  return (
                    <button
                      key={b.id}
                      type="button"
                      onClick={() => {
                        stopAllAudio({ keepAmbient: true });
                        setTtsLoading(false);
                        setTtsNotice('');
                        setSelectedId(b.id);
                      }}
                      className={`surface-card w-full p-3.5 text-left transition-all ${
                        selected ? 'border-accent' : 'opacity-80 hover:opacity-100'
                      }`}
                    >
                      <div className="mb-1 flex items-center justify-between text-[0.6875rem] text-ink-muted">
                        <span className="flex items-center gap-1.5">
                          <span>
                            {formatDateDisplay(b.date, theme)} · {b.personaName}
                          </span>
                          {isCached && (
                            <Database className="h-3 w-3 text-ok" title="已缓存音频" />
                          )}
                        </span>
                        <span className="metric-num">{formatTimeShort(b.createdAt)}</span>
                      </div>
                      <p className="line-clamp-2 text-xs leading-relaxed text-ink-secondary">
                        {b.text}
                      </p>
                    </button>
                  );
                })}
              </div>
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
