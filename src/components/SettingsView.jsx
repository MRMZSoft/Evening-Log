import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BatteryCharging,
  Bell,
  BookOpen,
  CalendarHeart,
  CheckCircle2,
  ChevronRight,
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
  Palette,
  Pause,
  Play,
  Quote,
  RefreshCw,
  RotateCcw,
  Send,
  Smartphone,
  Sparkles,
  Terminal,
  Trash2,
  Upload,
  UserRound,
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

function SettingsRow({ icon: Icon, label, value, valueClass = 'text-ink-muted', onClick }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex w-full items-center justify-between gap-3 py-3.5 text-left transition-opacity active:opacity-75"
    >
      <span className="flex min-w-0 items-center gap-2.5">
        <Icon className="h-4 w-4 shrink-0 text-accent" />
        <span className="truncate text-[0.8125rem] font-medium text-ink">{label}</span>
      </span>
      <span className="flex shrink-0 items-center gap-1.5">
        {value ? (
          <span className={`max-w-[9.5rem] truncate text-xs ${valueClass}`}>{value}</span>
        ) : null}
        <ChevronRight className="h-4 w-4 text-ink-muted/70" />
      </span>
    </button>
  );
}

const QUOTE_MODE_LABELS = {
  auto: '跟随主题',
  online: '联网一言',
  local: '仅本地库',
};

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

  // Active sub-page drawer: null | 'appearance' | 'personas' | 'quote' | 'api' | 'voice' | 'weather' | 'device' | 'data'
  const [activePanel, setActivePanel] = useState(null);
  const [manualOpen, setManualOpen] = useState(false);
  const [aboutOpen, setAboutOpen] = useState(false);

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
      setOrientationMsg('已获得方向感应权限，扣放手机 1 秒自动静音。');
    }

    onChangeFlipToMute?.(next);
  };

  // Data Management (Markdown export + JSON backup/restore)
  const [includeKeysInBackup, setIncludeKeysInBackup] = useState(false);
  const [dataFeedback, setDataFeedback] = useState(null);
  const [restorePreview, setRestorePreview] = useState(null);
  const backupFileInputRef = useRef(null);

  const handleExportMarkdown = () => {
    const count = exportEntriesToMarkdown(state.entries, state.userName);
    setDataFeedback({
      type: 'ok',
      msg: count > 0 ? `已导出 ${count} 篇日记 (.md)` : '暂无日记，已生成空模板',
    });
  };

  const handleExportJsonBackup = () => {
    exportFullBackupJson(state, { includeApiKeys: includeKeysInBackup });
    setDataFeedback({
      type: 'ok',
      msg: includeKeysInBackup ? '已导出完整备份（含 API Key）' : '已导出完整备份（已脱敏 Key）',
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
        msg: `解析失败：${err?.message || '请确认选择了有效的 JSON 备份文件'}`,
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
      msg: `已恢复 ${entries} 篇日记、${schedules} 条日程、${anniversaries} 个纪念日、${customPersonas} 套风格`,
    });
  };

  // Daily Quote custom input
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
  const [pushFeedback, setPushFeedback] = useState(null);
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
      setPushFeedback({ type: 'ok', msg: '已关闭早安推送' });
      return;
    }

    const perm = await requestMorningNotificationPermission();
    if (isNativeApp && !perm.granted) {
      onChangeMorningPushConfig?.({ enabled: false });
      setPushFeedback({
        type: 'err',
        msg: '未获得系统通知权限，请在设置中开启后重试',
      });
      return;
    }

    onChangeMorningPushConfig?.({ enabled: true });
    const res = await onScheduleMorningPush?.({ enabled: true });
    if (res?.ok) {
      setPushFeedback({
        type: 'ok',
        msg: isNativeApp
          ? `已预约明日 ${state.morningPushConfig?.time || '07:30'} 提醒`
          : `已开启（安装 APK 后将于 ${state.morningPushConfig?.time || '07:30'} 推送）`,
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
        setPushFeedback({ type: 'ok', msg: `已更新为 ${time}` });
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
      setPushFeedback({ type: 'err', msg: res.error || '测试发送失败' });
      return;
    }
    if (res.platform === 'native' || res.platform === 'web') {
      setPushFeedback({ type: 'ok', msg: '测试通知将在 5 秒后弹出' });
    } else {
      setPushFeedback({ type: 'ok', msg: `预览：「${res.body}」` });
    }
  };

  // Charging-triggered evening invite
  const [chargeMsg, setChargeMsg] = useState(null);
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
        setChargeMsg({ type: 'err', msg: '未获得系统通知权限' });
        return;
      }
      const media = await checkMediaPermission();
      setChargeMediaGranted(Boolean(media?.granted));
      if (!media?.granted) {
        setChargeMsg({
          type: 'warn',
          msg: '需同时开启「通知使用权」，否则插电不会触发',
        });
      }
    }
    onChangeChargeInviteConfig?.({ enabled: next });
  };

  // About Easter egg drawer & preview audio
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

    onPauseAmbientForAbout?.();
    aboutAudioRef.current.play().catch(() => {});
    setAboutPlaying(true);

    if (!state.easterEggUnlocked) {
      onUnlockEasterEgg?.();
    }
    setUnlockToast(true);
  };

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
  }, [state.broadcasts.length, activePanel]);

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
        text: isPrts ? '博士，晚间语音链路测试正常。' : '晚上好，这是云端语音测试。',
        ttsConfig: state.ttsConfig,
        rate: state.ttsRate,
      });
      speechPreview.playAudioBlob(blob, state.ttsRate, { fadeInMs: 400 });
      setTtsResult({ ok: true, msg: '试听播放中，连接正常' });
    } catch (err) {
      setTtsResult({ ok: false, msg: err?.message || '试听失败，请检查配置' });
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

  const entryCount = Object.keys(state.entries || {}).length;
  const hasApiKey = Boolean(state.apiConfig.apiKey?.trim());
  const weatherSummary = state.weatherConfig?.cached
    ? `${state.weatherConfig.cached.cityName} ${state.weatherConfig.cached.currentTemp}℃`
    : state.weatherConfig?.city?.trim() || '未配置';
  const voiceSummary =
    state.ttsConfig?.engine === 'cloud'
      ? '云端 TTS'
      : `浏览器 · ${state.ttsRate.toFixed(2)}x`;
  const deviceSummary = !nativeAvailable
    ? '仅安卓端'
    : chargeEnabled
      ? '充电提醒已开'
      : '去授权';

  return (
    <div className="animate-soft-in view-safe-pb space-y-4 px-5 pt-2">
      {/* Compact Header */}
      <section className="flex items-baseline gap-2 pt-1">
        <h1 className="text-[1.375rem] font-semibold tracking-tight text-ink">
          {isPrts ? '终端设定' : '设置'}
        </h1>
        {isPrts && <span className="meta-label text-[0.625rem] text-ink-muted">CFG</span>}
      </section>

      {/* Responsive 2-column settings grid on landscape/tablet/desktop */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 md:items-start md:gap-5">
        <div className="space-y-4">
          {/* Group 1: Preferences & Style */}
          <section className="space-y-1.5">
            <div className="px-1 text-[0.6875rem] text-ink-muted">偏好与风格</div>
            <div className="surface-card divide-y divide-line-subtle px-4">
              <SettingsRow
                icon={Palette}
                label="外观与称呼"
                value={`${isPrts ? 'PRTS' : '极简暗夜'} · ${state.restTime}`}
                onClick={() => setActivePanel('appearance')}
              />
              <SettingsRow
                icon={UserRound}
                label="播报语言风格"
                value={activePersona.shortName || activePersona.name}
                valueClass="text-accent"
                onClick={() => setActivePanel('personas')}
              />
              <SettingsRow
                icon={Quote}
                label="每日一言"
                value={QUOTE_MODE_LABELS[state.quoteConfig?.mode || 'auto']}
                onClick={() => setActivePanel('quote')}
              />
            </div>
          </section>

          {/* Group 3: Device & Schedule */}
          <section className="space-y-1.5">
            <div className="px-1 text-[0.6875rem] text-ink-muted">感知与日程</div>
            <div className="surface-card divide-y divide-line-subtle px-4">
              <SettingsRow
                icon={Smartphone}
                label="手机数据与充电提醒"
                value={deviceSummary}
                onClick={() => setActivePanel('device')}
              />
              <SettingsRow
                icon={CalendarHeart}
                label="自定义纪念日"
                value={`${(state.anniversaries || []).length} 个`}
                onClick={onOpenAnniversaries}
              />
            </div>
          </section>
        </div>

        <div className="space-y-4">
          {/* Group 2: AI, Voice & Weather */}
          <section className="space-y-1.5">
            <div className="px-1 text-[0.6875rem] text-ink-muted">模型与服务</div>
            <div className="surface-card divide-y divide-line-subtle px-4">
              <SettingsRow
                icon={KeyRound}
                label="大模型 API"
                value={hasApiKey ? '已配置' : '未配置'}
                valueClass={hasApiKey ? 'text-ok' : 'text-ink-muted'}
                onClick={() => setActivePanel('api')}
              />
              <SettingsRow
                icon={Volume2}
                label="语音引擎与静音"
                value={voiceSummary}
                onClick={() => setActivePanel('voice')}
              />
              <SettingsRow
                icon={CloudRain}
                label="天气与早安推送"
                value={weatherSummary}
                onClick={() => setActivePanel('weather')}
              />
            </div>
          </section>

          {/* Group 4: Data & About */}
          <section className="space-y-1.5">
            <div className="px-1 text-[0.6875rem] text-ink-muted">数据与支持</div>
            <div className="surface-card divide-y divide-line-subtle px-4">
              <SettingsRow
                icon={Database}
                label="数据备份与管理"
                value={`${entryCount} 篇日记`}
                onClick={() => setActivePanel('data')}
              />
              <SettingsRow
                icon={BookOpen}
                label="应用说明书"
                value="离线可阅"
                onClick={() => setManualOpen(true)}
              />
              <SettingsRow
                icon={Info}
                label="关于本软件"
                value={state.easterEggUnlocked ? 'v1.0 · ✨' : 'v1.0'}
                onClick={() => {
                  setUnlockToast(false);
                  setAboutOpen(true);
                }}
              />
            </div>
          </section>
        </div>
      </div>

      <p className="pb-2 text-center text-[0.6875rem] text-ink-muted">
        v1.0 · 本机存储（localStorage + IndexedDB）
      </p>

      {/* ==================== Sub-page SideDrawers ==================== */}

      {/* 1. Appearance & Identity */}
      <SideDrawer
        open={activePanel === 'appearance'}
        onClose={() => setActivePanel(null)}
        title="外观与称呼"
        subtitle={isPrts ? 'APPEARANCE' : undefined}
      >
        <div className="space-y-4 text-xs">
          <div className="space-y-2">
            <div className="text-[0.6875rem] text-ink-secondary">主题风格</div>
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
          </div>

          <div className="space-y-1.5">
            <label className="text-[0.6875rem] text-ink-secondary">称呼</label>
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
            <label className="text-[0.6875rem] text-ink-secondary">晚间休息时间</label>
            <div className="flex min-w-0">
              <input
                type="time"
                value={state.restTime}
                onChange={(e) => onChangeRestTime(e.target.value)}
                className="surface-control metric-num min-w-0 flex-1 px-3 py-2 text-sm"
              />
            </div>
          </div>
        </div>
      </SideDrawer>

      {/* 2. Voice Personas */}
      <SideDrawer
        open={activePanel === 'personas'}
        onClose={() => setActivePanel(null)}
        title="播报语言风格"
        subtitle={isPrts ? `PERSONAS · ${personas.length}` : `${personas.length} 套`}
      >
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
      </SideDrawer>

      {/* 3. Daily Quote & Custom Quotes */}
      <SideDrawer
        open={activePanel === 'quote'}
        onClose={() => setActivePanel(null)}
        title="每日一言"
        subtitle={isPrts ? 'QUOTES' : undefined}
      >
        <div className="space-y-4 text-xs">
          <div className="space-y-2">
            <div className="text-[0.6875rem] text-ink-secondary">语录来源</div>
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
                  className={`rounded-xl py-2 text-[0.6875rem] transition-colors ${
                    (state.quoteConfig?.mode || 'auto') === opt.id
                      ? 'bg-accent font-medium text-accent-ink'
                      : 'bg-card-elevated text-ink-secondary hover:text-ink'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <form
            onSubmit={handleAddCustomQuote}
            className="space-y-2.5 rounded-2xl bg-card-elevated/60 p-3.5"
          >
            <textarea
              rows={3}
              maxLength={140}
              value={newQuoteText}
              onChange={(e) => setNewQuoteText(e.target.value)}
              placeholder="添加一句自定义语录…"
              className="surface-control w-full resize-none px-3 py-2 text-xs leading-relaxed placeholder:text-ink-muted"
            />
            <input
              type="text"
              maxLength={24}
              value={newQuoteFrom}
              onChange={(e) => setNewQuoteFrom(e.target.value)}
              placeholder="出处（选填）"
              className="surface-control w-full px-3 py-2 text-xs placeholder:text-ink-muted"
            />
            <button
              type="submit"
              disabled={!newQuoteText.trim()}
              className="theme-btn-primary w-full py-2 text-xs"
            >
              添加到本地语录库
            </button>
          </form>

          <div className="space-y-2">
            <div className="text-[0.6875rem] text-ink-muted">
              已添加（{(state.quoteConfig?.customQuotes || []).length}）
            </div>
            {(state.quoteConfig?.customQuotes || []).length === 0 ? (
              <p className="py-3 text-center text-ink-muted">暂无自定义语录</p>
            ) : (
              (state.quoteConfig?.customQuotes || []).map((q) => (
                <div
                  key={q.id}
                  className="flex items-start justify-between gap-2 rounded-xl bg-card-elevated p-3"
                >
                  <div className="min-w-0 flex-1 space-y-1">
                    <p className="leading-relaxed text-ink">{q.text}</p>
                    {q.from && <div className="text-[0.625rem] text-ink-muted">· {q.from}</div>}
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

      {/* 4. LLM API */}
      <SideDrawer
        open={activePanel === 'api'}
        onClose={() => setActivePanel(null)}
        title="大模型 API"
        subtitle={isPrts ? 'LLM ENDPOINT' : undefined}
      >
        <div className="space-y-3.5 text-xs">
          <div className="space-y-1">
            <label className="text-[0.6875rem] text-ink-secondary">Base URL</label>
            <input
              type="url"
              value={state.apiConfig.baseUrl}
              onChange={(e) => onChangeApiConfig({ baseUrl: e.target.value })}
              placeholder="https://api.deepseek.com"
              className="surface-control metric-num w-full px-3 py-2 text-xs placeholder:text-ink-muted"
            />
          </div>

          <div className="space-y-1">
            <label className="text-[0.6875rem] text-ink-secondary">Model</label>
            <input
              type="text"
              value={state.apiConfig.model}
              onChange={(e) => onChangeApiConfig({ model: e.target.value })}
              placeholder="deepseek-flash"
              className="surface-control metric-num w-full px-3 py-2 text-xs placeholder:text-ink-muted"
            />
          </div>

          <div className="space-y-1">
            <label className="text-[0.6875rem] text-ink-secondary">API Key（仅存本机）</label>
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

          <div className="flex gap-2 pt-1">
            <button
              type="button"
              onClick={handleTest}
              disabled={testing || !state.apiConfig.apiKey?.trim()}
              className="theme-btn-primary flex flex-1 items-center justify-center gap-1.5 py-2.5 text-xs disabled:opacity-45"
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
            {hasApiKey && (
              <button
                type="button"
                onClick={() => {
                  setTestResult(null);
                  onChangeApiConfig({ apiKey: '' });
                }}
                className="theme-btn-ghost px-3 py-2.5 text-xs text-ink-muted hover:text-danger"
              >
                清除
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
                  ? `连接正常（${testResult.latencyMs}ms）`
                  : testResult.error}
              </span>
            </div>
          )}
        </div>
      </SideDrawer>

      {/* 5. Voice Engine, Cache & Flip-to-Mute */}
      <SideDrawer
        open={activePanel === 'voice'}
        onClose={() => setActivePanel(null)}
        title="语音引擎与静音"
        subtitle={isPrts ? 'VOICE ENGINE' : undefined}
      >
        <div className="space-y-4 text-xs">
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => onChangeTtsConfig({ engine: 'browser' })}
              className={`rounded-xl py-2 text-[0.6875rem] transition-colors ${
                state.ttsConfig?.engine !== 'cloud'
                  ? 'bg-accent font-medium text-accent-ink'
                  : 'bg-card-elevated text-ink-secondary hover:text-ink'
              }`}
            >
              浏览器语音
            </button>
            <button
              type="button"
              onClick={() => onChangeTtsConfig({ engine: 'cloud' })}
              className={`rounded-xl py-2 text-[0.6875rem] transition-colors ${
                state.ttsConfig?.engine === 'cloud'
                  ? 'bg-accent font-medium text-accent-ink'
                  : 'bg-card-elevated text-ink-secondary hover:text-ink'
              }`}
            >
              云端 TTS
            </button>
          </div>

          <div className="flex items-center gap-3">
            <span className="text-[0.6875rem] text-ink-secondary">语速</span>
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
            <span className="metric-num w-10 text-right text-[0.6875rem] text-ink-secondary">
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
                    className={`rounded-lg px-2 py-1.5 text-[0.625rem] transition-colors ${
                      (state.ttsConfig?.provider || 'openai-compat') === id
                        ? 'bg-accent-soft font-medium text-accent ring-1 ring-accent/40'
                        : 'bg-card-elevated text-ink-muted hover:text-ink'
                    }`}
                  >
                    {preset.label.split(' ')[0]}
                  </button>
                ))}
              </div>

              <p className="text-[0.6875rem] text-ink-muted">{activeTtsPreset?.hint}</p>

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
                  placeholder="API Key / Token"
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
                {ttsTesting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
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

          {/* Audio cache */}
          <div className="flex items-center justify-between border-t border-line-subtle pt-3">
            <span className="inline-flex items-center gap-1.5 text-ink-secondary">
              <Database className="h-3.5 w-3.5 text-accent" />
              缓存：{cacheStats.count} 条（{formatBytes(cacheStats.totalBytes)}）
            </span>
            {cacheStats.count > 0 && (
              <button
                type="button"
                onClick={handleClearAudioCache}
                className="text-[0.6875rem] text-ink-muted hover:text-danger"
              >
                清理
              </button>
            )}
          </div>

          {/* Flip-to-mute */}
          <div className="space-y-2 border-t border-line-subtle pt-3">
            <div className="flex items-center justify-between gap-3">
              <div>
                <div className="font-medium text-ink">翻转静音</div>
                <div className="text-[0.6875rem] text-ink-muted">
                  {orientationSupported ? '屏幕朝下扣放 1 秒自动暂停' : '当前设备不支持'}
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
                aria-label="翻转静音"
              >
                <span
                  className={`pointer-events-none block h-4 w-4 rounded-full shadow-sm transition-transform duration-200 ${
                    state.flipToMuteEnabled !== false
                      ? 'translate-x-[1.4375rem] bg-accent-ink'
                      : 'translate-x-[0.1875rem] bg-ink-secondary'
                  }`}
                />
              </button>
            </div>
            {iosNeedsPerm && (
              <p className="text-[0.625rem] text-ink-muted">
                iPhone 需点击开关授权「动作与方向」。
              </p>
            )}
            {orientationMsg && (
              <div className="rounded-lg bg-card-elevated px-2.5 py-1.5 text-[0.6875rem] text-ink-secondary">
                {orientationMsg}
              </div>
            )}
          </div>
        </div>
      </SideDrawer>

      {/* 6. Weather & Morning Push */}
      <SideDrawer
        open={activePanel === 'weather'}
        onClose={() => setActivePanel(null)}
        title="天气与早安推送"
        subtitle={isPrts ? 'METEO & BRIEFING' : undefined}
      >
        <div className="space-y-4 text-xs">
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => onChangeWeatherConfig({ provider: 'open-meteo', cached: null })}
              className={`rounded-xl py-2 text-[0.6875rem] transition-colors ${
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
              className={`rounded-xl py-2 text-[0.6875rem] transition-colors ${
                state.weatherConfig?.provider === 'qweather'
                  ? 'bg-accent font-medium text-accent-ink'
                  : 'bg-card-elevated text-ink-secondary hover:text-ink'
              }`}
            >
              和风天气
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
              placeholder="城市名（如 上海 / 北京）"
              className="surface-control min-w-0 flex-1 px-3 py-2 text-xs placeholder:text-ink-muted"
            />
            <button
              type="button"
              onClick={handleTestWeather}
              disabled={weatherTesting || !state.weatherConfig?.city?.trim()}
              className="theme-btn-primary inline-flex shrink-0 items-center gap-1.5 px-3.5 py-2 text-xs disabled:opacity-45"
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
            <div className="space-y-2">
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
            <div className="rounded-xl bg-card-elevated px-3 py-2.5 text-xs">
              <div className="flex items-center justify-between text-ink">
                <span className="font-medium">
                  {state.weatherConfig.cached.cityName} · {state.weatherConfig.cached.weatherText}
                </span>
                <span className="metric-num font-semibold text-accent">
                  {state.weatherConfig.cached.currentTemp}℃
                </span>
              </div>
              <div className="metric-num mt-1 text-[0.6875rem] text-ink-muted">
                明日 {state.weatherConfig.cached.tomorrowMin}~{state.weatherConfig.cached.tomorrowMax}℃ ·
                降水 {state.weatherConfig.cached.tomorrowPrecipProb}%
              </div>
            </div>
          )}

          {/* Morning Push */}
          <div className="space-y-3 border-t border-line-subtle pt-4">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Bell className="h-4 w-4 text-accent" />
                <div>
                  <div className="font-medium text-ink">次日早安推送</div>
                  <div className="text-[0.6875rem] text-ink-muted">结合天气与早间日程</div>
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
                aria-label="次日早安推送"
              >
                <span
                  className={`pointer-events-none block h-4 w-4 rounded-full shadow-sm transition-transform duration-200 ${
                    state.morningPushConfig?.enabled
                      ? 'translate-x-[1.4375rem] bg-accent-ink'
                      : 'translate-x-[0.1875rem] bg-ink-secondary'
                  }`}
                />
              </button>
            </div>

            <div className="flex items-center gap-2">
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
                className="theme-btn-ghost flex flex-1 items-center justify-center gap-1.5 py-1.5 text-[0.6875rem] disabled:opacity-45"
              >
                {pushTesting ? (
                  <Loader2 className="h-3 w-3 animate-spin" />
                ) : (
                  <Send className="h-3 w-3 text-accent" />
                )}
                <span>测试通知（5秒）</span>
              </button>
            </div>

            <div className="rounded-xl bg-bg/50 px-3 py-2 text-[0.6875rem] leading-relaxed text-ink-secondary">
              <div className="meta-label mb-0.5 text-[0.5625rem] text-accent">
                {morningPreview.title}
              </div>
              <div>{morningPreview.body}</div>
            </div>

            {pushFeedback && (
              <div
                className={`rounded-lg px-2.5 py-1.5 text-[0.6875rem] ${
                  pushFeedback.type === 'ok'
                    ? 'bg-ok/10 text-ok'
                    : 'bg-danger/10 text-danger'
                }`}
              >
                {pushFeedback.msg}
              </div>
            )}
          </div>
        </div>
      </SideDrawer>

      {/* 7. Device Insights & Charge Trigger */}
      <SideDrawer
        open={activePanel === 'device'}
        onClose={() => setActivePanel(null)}
        title="手机数据与充电提醒"
        subtitle={isPrts ? 'ANDROID SENSORS' : 'Android 原生能力'}
      >
        <div className="space-y-4 text-xs">
          <DeviceInsightsPanel
            theme={state.theme}
            usageStats={state.deviceInsights?.usageStats}
            songsData={state.deviceInsights?.songsData}
            onSyncInsights={onSyncInsights}
          />

          <div className="space-y-3 border-t border-line-subtle pt-4">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <BatteryCharging className="h-4 w-4 text-accent" />
                <div>
                  <div className="font-medium text-ink">晚间充电触发提醒</div>
                  <div className="text-[0.6875rem] text-ink-muted">睡前插电且未播报时弹出邀请</div>
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={chargeEnabled}
                onClick={handleToggleChargeInvite}
                className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border transition-colors ${
                  chargeEnabled
                    ? 'border-accent bg-accent'
                    : 'border-line-strong bg-card-elevated'
                }`}
                aria-label="晚间充电触发提醒"
              >
                <span
                  className={`pointer-events-none block h-4 w-4 rounded-full shadow-sm transition-transform duration-200 ${
                    chargeEnabled
                      ? 'translate-x-[1.4375rem] bg-accent-ink'
                      : 'translate-x-[0.1875rem] bg-ink-secondary'
                  }`}
                />
              </button>
            </div>

            {nativeAvailable && chargeEnabled && chargeMediaGranted === false && (
              <div className="flex items-center justify-between gap-2 rounded-xl bg-card-elevated/60 px-3 py-2 text-[0.6875rem] text-ink-secondary">
                <span>需先开启「通知使用权」</span>
                <button
                  type="button"
                  onClick={() => openMediaSettings()}
                  className="theme-btn-primary shrink-0 px-2.5 py-1 text-[0.6875rem]"
                >
                  去开启
                </button>
              </div>
            )}

            <div className="rounded-xl bg-bg/50 px-3 py-2 text-[0.6875rem] text-ink-secondary">
              <div className="meta-label mb-0.5 text-[0.5625rem] text-accent">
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
                className={`rounded-lg px-2.5 py-1.5 text-[0.6875rem] ${
                  chargeMsg.type === 'err'
                    ? 'bg-danger/10 text-danger'
                    : 'bg-card-elevated text-ink-secondary'
                }`}
              >
                {chargeMsg.msg}
              </div>
            )}
          </div>
        </div>
      </SideDrawer>

      {/* 8. Data Management */}
      <SideDrawer
        open={activePanel === 'data'}
        onClose={() => setActivePanel(null)}
        title="数据备份与管理"
        subtitle={isPrts ? 'DATA' : undefined}
      >
        <div className="space-y-3 text-xs">
          <button
            type="button"
            onClick={handleExportMarkdown}
            className="theme-btn-ghost flex w-full items-center justify-between px-3.5 py-2.5 text-xs"
          >
            <span className="inline-flex items-center gap-2">
              <FileText className="h-3.5 w-3.5 text-accent" />
              导出日记（Markdown）
            </span>
            <Download className="h-3.5 w-3.5 text-ink-muted" />
          </button>

          <div className="space-y-2.5 rounded-xl bg-card-elevated/45 p-3">
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={handleExportJsonBackup}
                className="theme-btn-ghost flex items-center justify-center gap-1.5 bg-card py-2 text-xs"
              >
                <Download className="h-3.5 w-3.5 text-accent" />
                导出备份
              </button>
              <button
                type="button"
                onClick={() => backupFileInputRef.current?.click()}
                className="theme-btn-ghost flex items-center justify-center gap-1.5 bg-card py-2 text-xs"
              >
                <Upload className="h-3.5 w-3.5 text-accent" />
                导入恢复
              </button>
            </div>
            <input
              ref={backupFileInputRef}
              type="file"
              accept=".json,application/json"
              onChange={handlePickBackupFile}
              className="hidden"
            />
            <label className="flex cursor-pointer items-center gap-2 px-1 text-[0.6875rem] text-ink-secondary">
              <input
                type="checkbox"
                checked={includeKeysInBackup}
                onChange={(e) => setIncludeKeysInBackup(e.target.checked)}
                className="h-3.5 w-3.5 accent-[#22BBFF]"
              />
              <span>备份包含 API Key（默认脱敏）</span>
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

          <div className="space-y-2 border-t border-line-subtle pt-3">
            <button
              type="button"
              onClick={() => {
                setActivePanel(null);
                onRestartOnboarding();
              }}
              className="theme-btn-ghost flex w-full items-center justify-between px-3.5 py-2.5 text-xs"
            >
              <span>重新打开首次引导</span>
              <RotateCcw className="h-3.5 w-3.5 text-ink-muted" />
            </button>

            <button
              type="button"
              onClick={() => setConfirmClear(true)}
              className="flex w-full items-center justify-between px-3.5 py-2.5 text-xs text-danger/85 hover:text-danger"
            >
              <span>清空所有本地数据</span>
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </SideDrawer>

      {/* Restore Backup Preview SideDrawer */}
      <SideDrawer
        open={Boolean(restorePreview)}
        onClose={() => setRestorePreview(null)}
        title="确认恢复备份"
        subtitle={isPrts ? 'RESTORE' : undefined}
      >
        {restorePreview && (
          <div className="space-y-4 text-xs">
            <p className="leading-relaxed text-ink-secondary">
              导入后将覆盖当前本地数据，建议先导出一份当前备份。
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
                <span className="text-ink-muted">纪念日</span>
                <span className="metric-num text-ink">{restorePreview.stats.anniversaries} 个</span>
              </div>
              <div className="flex justify-between">
                <span className="text-ink-muted">自定义风格</span>
                <span className="metric-num text-ink">{restorePreview.stats.customPersonas} 套</span>
              </div>
              <div className="flex justify-between">
                <span className="text-ink-muted">播报记录</span>
                <span className="metric-num text-ink">{restorePreview.stats.broadcasts} 条</span>
              </div>
              {restorePreview.stats.capsules > 0 && (
                <div className="flex justify-between">
                  <span className="text-ink-muted">时光胶囊</span>
                  <span className="metric-num text-ink">{restorePreview.stats.capsules} 个</span>
                </div>
              )}
              <div className="flex justify-between border-t border-line-subtle pt-2">
                <span className="text-ink-muted">包含 API Key</span>
                <span className={restorePreview.stats.hasApiKeys ? 'text-accent' : 'text-ink-secondary'}>
                  {restorePreview.stats.hasApiKeys ? '是' : '否'}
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

      {/* Manual Drawer */}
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
        subtitle={isPrts ? 'ABOUT' : undefined}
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
            <div className="text-sm font-semibold text-ink">晚间简报 · Evening Log</div>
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
                  <div className="font-medium">解锁了新的音乐：罗德岛伴你前行</div>
                  <div className="mt-0.5 text-[0.6875rem] text-ink-secondary">
                    已收录至播报页助眠环境音。
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </SideDrawer>

      {/* Confirm Clear All Data SideDrawer */}
      <SideDrawer
        open={confirmClear}
        onClose={() => setConfirmClear(false)}
        title="清空所有本地数据"
        subtitle={isPrts ? 'WARNING' : undefined}
      >
        <div className="space-y-4 text-xs">
          <p className="leading-relaxed text-ink-secondary">
            将删除全部日记、播报记录、音频缓存、自定义风格、头像与设置，此操作无法撤销。
          </p>
          <button
            type="button"
            onClick={() => {
              setConfirmClear(false);
              setActivePanel(null);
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
    </div>
  );
}
