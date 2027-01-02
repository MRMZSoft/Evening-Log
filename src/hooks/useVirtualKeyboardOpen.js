import { useEffect, useRef, useState } from 'react';

const NON_KEYBOARD_INPUT_TYPES = new Set([
  'button',
  'checkbox',
  'color',
  'date',
  'datetime-local',
  'file',
  'hidden',
  'image',
  'month',
  'radio',
  'range',
  'reset',
  'submit',
  'time',
  'week',
]);

export const KEYBOARD_HEIGHT_DROP_THRESHOLD = 120;
export const MOBILE_KEYBOARD_MAX_WIDTH = 768;

export function isTextEditableElement(el) {
  if (!el || typeof el !== 'object') return false;
  if (el.disabled || el.readOnly) return false;
  const tag = String(el.tagName || '').toUpperCase();
  if (tag === 'TEXTAREA') return true;
  if (tag === 'INPUT') {
    const type = String(el.type || 'text').toLowerCase();
    return !NON_KEYBOARD_INPUT_TYPES.has(type);
  }
  return el.isContentEditable === true;
}

export function readNativeImeState(doc = typeof document !== 'undefined' ? document : null) {
  const flag = doc?.documentElement?.dataset?.nativeIme;
  if (flag === '1') return true;
  if (flag === '0') return false;
  return null;
}

export function evaluateVirtualKeyboardOpen({
  viewportWidth,
  currentHeight,
  baselineHeight,
  editableFocused,
  threshold = KEYBOARD_HEIGHT_DROP_THRESHOLD,
  maxMobileWidth = MOBILE_KEYBOARD_MAX_WIDTH,
}) {
  if (!editableFocused) return false;
  if (!Number.isFinite(viewportWidth) || viewportWidth >= maxMobileWidth) return false;
  if (!Number.isFinite(currentHeight) || !Number.isFinite(baselineHeight)) return false;
  return baselineHeight - currentHeight >= threshold;
}

export function resolveVirtualKeyboardOpen({
  nativeImeOpen = null,
  viewportWidth,
  currentHeight,
  baselineHeight,
  editableFocused,
  threshold = KEYBOARD_HEIGHT_DROP_THRESHOLD,
  maxMobileWidth = MOBILE_KEYBOARD_MAX_WIDTH,
}) {
  if (typeof nativeImeOpen === 'boolean') {
    return nativeImeOpen;
  }
  return evaluateVirtualKeyboardOpen({
    viewportWidth,
    currentHeight,
    baselineHeight,
    editableFocused,
    threshold,
    maxMobileWidth,
  });
}

function readViewportMetrics() {
  if (typeof window === 'undefined') {
    return { width: 0, height: 0, orientation: 'portrait' };
  }
  const vv = window.visualViewport;
  const width = vv && Number.isFinite(vv.width) && vv.width > 0 ? vv.width : window.innerWidth;
  const vvHeight = vv && Number.isFinite(vv.height) && vv.height > 0 ? vv.height : window.innerHeight;
  const height = Math.min(window.innerHeight, vvHeight);
  return {
    width,
    height,
    orientation: width > height ? 'landscape' : 'portrait',
  };
}

/**
 * Detects an active mobile soft keyboard:
 * - On Android Capacitor APK, trusts the OS WindowInsets IME signal (`data-native-ime` / `native-ime-change`)
 *   so focus/blur transitions never leave the bottom nav floating above the keyboard.
 * - On mobile web browsers, falls back to orientation-aware visualViewport height drop detection.
 */
export function useVirtualKeyboardOpen() {
  const [open, setOpen] = useState(() => readNativeImeState() === true);
  const baselineRef = useRef(readViewportMetrics());

  useEffect(() => {
    if (typeof window === 'undefined' || typeof document === 'undefined') return undefined;

    let blurTimer = null;

    const sync = (explicitNativeIme = null) => {
      const nativeImeOpen =
        typeof explicitNativeIme === 'boolean' ? explicitNativeIme : readNativeImeState(document);
      const metrics = readViewportMetrics();
      const editableFocused = isTextEditableElement(document.activeElement);
      const prev = baselineRef.current;

      // Only shrink baseline height when orientation or viewport width genuinely changed (e.g. desktop resize);
      // never shrink baseline due to a delayed keyboard-close animation at the same phone width.
      if (metrics.orientation !== prev.orientation || Math.abs(metrics.width - prev.width) > 2) {
        baselineRef.current = metrics;
      } else if (metrics.height > prev.height) {
        baselineRef.current = { ...metrics, height: metrics.height };
      }

      const nextOpen = resolveVirtualKeyboardOpen({
        nativeImeOpen,
        viewportWidth: metrics.width,
        currentHeight: metrics.height,
        baselineHeight: baselineRef.current.height,
        editableFocused,
      });
      setOpen(nextOpen);
    };

    const handleFocusIn = () => {
      if (blurTimer) {
        clearTimeout(blurTimer);
        blurTimer = null;
      }
      sync();
    };

    const handleFocusOut = () => {
      if (blurTimer) clearTimeout(blurTimer);
      blurTimer = setTimeout(() => sync(), 0);
    };

    const handleNativeImeChange = (event) => {
      const detailOpen = event?.detail?.open;
      sync(typeof detailOpen === 'boolean' ? detailOpen : null);
    };

    const handleResize = () => sync();

    sync();
    window.addEventListener('resize', handleResize);
    window.addEventListener('native-ime-change', handleNativeImeChange);
    document.addEventListener('focusin', handleFocusIn);
    document.addEventListener('focusout', handleFocusOut);
    const vv = window.visualViewport;
    if (vv) {
      vv.addEventListener('resize', handleResize);
    }

    return () => {
      if (blurTimer) clearTimeout(blurTimer);
      window.removeEventListener('resize', handleResize);
      window.removeEventListener('native-ime-change', handleNativeImeChange);
      document.removeEventListener('focusin', handleFocusIn);
      document.removeEventListener('focusout', handleFocusOut);
      if (vv) {
        vv.removeEventListener('resize', handleResize);
      }
    };
  }, []);

  return open;
}
