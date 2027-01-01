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
 * Detects an active mobile soft keyboard (both Android Capacitor WebView adjustResize
 * and mobile browsers via visualViewport) so fixed bottom chrome can step aside cleanly.
 */
export function useVirtualKeyboardOpen() {
  const [open, setOpen] = useState(false);
  const baselineRef = useRef(readViewportMetrics());
  const lastBlurAtRef = useRef(0);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof document === 'undefined') return undefined;

    let blurTimer = null;

    const sync = () => {
      const metrics = readViewportMetrics();
      const editableFocused = isTextEditableElement(document.activeElement);
      const prev = baselineRef.current;

      if (metrics.orientation !== prev.orientation) {
        baselineRef.current = metrics;
      } else if (editableFocused) {
        if (metrics.height > prev.height) {
          baselineRef.current = { ...metrics, height: metrics.height };
        }
      } else if (Date.now() - lastBlurAtRef.current > 500) {
        baselineRef.current = metrics;
      } else if (metrics.height > prev.height) {
        baselineRef.current = { ...metrics, height: metrics.height };
      }

      const nextOpen = evaluateVirtualKeyboardOpen({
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
      lastBlurAtRef.current = Date.now();
      if (blurTimer) clearTimeout(blurTimer);
      blurTimer = setTimeout(sync, 0);
    };

    sync();
    window.addEventListener('resize', sync);
    document.addEventListener('focusin', handleFocusIn);
    document.addEventListener('focusout', handleFocusOut);
    const vv = window.visualViewport;
    if (vv) {
      vv.addEventListener('resize', sync);
    }

    return () => {
      if (blurTimer) clearTimeout(blurTimer);
      window.removeEventListener('resize', sync);
      document.removeEventListener('focusin', handleFocusIn);
      document.removeEventListener('focusout', handleFocusOut);
      if (vv) {
        vv.removeEventListener('resize', sync);
      }
    };
  }, []);

  return open;
}
