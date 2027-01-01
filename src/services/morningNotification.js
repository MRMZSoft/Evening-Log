import { Capacitor } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';
import { addDaysToDate, formatDateKeyFromDate, getUpcomingCalendarEvents } from '../utils/calendarEvents';

const MORNING_NOTIFICATION_ID = 20260730;
const TEST_NOTIFICATION_ID = 20260731;
const CHANNEL_ID = 'morning_briefing_channel';

export function isNativeNotificationSupported() {
  return Capacitor.isNativePlatform();
}

/**
 * 判断早安本地推送是否需要自动续约重排：
 * - 从未预约过，或上次预约的目标触发时刻已过（如今日早安已弹出），或目标时间异常超前 (>26h) 时返回 true
 */
export function shouldRenewMorningNotification(lastScheduledAt, nowMs = Date.now()) {
  if (!lastScheduledAt) return true;
  const scheduledMs = Date.parse(lastScheduledAt);
  if (Number.isNaN(scheduledMs)) return true;
  if (scheduledMs <= nowMs + 30_000) return true;
  if (scheduledMs - nowMs > 26 * 60 * 60 * 1000) return true;
  return false;
}

async function ensureAndroidChannel() {
  if (!Capacitor.isNativePlatform()) return;
  try {
    await LocalNotifications.createChannel({
      id: CHANNEL_ID,
      name: '次日早安天气提醒',
      description: '结合明日天气变化与早间日程的本地早安简报推送',
      importance: 4,
      visibility: 1,
      vibration: true,
    });
  } catch {
    // ignore on platforms without channels
  }
}

export async function requestMorningNotificationPermission() {
  if (Capacitor.isNativePlatform()) {
    try {
      const check = await LocalNotifications.checkPermissions();
      if (check.display === 'granted') {
        await ensureAndroidChannel();
        return { granted: true, platform: 'native' };
      }
      const req = await LocalNotifications.requestPermissions();
      const granted = req.display === 'granted';
      if (granted) await ensureAndroidChannel();
      return { granted, platform: 'native' };
    } catch (err) {
      return { granted: false, platform: 'native', error: err?.message };
    }
  }

  // Graceful browser fallback for local testing
  if (typeof window !== 'undefined' && 'Notification' in window) {
    try {
      if (window.Notification.permission === 'granted') {
        return { granted: true, platform: 'web' };
      }
      const res = await window.Notification.requestPermission();
      return { granted: res === 'granted', platform: 'web' };
    } catch {
      return { granted: false, platform: 'web' };
    }
  }

  return { granted: false, platform: 'unsupported' };
}

function getNextMorningScheduleTarget(timeStr = '07:30', baseDate = new Date()) {
  const [hRaw, mRaw] = String(timeStr || '07:30').split(':').map(Number);
  const h = Number.isNaN(hRaw) ? 7 : Math.min(23, Math.max(0, hRaw));
  const m = Number.isNaN(mRaw) ? 30 : Math.min(59, Math.max(0, mRaw));

  const todayTarget = new Date(
    baseDate.getFullYear(),
    baseDate.getMonth(),
    baseDate.getDate(),
    h,
    m,
    0,
    0
  );
  // 若当前刚过零点（仍早于今天设定的早安时间），预约即将到来的今天早晨，不跳过整整一天
  if (todayTarget.getTime() > baseDate.getTime() + 60_000) {
    return { at: todayTarget, dayOffset: 0 };
  }
  const tomorrowTarget = new Date(
    baseDate.getFullYear(),
    baseDate.getMonth(),
    baseDate.getDate() + 1,
    h,
    m,
    0,
    0
  );
  return { at: tomorrowTarget, dayOffset: 1 };
}

function getMorningEarlySchedules(schedules = [], baseDate = new Date(), dayOffset = 1) {
  const targetKey = formatDateKeyFromDate(addDaysToDate(baseDate, dayOffset));
  return (schedules || [])
    .filter((s) => {
      if (!s || s.completed || s.date !== targetKey || !s.time) return false;
      const [h, m] = String(s.time).split(':').map(Number);
      if (Number.isNaN(h)) return false;
      return h < 9 || (h === 9 && (m || 0) === 0);
    })
    .sort((a, b) => String(a.time).localeCompare(String(b.time)));
}

export function buildMorningNotificationContent({
  weather = null,
  schedules = [],
  anniversaries = [],
  theme = 'minimal',
  persona = null,
  userName = '',
  dayOffset = 1,
}) {
  const isKaltsit = persona?.id === 'kaltsit-prts';
  const isAmiya = persona?.id === 'amiya-prts';
  const isPrts = theme === 'prts' || isKaltsit || isAmiya;
  const call = userName?.trim() || (isPrts ? '博士' : '');

  const baseNow = new Date();
  const targetMorningDate = addDaysToDate(baseNow, dayOffset);
  const morningFestival = getUpcomingCalendarEvents(targetMorningDate, anniversaries, 0)[0] || null;

  const earlyTasks = getMorningEarlySchedules(schedules, baseNow, dayOffset);
  const firstTask = earlyTasks[0] || null;

  // 若凌晨刚过零点且预约的是今天早晨，优先用 todayMin/todayMax/weatherText；否则用 tomorrow*
  const useTodayForecast = dayOffset === 0 && weather;
  const forecastText = weather
    ? useTodayForecast
      ? weather.weatherText || weather.tomorrowText
      : weather.tomorrowText
    : '';
  const forecastMin = weather
    ? useTodayForecast
      ? weather.todayMin ?? weather.tomorrowMin
      : weather.tomorrowMin
    : null;
  const forecastMax = weather
    ? useTodayForecast
      ? weather.todayMax ?? weather.tomorrowMax
      : weather.tomorrowMax
    : null;

  const hasRain =
    weather &&
    ((!useTodayForecast && weather.tomorrowPrecipProb >= 40) ||
      /雨|雪/.test(String(forecastText || '')));
  const isTempDrop =
    !useTodayForecast && weather && typeof weather.tempDiff === 'number' && weather.tempDiff <= -3;
  const isTempRise =
    !useTodayForecast && weather && typeof weather.tempDiff === 'number' && weather.tempDiff >= 4;
  const tempRange = weather ? `${forecastMin}~${forecastMax}℃` : '';

  if (isKaltsit) {
    const festPart = morningFestival ? `今日是${morningFestival.name}，愿你这一天平稳顺遂。` : '';
    const weatherPart = weather
      ? hasRain && isTempDrop
        ? `舰外有雨且气温骤降（${tempRange}），出门携带雨具并注意保暖`
        : hasRain
          ? `${useTodayForecast ? `今日${forecastText}` : `今日降水概率 ${weather.tomorrowPrecipProb}%`}（${tempRange}），出门携带雨具`
          : isTempDrop
            ? `今日降温明显（${tempRange}，${weather.tempDiffText}），注意增添衣物`
            : `今日${forecastText}，气温 ${tempRange}`
      : '今日终端已唤醒，请按既定节奏开始日程';

    const taskPart = firstTask
      ? `，${firstTask.time} 的「${firstTask.title}」排期不要延误`
      : '';

    // Strictly zero exclamation marks for Kal'tsit
    return {
      title: 'PRTS // 晨间天气与排期',
      body: `${call || '博士'}，${festPart}${weatherPart}${taskPart}。`.replace(/[！!]+/g, '。'),
    };
  }

  if (isAmiya) {
    const festPart = morningFestival
      ? `${morningFestival.kind === 'solar_term' ? `今天是${morningFestival.name}，` : `${morningFestival.name}安康，`}愿今天能多一些轻松的时刻。`
      : '';
    const weatherPart = weather
      ? hasRain && isTempDrop
        ? `今天有雨还会降温（${tempRange}），出门记得带伞多穿一件外套`
        : hasRain
          ? `今天可能会下雨（${tempRange}），出门别忘了带伞`
          : isTempDrop
            ? `今天降温了（${tempRange}），注意别着凉`
            : `今天是${forecastText}，气温 ${tempRange}`
      : '新的一天开始了，希望你今天状态平稳';

    const taskPart = firstTask
      ? `，另外 ${firstTask.time} 还有「${firstTask.title}」的安排`
      : '';

    return {
      title: '罗德岛 // 早安提醒',
      body: `${call || '博士'}早安。${festPart}${weatherPart}${taskPart}。`,
    };
  }

  if (theme === 'prts') {
    const weatherPart = weather
      ? `${weather.cityName}今日${forecastText} ${tempRange}${hasRain ? `${useTodayForecast ? '' : `，降雨概率 ${weather.tomorrowPrecipProb}%`}，建议携带雨具` : isTempDrop ? `，${weather.tempDiffText}，注意添衣` : isTempRise ? `，${weather.tempDiffText}` : ''}`
      : '终端已就绪，祝今日行动顺利';
    const taskPart = firstTask
      ? `；${firstTask.time} 排期「${firstTask.title}」`
      : '';
    return {
      title: 'PRTS // 晨间简报',
      body: `${call ? `${call}，` : ''}${weatherPart}${taskPart}。`,
    };
  }

  // Minimal night / radio host style
  const greeting = call ? `早安，${call}。` : '早安。';
  const weatherPart = weather
    ? hasRain && isTempDrop
      ? `今天有雨且明显降温（${tempRange}），出门记得带伞添衣`
      : hasRain
        ? `今天有雨（${tempRange}${useTodayForecast ? '' : `，降水概率 ${weather.tomorrowPrecipProb}%`}），出门带把伞`
        : isTempDrop
          ? `今天降温了（${tempRange}），穿暖和一点`
          : `今天${forecastText}，气温 ${tempRange}`
    : '愿你今天从容顺利';
  const taskPart = firstTask
    ? `，${firstTask.time} 别忘了「${firstTask.title}」`
    : '';

  return {
    title: '早安 · 今日天气与日程',
    body: `${greeting}${weatherPart}${taskPart}。`,
  };
}

export async function cancelMorningNotification() {
  if (!Capacitor.isNativePlatform()) return;
  try {
    await LocalNotifications.cancel({
      notifications: [{ id: MORNING_NOTIFICATION_ID }],
    });
  } catch {
    // ignore
  }
}

export async function scheduleTomorrowMorningNotification({
  enabled,
  time = '07:30',
  weather = null,
  schedules = [],
  anniversaries = [],
  theme = 'minimal',
  persona = null,
  userName = '',
}) {
  if (!enabled) {
    await cancelMorningNotification();
    return { ok: true, skipped: true };
  }

  const { at, dayOffset } = getNextMorningScheduleTarget(time);
  const content = buildMorningNotificationContent({
    weather,
    schedules,
    anniversaries,
    theme,
    persona,
    userName,
    dayOffset,
  });

  if (!Capacitor.isNativePlatform()) {
    return {
      ok: true,
      simulated: true,
      scheduledAt: at.toISOString(),
      ...content,
    };
  }

  try {
    const check = await LocalNotifications.checkPermissions();
    if (check.display !== 'granted') {
      return { ok: false, error: '尚未授予通知权限' };
    }
    await ensureAndroidChannel();
    await LocalNotifications.cancel({
      notifications: [{ id: MORNING_NOTIFICATION_ID }],
    });
    await LocalNotifications.schedule({
      notifications: [
        {
          id: MORNING_NOTIFICATION_ID,
          title: content.title,
          body: content.body,
          channelId: CHANNEL_ID,
          schedule: {
            at,
            allowWhileIdle: true,
          },
          smallIcon: 'ic_stat_evening_log',
        },
      ],
    });
    return {
      ok: true,
      scheduledAt: at.toISOString(),
      ...content,
    };
  } catch (err) {
    return {
      ok: false,
      error: err?.message || '预约次日早安通知失败',
    };
  }
}

export async function sendTestMorningNotification({
  weather = null,
  schedules = [],
  anniversaries = [],
  theme = 'minimal',
  persona = null,
  userName = '',
}) {
  const perm = await requestMorningNotificationPermission();
  const content = buildMorningNotificationContent({
    weather,
    schedules,
    anniversaries,
    theme,
    persona,
    userName,
  });

  if (Capacitor.isNativePlatform()) {
    if (!perm.granted) {
      return { ok: false, error: '未获得系统通知权限，请在安卓系统设置中开启通知。' };
    }
    try {
      await LocalNotifications.cancel({
        notifications: [{ id: TEST_NOTIFICATION_ID }],
      });
      await LocalNotifications.schedule({
        notifications: [
          {
            id: TEST_NOTIFICATION_ID,
            title: `${content.title}（测试）`,
            body: content.body,
            channelId: CHANNEL_ID,
            schedule: {
              at: new Date(Date.now() + 5000),
              allowWhileIdle: true,
            },
            smallIcon: 'ic_stat_evening_log',
          },
        ],
      });
      return { ok: true, platform: 'native', ...content };
    } catch (err) {
      return { ok: false, error: err?.message || '测试通知发送失败' };
    }
  }

  // Web preview fallback: 5-second desktop notification if permitted, else inline preview
  if (perm.granted && typeof window !== 'undefined' && 'Notification' in window) {
    setTimeout(() => {
      try {
        new window.Notification(`${content.title}（测试）`, {
          body: content.body,
          icon: './icon-192.png',
        });
      } catch {
        // ignore
      }
    }, 5000);
    return { ok: true, platform: 'web', ...content };
  }

  return {
    ok: true,
    platform: 'preview',
    ...content,
  };
}

// 监听 Android 原生早安通知送达或点击（用于统计 NO.06「早安,晚安」蚀刻章进度）
export function onMorningNotificationTriggered(callback) {
  if (!Capacitor.isNativePlatform()) return () => {};
  let cancelled = false;
  const handles = [];
  const seenKeys = new Set();

  const notifyOnce = (notification) => {
    const id = notification?.id;
    if (id !== MORNING_NOTIFICATION_ID && id !== TEST_NOTIFICATION_ID) return;
    const dedupeKey = `${id}_${new Date().toISOString().slice(0, 13)}`; // 同小时内收到+点击仅计 1 次
    if (seenKeys.has(dedupeKey)) return;
    seenKeys.add(dedupeKey);
    callback?.();
  };

  LocalNotifications.addListener('localNotificationReceived', (notif) => {
    notifyOnce(notif);
  })
    .then((h) => {
      if (cancelled) h?.remove?.();
      else handles.push(h);
    })
    .catch(() => {});

  LocalNotifications.addListener('localNotificationActionPerformed', (action) => {
    notifyOnce(action?.notification);
  })
    .then((h) => {
      if (cancelled) h?.remove?.();
      else handles.push(h);
    })
    .catch(() => {});

  return () => {
    cancelled = true;
    handles.forEach((h) => h?.remove?.());
  };
}
