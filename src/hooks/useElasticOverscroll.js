import { useEffect } from 'react';

const MAX_OVERSCROLL_PX = 28;
const DAMPING_DIVISOR = 135;
const ENGAGE_THRESHOLD_PX = 6;
const SPRING_BACK_MS = 340;
const SPRING_BACK_EASING = 'cubic-bezier(0.22, 1, 0.36, 1)';

/**
 * Logarithmic rubber-band curve: soft tactile give at small pulls, strictly capped
 * at maxOffset so the UI never stretches wildly like raw Android WebView bounce.
 */
export function computeElasticOffset(deltaPx, { maxOffset = MAX_OVERSCROLL_PX, damping = DAMPING_DIVISOR } = {}) {
  if (!Number.isFinite(deltaPx) || deltaPx === 0) return 0;
  const sign = deltaPx > 0 ? 1 : -1;
  const abs = Math.abs(deltaPx);
  return sign * maxOffset * (1 - Math.exp(-abs / damping));
}

function isInteractiveDragTarget(target, rootEl) {
  if (!target || typeof target.closest !== 'function') return false;
  if (target.closest('input, textarea, select, [contenteditable="true"], [data-no-overscroll]')) {
    return true;
  }
  // If touch originates inside a nested scrollable container (not rootEl itself), let it scroll naturally
  let node = target;
  while (node && node !== rootEl && node !== document.body && node !== document.documentElement) {
    if (node instanceof HTMLElement) {
      const style = window.getComputedStyle(node);
      const oy = style.overflowY;
      if ((oy === 'auto' || oy === 'scroll') && node.scrollHeight > node.clientHeight + 2) {
        return true;
      }
    }
    node = node.parentElement;
  }
  return false;
}

/**
 * Applies restrained, PiliPlus/iOS-inspired damped rubber-band overscroll to a content wrapper
 * while leaving fixed headers, bottom tabs, and modal frames completely rock-solid.
 *
 * @param {object} options
 * @param {React.RefObject<HTMLElement>} options.contentRef - element to translate3d during boundary pull
 * @param {React.RefObject<HTMLElement>|null} [options.scrollerRef] - scrollable element; omit for window scroll
 * @param {boolean} [options.enabled=true]
 */
export function useElasticOverscroll({ contentRef, scrollerRef = null, enabled = true }) {
  useEffect(() => {
    if (!enabled || typeof window === 'undefined') return undefined;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return undefined;

    const scrollerEl = scrollerRef ? scrollerRef.current : null;
    const contentElAtSetup = contentRef.current;
    const listenTarget = scrollerRef ? scrollerEl : window;
    if (!listenTarget) return undefined;

    let active = false;
    let dragging = false;
    let direction = 0; // +1 pulling down at top, -1 pulling up at bottom
    let startX = 0;
    let startY = 0;
    let anchorY = 0;
    let currentOffset = 0;
    let cleanupTimer = null;

    const getScrollState = () => {
      if (scrollerEl) {
        return {
          top: scrollerEl.scrollTop,
          maxTop: Math.max(0, scrollerEl.scrollHeight - scrollerEl.clientHeight),
        };
      }
      const doc = document.documentElement;
      const top = window.scrollY || doc.scrollTop || 0;
      const maxTop = Math.max(0, doc.scrollHeight - window.innerHeight);
      return { top, maxTop };
    };

    const applyOffset = (px) => {
      const el = contentRef.current;
      if (!el) return;
      if (cleanupTimer) {
        clearTimeout(cleanupTimer);
        cleanupTimer = null;
      }
      currentOffset = px;
      el.style.transition = 'none';
      el.style.willChange = 'transform';
      el.style.transform = `translate3d(0, ${px.toFixed(1)}px, 0)`;
    };

    const springBack = () => {
      const el = contentRef.current;
      active = false;
      dragging = false;
      direction = 0;
      if (!el || Math.abs(currentOffset) < 0.2) {
        currentOffset = 0;
        if (el) {
          el.style.transform = '';
          el.style.transition = '';
          el.style.willChange = '';
        }
        return;
      }
      currentOffset = 0;
      el.style.transition = `transform ${SPRING_BACK_MS}ms ${SPRING_BACK_EASING}`;
      el.style.transform = 'translate3d(0, 0, 0)';
      if (cleanupTimer) clearTimeout(cleanupTimer);
      cleanupTimer = setTimeout(() => {
        if (contentRef.current) {
          contentRef.current.style.transform = '';
          contentRef.current.style.transition = '';
          contentRef.current.style.willChange = '';
        }
        cleanupTimer = null;
      }, SPRING_BACK_MS + 30);
    };

    const onTouchStart = (e) => {
      if (e.touches.length !== 1) {
        if (dragging) springBack();
        active = false;
        return;
      }
      if (!scrollerEl && e.target?.closest?.('[data-side-drawer="true"]')) {
        active = false;
        return;
      }
      if (isInteractiveDragTarget(e.target, scrollerEl)) {
        active = false;
        return;
      }
      const touch = e.touches[0];
      startX = touch.clientX;
      startY = touch.clientY;
      anchorY = touch.clientY;
      active = true;
      dragging = false;
      direction = 0;
    };

    const onTouchMove = (e) => {
      if (!active || e.touches.length !== 1) return;
      const touch = e.touches[0];
      const dx = touch.clientX - startX;
      const dy = touch.clientY - startY;

      if (!dragging) {
        if (Math.abs(dx) > Math.abs(dy) && Math.abs(dx) > ENGAGE_THRESHOLD_PX) {
          active = false;
          return;
        }
        if (Math.abs(dy) < ENGAGE_THRESHOLD_PX) return;

        const { top, maxTop } = getScrollState();
        const atTop = top <= 1;
        const atBottom = top >= maxTop - 1;

        if (atTop && dy > 0) {
          dragging = true;
          direction = 1;
          anchorY = touch.clientY;
        } else if (atBottom && dy < 0) {
          dragging = true;
          direction = -1;
          anchorY = touch.clientY;
        } else {
          return;
        }
      }

      const rawPull = touch.clientY - anchorY;
      // User reversed back into normal scroll direction
      if ((direction === 1 && rawPull <= 0) || (direction === -1 && rawPull >= 0)) {
        if (currentOffset !== 0) {
          applyOffset(0);
        }
        dragging = false;
        direction = 0;
        return;
      }

      const { maxTop } = getScrollState();
      const cap = maxTop > 16 ? MAX_OVERSCROLL_PX : 16;
      applyOffset(computeElasticOffset(rawPull, { maxOffset: cap }));
    };

    const onTouchEnd = () => {
      if (dragging || currentOffset !== 0) {
        springBack();
      } else {
        active = false;
      }
    };

    listenTarget.addEventListener('touchstart', onTouchStart, { passive: true });
    listenTarget.addEventListener('touchmove', onTouchMove, { passive: true });
    listenTarget.addEventListener('touchend', onTouchEnd, { passive: true });
    listenTarget.addEventListener('touchcancel', onTouchEnd, { passive: true });

    return () => {
      if (cleanupTimer) clearTimeout(cleanupTimer);
      listenTarget.removeEventListener('touchstart', onTouchStart);
      listenTarget.removeEventListener('touchmove', onTouchMove);
      listenTarget.removeEventListener('touchend', onTouchEnd);
      listenTarget.removeEventListener('touchcancel', onTouchEnd);
      if (contentElAtSetup) {
        contentElAtSetup.style.transform = '';
        contentElAtSetup.style.transition = '';
        contentElAtSetup.style.willChange = '';
      }
    };
  }, [contentRef, scrollerRef, enabled]);
}
