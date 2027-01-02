import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Brain,
  CalendarClock,
  ChevronDown,
  CloudRain,
  Database,
  Hourglass,
  Loader2,
  Sparkles,
} from 'lucide-react';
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
import { BroadcastPlayerCard } from '@/components/features/BroadcastPlayerCard';
import { AmbientMixerPanel } from '@/components/features/AmbientMixerPanel';
import { formatDateDisplay, formatTimeShort, getTodayKey, parseDateKey } from '@/utils/date';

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
        <BroadcastPlayerCard
          theme={theme}
          todayKey={todayKey}
          entryDate={entry.date}
          activeBroadcast={activeBroadcast}
          activeIsCached={activeIsCached}
          isOutdatedBroadcast={isOutdatedBroadcast}
          hasApiKey={hasApiKey}
          loading={loading}
          ttsLoading={ttsLoading}
          error={error}
          ttsNotice={ttsNotice}
          copied={copied}
          speech={speech}
          cloudTtsReady={cloudTtsReady}
          isBroadcastPlaying={isBroadcastPlaying}
          isBroadcastPaused={isBroadcastPaused}
          ttsRate={ttsRate}
          ttsVoiceURI={ttsVoiceURI}
          onGenerate={handleGenerate}
          onPlayToggle={handlePlayToggle}
          onStop={() => {
            stopAllAudio({ keepAmbient: true });
            setTtsLoading(false);
          }}
          onCopy={handleCopy}
          onSpeedChange={handleSpeedChange}
          onVoiceChange={handleVoiceChange}
          onGoSettings={onGoSettings}
        />

        {/* Compact Collapsible Ambient Sound Bar */}
        <AmbientMixerPanel
          theme={theme}
          ambientConfig={ambientConfig}
          ambient={ambient}
          easterEggUnlocked={easterEggUnlocked}
          achievements={achievements}
          onChangeAmbientConfig={onChangeAmbientConfig}
          className="md:col-start-2 md:row-start-2"
        />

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
