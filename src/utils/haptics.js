// 移动端微震动反馈封装（不支持设备自动静默降级，如 iOS Safari / 桌面端）

let lastTickAt = 0;

export function supportsVibrate() {
  return typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function';
}

export function vibrateSafe(pattern) {
  if (!supportsVibrate()) return false;
  try {
    return navigator.vibrate(pattern);
  } catch {
    return false;
  }
}

// 滑块滑动时的极轻节流震动（防止连续触发嗡嗡作响）
export function hapticSliderTick(minIntervalMs = 45) {
  const now = Date.now();
  if (now - lastTickAt < minIntervalMs) return;
  lastTickAt = now;
  vibrateSafe(6);
}

// 播放/暂停等交互按钮的轻量点击反馈
export function hapticTap() {
  vibrateSafe(12);
}

// 翻转静音触发时的轻柔双震提示
export function hapticFlipMute() {
  vibrateSafe([10, 45, 10]);
}
