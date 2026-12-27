import { useEffect, useRef } from 'react';

// 翻转静音：监听 deviceorientation，当手机屏幕朝下扣在桌面超过 1 秒时触发自动静音回调
// 兼容 iOS Safari 的 DeviceOrientationEvent.requestPermission() 权限申请

export function isOrientationSupported() {
  return typeof window !== 'undefined' && 'DeviceOrientationEvent' in window;
}

export function isIosOrientationPermissionRequired() {
  return (
    isOrientationSupported() &&
    typeof window.DeviceOrientationEvent.requestPermission === 'function'
  );
}

export async function requestOrientationPermission() {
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

export function useFlipToMute({ enabled, isActive, holdMs = 1000, onFlipMute }) {
  const faceDownSinceRef = useRef(null);
  const triggeredRef = useRef(false);
  const onFlipMuteRef = useRef(onFlipMute);

  useEffect(() => {
    onFlipMuteRef.current = onFlipMute;
  }, [onFlipMute]);

  useEffect(() => {
    if (!enabled || !isActive || !isOrientationSupported()) {
      faceDownSinceRef.current = null;
      triggeredRef.current = false;
      return undefined;
    }

    const handleOrientation = (event) => {
      const beta = event?.beta;
      if (typeof beta !== 'number' || Number.isNaN(beta)) return;

      // beta ~ ±180 means screen facing down (flat on desk/bedside)
      const isFaceDown = Math.abs(beta) >= 150;
      const isUprightEnough = Math.abs(beta) <= 120;

      if (isUprightEnough) {
        faceDownSinceRef.current = null;
        triggeredRef.current = false;
        return;
      }

      if (!isFaceDown || triggeredRef.current) return;

      const now = Date.now();
      if (faceDownSinceRef.current === null) {
        faceDownSinceRef.current = now;
        return;
      }

      if (now - faceDownSinceRef.current >= holdMs) {
        triggeredRef.current = true;
        onFlipMuteRef.current?.();
      }
    };

    window.addEventListener('deviceorientation', handleOrientation, true);
    return () => {
      window.removeEventListener('deviceorientation', handleOrientation, true);
      faceDownSinceRef.current = null;
      triggeredRef.current = false;
    };
  }, [enabled, isActive, holdMs]);
}
