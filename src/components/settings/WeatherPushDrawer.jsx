import React, { useEffect, useMemo, useState } from 'react';
import { Bell, Loader2, RefreshCw, Send } from 'lucide-react';
import { SideDrawer } from '@/components/ui/SideDrawer';
import { fetchWeather } from '@/services/weatherApi';
import { checkExactAlarmPermission, openExactAlarmSettings } from '@/services/deviceInsights';
import {
  buildMorningNotificationContent,
  cancelMorningNotification,
  isNativeNotificationSupported,
  requestMorningNotificationPermission,
  sendTestMorningNotification,
} from '@/services/morningNotification';

export function WeatherPushDrawer({
  open,
  onClose,
  theme,
  weatherConfig,
  morningPushConfig,
  schedules,
  anniversaries,
  activePersona,
  userName,
  nativeAvailable,
  onChangeWeatherConfig,
  onChangeMorningPushConfig,
  onScheduleMorningPush,
}) {
  const isPrts = theme === 'prts';
  const isNativeApp = isNativeNotificationSupported();

  const [weatherTesting, setWeatherTesting] = useState(false);
  const [weatherResult, setWeatherResult] = useState(null);
  const [pushFeedback, setPushFeedback] = useState(null);
  const [pushTesting, setPushTesting] = useState(false);
  const [exactAlarmState, setExactAlarmState] = useState({ granted: true, required: false });

  useEffect(() => {
    if (!nativeAvailable || !open) return undefined;
    const refreshExact = () => {
      checkExactAlarmPermission().then(setExactAlarmState).catch(() => {});
    };
    const onVisible = () => {
      if (document.visibilityState === 'visible') refreshExact();
    };
    refreshExact();
    window.addEventListener('focus', refreshExact);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.removeEventListener('focus', refreshExact);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [nativeAvailable, open, morningPushConfig?.enabled]);

  const morningPreview = useMemo(
    () =>
      buildMorningNotificationContent({
        weather: weatherConfig?.cached || null,
        schedules: schedules || [],
        anniversaries: anniversaries || [],
        theme,
        persona: activePersona,
        userName,
      }),
    [weatherConfig?.cached, schedules, anniversaries, theme, activePersona, userName]
  );

  const handleTestWeather = async () => {
    setWeatherTesting(true);
    setWeatherResult(null);
    try {
      const data = await fetchWeather(weatherConfig);
      onChangeWeatherConfig({ enabled: true, cached: data });
      onScheduleMorningPush?.({ weather: data });
      setWeatherResult({ ok: true, data });
    } catch (err) {
      setWeatherResult({ ok: false, error: err?.message || '天气获取失败' });
    } finally {
      setWeatherTesting(false);
    }
  };

  const handleToggleMorningPush = async () => {
    const nextEnabled = !morningPushConfig?.enabled;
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
          ? `已预约明日 ${morningPushConfig?.time || '07:30'} 提醒`
          : `已开启（安装 APK 后将于 ${morningPushConfig?.time || '07:30'} 推送）`,
      });
    } else if (res?.error) {
      setPushFeedback({ type: 'err', msg: res.error });
    }
  };

  const handleChangeMorningTime = async (time) => {
    onChangeMorningPushConfig?.({ time });
    if (morningPushConfig?.enabled) {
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
      weather: weatherConfig?.cached || null,
      schedules: schedules || [],
      anniversaries: anniversaries || [],
      theme,
      persona: activePersona,
      userName,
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

  return (
    <SideDrawer
      open={open}
      onClose={onClose}
      title="天气与早安推送"
      subtitle={isPrts ? 'METEO & BRIEFING' : undefined}
    >
      <div className="space-y-4 text-xs">
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => onChangeWeatherConfig({ provider: 'open-meteo', cached: null })}
            className={`rounded-xl py-2 text-[0.6875rem] transition-colors ${
              weatherConfig?.provider !== 'qweather'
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
              weatherConfig?.provider === 'qweather'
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
            value={weatherConfig?.city || ''}
            onChange={(e) => {
              const nextCity = e.target.value;
              const keepCache =
                weatherConfig?.cached?.queryCity &&
                weatherConfig.cached.queryCity.trim() === nextCity.trim();
              onChangeWeatherConfig({
                city: nextCity,
                cached: keepCache ? weatherConfig.cached : null,
              });
            }}
            placeholder="城市名（如 上海 / 北京）"
            className="surface-control min-w-0 flex-1 px-3 py-2 text-xs placeholder:text-ink-muted"
          />
          <button
            type="button"
            onClick={handleTestWeather}
            disabled={weatherTesting || !weatherConfig?.city?.trim()}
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

        {weatherConfig?.provider === 'qweather' && (
          <div className="space-y-2">
            <input
              type="password"
              value={weatherConfig?.qweatherApiKey || ''}
              onChange={(e) => onChangeWeatherConfig({ qweatherApiKey: e.target.value })}
              placeholder="和风天气 API Key"
              className="surface-control metric-num w-full px-3 py-2 text-xs placeholder:text-ink-muted"
            />
            <input
              type="url"
              value={weatherConfig?.qweatherHost || ''}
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

        {weatherConfig?.cached && (
          <div className="rounded-xl bg-card-elevated px-3 py-2.5 text-xs">
            <div className="flex items-center justify-between text-ink">
              <span className="font-medium">
                {weatherConfig.cached.cityName} · {weatherConfig.cached.weatherText}
              </span>
              <span className="metric-num font-semibold text-accent">
                {weatherConfig.cached.currentTemp}℃
              </span>
            </div>
            <div className="metric-num mt-1 text-[0.6875rem] text-ink-muted">
              明日 {weatherConfig.cached.tomorrowMin}~{weatherConfig.cached.tomorrowMax}℃ · 降水{' '}
              {weatherConfig.cached.tomorrowPrecipProb}%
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
              aria-checked={Boolean(morningPushConfig?.enabled)}
              onClick={handleToggleMorningPush}
              className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border transition-colors ${
                morningPushConfig?.enabled
                  ? 'border-accent bg-accent'
                  : 'border-line-strong bg-card-elevated'
              }`}
              aria-label="次日早安推送"
            >
              <span
                className={`pointer-events-none block h-4 w-4 rounded-full shadow-sm transition-transform duration-200 ${
                  morningPushConfig?.enabled
                    ? 'translate-x-[1.4375rem] bg-accent-ink'
                    : 'translate-x-[0.1875rem] bg-ink-secondary'
                }`}
              />
            </button>
          </div>

          <div className="flex items-center gap-2">
            <input
              type="time"
              value={morningPushConfig?.time || '07:30'}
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

          {nativeAvailable &&
            morningPushConfig?.enabled &&
            exactAlarmState.required &&
            (exactAlarmState.granted ? (
              <div className="rounded-lg bg-ok/10 px-2.5 py-1.5 text-[0.6875rem] text-ok">
                精确闹钟已授权 · 系统将在设定时间准点提醒，并在回到应用时自动续约次日推送
              </div>
            ) : (
              <div className="flex items-center justify-between gap-2 rounded-xl bg-card-elevated/60 px-3 py-2 text-[0.6875rem] text-ink-secondary">
                <span>未授予精确闹钟权限，系统休眠下可能延迟 3–15 分钟</span>
                <button
                  type="button"
                  onClick={() => openExactAlarmSettings()}
                  className="theme-btn-primary shrink-0 px-2.5 py-1 text-[0.6875rem]"
                >
                  去开启
                </button>
              </div>
            ))}

          {pushFeedback && (
            <div
              className={`rounded-lg px-2.5 py-1.5 text-[0.6875rem] ${
                pushFeedback.type === 'ok' ? 'bg-ok/10 text-ok' : 'bg-danger/10 text-danger'
              }`}
            >
              {pushFeedback.msg}
            </div>
          )}
        </div>
      </div>
    </SideDrawer>
  );
}
