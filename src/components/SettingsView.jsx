import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bell,
  BatteryCharging,
  BookOpen,
  CalendarHeart,
  CheckCircle2,
  CloudRain,
  Database,
  Download,
  Eye,
  EyeOff,
  FileText,
  Heart,
  Info,
  KeyRound,
  Loader2,
  Moon,
  Music,
  Pause,
  Play,
  Plus,
  Quote,
  RefreshCw,
  RotateCcw,
  Send,
  Smartphone,
  Sparkles,
  Terminal,
  Trash2,
  Upload,
  Volume2,
  XCircle,
} from 'lucide-react';
import { PersonaManager } from './PersonaManager';
import { SideDrawer } from './SideDrawer';
import { ManualDrawer } from './ManualDrawer';
import { RhodesMark } from './RhodesMark';
import { DeviceInsightsPanel } from './DeviceInsightsPanel';
import {
  checkMediaPermission,
  isDeviceInsightsAvailable,
  openMediaSettings,
} from '../services/deviceInsights';
import { TTS_PROVIDER_PRESETS } from '../data/presets';
import { testApiConnection } from '../services/broadcastApi';
import { fetchWeather } from '../services/weatherApi';
import { synthesizeCloudTts } from '../services/ttsService';
import {
  clearAudioCache,
  formatBytes,
  getAudioCacheStats,
} from '../utils/audioCache';
import { useSpeech } from '../hooks/useSpeech';
import {
  isIosOrientationPermissionRequired,
  isOrientationSupported,
  requestOrientationPermission,
} from '../hooks/useFlipToMute';
import {
  exportEntriesToMarkdown,
  exportFullBackupJson,
  parseBackupJson,
} from '../utils/exportData';
import {
  buildMorningNotificationContent,
  cancelMorningNotification,
  isNativeNotificationSupported,
  requestMorningNotificationPermission,
  sendTestMorningNotification,
} from '../services/morningNotification';
import rhodesBgmUrl from '../assets/audio/rhodes-easter-egg.mp3';

export function SettingsView({
  state,
  personas,
  activePersona,
  onChangeTheme,
  onChangeUserName,
  onChangeRestTime,
  onSelectPersona,
  onAddPersonas,
  onDeletePersona,
  onSetAvatar,
  onChangeApiConfig,
  onChangeWeatherConfig,
  onChangeTtsConfig,
  onChangeTtsRate,
  onChangeFlipToMute,
  onChangeQuoteConfig,
  onChangeMorningPushConfig,
  onScheduleMorningPush,
  onSyncInsights,
  onChangeChargeInviteConfig,
  onRestoreBackup,
  onOpenAnniversaries,
  onUnlockEasterEgg,
  onPauseAmbientForAbout,
  onRestartOnboarding,
  onResetAll,
}) {
  const isPrts = state.theme === 'prts';
  const [showKey, setShowKey] = useState(false);
  const [showTtsKey, setShowTtsKey] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState(null);
  const [confirmClear, setConfirmClear] = useState(false);

  // Flip-to-mute permission status (for iOS Safari)
  const [orientationMsg, setOrientationMsg] = useState('');
  const [iosNeedsPerm] = useState(() => isIosOrientationPermissionRequired());
  const [orientationSupported] = useState(() => isOrientationSupported());

  const handleToggleFlipToMute = async () => {
    const next = !(state.flipToMuteEnabled !== false);
    setOrientationMsg('');

    if (next && iosNeedsPerm) {
      const perm = await requestOrientationPermission();
      if (perm !== 'granted') {
        setOrientationMsg('未获得 iOS 运动与方向权限，请在 Safari 设置中允许后重试。');
        onChangeFlipToMute?.(false);
        return;
      }
      setOrientationMsg('已获得 iOS 方向感应权限，扣放手机 1 秒将自动静音。');
    }

    onChangeFlipToMute?.(next);
  };

  // Data Management (Markdown export + JSON backup/restore)
  const [includeKeysInBackup, setIncludeKeysInBackup] = useState(false);
  const [dataFeedback, setDataFeedback] = useState(null); // { type: 'ok' | 'err', msg: string }
  const [restorePreview, setRestorePreview] = useState(null); // { normalized, stats, exportedAt }
  const backupFileInputRef = useRef(null);

  const handleExportMarkdown = () => {
    const count = exportEntriesToMarkdown(state.entries, state.userName);
    setDataFeedback({
      type: 'ok',
      msg: count > 0 ? `已导出 ${count} 篇日记为 Markdown (.md)。` : '当前暂无日记，已生成空模板文件。',
    });
  };

  const handleExportJsonBackup = () => {
    exportFullBackupJson(state, { includeApiKeys: includeKeysInBackup });
    setDataFeedback({
      type: 'ok',
      msg: includeKeysInBackup
        ? '已导出完整 JSON 备份（包含 API Key，请妥善保管）。'
        : '已导出完整 JSON 备份（已自动脱敏 API Key）。',
    });
  };

  const handlePickBackupFile = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setDataFeedback(null);
    try {
      const text = await file.text();
      const preview = parseBackupJson(text);
      setRestorePreview(preview);
    } catch (err) {
      setDataFeedback({
        type: 'err',
        msg: `备份解析失败：${err?.message || '请确认选择了有效的 JSON 备份文件。'}`,
      });
    }
  };

  const handleConfirmRestore = () => {
    if (!restorePreview?.normalized) return;
    onRestoreBackup?.(restorePreview.normalized);
    const { entries, schedules, anniversaries, customPersonas } = restorePreview.stats;
    setRestorePreview(null);
    setDataFeedback({
      type: 'ok',
      msg: `已恢复 ${entries} 篇日记、${schedules} 条日程、${anniversaries} 个纪念日、${customPersonas} 套自定义风格。`,
    });
  };

  // Daily Quote custom drawer
  const [quoteDrawerOpen, setQuoteDrawerOpen] = useState(false);
  const [newQuoteText, setNewQuoteText] = useState('');
  const [newQuoteFrom, setNewQuoteFrom] = useState('');

  const handleAddCustomQuote = (e) => {
    e.preventDefault();
    const clean = newQuoteText.trim();
    if (!clean) return;
    const nextList = [
      {
        id: `q_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
        text: clean,
        from: newQuoteFrom.trim(),
      },
      ...(state.quoteConfig?.customQuotes || []),
    ];
    onChangeQuoteConfig?.({ customQuotes: nextList });
    setNewQuoteText('');
    setNewQuoteFrom('');
  };

  const handleDeleteCustomQuote = (id) => {
    const nextList = (state.quoteConfig?.customQuotes || []).filter((q) => q.id !== id);
    onChangeQuoteConfig?.({ customQuotes: nextList });
  };

  // Morning weather push notification state
  const [pushFeedback, setPushFeedback] = useState(null); // { type: 'ok' | 'err', msg: string }
  const [pushTesting, setPushTesting] = useState(false);
  const isNativeApp = isNativeNotificationSupported();

  const morningPreview = useMemo(
    () =>
      buildMorningNotificationContent({
        weather: state.weatherConfig?.cached || null,
        schedules: state.schedules || [],
        theme: state.theme,
        persona: activePersona,
        userName: state.userName,
      }),
    [
      state.weatherConfig?.cached,
      state.schedules,
      state.theme,
      activePersona,
      state.userName,
    ]
  );

  const handleToggleMorningPush = async () => {
    const nextEnabled = !state.morningPushConfig?.enabled;
    setPushFeedback(null);

    if (!nextEnabled) {
      onChangeMorningPushConfig?.({ enabled: false });
      await cancelMorningNotification();
      setPushFeedback({ type: 'ok', msg: '已关闭次日早安天气推送。' });
      return;
    }

    const perm = await requestMorningNotificationPermission();
    if (isNativeApp && !perm.granted) {
      onChangeMorningPushConfig?.({ enabled: false });
      setPushFeedback({
        type: 'err',
        msg: '未获得安卓系统通知权限，请在系统设置中开启通知后重试。',
      });
      return;
    }

    onChangeMorningPushConfig?.({ enabled: true });
    const res = await onScheduleMorningPush?.({ enabled: true });
    if (res?.ok) {
      setPushFeedback({
        type: 'ok',
        msg: isNativeApp
          ? `已预约明日 ${state.morningPushConfig?.time || '07:30'} 本地通知。`
          : `已开启（当前为网页预览，打包安装 Android APK 后将在次日 ${state.morningPushConfig?.time || '07:30'} 准时弹出）。`,
      });
    } else if (res?.error) {
      setPushFeedback({ type: 'err', msg: res.error });
    }
  };

  const handleChangeMorningTime = async (time) => {
    onChangeMorningPushConfig?.({ time });
    if (state.morningPushConfig?.enabled) {
      const res = await onScheduleMorningPush?.({ enabled: true, time });
      if (res?.ok) {
        setPushFeedback({
          type: 'ok',
          msg: `推送时间已更新为次日 ${time}。`,
        });
      }
    }
  };

  const handleSendTestPush = async () => {
    setPushTesting(true);
    setPushFeedback(null);
    const res = await sendTestMorningNotification({
      weather: state.weatherConfig?.cached || null,
      schedules: state.schedules || [],
      theme: state.theme,
      persona: activePersona,
      userName: state.userName,
    });
    setPushTesting(false);
    if (!res.ok) {
      setPushFeedback({ type: 'err', msg: res.error || '发送测试通知失败。' });
      return;
    }
    if (res.platform === 'native') {
      setPushFeedback({
        type: 'ok',
        msg: '已预约测试通知，5 秒后弹出（可锁屏或切到桌面测试）。',
      });
    } else if (res.platform === 'web') {
      setPushFeedback({
        type: 'ok',
        msg: '已预约浏览器测试通知，5 秒后弹出。',
      });
    } else {
      setPushFeedback({
        type: 'ok',
        msg: `网页环境未授系统通知权限；安装 Android APK 后将弹出：「${res.body}」`,
      });
    }
  };

  // Charging-triggered evening invite (native BroadcastReceiver inside MediaTrackListenerService)
  const [chargeMsg, setChargeMsg] = useState(null); // { type, msg }
  const [chargeMediaGranted, setChargeMediaGranted] = useState(null);
  const nativeAvailable = isDeviceInsightsAvailable();
  const chargeEnabled = Boolean(state.chargeInviteConfig?.enabled);

  useEffect(() => {
    if (!nativeAvailable) return undefined;
    const refresh = () =>
      checkMediaPermission().then((r) => setChargeMediaGranted(Boolean(r?.granted)));
    const onVisible = () => {
      if (document.visibilityState === 'visible') refresh();
    };
    refresh();
    window.addEventListener('focus', refresh);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.removeEventListener('focus', refresh);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [nativeAvailable]);

  const handleToggleChargeInvite = async () => {
    const next = !chargeEnabled;
    setChargeMsg(null);
    if (next && nativeAvailable) {
      const perm = await requestMorningNotificationPermission();
      if (!perm.granted) {
        setChargeMsg({ type: 'err', msg: '未获得系统通知权限，请在系统设置中开启通知后重试。' });
        return;
      }
      const media = await checkMediaPermission();
      setChargeMediaGranted(Boolean(media?.granted));
      if (!media?.granted) {
        setChargeMsg({
          type: 'warn',
          msg: '还需开启「通知使用权」：充电监听运行在听歌记录服务中，未授权时插电不会触发邀请。',
        });
      }
    }
    onChangeChargeInviteConfig?.({ enabled: next });
  };

  // About Easter egg drawer & preview audio
  const [manualOpen, setManualOpen] = useState(false);
  const [aboutOpen, setAboutOpen] = useState(false);
  const [aboutPlaying, setAboutPlaying] = useState(false);
  const [unlockToast, setUnlockToast] = useState(false);
  const aboutAudioRef = useRef(null);

  const stopAboutAudio = () => {
    if (aboutAudioRef.current) {
      aboutAudioRef.current.pause();
      aboutAudioRef.current.currentTime = 0;
    }
    setAboutPlaying(false);
  };

  const handleCloseAbout = () => {
    stopAboutAudio();
    setAboutOpen(false);
  };

  const handleToggleAboutAudio = () => {
    if (!aboutAudioRef.current) {
      const audio = new Audio(rhodesBgmUrl);
      audio.loop = true;
      audio.volume = 0.65;
      audio.onended = () => setAboutPlaying(false);
      aboutAudioRef.current = audio;
    }

    if (aboutPlaying) {
      aboutAudioRef.current.pause();
      setAboutPlaying(false);
      return;
    }

    // Pause ambient if running so tracks don't clash
    onPauseAmbientForAbout?.();
    aboutAudioRef.current.play().catch(() => {});
    setAboutPlaying(true);

    if (!state.easterEggUnlocked) {
      onUnlockEasterEgg?.();
    }
    setUnlockToast(true);
  };

  // Stop About music if SettingsView unmounts (tab switch)
  useEffect(() => {
    return () => {
      if (aboutAudioRef.current) {
        aboutAudioRef.current.pause();
        aboutAudioRef.current.src = '';
        aboutAudioRef.current = null;
      }
    };
  }, []);

  // Weather state
  const [weatherTesting, setWeatherTesting] = useState(false);
  const [weatherResult, setWeatherResult] = useState(null);

  // Cloud TTS test & IndexedDB stats
  const speechPreview = useSpeech({ rate: state.ttsRate, voiceURI: state.ttsVoiceURI });
  const [ttsTesting, setTtsTesting] = useState(false);
  const [ttsResult, setTtsResult] = useState(null);
  const [cacheStats, setCacheStats] = useState({ count: 0, totalBytes: 0 });

  useEffect(() => {
    getAudioCacheStats().then(setCacheStats);
  }, [state.broadcasts.length]);

  const handleTest = async () => {
    setTesting(true);
    setTestResult(null);
    const res = await testApiConnection(state.apiConfig);
    setTestResult(res);
    setTesting(false);
  };

  const handleTestWeather = async () => {
    setWeatherTesting(true);
    setWeatherResult(null);
    try {
      const data = await fetchWeather(state.weatherConfig);
      onChangeWeatherConfig({ enabled: true, cached: data });
      onScheduleMorningPush?.({ weather: data });
      setWeatherResult({ ok: true, data });
    } catch (err) {
      setWeatherResult({ ok: false, error: err?.message || '天气获取失败' });
    } finally {
      setWeatherTesting(false);
    }
  };

  const handleSelectTtsProvider = (providerId) => {
    const preset = TTS_PROVIDER_PRESETS[providerId];
    onChangeTtsConfig({
      provider: providerId,
      endpoint: preset.endpoint,
      model: preset.model,
      voiceId: preset.voiceId,
    });
    setTtsResult(null);
  };

  const handleTestCloudTts = async () => {
    setTtsTesting(true);
    setTtsResult(null);
    onPauseAmbientForAbout?.();
    try {
      const { blob } = await synthesizeCloudTts({
        text: isPrts
          ? '博士，晚间语音链路测试正常。'
          : '晚上好，这是云端语音测试。',
        ttsConfig: state.ttsConfig,
        rate: state.ttsRate,
      });
      speechPreview.playAudioBlob(blob, state.ttsRate, { fadeInMs: 400 });
      setTtsResult({ ok: true, msg: '试听播放中，云端 TTS 连接正常。' });
    } catch (err) {
      setTtsResult({ ok: false, msg: err?.message || '试听失败，请检查配置。' });
    } finally {
      setTtsTesting(false);
    }
  };

  const handleClearAudioCache = async () => {
    await clearAudioCache();
    setCacheStats({ count: 0, totalBytes: 0 });
  };

  const activeTtsPreset =
    TTS_PROVIDER_PRESETS[state.ttsConfig?.provider || 'openai-compat'];

  return (
    <div className="animate-soft-in view-safe-pb space-y-5 px-5 pt-2">
      <section className="space-y-1 pt-1">
        <div className="meta-label text-xs text-ink-muted">
          {isPrts ? 'SYSTEM CONFIG // 终端设定' : '设置'}
        </div>
        <h1 className="text-[22px] font-semibold tracking-tight text-ink">
          偏好与播报风格
        </h1>
      </section>

      {/* Theme & Profile */}
      <section className="surface-card space-y-4 p-4">
        <h2 className="meta-label text-xs text-ink-secondary">
          {isPrts ? 'APPEARANCE & IDENTITY' : '外观与称呼'}
        </h2>

        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={() => onChangeTheme('minimal')}
            className={`flex items-center justify-center gap-2 py-2.5 text-xs font-medium transition-all ${
              !isPrts
                ? 'rounded-xl bg-[#E2E4E9] text-[#101113]'
                : 'rounded-xl border border-line bg-bg text-ink-secondary hover:text-ink'
            }`}
          >
            <Moon className="h-3.5 w-3.5" />
            极简暗夜风
          </button>
          <button
            type="button"
            onClick={() => onChangeTheme('prts')}
            className={`flex items-center justify-center gap-2 py-2.5 text-xs font-medium transition-all ${
              isPrts
                ? 'rounded-xl bg-accent text-accent-ink'
                : 'rounded-xl bg-card-elevated text-ink-secondary hover:text-ink'
            }`}
          >
            <Terminal className="h-3.5 w-3.5" />
            PRTS 终端风
          </button>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <label className="text-[11px] text-ink-secondary">称呼</label>
            <input
              type="text"
              value={state.userName}
              onChange={(e) => onChangeUserName(e.target.value)}
              placeholder={isPrts ? '博士' : '你'}
              maxLength={20}
              className="surface-control w-full px-3 py-2 text-sm placeholder:text-ink-muted"
            />
          </div>
          <div className="space-y-1.5">
            <label className="text-[11px] text-ink-secondary">晚间休息时间</label>
            <input
              type="time"
              value={state.restTime}
              onChange={(e) => onChangeRestTime(e.target.value)}
              className="surface-control metric-num w-full px-3 py-2 text-sm"
            />
          </div>
        </div>
      </section>

      {/* Voice Style Import System */}
      <section className="surface-card space-y-3.5 p-4">
        <div className="flex items-center justify-between">
          <h2 className="meta-label text-xs text-ink-secondary">
            {isPrts ? 'VOICE PERSONAS // 播报语言风格' : '播报语言风格'}
          </h2>
          <span className="metric-num text-[11px] text-ink-muted">{personas.length} 套</span>
        </div>
        <PersonaManager
          theme={state.theme}
          personas={personas}
          activePersonaId={state.activePersonaId}
          onSelectPersona={onSelectPersona}
          onAddPersonas={onAddPersonas}
          onDeletePersona={onDeletePersona}
          avatars={state.avatars || {}}
          onSetAvatar={onSetAvatar}
        />
      </section>

      {/* Weather Integration Config */}
      <section className="surface-card space-y-3.5 p-4">
        <div className="flex items-center justify-between">
          <h2 className="meta-label flex items-center gap-1.5 text-xs text-ink-secondary">
            <CloudRain className="h-3.5 w-3.5 text-accent" />
            {isPrts ? 'METEO FEED // 城市气象' : '城市与天气配置'}
          </h2>
          <span
            className={`meta-label rounded-md px-1.5 py-0.5 text-[10px] ${
              state.weatherConfig?.cached
                ? 'bg-ok/15 text-ok'
                : 'bg-card-elevated text-ink-muted'
            }`}
          >
            {state.weatherConfig?.cached ? '已接入' : '未启用'}
          </span>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => onChangeWeatherConfig({ provider: 'open-meteo', cached: null })}
            className={`rounded-xl py-2 text-[11px] transition-colors ${
              state.weatherConfig?.provider !== 'qweather'
                ? 'bg-accent font-medium text-accent-ink'
                : 'bg-card-elevated text-ink-secondary hover:text-ink'
            }`}
          >
            Open-Meteo（免 Key）
          </button>
          <button
            type="button"
            onClick={() => onChangeWeatherConfig({ provider: 'qweather', cached: null })}
            className={`rounded-xl py-2 text-[11px] transition-colors ${
              state.weatherConfig?.provider === 'qweather'
                ? 'bg-accent font-medium text-accent-ink'
                : 'bg-card-elevated text-ink-secondary hover:text-ink'
            }`}
          >
            和风天气 (QWeather)
          </button>
        </div>

        <div className="flex gap-2">
          <input
            type="text"
            value={state.weatherConfig?.city || ''}
            onChange={(e) => {
              const nextCity = e.target.value;
              const keepCache =
                state.weatherConfig?.cached?.queryCity &&
                state.weatherConfig.cached.queryCity.trim() === nextCity.trim();
              onChangeWeatherConfig({
                city: nextCity,
                cached: keepCache ? state.weatherConfig.cached : null,
              });
            }}
            placeholder="输入城市名（如 上海 / 北京 / 杭州）"
            className="surface-control min-w-0 flex-1 px-3 py-2 text-xs placeholder:text-ink-muted"
          />
          <button
            type="button"
            onClick={handleTestWeather}
            disabled={weatherTesting || !state.weatherConfig?.city?.trim()}
            className="theme-btn-ghost inline-flex shrink-0 items-center gap-1.5 px-3 py-2 text-xs disabled:opacity-45"
          >
            {weatherTesting ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <RefreshCw className="h-3.5 w-3.5" />
            )}
            <span>获取</span>
          </button>
        </div>

        {state.weatherConfig?.provider === 'qweather' && (
          <div className="space-y-2.5 pt-1">
            <input
              type="password"
              value={state.weatherConfig?.qweatherApiKey || ''}
              onChange={(e) => onChangeWeatherConfig({ qweatherApiKey: e.target.value })}
              placeholder="和风天气 API Key"
              className="surface-control metric-num w-full px-3 py-2 text-xs placeholder:text-ink-muted"
            />
            <input
              type="url"
              value={state.weatherConfig?.qweatherHost || ''}
              onChange={(e) => onChangeWeatherConfig({ qweatherHost: e.target.value })}
              placeholder="https://devapi.qweather.com"
              className="surface-control metric-num w-full px-3 py-2 text-xs placeholder:text-ink-muted"
            />
          </div>
        )}

        {weatherResult && !weatherResult.ok && (
          <div className="rounded-lg bg-danger/10 p-2.5 text-xs text-danger">
            {weatherResult.error}
          </div>
        )}

        {state.weatherConfig?.cached && (
          <div className="rounded-xl bg-card-elevated px-3 py-2.5 text-xs leading-relaxed text-ink-secondary">
            <div className="flex items-center justify-between text-ink">
              <span className="font-medium">
                {state.weatherConfig.cached.cityName} · {state.weatherConfig.cached.weatherText}
              </span>
              <span className="metric-num font-semibold text-accent">
                {state.weatherConfig.cached.currentTemp}℃
              </span>
            </div>
            <div className="metric-num mt-1 text-[11px] text-ink-muted">
              明日 {state.weatherConfig.cached.tomorrowMin}~{state.weatherConfig.cached.tomorrowMax}℃ ·{' '}
              {state.weatherConfig.cached.tempDiffText} · 降雨概率 {state.weatherConfig.cached.tomorrowPrecipProb}%
            </div>
          </div>
        )}

        {/* Next-Morning Weather Local Notification (Android Capacitor) */}
        <div className="space-y-3 border-t border-line-subtle pt-3.5">
          <div className="flex items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-2">
              <Bell className="h-4 w-4 shrink-0 text-accent" />
              <div className="min-w-0">
                <div className="text-xs font-medium text-ink">次日早安天气推送</div>
                <div className="text-[10px] leading-snug text-ink-muted">
                  生成播报或刷新天气时自动预约明日提醒（含早间日程）
                </div>
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={Boolean(state.morningPushConfig?.enabled)}
              onClick={handleToggleMorningPush}
              className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border transition-colors ${
                state.morningPushConfig?.enabled
                  ? 'border-accent bg-accent'
                  : 'border-line-strong bg-card-elevated'
              }`}
              aria-label={state.morningPushConfig?.enabled ? '关闭次日早安推送' : '开启次日早安推送'}
            >
              <span
                className={`pointer-events-none block h-4 w-4 rounded-full shadow-sm transition-transform duration-200 ${
                  state.morningPushConfig?.enabled
                    ? 'translate-x-[22px] bg-accent-ink'
                    : 'translate-x-[3px] bg-ink-secondary'
                }`}
              />
            </button>
          </div>

          <div className="flex items-center gap-2">
            <label className="shrink-0 text-[11px] text-ink-secondary">推送时间</label>
            <input
              type="time"
              value={state.morningPushConfig?.time || '07:30'}
              onChange={(e) => handleChangeMorningTime(e.target.value)}
              className="surface-control metric-num w-28 px-2.5 py-1.5 text-xs"
            />
            <button
              type="button"
              onClick={handleSendTestPush}
              disabled={pushTesting}
              className="theme-btn-ghost flex flex-1 items-center justify-center gap-1.5 py-1.5 text-[11px] disabled:opacity-45"
            >
              {pushTesting ? (
                <Loader2 className="h-3 w-3 animate-spin" />
              ) : (
                <Send className="h-3 w-3 text-accent" />
              )}
              <span>发送测试通知（5秒）</span>
            </button>
          </div>

          <div className="rounded-xl bg-bg/50 px-3 py-2 text-[11px] leading-relaxed text-ink-secondary">
            <div className="meta-label mb-0.5 text-[9px] text-accent">
              {morningPreview.title}
            </div>
            <div>{morningPreview.body}</div>
          </div>

          {pushFeedback && (
            <div
              className={`rounded-lg px-2.5 py-1.5 text-[11px] ${
                pushFeedback.type === 'ok'
                  ? 'bg-ok/10 text-ok'
                  : 'bg-danger/10 text-danger'
              }`}
            >
              {pushFeedback.msg}
            </div>
          )}
        </div>
      </section>

      {/* Evening charging invite */}
      <section className="surface-card space-y-3 p-4">
        <div className="flex items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-2">
            <BatteryCharging className="h-4 w-4 shrink-0 text-accent" />
            <div className="min-w-0">
              <div className="text-xs font-medium text-ink">
                {isPrts ? 'CHARGE TRIGGER // 晚间充电触发提醒' : '晚间充电触发提醒'}
              </div>
              <div className="text-[10px] leading-snug text-ink-muted">
                休息时间前 90 分钟至次日 02:00 插上充电线且今晚尚未播报时，弹出一条邀请
              </div>
            </div>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={chargeEnabled}
            onClick={handleToggleChargeInvite}
            className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border transition-colors ${
              chargeEnabled ? 'border-accent bg-accent' : 'border-line-strong bg-card-elevated'
            }`}
            aria-label={chargeEnabled ? '关闭晚间充电触发提醒' : '开启晚间充电触发提醒'}
          >
            <span
              className={`pointer-events-none block h-4 w-4 rounded-full shadow-sm transition-transform duration-200 ${
                chargeEnabled ? 'translate-x-[22px] bg-accent-ink' : 'translate-x-[3px] bg-ink-secondary'
              }`}
            />
          </button>
        </div>

        {!nativeAvailable && (
          <p className="rounded-xl bg-card-elevated/60 px-3 py-2 text-[11px] leading-relaxed text-ink-muted">
            仅在安装 Android APK 后生效（由原生服务监听插电广播）。网页端可先保存开关状态。
          </p>
        )}

        {nativeAvailable && chargeEnabled && chargeMediaGranted === false && (
          <div className="flex items-center justify-between gap-2 rounded-xl bg-card-elevated/60 px-3 py-2 text-[11px] text-ink-secondary">
            <span>尚未开启「通知使用权」，插电监听暂不可用</span>
            <button
              type="button"
              onClick={() => openMediaSettings()}
              className="theme-btn-primary shrink-0 px-2.5 py-1 text-[11px]"
            >
              去开启
            </button>
          </div>
        )}

        <div className="rounded-xl bg-bg/50 px-3 py-2 text-[11px] leading-relaxed text-ink-secondary">
          <div className="meta-label mb-0.5 text-[9px] text-accent">
            {isPrts ? '[终端接入外部供电]' : '晚间简报'}
          </div>
          <div>
            {isPrts
              ? `${state.userName?.trim() || '博士'}，是否立即启动今日夜间简报？`
              : '已接通电源，要听今晚的总结吗？'}
          </div>
        </div>

        {chargeMsg && (
          <div
            className={`rounded-lg px-2.5 py-1.5 text-[11px] ${
              chargeMsg.type === 'err'
                ? 'bg-danger/10 text-danger'
                : 'bg-card-elevated text-ink-secondary'
            }`}
          >
            {chargeMsg.msg}
          </div>
        )}
      </section>

      {/* Native Android Device Insights Permissions */}
      <section className="surface-card space-y-3 p-4">
        <h2 className="meta-label flex items-center gap-1.5 text-xs text-ink-secondary">
          <Smartphone className="h-3.5 w-3.5 text-accent" />
          {isPrts ? 'DEVICE INSIGHTS // 手机数据感知授权' : '手机数据感知授权'}
        </h2>
        <DeviceInsightsPanel
          theme={state.theme}
          usageStats={state.deviceInsights?.usageStats}
          songsData={state.deviceInsights?.songsData}
          onSyncInsights={onSyncInsights}
        />
      </section>

      {/* Daily Quote Config */}
      <section className="surface-card space-y-3 p-4">
        <div className="flex items-center justify-between">
          <h2 className="meta-label flex items-center gap-1.5 text-xs text-ink-secondary">
            <Quote className="h-3.5 w-3.5 text-accent" />
            {isPrts ? 'DAILY QUOTE // 每日一言' : '每日一言'}
          </h2>
          <span className="metric-num text-[11px] text-ink-muted">
            自定义 {(state.quoteConfig?.customQuotes || []).length} 条
          </span>
        </div>

        <div className="grid grid-cols-3 gap-1.5">
          {[
            { id: 'auto', label: '跟随主题' },
            { id: 'online', label: '联网一言' },
            { id: 'local', label: '仅本地库' },
          ].map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => onChangeQuoteConfig?.({ mode: opt.id })}
              className={`rounded-xl py-2 text-[11px] transition-colors ${
                (state.quoteConfig?.mode || 'auto') === opt.id
                  ? 'bg-accent font-medium text-accent-ink'
                  : 'bg-card-elevated text-ink-secondary hover:text-ink'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        <p className="text-[11px] leading-relaxed text-ink-muted">
          「跟随主题」模式下：极简风联网获取 Hitokoto 一言（断网自动切换 20 条本地兜底）；PRTS 风优先使用内置 20 条泰拉/罗德岛克制语录。
        </p>

        <button
          type="button"
          onClick={() => setQuoteDrawerOpen(true)}
          className="theme-btn-ghost flex w-full items-center justify-between px-3.5 py-2.5 text-xs"
        >
          <span>管理自定义语录</span>
          <Plus className="h-3.5 w-3.5 text-accent" />
        </button>
      </section>

      {/* Custom Quotes SideDrawer */}
      <SideDrawer
        open={quoteDrawerOpen}
        onClose={() => setQuoteDrawerOpen(false)}
        title="自定义每日一言"
        subtitle={isPrts ? 'QUOTES // 语录库' : '自定义语录'}
      >
        <div className="space-y-4 text-xs">
          <form onSubmit={handleAddCustomQuote} className="space-y-2.5 rounded-2xl bg-card-elevated/60 p-3.5">
            <div className="space-y-1">
              <label className="text-[11px] text-ink-secondary">语录内容 *</label>
              <textarea
                rows={3}
                maxLength={140}
                value={newQuoteText}
                onChange={(e) => setNewQuoteText(e.target.value)}
                placeholder="写一句让你感到平静或有力量的话……"
                className="surface-control w-full resize-none px-3 py-2 text-xs leading-relaxed placeholder:text-ink-muted"
              />
            </div>
            <div className="space-y-1">
              <label className="text-[11px] text-ink-secondary">出处 / 人物（选填）</label>
              <input
                type="text"
                maxLength={24}
                value={newQuoteFrom}
                onChange={(e) => setNewQuoteFrom(e.target.value)}
                placeholder="例如：凯尔希 / 某本书"
                className="surface-control w-full px-3 py-2 text-xs placeholder:text-ink-muted"
              />
            </div>
            <button
              type="submit"
              disabled={!newQuoteText.trim()}
              className="theme-btn-primary w-full py-2 text-xs"
            >
              添加到本地语录库
            </button>
          </form>

          <div className="space-y-2">
            <div className="meta-label text-[10px] text-ink-muted">
              已添加（{(state.quoteConfig?.customQuotes || []).length}）
            </div>
            {(state.quoteConfig?.customQuotes || []).length === 0 ? (
              <p className="py-4 text-center text-ink-muted">
                尚未添加自定义语录。添加后会与内置语录一同随机展示。
              </p>
            ) : (
              (state.quoteConfig?.customQuotes || []).map((q) => (
                <div
                  key={q.id}
                  className="flex items-start justify-between gap-2 rounded-xl bg-card-elevated p-3"
                >
                  <div className="min-w-0 flex-1 space-y-1">
                    <p className="leading-relaxed text-ink">{q.text}</p>
                    {q.from && <div className="text-[10px] text-ink-muted">—— {q.from}</div>}
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDeleteCustomQuote(q.id)}
                    className="p-1 text-ink-muted hover:text-danger"
                    aria-label="删除语录"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      </SideDrawer>

      {/* Voice Synthesis Engine & Local Cache */}
      <section className="surface-card space-y-3.5 p-4">
        <div className="flex items-center justify-between">
          <h2 className="meta-label flex items-center gap-1.5 text-xs text-ink-secondary">
            <Volume2 className="h-3.5 w-3.5 text-accent" />
            {isPrts ? 'VOICE ENGINE // 语音引擎与缓存' : '语音引擎与缓存'}
          </h2>
          <span className="metric-num text-[11px] text-ink-muted">
            语速 {state.ttsRate.toFixed(2)}x
          </span>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => onChangeTtsConfig({ engine: 'browser' })}
            className={`rounded-xl py-2 text-[11px] transition-colors ${
              state.ttsConfig?.engine !== 'cloud'
                ? 'bg-accent font-medium text-accent-ink'
                : 'bg-card-elevated text-ink-secondary hover:text-ink'
            }`}
          >
            浏览器自带（兜底）
          </button>
          <button
            type="button"
            onClick={() => onChangeTtsConfig({ engine: 'cloud' })}
            className={`rounded-xl py-2 text-[11px] transition-colors ${
              state.ttsConfig?.engine === 'cloud'
                ? 'bg-accent font-medium text-accent-ink'
                : 'bg-card-elevated text-ink-secondary hover:text-ink'
            }`}
          >
            云端高拟人 TTS
          </button>
        </div>

        <div className="flex items-center gap-3">
          <span className="text-[11px] text-ink-secondary">全局语速</span>
          <input
            type="range"
            min={0.65}
            max={1.45}
            step={0.05}
            value={state.ttsRate}
            style={{ '--progress': `${((state.ttsRate - 0.65) / 0.8) * 100}%` }}
            onChange={(e) => onChangeTtsRate(Number(e.target.value))}
            className="app-slider flex-1"
            aria-label="全局语速调节"
          />
          <span className="metric-num w-10 text-right text-[11px] text-ink-secondary">
            {state.ttsRate.toFixed(2)}x
          </span>
        </div>

        {state.ttsConfig?.engine === 'cloud' && (
          <div className="space-y-2.5 border-t border-line-subtle pt-3">
            <div className="grid grid-cols-3 gap-1.5">
              {Object.entries(TTS_PROVIDER_PRESETS).map(([id, preset]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => handleSelectTtsProvider(id)}
                  className={`rounded-lg px-2 py-1.5 text-[10px] transition-colors ${
                    (state.ttsConfig?.provider || 'openai-compat') === id
                      ? 'bg-accent-soft font-medium text-accent ring-1 ring-accent/40'
                      : 'bg-card-elevated text-ink-muted hover:text-ink'
                  }`}
                >
                  {preset.label.split(' ')[0]}
                </button>
              ))}
            </div>

            <p className="text-[11px] leading-relaxed text-ink-muted">{activeTtsPreset?.hint}</p>

            <input
              type="url"
              value={state.ttsConfig?.endpoint || ''}
              onChange={(e) => onChangeTtsConfig({ endpoint: e.target.value })}
              placeholder="TTS 接口地址"
              className="surface-control metric-num w-full px-3 py-2 text-xs placeholder:text-ink-muted"
            />

            {state.ttsConfig?.provider === 'volcengine' && (
              <input
                type="text"
                value={state.ttsConfig?.appId || ''}
                onChange={(e) => onChangeTtsConfig({ appId: e.target.value })}
                placeholder="火山引擎 AppID"
                className="surface-control metric-num w-full px-3 py-2 text-xs placeholder:text-ink-muted"
              />
            )}

            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                value={state.ttsConfig?.model || ''}
                onChange={(e) => onChangeTtsConfig({ model: e.target.value })}
                placeholder="Model"
                className="surface-control metric-num w-full px-3 py-2 text-xs placeholder:text-ink-muted"
              />
              <input
                type="text"
                value={state.ttsConfig?.voiceId || ''}
                onChange={(e) => onChangeTtsConfig({ voiceId: e.target.value })}
                placeholder="音色 ID"
                className="surface-control metric-num w-full px-3 py-2 text-xs placeholder:text-ink-muted"
              />
            </div>

            <div className="relative">
              <input
                type={showTtsKey ? 'text' : 'password'}
                value={state.ttsConfig?.apiKey || ''}
                onChange={(e) => {
                  setTtsResult(null);
                  onChangeTtsConfig({ apiKey: e.target.value });
                }}
                placeholder="云端 TTS API Key / Token（仅存本机）"
                className="surface-control metric-num w-full py-2 pl-3 pr-9 text-xs placeholder:text-ink-muted"
              />
              <button
                type="button"
                onClick={() => setShowTtsKey((v) => !v)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-ink-muted hover:text-ink"
                aria-label="显示/隐藏"
              >
                {showTtsKey ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
              </button>
            </div>

            <button
              type="button"
              onClick={handleTestCloudTts}
              disabled={ttsTesting || !state.ttsConfig?.apiKey?.trim()}
              className="theme-btn-ghost flex w-full items-center justify-center gap-1.5 py-2 text-xs disabled:opacity-45"
            >
              {ttsTesting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
              <span>{ttsTesting ? '合成中…' : '试听云端语音'}</span>
            </button>

            {ttsResult && (
              <div
                className={`rounded-lg p-2.5 text-xs ${
                  ttsResult.ok ? 'bg-ok/10 text-ok' : 'bg-danger/10 text-danger'
                }`}
              >
                {ttsResult.msg}
              </div>
            )}
          </div>
        )}

        {/* IndexedDB audio cache status */}
        <div className="flex items-center justify-between border-t border-line-subtle pt-3 text-xs">
          <span className="inline-flex items-center gap-1.5 text-ink-secondary">
            <Database className="h-3.5 w-3.5 text-accent" />
            本地音频缓存：{cacheStats.count} 条（{formatBytes(cacheStats.totalBytes)}）
          </span>
          {cacheStats.count > 0 && (
            <button
              type="button"
              onClick={handleClearAudioCache}
              className="text-[11px] text-ink-muted hover:text-danger"
            >
              清理缓存
            </button>
          )}
        </div>

        {/* Flip-to-mute toggle (with iOS Safari DeviceOrientationEvent.requestPermission) */}
        <div className="space-y-2 border-t border-line-subtle pt-3">
          <div className="flex items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-2">
              <Smartphone className="h-4 w-4 shrink-0 text-accent" />
              <div className="min-w-0">
                <div className="text-xs font-medium text-ink">翻转静音</div>
                <div className="text-[10px] leading-snug text-ink-muted">
                  {orientationSupported
                    ? '播放时屏幕朝下扣在桌面超 1 秒，自动淡出并暂停'
                    : '当前设备不支持方向传感器'}
                </div>
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={state.flipToMuteEnabled !== false}
              onClick={handleToggleFlipToMute}
              className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border transition-colors ${
                state.flipToMuteEnabled !== false
                  ? 'border-accent bg-accent'
                  : 'border-line-strong bg-card-elevated'
              }`}
              aria-label={state.flipToMuteEnabled !== false ? '关闭翻转静音' : '开启翻转静音'}
            >
              <span
                className={`pointer-events-none block h-4 w-4 rounded-full shadow-sm transition-transform duration-200 ${
                  state.flipToMuteEnabled !== false
                    ? 'translate-x-[22px] bg-accent-ink'
                    : 'translate-x-[3px] bg-ink-secondary'
                }`}
              />
            </button>
          </div>
          {iosNeedsPerm && (
            <p className="text-[10px] leading-relaxed text-ink-muted">
              iPhone Safari 需在点击开关时授权「动作与方向」；若刚打开主屏幕 App，请先关闭再重新开启一次以弹出授权框。
            </p>
          )}
          {orientationMsg && (
            <div className="rounded-lg bg-card-elevated px-2.5 py-1.5 text-[11px] text-ink-secondary">
              {orientationMsg}
            </div>
          )}
        </div>
      </section>

      {/* LLM API Config */}
      <section className="surface-card space-y-4 p-4">
        <div className="flex items-center justify-between">
          <h2 className="meta-label flex items-center gap-1.5 text-xs text-ink-secondary">
            <KeyRound className="h-3.5 w-3.5 text-accent" />
            {isPrts ? 'LLM ENDPOINT // 模型接口' : '大模型 API 配置'}
          </h2>
          <span
            className={`meta-label rounded-md px-1.5 py-0.5 text-[10px] ${
              state.apiConfig.apiKey?.trim()
                ? 'bg-ok/15 text-ok'
                : 'bg-card-elevated text-ink-muted'
            }`}
          >
            {state.apiConfig.apiKey?.trim() ? '已配置' : '未配置'}
          </span>
        </div>

        <div className="space-y-3">
          <div className="space-y-1">
            <label className="text-[11px] text-ink-secondary">Base URL</label>
            <input
              type="url"
              value={state.apiConfig.baseUrl}
              onChange={(e) => onChangeApiConfig({ baseUrl: e.target.value })}
              placeholder="https://api.deepseek.com"
              className="surface-control metric-num w-full px-3 py-2 text-xs placeholder:text-ink-muted"
            />
          </div>

          <div className="space-y-1">
            <label className="text-[11px] text-ink-secondary">Model</label>
            <input
              type="text"
              value={state.apiConfig.model}
              onChange={(e) => onChangeApiConfig({ model: e.target.value })}
              placeholder="deepseek-chat"
              className="surface-control metric-num w-full px-3 py-2 text-xs placeholder:text-ink-muted"
            />
          </div>

          <div className="space-y-1">
            <label className="text-[11px] text-ink-secondary">API Key（仅存本机）</label>
            <div className="relative">
              <input
                type={showKey ? 'text' : 'password'}
                value={state.apiConfig.apiKey}
                onChange={(e) => {
                  setTestResult(null);
                  onChangeApiConfig({ apiKey: e.target.value });
                }}
                placeholder="sk-..."
                className="surface-control metric-num w-full py-2 pl-3 pr-9 text-xs placeholder:text-ink-muted"
              />
              <button
                type="button"
                onClick={() => setShowKey((v) => !v)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-ink-muted hover:text-ink"
                aria-label={showKey ? '隐藏' : '显示'}
              >
                {showKey ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
              </button>
            </div>
          </div>

          <div className="flex gap-2">
            <button
              type="button"
              onClick={handleTest}
              disabled={testing || !state.apiConfig.apiKey?.trim()}
              className="theme-btn-ghost flex flex-1 items-center justify-center gap-1.5 py-2 text-xs disabled:opacity-45"
            >
              {testing ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  测试中…
                </>
              ) : (
                '测试连通性'
              )}
            </button>
            {state.apiConfig.apiKey?.trim() && (
              <button
                type="button"
                onClick={() => {
                  setTestResult(null);
                  onChangeApiConfig({ apiKey: '' });
                }}
                className="px-3 py-2 text-xs text-ink-muted hover:text-danger"
              >
                清除 Key
              </button>
            )}
          </div>

          {testResult && (
            <div
              className={`flex items-start gap-2 rounded-lg p-2.5 text-xs leading-relaxed ${
                testResult.ok ? 'bg-ok/10 text-ok' : 'bg-danger/10 text-danger'
              }`}
            >
              {testResult.ok ? (
                <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              ) : (
                <XCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              )}
              <span className="break-words">
                {testResult.ok
                  ? `连接正常（${testResult.latencyMs}ms），回复：${testResult.reply}`
                  : testResult.error}
              </span>
            </div>
          )}
        </div>
      </section>

      {/* Data Management & Wizard */}
      <section className="surface-card space-y-3 p-4">
        <h2 className="meta-label text-xs text-ink-secondary">
          {isPrts ? 'DATA MANAGEMENT // 数据管理' : '数据管理'}
        </h2>

        <button
          type="button"
          onClick={handleExportMarkdown}
          className="theme-btn-ghost flex w-full items-center justify-between px-3.5 py-2.5 text-xs"
        >
          <span className="inline-flex items-center gap-2">
            <FileText className="h-3.5 w-3.5 text-accent" />
            一键导出日记（Markdown .md）
          </span>
          <Download className="h-3.5 w-3.5 text-ink-muted" />
        </button>

        <div className="space-y-2 rounded-xl bg-card-elevated/45 p-3">
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={handleExportJsonBackup}
              className="theme-btn-ghost flex items-center justify-center gap-1.5 bg-card py-2 text-xs"
            >
              <Download className="h-3.5 w-3.5 text-accent" />
              导出完整备份
            </button>
            <button
              type="button"
              onClick={() => backupFileInputRef.current?.click()}
              className="theme-btn-ghost flex items-center justify-center gap-1.5 bg-card py-2 text-xs"
            >
              <Upload className="h-3.5 w-3.5 text-accent" />
              导入备份恢复
            </button>
          </div>
          <input
            ref={backupFileInputRef}
            type="file"
            accept=".json,application/json"
            onChange={handlePickBackupFile}
            className="hidden"
          />
          <label className="flex cursor-pointer items-center gap-2 px-1 text-[11px] text-ink-secondary">
            <input
              type="checkbox"
              checked={includeKeysInBackup}
              onChange={(e) => setIncludeKeysInBackup(e.target.checked)}
              className="h-3.5 w-3.5 accent-[#22BBFF]"
            />
            <span>导出 JSON 时包含 API Key（默认脱敏）</span>
          </label>
        </div>

        {dataFeedback && (
          <div
            className={`rounded-lg px-3 py-2 text-xs ${
              dataFeedback.type === 'ok'
                ? 'bg-ok/10 text-ok'
                : 'bg-danger/10 text-danger'
            }`}
          >
            {dataFeedback.msg}
          </div>
        )}

        <div className="space-y-2 border-t border-line-subtle pt-2.5">
          <button
            type="button"
            onClick={onOpenAnniversaries}
            className="theme-btn-ghost flex w-full items-center justify-between px-3.5 py-2.5 text-xs"
          >
            <span>管理自定义纪念日（{(state.anniversaries || []).length}）</span>
            <CalendarHeart className="h-3.5 w-3.5 text-accent" />
          </button>
          <button
            type="button"
            onClick={onRestartOnboarding}
            className="theme-btn-ghost flex w-full items-center justify-between px-3.5 py-2.5 text-xs"
          >
            <span>重新打开首次使用向导</span>
            <RotateCcw className="h-3.5 w-3.5 text-ink-muted" />
          </button>

          {!confirmClear ? (
            <button
              type="button"
              onClick={() => setConfirmClear(true)}
              className="flex w-full items-center justify-between px-3.5 py-2.5 text-xs text-danger/80 hover:text-danger"
            >
              <span>清空所有本地数据</span>
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          ) : null}
        </div>
      </section>

      {/* Restore Backup Preview SideDrawer */}
      <SideDrawer
        open={Boolean(restorePreview)}
        onClose={() => setRestorePreview(null)}
        title="确认恢复备份数据"
        subtitle={isPrts ? 'RESTORE // 数据恢复' : '恢复'}
      >
        {restorePreview && (
          <div className="space-y-4 text-xs">
            <p className="leading-relaxed text-ink-secondary">
              导入后将覆盖当前本地数据（日记、日程、纪念日、自定义风格包与设置）。建议先导出一份当前备份。
            </p>
            <div className="space-y-2 rounded-2xl bg-card-elevated p-3.5">
              <div className="flex justify-between">
                <span className="text-ink-muted">历史日记</span>
                <span className="metric-num text-ink">{restorePreview.stats.entries} 篇</span>
              </div>
              <div className="flex justify-between">
                <span className="text-ink-muted">日程排期</span>
                <span className="metric-num text-ink">{restorePreview.stats.schedules} 条</span>
              </div>
              <div className="flex justify-between">
                <span className="text-ink-muted">自定义纪念日</span>
                <span className="metric-num text-ink">{restorePreview.stats.anniversaries} 个</span>
              </div>
              <div className="flex justify-between">
                <span className="text-ink-muted">自定义语言风格</span>
                <span className="metric-num text-ink">{restorePreview.stats.customPersonas} 套</span>
              </div>
              <div className="flex justify-between">
                <span className="text-ink-muted">历史播报记录</span>
                <span className="metric-num text-ink">{restorePreview.stats.broadcasts} 条</span>
              </div>
              {restorePreview.stats.capsules > 0 && (
                <div className="flex justify-between">
                  <span className="text-ink-muted">语音时光胶囊记录</span>
                  <span className="metric-num text-ink">{restorePreview.stats.capsules} 个（音频仅留本机）</span>
                </div>
              )}
              <div className="flex justify-between border-t border-line-subtle pt-2">
                <span className="text-ink-muted">包含 API Key</span>
                <span className={restorePreview.stats.hasApiKeys ? 'text-accent' : 'text-ink-secondary'}>
                  {restorePreview.stats.hasApiKeys ? '是' : '否（保持为空）'}
                </span>
              </div>
            </div>
            <button
              type="button"
              onClick={handleConfirmRestore}
              className="theme-btn-primary w-full py-2.5 font-medium"
            >
              确认恢复并覆盖
            </button>
            <button
              type="button"
              onClick={() => setRestorePreview(null)}
              className="theme-btn-ghost w-full py-2.5"
            >
              取消
            </button>
          </div>
        )}
      </SideDrawer>

      {/* Manual & About Entries at Bottom of Settings */}
      <section className="surface-card divide-y divide-line-subtle px-4">
        <button
          type="button"
          onClick={() => setManualOpen(true)}
          className="flex w-full items-center justify-between py-4 text-left"
        >
          <div className="flex items-center gap-2.5">
            <BookOpen className="h-4 w-4 text-accent" />
            <div>
              <div className="text-xs font-medium text-ink">
                {isPrts ? 'MANUAL // 应用说明书' : '应用说明书'}
              </div>
              <div className="text-[11px] text-ink-muted">
                功能指南 · 权限说明 · 常见问题（内置离线可阅）
              </div>
            </div>
          </div>
          <span className="meta-label text-xs text-accent">→</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setUnlockToast(false);
            setAboutOpen(true);
          }}
          className="flex w-full items-center justify-between py-4 text-left"
        >
          <div className="flex items-center gap-2.5">
            <Info className="h-4 w-4 text-accent" />
            <div>
              <div className="text-xs font-medium text-ink">
                {isPrts ? 'ABOUT // 关于本软件' : '关于本软件'}
              </div>
              <div className="text-[11px] text-ink-muted">
                作者信息 · 联系方式{state.easterEggUnlocked ? ' · 已解锁彩蛋音乐' : ''}
              </div>
            </div>
          </div>
          <span className="meta-label text-xs text-accent">→</span>
        </button>
      </section>

      <ManualDrawer
        open={manualOpen}
        onClose={() => setManualOpen(false)}
        theme={state.theme}
      />

      {/* About SideDrawer with Easter Egg Music */}
      <SideDrawer
        open={aboutOpen}
        onClose={handleCloseAbout}
        title="关于本软件"
        subtitle={isPrts ? 'ABOUT // RHODES ISLAND' : '关于'}
      >
        <div className="space-y-5 text-xs">
          <div className="flex flex-col items-center gap-2.5 rounded-2xl bg-card-elevated/60 px-4 py-5 text-center">
            {isPrts ? (
              <RhodesMark size={40} />
            ) : (
              <div className="flex h-11 w-11 items-center justify-center rounded-full bg-accent-soft text-accent">
                <Music className="h-5 w-5" />
              </div>
            )}
            <div className="text-sm font-semibold text-ink">晚间记录 · Evening Log</div>
            <p className="leading-relaxed text-ink-secondary">
              本软件由yyb82在Antigravity帮助下制作
            </p>
          </div>

          <div className="space-y-2 rounded-2xl bg-card-elevated/45 p-4 text-xs leading-relaxed">
            <div className="flex items-center justify-between gap-2">
              <span className="text-ink-muted">邮箱</span>
              <span className="metric-num select-all text-ink">sde123dtgf@gmail.com</span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-ink-muted">QQ</span>
              <span className="metric-num select-all text-ink">2767929408</span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-ink-muted">明日方舟UID</span>
              <span className="metric-num select-all text-accent">511253794</span>
            </div>
          </div>

          <div className="space-y-1.5 text-center leading-relaxed text-ink-secondary">
            <p>制作不易,喜欢的话可以支持哦!</p>
            <p className="inline-flex items-center justify-center gap-1 text-accent">
              <Heart className="h-3.5 w-3.5 fill-current" />
              <span>凯尔希我喜欢你.</span>
            </p>
          </div>

          {/* Easter Egg Music Player Button */}
          <div className="space-y-3 border-t border-line-subtle pt-4">
            <button
              type="button"
              onClick={handleToggleAboutAudio}
              className="theme-btn-primary flex w-full items-center justify-center gap-2 py-3 text-xs"
            >
              {aboutPlaying ? (
                <>
                  <Pause className="h-4 w-4" />
                  <span>暂停播放</span>
                </>
              ) : (
                <>
                  <Play className="h-4 w-4 translate-x-[1px]" />
                  <span>{state.easterEggUnlocked ? '播放：罗德岛伴你前行' : '播放一段旋律'}</span>
                </>
              )}
            </button>

            {unlockToast && (
              <div className="animate-soft-in flex items-start gap-2 rounded-xl bg-accent-soft px-3.5 py-3 text-xs leading-relaxed text-accent">
                <Sparkles className="mt-0.5 h-4 w-4 shrink-0" />
                <div>
                  <div className="font-medium">解锁了新的音乐,罗德岛伴你前行</div>
                  <div className="mt-0.5 text-[11px] text-ink-secondary">
                    已永久收录至「播报 → 环境音」选项中，可随时伴随播报播放。
                  </div>
                </div>
              </div>
            )}

            <p className="text-center text-[10px] text-ink-muted">
              退出关于界面后将自动停止预览播放
            </p>
          </div>
        </div>
      </SideDrawer>

      <SideDrawer
        open={confirmClear}
        onClose={() => setConfirmClear(false)}
        title="清空所有本地数据"
        subtitle={isPrts ? 'WARNING // 警告' : '确认'}
      >
        <div className="space-y-4 text-xs">
          <p className="leading-relaxed text-ink-secondary">
            将删除全部日记、播报记录、音频缓存、自定义风格、头像与设置，此操作无法撤销。
          </p>
          <button
            type="button"
            onClick={() => {
              setConfirmClear(false);
              onResetAll();
            }}
            className="w-full rounded-xl bg-danger py-2.5 font-medium text-white"
          >
            确认清空
          </button>
          <button
            type="button"
            onClick={() => setConfirmClear(false)}
            className="theme-btn-ghost w-full py-2.5"
          >
            取消
          </button>
        </div>
      </SideDrawer>

      <p className="pb-2 text-center text-[11px] text-ink-muted">
        Phase 2 · localStorage + IndexedDB 本地存储 · 预留 Capacitor Android 打包结构
      </p>
    </div>
  );
}
