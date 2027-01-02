import { useEffect, useRef } from 'react';
import {
  isDeviceInsightsAvailable,
  onNativeFlipToMute,
  startNativeFlipToMute,
  stopNativeFlipToMute,
} from '../services/deviceInsights';

// 倒扣停止：
// - Android 原生 APK：优先使用「距离传感器（贴面确认）+ 重力静止」融合判定，躺着举着手机玩绝不误触
// - Web / iOS 浏览器：要求先处于正常朝上握持态 -> 翻转至水平倒扣（|beta|>=166° 且 |gamma|<=16°）
//   -> 无触屏交互且角度/线加速度保持静止超过 holdMs 才触发，避开躺姿举屏与手持微晃

const UPRIGHT_BETA_MAX = 110;
const UPRIGHT_GAMMA_MAX = 65;
const FLAT_FACE_DOWN_BETA_MIN = 166;
const FLAT_FACE_DOWN_GAMMA_MAX = 16;
const STILL_ANGLE_SPAN_MAX = 3.5;
const STILL_LINEAR_ACCEL_MAX = 0.65;
const TOUCH_COOLDOWN_MS = 1200;

export function isOrientationSupported() {
  return (
    isDeviceInsightsAvailable() ||
    (typeof window !== 'undefined' && 'DeviceOrientationEvent' in window)
  );
}

export function isIosOrientationPermissionRequired() {
  if (isDeviceInsightsAvailable()) return false;
  return (
    typeof window !== 'undefined' &&
    'DeviceOrientationEvent' in window &&
    typeof window.DeviceOrientationEvent.requestPermission === 'function'
  );
}

export async function requestOrientationPermission() {
  if (isDeviceInsightsAvailable()) {
    return 'granted';
  }
  if (!isOrientationSupported()) {
    return 'unsupported';
  }
  if (!isIosOrientationPermissionRequired()) {
    return 'granted';
  }
  try {
    const result = await window.DeviceOrientationEvent.requestPermission();
    return result === 'granted' ? 'granted' : 'denied';
  } catch {
    return 'denied';
  }
}

export function isUprightViewingPosture(beta, gamma = 0) {
  if (typeof beta !== 'number' || Number.isNaN(beta)) return false;
  const g = typeof gamma === 'number' && !Number.isNaN(gamma) ? gamma : 0;
  return Math.abs(beta) <= UPRIGHT_BETA_MAX && Math.abs(g) <= UPRIGHT_GAMMA_MAX;
}

export function isFlatFaceDownPosture(beta, gamma = 0) {
  if (typeof beta !== 'number' || Number.isNaN(beta)) return false;
  const g = typeof gamma === 'number' && !Number.isNaN(gamma) ? gamma : 0;
  return Math.abs(beta) >= FLAT_FACE_DOWN_BETA_MIN && Math.abs(g) <= FLAT_FACE_DOWN_GAMMA_MAX;
}

/**
 * Pure state machine for Web / fallback flip-to-mute detection.
 * Prevents false triggers when lying in bed holding the phone overhead.
 */
export function createFlipToMuteDetector({ holdMs = 1100 } = {}) {
  let armed = false;
  let triggered = false;
  let faceDownSince = null;
  let minTilt = 0;
  let maxTilt = 0;
  let minGamma = 0;
  let maxGamma = 0;
  let touching = false;
  let lastInteractionAt = -Infinity;

  const resetHold = () => {
    faceDownSince = null;
  };

  return {
    reset() {
      armed = false;
      triggered = false;
      faceDownSince = null;
      touching = false;
      lastInteractionAt = -Infinity;
    },

    onInteractionStart(now) {
      touching = true;
      lastInteractionAt = now;
      resetHold();
    },

    onInteractionEnd(now) {
      touching = false;
      lastInteractionAt = now;
      resetHold();
    },

    onMotion({ ax, ay, az }) {
      if (faceDownSince === null) return;
      const x = Number.isFinite(ax) ? ax : 0;
      const y = Number.isFinite(ay) ? ay : 0;
      const z = Number.isFinite(az) ? az : 0;
      const mag = Math.hypot(x, y, z);
      if (mag > STILL_LINEAR_ACCEL_MAX) {
        resetHold();
      }
    },

    onOrientation({ beta, gamma = 0, now }) {
      if (typeof beta !== 'number' || Number.isNaN(beta)) return false;
      const g = typeof gamma === 'number' && !Number.isNaN(gamma) ? gamma : 0;

      if (isUprightViewingPosture(beta, g)) {
        armed = true;
        triggered = false;
        resetHold();
        return false;
      }

      if (touching || now - lastInteractionAt < TOUCH_COOLDOWN_MS) {
        resetHold();
        return false;
      }

      if (!armed || triggered || !isFlatFaceDownPosture(beta, g)) {
        if (!isFlatFaceDownPosture(beta, g)) {
          resetHold();
        }
        return false;
      }

      const tiltFromFlat = 180 - Math.abs(beta);
      if (faceDownSince === null) {
        faceDownSince = now;
        minTilt = maxTilt = tiltFromFlat;
        minGamma = maxGamma = g;
        return false;
      }

      minTilt = Math.min(minTilt, tiltFromFlat);
      maxTilt = Math.max(maxTilt, tiltFromFlat);
      minGamma = Math.min(minGamma, g);
      maxGamma = Math.max(maxGamma, g);

      // Hand sway in mid-air exceeds the stillness spread; restart hold until resting flat
      if (maxTilt - minTilt > STILL_ANGLE_SPAN_MAX || maxGamma - minGamma > STILL_ANGLE_SPAN_MAX) {
        faceDownSince = now;
        minTilt = maxTilt = tiltFromFlat;
        minGamma = maxGamma = g;
        return false;
      }

      if (now - faceDownSince >= holdMs) {
        triggered = true;
        resetHold();
        return true;
      }
      return false;
    },
  };
}

export function useFlipToMute({ enabled, isActive, holdMs = 1000, onFlipMute }) {
  const onFlipMuteRef = useRef(onFlipMute);

  useEffect(() => {
    onFlipMuteRef.current = onFlipMute;
  }, [onFlipMute]);

  useEffect(() => {
    if (!enabled || !isActive || !isOrientationSupported()) {
      return undefined;
    }

    let cancelled = false;
    let touching = false;
    let lastTouchAt = -Infinity;

    const handleTouchStart = () => {
      touching = true;
      lastTouchAt = Date.now();
    };
    const handleTouchEnd = () => {
      touching = false;
      lastTouchAt = Date.now();
    };

    const detector = createFlipToMuteDetector({ holdMs: Math.max(1000, holdMs) });
    let webAttached = false;
    let removeNativeListener = null;
    let nativeStarted = false;

    const handleOrientation = (event) => {
      const fired = detector.onOrientation({
        beta: event?.beta,
        gamma: event?.gamma ?? 0,
        now: Date.now(),
      });
      if (fired) {
        onFlipMuteRef.current?.();
      }
    };

    const handleMotion = (event) => {
      const acc = event?.acceleration;
      if (!acc) return;
      detector.onMotion({ ax: acc.x, ay: acc.y, az: acc.z });
    };

    const handleWebInteractStart = () => {
      const now = Date.now();
      touching = true;
      lastTouchAt = now;
      detector.onInteractionStart(now);
    };

    const handleWebInteractEnd = () => {
      const now = Date.now();
      touching = false;
      lastTouchAt = now;
      detector.onInteractionEnd(now);
    };

    const attachWebFallback = () => {
      if (webAttached || cancelled) return;
      if (typeof window === 'undefined' || !('DeviceOrientationEvent' in window)) return;
      webAttached = true;
      window.addEventListener('deviceorientation', handleOrientation, true);
      window.addEventListener('devicemotion', handleMotion, true);
      window.addEventListener('touchstart', handleWebInteractStart, { capture: true, passive: true });
      window.addEventListener('pointerdown', handleWebInteractStart, { capture: true, passive: true });
      window.addEventListener('touchend', handleWebInteractEnd, { capture: true, passive: true });
      window.addEventListener('pointerup', handleWebInteractEnd, { capture: true, passive: true });
    };

    const detachWebFallback = () => {
      if (!webAttached) return;
      webAttached = false;
      window.removeEventListener('deviceorientation', handleOrientation, true);
      window.removeEventListener('devicemotion', handleMotion, true);
      window.removeEventListener('touchstart', handleWebInteractStart, true);
      window.removeEventListener('pointerdown', handleWebInteractStart, true);
      window.removeEventListener('touchend', handleWebInteractEnd, true);
      window.removeEventListener('pointerup', handleWebInteractEnd, true);
      detector.reset();
    };

    if (isDeviceInsightsAvailable()) {
      window.addEventListener('touchstart', handleTouchStart, { capture: true, passive: true });
      window.addEventListener('pointerdown', handleTouchStart, { capture: true, passive: true });
      window.addEventListener('touchend', handleTouchEnd, { capture: true, passive: true });
      window.addEventListener('pointerup', handleTouchEnd, { capture: true, passive: true });

      removeNativeListener = onNativeFlipToMute(() => {
        if (cancelled) return;
        // 防止用户手指刚好划过听筒传感器时误触发
        if (touching || Date.now() - lastTouchAt < 900) return;
        onFlipMuteRef.current?.();
      });

      startNativeFlipToMute({ holdMs: Math.min(1000, Math.max(700, holdMs)) })
        .then((res) => {
          if (cancelled) {
            if (res?.active) stopNativeFlipToMute();
            return;
          }
          if (res?.active) {
            nativeStarted = true;
          } else {
            attachWebFallback();
          }
        })
        .catch(() => {
          if (!cancelled) attachWebFallback();
        });
    } else {
      attachWebFallback();
    }

    return () => {
      cancelled = true;
      detachWebFallback();
      if (isDeviceInsightsAvailable()) {
        window.removeEventListener('touchstart', handleTouchStart, true);
        window.removeEventListener('pointerdown', handleTouchStart, true);
        window.removeEventListener('touchend', handleTouchEnd, true);
        window.removeEventListener('pointerup', handleTouchEnd, true);
      }
      removeNativeListener?.();
      if (nativeStarted) {
        stopNativeFlipToMute();
      }
    };
  }, [enabled, isActive, holdMs]);
}
