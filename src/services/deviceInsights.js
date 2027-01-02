import { Capacitor, registerPlugin } from '@capacitor/core';

const NativeDeviceInsights = registerPlugin('DeviceInsights');

export function isDeviceInsightsAvailable() {
  return Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';
}

export async function checkUsagePermission() {
  if (!isDeviceInsightsAvailable()) return { granted: false, unsupported: true };
  try {
    return await NativeDeviceInsights.checkUsagePermission();
  } catch {
    return { granted: false, error: true };
  }
}

export async function openUsageSettings() {
  if (!isDeviceInsightsAvailable()) return { opened: false, unsupported: true };
  try {
    return await NativeDeviceInsights.openUsageSettings();
  } catch {
    return { opened: false, error: true };
  }
}

export async function getTodayUsageStats() {
  if (!isDeviceInsightsAvailable()) {
    return {
      granted: false,
      unsupported: true,
      totalMinutes: 0,
      nightMinutes: 0,
      topApps: [],
    };
  }
  try {
    const res = await NativeDeviceInsights.getTodayUsageStats();
    return {
      granted: Boolean(res?.granted),
      totalMinutes: Number(res?.totalMinutes) || 0,
      nightMinutes: Number(res?.nightMinutes) || 0,
      topApps: Array.isArray(res?.topApps) ? res.topApps : [],
      queriedAt: res?.queriedAt || new Date().toISOString(),
    };
  } catch {
    return {
      granted: false,
      totalMinutes: 0,
      nightMinutes: 0,
      topApps: [],
    };
  }
}

export async function checkMediaPermission() {
  if (!isDeviceInsightsAvailable()) return { granted: false, unsupported: true };
  try {
    return await NativeDeviceInsights.checkMediaPermission();
  } catch {
    return { granted: false, error: true };
  }
}

export async function openMediaSettings() {
  if (!isDeviceInsightsAvailable()) return { opened: false, unsupported: true };
  try {
    return await NativeDeviceInsights.openMediaSettings();
  } catch {
    return { opened: false, error: true };
  }
}

export async function checkExactAlarmPermission() {
  if (!isDeviceInsightsAvailable()) return { granted: true, required: false, unsupported: true };
  try {
    const res = await NativeDeviceInsights.checkExactAlarmPermission();
    return {
      granted: Boolean(res?.granted),
      required: Boolean(res?.required),
    };
  } catch {
    return { granted: false, required: true, error: true };
  }
}

export async function openExactAlarmSettings() {
  if (!isDeviceInsightsAvailable()) return { opened: false, unsupported: true };
  try {
    return await NativeDeviceInsights.openExactAlarmSettings();
  } catch {
    return { opened: false, error: true };
  }
}

export async function getTodaySongs() {
  if (!isDeviceInsightsAvailable()) {
    return { granted: false, unsupported: true, songs: [], topSong: null };
  }
  try {
    const res = await NativeDeviceInsights.getTodaySongs();
    return {
      granted: Boolean(res?.granted),
      songs: Array.isArray(res?.songs) ? res.songs : [],
      topSong: res?.topSong || null,
    };
  } catch {
    return { granted: false, songs: [], topSong: null };
  }
}

export function formatMinutesDisplay(totalMinutes) {
  const m = Math.max(0, Math.round(Number(totalMinutes) || 0));
  if (m < 60) return `${m} 分钟`;
  const h = Math.floor(m / 60);
  const rem = m % 60;
  return rem > 0 ? `${h} 小时 ${rem} 分钟` : `${h} 小时`;
}

export function formatMinutesCompact(totalMinutes) {
  const m = Math.max(0, Math.round(Number(totalMinutes) || 0));
  if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60);
  const rem = m % 60;
  return rem > 0 ? `${h}h${rem}m` : `${h}h`;
}

export function formatInsightsForPrompt(usageStats, dailySong) {
  const parts = [];

  if (usageStats && usageStats.granted && usageStats.totalMinutes > 0) {
    const top3 = (usageStats.topApps || [])
      .slice(0, 3)
      .map((a) => `${a.appName}（${a.minutes}分钟）`)
      .join('、');
    parts.push(`- 今日屏幕使用总时长：${formatMinutesDisplay(usageStats.totalMinutes)}`);
    if (top3) {
      parts.push(`- 排名前 3 的高频应用：${top3}`);
    }
    if (usageStats.nightMinutes > 0) {
      parts.push(`- 夜间 22:00 后刷屏时长：${formatMinutesDisplay(usageStats.nightMinutes)}`);
    }
  }

  if (dailySong && dailySong.title?.trim()) {
    const artist = dailySong.artist?.trim();
    const countPart = dailySong.count > 1 ? `（今日循环播放 ${dailySong.count} 次）` : '';
    parts.push(
      `- 每日一歌：${dailySong.title.trim()}${artist ? ` - ${artist}` : ''}${countPart}`
    );
  }

  return parts.join('\n');
}

// ===== 晚间充电邀请（原生 BroadcastReceiver）桥接 =====

function restTimeToMinutes(restTime) {
  const [h, m] = String(restTime || '23:00').split(':').map(Number);
  const hh = Number.isNaN(h) ? 23 : Math.min(23, Math.max(0, h));
  const mm = Number.isNaN(m) ? 0 : Math.min(59, Math.max(0, m));
  return hh * 60 + mm;
}

export async function syncChargeInviteConfig({ enabled, restTime, theme, userName }) {
  if (!isDeviceInsightsAvailable()) return { ok: false, unsupported: true };
  try {
    await NativeDeviceInsights.syncChargeInviteConfig({
      enabled: Boolean(enabled),
      restMinutes: restTimeToMinutes(restTime),
      theme: theme === 'prts' ? 'prts' : 'minimal',
      userName: userName || '',
    });
    return { ok: true };
  } catch {
    return { ok: false, error: true };
  }
}

export async function markBroadcastGenerated(atMs) {
  if (!isDeviceInsightsAvailable()) return { ok: false, unsupported: true };
  try {
    await NativeDeviceInsights.markBroadcastGenerated({ at: Number(atMs) || Date.now() });
    return { ok: true };
  } catch {
    return { ok: false, error: true };
  }
}

export async function clearNativeDeviceData() {
  if (!isDeviceInsightsAvailable()) return { ok: false, unsupported: true };
  try {
    await NativeDeviceInsights.clearNativeData();
    return { ok: true };
  } catch {
    return { ok: false, error: true };
  }
}

// 点击原生通知后请求前端切换到指定页面；返回取消订阅函数（网页环境下为空操作）
export function onOpenTabRequest(callback) {
  if (!isDeviceInsightsAvailable()) return () => {};
  let handle = null;
  let cancelled = false;
  NativeDeviceInsights.addListener('openTab', (data) => {
    if (data?.openTab) callback(data.openTab);
  })
    .then((h) => {
      if (cancelled) h?.remove?.();
      else handle = h;
    })
    .catch(() => {});
  return () => {
    cancelled = true;
    handle?.remove?.();
  };
}

// 监听 Android 系统返回键/手势（由 MainActivity OnBackPressedCallback 派发）
export function onNativeBackButton(callback) {
  if (!isDeviceInsightsAvailable()) return () => {};
  let handle = null;
  let cancelled = false;
  NativeDeviceInsights.addListener('backButton', () => {
    callback?.();
  })
    .then((h) => {
      if (cancelled) h?.remove?.();
      else handle = h;
    })
    .catch(() => {});
  return () => {
    cancelled = true;
    handle?.remove?.();
  };
}

// ===== 自定义备份导出位置（Android SAF） =====

export async function getBackupDirectory() {
  if (!isDeviceInsightsAvailable()) return { uri: null, displayName: null, unsupported: true };
  try {
    return await NativeDeviceInsights.getBackupDirectory();
  } catch {
    return { uri: null, displayName: null, error: true };
  }
}

export async function pickBackupDirectory() {
  if (!isDeviceInsightsAvailable()) return { cancelled: true, unsupported: true };
  return await NativeDeviceInsights.pickBackupDirectory();
}

export async function clearBackupDirectory() {
  if (!isDeviceInsightsAvailable()) return { cleared: true, unsupported: true };
  try {
    return await NativeDeviceInsights.clearBackupDirectory();
  } catch {
    return { cleared: false, error: true };
  }
}

export async function saveBackupFileNative({ filename, content, mimeType, useCreateDialog = false }) {
  if (!isDeviceInsightsAvailable()) return { saved: false, unsupported: true };
  return await NativeDeviceInsights.saveBackupFile({
    filename,
    content,
    mimeType,
    useCreateDialog,
  });
}

// 根页面二次确认返回时退出 Android Activity
export async function exitNativeApp() {
  if (!isDeviceInsightsAvailable()) return { ok: false, unsupported: true };
  try {
    await NativeDeviceInsights.exitApp();
    return { ok: true };
  } catch {
    return { ok: false, error: true };
  }
}

// ===== Android 原生桌面小组件（2×2 理智微件 / 4×2 终端横卡）数据同步与点击直达 =====

export async function updateWidgetData({
  sanity,
  maxSanity = 135,
  sanityUpdatedAt = Date.now(),
  recoverMinutesPerPoint = 6,
  checkedInToday = false,
  quote = '',
  theme = 'prts',
} = {}) {
  if (!isDeviceInsightsAvailable()) return { ok: false, unsupported: true };
  try {
    await NativeDeviceInsights.updateWidgetData({
      sanity: Math.max(0, Math.round(Number(sanity) || 0)),
      maxSanity: Math.max(1, Math.round(Number(maxSanity) || (theme === 'prts' ? 135 : 100))),
      sanityUpdatedAt: Number(sanityUpdatedAt) || Date.now(),
      recoverMinutesPerPoint: Math.max(1, Math.round(Number(recoverMinutesPerPoint) || 6)),
      checkedInToday: Boolean(checkedInToday),
      quote: String(quote || '').trim(),
      theme: theme === 'minimal' ? 'minimal' : 'prts',
    });
    return { ok: true };
  } catch {
    return { ok: false, error: true };
  }
}

// 监听桌面小组件点击直达动作（兼容冷启动 consumePendingWidgetAction 与热启动 widgetAction 事件）
export function onWidgetAction(callback) {
  if (!isDeviceInsightsAvailable()) return () => {};
  let handle = null;
  let cancelled = false;

  NativeDeviceInsights.addListener('widgetAction', (data) => {
    if (!cancelled && data?.action) callback?.(data.action);
  })
    .then((h) => {
      if (cancelled) {
        h?.remove?.();
      } else {
        handle = h;
        // 监听就绪后再消费冷启动缓存动作，彻底避免时序竞争
        NativeDeviceInsights.consumePendingWidgetAction()
          .then((res) => {
            if (!cancelled && res?.action) callback?.(res.action);
          })
          .catch(() => {});
      }
    })
    .catch(() => {});

  return () => {
    cancelled = true;
    handle?.remove?.();
  };
}

// ===== Android 原生系统 TextToSpeech 桥接（彻底解决 WebView speechSynthesis 缺失/无声） =====

export async function checkNativeTtsStatus() {
  if (!isDeviceInsightsAvailable()) {
    return { available: false, zhSupported: false, voiceCount: 0, engine: '', unsupported: true };
  }
  try {
    const res = await NativeDeviceInsights.checkNativeTtsStatus();
    return {
      available: Boolean(res?.available),
      zhSupported: Boolean(res?.zhSupported),
      voiceCount: Number(res?.voiceCount) || 0,
      engine: res?.engine || '',
      reason: res?.reason || '',
    };
  } catch (err) {
    return {
      available: false,
      zhSupported: false,
      voiceCount: 0,
      engine: '',
      reason: err?.message || '原生 TTS 探测失败',
    };
  }
}

export async function speakNativeTts({ text, rate = 0.95, pitch = 1.0, utteranceId } = {}) {
  if (!isDeviceInsightsAvailable()) {
    return { started: false, reason: '非 Android 原生环境' };
  }
  try {
    const res = await NativeDeviceInsights.speakNativeTts({
      text: String(text || ''),
      rate: Math.min(2.0, Math.max(0.5, Number(rate) || 0.95)),
      pitch: Math.min(2.0, Math.max(0.5, Number(pitch) || 1.0)),
      utteranceId: utteranceId || `utt_${Date.now()}`,
    });
    return {
      started: Boolean(res?.started),
      utteranceId: res?.utteranceId || utteranceId,
      reason: res?.reason || '',
    };
  } catch (err) {
    return { started: false, reason: err?.message || '原生 TTS 调用失败' };
  }
}

export async function stopNativeTts() {
  if (!isDeviceInsightsAvailable()) return { stopped: true };
  try {
    return await NativeDeviceInsights.stopNativeTts();
  } catch {
    return { stopped: false };
  }
}

export function onNativeTtsEvent(callback) {
  if (!isDeviceInsightsAvailable()) return () => {};
  let handle = null;
  let cancelled = false;
  NativeDeviceInsights.addListener('nativeTtsEvent', (ev) => {
    if (!cancelled && ev) callback?.(ev);
  })
    .then((h) => {
      if (cancelled) h?.remove?.();
      else handle = h;
    })
    .catch(() => {});
  return () => {
    cancelled = true;
    handle?.remove?.();
  };
}

// ===== Android 原生「倒扣停止」传感器桥接（距离 + 重力，防躺姿举屏误触发） =====

export async function startNativeFlipToMute({ holdMs = 850 } = {}) {
  if (!isDeviceInsightsAvailable()) {
    return { active: false, supported: false, hasProximity: false };
  }
  try {
    const res = await NativeDeviceInsights.startFlipToMute({ holdMs });
    return {
      active: Boolean(res?.active),
      supported: Boolean(res?.supported),
      hasProximity: Boolean(res?.hasProximity),
    };
  } catch {
    return { active: false, supported: false, hasProximity: false };
  }
}

export async function stopNativeFlipToMute() {
  if (!isDeviceInsightsAvailable()) return { stopped: true };
  try {
    return await NativeDeviceInsights.stopFlipToMute();
  } catch {
    return { stopped: false };
  }
}

export function onNativeFlipToMute(callback) {
  if (!isDeviceInsightsAvailable()) return () => {};
  let handle = null;
  let cancelled = false;
  NativeDeviceInsights.addListener('flipToMute', (ev) => {
    if (!cancelled) callback?.(ev || {});
  })
    .then((h) => {
      if (cancelled) h?.remove?.();
      else handle = h;
    })
    .catch(() => {});
  return () => {
    cancelled = true;
    handle?.remove?.();
  };
}

// ===== Android 全面屏安全区与 IME 状态主动拉取（防止冷启动早期推送时序丢失） =====

export async function getNativeWindowInsets() {
  if (!isDeviceInsightsAvailable()) return null;
  try {
    const res = await NativeDeviceInsights.getWindowInsets();
    if (!res) return null;
    return {
      top: Math.max(0, Number(res.top) || 0),
      right: Math.max(0, Number(res.right) || 0),
      bottom: Math.max(0, Number(res.bottom) || 0),
      left: Math.max(0, Number(res.left) || 0),
      imeVisible: Boolean(res.imeVisible),
    };
  } catch {
    return null;
  }
}
