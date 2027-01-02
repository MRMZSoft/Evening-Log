import { useEffect, useMemo, useRef, useState } from 'react';
import { getTodayKey } from '@/utils/date';
import { createEmptyEntry, scaleStatusValue } from '@/utils/storage';
import { evaluateAchievements, normalizeAchievements } from '@/utils/achievementEngine';
import {
  onMorningNotificationTriggered,
  shouldRenewMorningNotification,
} from '@/services/morningNotification';
import { fetchWeather, isWeatherCacheFresh } from '@/services/weatherApi';
import {
  checkMediaPermission,
  checkUsagePermission,
  exitNativeApp,
  getNativeWindowInsets,
  getTodaySongs,
  getTodayUsageStats,
  isDeviceInsightsAvailable,
  markBroadcastGenerated,
  onNativeBackButton,
  onOpenTabRequest,
  onWidgetAction,
  syncChargeInviteConfig,
  updateWidgetData,
} from '@/services/deviceInsights';
import { attachWebBackBridge, dispatchBackNavigation } from '@/utils/backNavigation';
import { buildInitialDraft } from '@/utils/appStateHelpers';

/**
 * 集中承载 Android 原生桥接、桌面小组件同步、系统返回手势、安全区拉取与早安通知续约副作用。
 */
export function useNativeBridgeSync({
  state,
  stateRef,
  corruptedActive,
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
}) {
  const lastBackAtRef = useRef(0);
  const exitToastTimerRef = useRef(null);
  const morningRenewingRef = useRef(false);
  const [exitToastVisible, setExitToastVisible] = useState(false);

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

  // 点击原生充电邀请通知后直接打开播报页，并累计充电触发次数（NO.06 蚀刻章）
  useEffect(() => {
    return onOpenTabRequest((tab) => {
      if (tab === 'broadcast') {
        navigateTab('broadcast');
        setState((prev) => {
          const prevAch = normalizeAchievements(prev.achievements);
          const nextState = {
            ...prev,
            achievements: {
              ...prevAch,
              stats: {
                ...prevAch.stats,
                chargeTriggerCount: (prevAch.stats.chargeTriggerCount || 0) + 1,
              },
            },
          };
          const { achievements, events } = evaluateAchievements(nextState);
          enqueueAchievementToasts(events);
          return { ...nextState, achievements };
        });
      }
    });
  }, [navigateTab, setState, enqueueAchievementToasts]);

  // 监听 Android 桌面小组件点击直达动作（quick_note -> 碎片速记聚焦 / broadcast -> 通讯广播页）
  useEffect(() => {
    return onWidgetAction((action) => {
      if (action === 'quick_note') {
        const today = getTodayKey();
        if (editingDateRef.current !== today) {
          draftDirtyRef.current = false;
          setCameFromHistory(false);
          const draftInit = buildInitialDraft(stateRef.current, today);
          setEditingDate(today);
          setDraftEntry(draftInit.entry);
          setDraftRestored(draftInit.restored);
        }
        navigateTab('record');
        setQuickNoteFocusSignal((n) => n + 1);
      } else if (action === 'broadcast' || action === 'charge_broadcast') {
        navigateTab('broadcast');
        if (action === 'charge_broadcast') {
          setState((prev) => {
            const prevAch = normalizeAchievements(prev.achievements);
            const nextState = {
              ...prev,
              achievements: {
                ...prevAch,
                stats: {
                  ...prevAch.stats,
                  chargeTriggerCount: (prevAch.stats.chargeTriggerCount || 0) + 1,
                },
              },
            };
            const { achievements, events } = evaluateAchievements(nextState);
            enqueueAchievementToasts(events);
            return { ...nextState, achievements };
          });
        }
      }
    });
  }, [
    editingDateRef,
    draftDirtyRef,
    stateRef,
    setCameFromHistory,
    setEditingDate,
    setDraftEntry,
    setDraftRestored,
    setQuickNoteFocusSignal,
    navigateTab,
    setState,
    enqueueAchievementToasts,
  ]);

  // 静默同步 2×2 / 4×2 Android 原生桌面小组件数据
  const widgetSourceEntry = useMemo(() => {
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

  const checkedInTodayForWidget = Boolean(
    state.achievements?.checkIns?.dates?.includes(todayKey)
  );

  useEffect(() => {
    if (!isDeviceInsightsAvailable() || corruptedActive) return undefined;
    const maxSanity = widgetSourceEntry.statusMax || (state.theme === 'prts' ? 135 : 100);
    const sanity = Math.min(maxSanity, Math.max(0, Number(widgetSourceEntry.statusValue) || 0));
    const parsedUpdatedAt = widgetSourceEntry.sanityUpdatedAt
      ? Number(widgetSourceEntry.sanityUpdatedAt)
      : widgetSourceEntry.updatedAt
        ? Date.parse(widgetSourceEntry.updatedAt)
        : 0;
    const sanityUpdatedAt =
      Number.isFinite(parsedUpdatedAt) && parsedUpdatedAt > 0 ? parsedUpdatedAt : Date.now();

    const timer = setTimeout(() => {
      updateWidgetData({
        sanity,
        maxSanity,
        sanityUpdatedAt,
        recoverMinutesPerPoint: 6,
        checkedInToday: checkedInTodayForWidget,
        quote: widgetQuote,
        theme: state.theme,
      });
    }, 180);
    return () => clearTimeout(timer);
  }, [
    corruptedActive,
    widgetSourceEntry.statusValue,
    widgetSourceEntry.statusMax,
    widgetSourceEntry.sanityUpdatedAt,
    widgetSourceEntry.updatedAt,
    checkedInTodayForWidget,
    widgetQuote,
    state.theme,
  ]);

  // 监听 Android 早安本地推送送达/点击，累计早安触发次数（NO.06 蚀刻章）
  useEffect(() => {
    return onMorningNotificationTriggered(() => {
      setState((prev) => {
        const prevAch = normalizeAchievements(prev.achievements);
        const nextState = {
          ...prev,
          achievements: {
            ...prevAch,
            stats: {
              ...prevAch.stats,
              morningTriggerCount: (prevAch.stats.morningTriggerCount || 0) + 1,
            },
          },
        };
        const { achievements, events } = evaluateAchievements(nextState);
        enqueueAchievementToasts(events);
        return { ...nextState, achievements };
      });
    });
  }, [setState, enqueueAchievementToasts]);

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

  // 早安推送持续续约：应用启动及回到前台时，若上次预约时刻已过，自动静默重排次日早安提醒
  useEffect(() => {
    if (corruptedActive || !state.morningPushConfig?.enabled) return undefined;

    const tryRenew = async () => {
      if (morningRenewingRef.current) return;
      if (!shouldRenewMorningNotification(state.morningPushConfig?.lastScheduledAt)) return;
      morningRenewingRef.current = true;
      try {
        let latestWeather = state.weatherConfig?.cached || null;
        const wc = state.weatherConfig;
        if (wc?.city?.trim() && !isWeatherCacheFresh(wc.cached, wc.city, wc.provider)) {
          try {
            latestWeather = await fetchWeather(wc, { timeoutMs: 4000 });
            const fresh = latestWeather;
            setState((prev) => ({
              ...prev,
              weatherConfig: { ...prev.weatherConfig, cached: fresh },
            }));
          } catch {
            // 离线或天气超时时沿用旧缓存续约
          }
        }
        await handleScheduleMorningPush({ enabled: true, weather: latestWeather });
      } finally {
        morningRenewingRef.current = false;
      }
    };

    tryRenew();
    const onVisible = () => {
      if (document.visibilityState === 'visible') tryRenew();
    };
    window.addEventListener('focus', tryRenew);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.removeEventListener('focus', tryRenew);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [
    corruptedActive,
    state.morningPushConfig?.enabled,
    state.morningPushConfig?.lastScheduledAt,
    state.weatherConfig,
    setState,
    handleScheduleMorningPush,
  ]);

  // Android 真全面屏安全区与 IME 主动拉取同步，防止冷启动首帧早于原生 push
  useEffect(() => {
    if (!isDeviceInsightsAvailable() || typeof document === 'undefined') return undefined;
    let cancelled = false;
    const syncNativeInsets = async () => {
      const insets = await getNativeWindowInsets();
      if (cancelled || !insets) return;
      const root = document.documentElement;
      if (!root) return;
      root.style.setProperty('--native-safe-top', `${insets.top}px`);
      root.style.setProperty('--native-safe-right', `${insets.right}px`);
      root.style.setProperty('--native-safe-bottom', `${insets.bottom}px`);
      root.style.setProperty('--native-safe-left', `${insets.left}px`);
      root.dataset.nativeIme = insets.imeVisible ? '1' : '0';
      window.dispatchEvent(
        new CustomEvent('native-ime-change', {
          detail: { open: insets.imeVisible },
        })
      );
    };
    syncNativeInsets();
    const onVis = () => {
      if (document.visibilityState === 'visible') syncNativeInsets();
    };
    document.addEventListener('visibilitychange', onVis);
    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', onVis);
    };
  }, []);

  return { exitToastVisible };
}
