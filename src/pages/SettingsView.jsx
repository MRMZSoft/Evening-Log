import React, { Suspense, lazy, useEffect, useState } from 'react';
import {
  BatteryCharging,
  BookOpen,
  CalendarHeart,
  ChevronRight,
  CloudRain,
  Database,
  Info,
  KeyRound,
  Moon,
  Palette,
  Quote,
  Smartphone,
  Terminal,
  UserRound,
  Volume2,
} from 'lucide-react';
import { SideDrawer } from '@/components/ui/SideDrawer';
import { APP_VERSION } from '@/data/presets';
import {
  checkMediaPermission,
  isDeviceInsightsAvailable,
  openMediaSettings,
} from '@/services/deviceInsights';
import { useAudioSession } from '@/contexts/AudioContext';
import { requestMorningNotificationPermission } from '@/services/morningNotification';

const PersonaManager = lazy(() =>
  import('@/components/features/PersonaManager').then((m) => ({ default: m.PersonaManager }))
);
const ManualDrawer = lazy(() =>
  import('@/components/features/ManualDrawer').then((m) => ({ default: m.ManualDrawer }))
);
const DeviceInsightsPanel = lazy(() =>
  import('@/components/features/DeviceInsightsPanel').then((m) => ({
    default: m.DeviceInsightsPanel,
  }))
);
const AboutDrawer = lazy(() =>
  import('@/components/settings/AboutDrawer').then((m) => ({ default: m.AboutDrawer }))
);
const ApiSettingsDrawer = lazy(() =>
  import('@/components/settings/ApiSettingsDrawer').then((m) => ({ default: m.ApiSettingsDrawer }))
);
const DataManageDrawer = lazy(() =>
  import('@/components/settings/DataManageDrawer').then((m) => ({ default: m.DataManageDrawer }))
);
const QuoteSettingsDrawer = lazy(() =>
  import('@/components/settings/QuoteSettingsDrawer').then((m) => ({
    default: m.QuoteSettingsDrawer,
  }))
);
const TtsSettingsDrawer = lazy(() =>
  import('@/components/settings/TtsSettingsDrawer').then((m) => ({ default: m.TtsSettingsDrawer }))
);
const WeatherPushDrawer = lazy(() =>
  import('@/components/settings/WeatherPushDrawer').then((m) => ({ default: m.WeatherPushDrawer }))
);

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
  onOpenMedalDevLab,
  onRestartOnboarding,
  onResetAll,
}) {
  const isPrts = state.theme === 'prts';

  // Active sub-page drawer: null | 'appearance' | 'personas' | 'quote' | 'api' | 'voice' | 'weather' | 'device' | 'data'
  const [activePanel, setActivePanel] = useState(null);
  const [manualOpen, setManualOpen] = useState(false);
  const [aboutOpen, setAboutOpen] = useState(false);
  // Defer fetching lazy drawer chunks until first open, while keeping mounted once opened for smooth close animation
  const [openedDrawers, setOpenedDrawers] = useState({});

  const markOpened = (key) =>
    setOpenedDrawers((prev) => (prev[key] ? prev : { ...prev, [key]: true }));

  const openPanel = (panel) => {
    markOpened(panel);
    setActivePanel(panel);
  };

  const openManual = () => {
    markOpened('manual');
    setManualOpen(true);
  };

  const openAbout = () => {
    markOpened('about');
    setAboutOpen(true);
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
          type: 'err',
          msg: '请先开启「通知使用权」再启用充电提醒，否则插电无法触发。',
        });
        return;
      }
    }
    onChangeChargeInviteConfig?.({ enabled: next });
  };

  const { speech } = useAudioSession();

  const entryCount = Object.keys(state.entries || {}).length;
  const hasApiKey = Boolean(state.apiConfig.apiKey?.trim());
  const weatherSummary = state.weatherConfig?.cached
    ? `${state.weatherConfig.cached.cityName} ${state.weatherConfig.cached.currentTemp}℃`
    : state.weatherConfig?.city?.trim() || '未配置';
  const voiceSummary =
    state.ttsConfig?.engine === 'cloud'
      ? '云端 TTS'
      : `${speech.engineInfo.primaryLabel} · ${state.ttsRate.toFixed(2)}x`;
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
                onClick={() => openPanel('appearance')}
              />
              <SettingsRow
                icon={UserRound}
                label="播报语言风格"
                value={activePersona.shortName || activePersona.name}
                valueClass="text-accent"
                onClick={() => openPanel('personas')}
              />
              <SettingsRow
                icon={Quote}
                label="每日一言"
                value={QUOTE_MODE_LABELS[state.quoteConfig?.mode || 'auto']}
                onClick={() => openPanel('quote')}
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
                onClick={() => openPanel('device')}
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
                onClick={() => openPanel('api')}
              />
              <SettingsRow
                icon={Volume2}
                label="语音引擎与静音"
                value={voiceSummary}
                onClick={() => openPanel('voice')}
              />
              <SettingsRow
                icon={CloudRain}
                label="天气与早安推送"
                value={weatherSummary}
                onClick={() => openPanel('weather')}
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
                onClick={() => openPanel('data')}
              />
              <SettingsRow
                icon={BookOpen}
                label="应用说明书"
                value="离线可阅"
                onClick={openManual}
              />
              <SettingsRow
                icon={Info}
                label="关于本软件"
                value={state.easterEggUnlocked ? `v${APP_VERSION} · ✨` : `v${APP_VERSION}`}
                onClick={openAbout}
              />
            </div>
          </section>
        </div>
      </div>

      <p className="pb-2 text-center text-[0.6875rem] text-ink-muted">
        v{APP_VERSION} · 本机存储（localStorage + IndexedDB）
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
        {openedDrawers.personas && (
          <Suspense fallback={null}>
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
          </Suspense>
        )}
      </SideDrawer>

      {/* 3. Daily Quote & Custom Quotes */}
      {openedDrawers.quote && (
        <Suspense fallback={null}>
          <QuoteSettingsDrawer
            open={activePanel === 'quote'}
            onClose={() => setActivePanel(null)}
            theme={state.theme}
            quoteConfig={state.quoteConfig}
            onChangeQuoteConfig={onChangeQuoteConfig}
          />
        </Suspense>
      )}

      {/* 4. LLM API */}
      {openedDrawers.api && (
        <Suspense fallback={null}>
          <ApiSettingsDrawer
            open={activePanel === 'api'}
            onClose={() => setActivePanel(null)}
            theme={state.theme}
            apiConfig={state.apiConfig}
            onChangeApiConfig={onChangeApiConfig}
          />
        </Suspense>
      )}

      {/* 5. Voice Engine, Cache & Flip-to-Mute */}
      {openedDrawers.voice && (
        <Suspense fallback={null}>
          <TtsSettingsDrawer
            open={activePanel === 'voice'}
            onClose={() => setActivePanel(null)}
            theme={state.theme}
            ttsConfig={state.ttsConfig}
            ttsRate={state.ttsRate}
            ttsVoiceURI={state.ttsVoiceURI}
            flipToMuteEnabled={state.flipToMuteEnabled}
            nativeAvailable={nativeAvailable}
            broadcastsCount={state.broadcasts.length}
            onChangeTtsConfig={onChangeTtsConfig}
            onChangeTtsRate={onChangeTtsRate}
            onChangeFlipToMute={onChangeFlipToMute}
          />
        </Suspense>
      )}

      {/* 6. Weather & Morning Push */}
      {openedDrawers.weather && (
        <Suspense fallback={null}>
          <WeatherPushDrawer
            open={activePanel === 'weather'}
            onClose={() => setActivePanel(null)}
            theme={state.theme}
            weatherConfig={state.weatherConfig}
            morningPushConfig={state.morningPushConfig}
            schedules={state.schedules}
            anniversaries={state.anniversaries}
            activePersona={activePersona}
            userName={state.userName}
            nativeAvailable={nativeAvailable}
            onChangeWeatherConfig={onChangeWeatherConfig}
            onChangeMorningPushConfig={onChangeMorningPushConfig}
            onScheduleMorningPush={onScheduleMorningPush}
          />
        </Suspense>
      )}

      {/* 7. Device Insights & Charge Trigger */}
      <SideDrawer
        open={activePanel === 'device'}
        onClose={() => setActivePanel(null)}
        title="手机数据与充电提醒"
        subtitle={isPrts ? 'ANDROID SENSORS' : 'Android 原生能力'}
      >
        <div className="space-y-4 text-xs">
          {openedDrawers.device && (
            <Suspense fallback={null}>
              <DeviceInsightsPanel
                theme={state.theme}
                usageStats={state.deviceInsights?.usageStats}
                songsData={state.deviceInsights?.songsData}
                onSyncInsights={onSyncInsights}
              />
            </Suspense>
          )}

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

            {nativeAvailable && chargeMediaGranted === false && (
              <div className="flex items-center justify-between gap-2 rounded-xl bg-card-elevated/60 px-3 py-2 text-[0.6875rem] text-ink-secondary">
                <span>开启充电提醒前需先授予「通知使用权」</span>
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

      {/* 8. Data Management & Confirmations */}
      {openedDrawers.data && (
        <Suspense fallback={null}>
          <DataManageDrawer
            open={activePanel === 'data'}
            onClose={() => setActivePanel(null)}
            theme={state.theme}
            state={state}
            onRestoreBackup={onRestoreBackup}
            onRestartOnboarding={onRestartOnboarding}
            onResetAll={onResetAll}
          />
        </Suspense>
      )}

      {/* Manual Drawer */}
      {openedDrawers.manual && (
        <Suspense fallback={null}>
          <ManualDrawer
            open={manualOpen}
            onClose={() => setManualOpen(false)}
            theme={state.theme}
          />
        </Suspense>
      )}

      {/* About SideDrawer with Easter Egg Music */}
      {openedDrawers.about && (
        <Suspense fallback={null}>
          <AboutDrawer
            open={aboutOpen}
            onClose={() => setAboutOpen(false)}
            theme={state.theme}
            easterEggUnlocked={state.easterEggUnlocked}
            onUnlockEasterEgg={onUnlockEasterEgg}
            onPauseAmbientForAbout={onPauseAmbientForAbout}
            onOpenMedalDevLab={() => {
              setAboutOpen(false);
              onOpenMedalDevLab?.();
            }}
          />
        </Suspense>
      )}
    </div>
  );
}
