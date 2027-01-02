import { useEffect } from 'react';

const MAX_OVERSCROLL_PX = 56;
const SHORT_PAGE_MAX_OVERSCROLL_PX = 34;
const DAMPING_DIVISOR = 140;
const ENGAGE_THRESHOLD_PX = 4;
const BOUNDARY_TOLERANCE_PX = 4;
const SPRING_BACK_MS = 380;
const SPRING_BACK_EASING = 'cubic-bezier(0.22, 1, 0.36, 1)';
const FLING_MIN_VELOCITY = 0.35; // px/ms
const FLING_MAX_IMPULSE_PX = 20;
const FLING_COOLDOWN_MS = 450;

/**
 * Logarithmic rubber-band curve: clear tactile give on normal boundary pulls,
 * smoothly capped at maxOffset so fixed chrome never distorts.
 */
export function computeElasticOffset(
  deltaPx,
  { maxOffset = MAX_OVERSCROLL_PX, damping = DAMPING_DIVISOR } = {}
) {
  if (!Number.isFinite(deltaPx) || deltaPx === 0) return 0;
  const sign = deltaPx > 0 ? 1 : -1;
  const abs = Math.abs(deltaPx);
  return sign * maxOffset * (1 - Math.exp(-abs / damping));
}

/**
 * Computes damped impact bounce distance when a fast fling hits top/bottom edge.
 */
export function computeFlingImpulse(velocityPxPerMs) {
  if (!Number.isFinite(velocityPxPerMs)) return 0;
  const absV = Math.abs(velocityPxPerMs);
  if (absV < FLING_MIN_VELOCITY) return 0;
  const direction = velocityPxPerMs < 0 ? 1 : -1;
  const magnitude = Math.min(FLING_MAX_IMPULSE_PX, Math.max(7, absV * 13));
  return direction * Math.round(magnitude);
}

/**
 * Pure multi-frame touch drag controller so boundary engagement, reversal,
 * horizontal rejection, and offset math are 100% unit-testable.
 */
export function createElasticPullController() {
  let active = false;
  let dragging = false;
  let direction = 0; // +1 pulling down at top, -1 pulling up at bottom
  let startX = 0;
  let startY = 0;
  let anchorY = 0;
  let currentOffset = 0;

  return {
    isActive: () => active,
    isDragging: () => dragging,
    getOffset: () => currentOffset,

    start(clientX, clientY) {
      startX = clientX;
      startY = clientY;
      anchorY = clientY;
      active = true;
      dragging = false;
      direction = 0;
    },

    move(clientX, clientY, { top, maxTop }) {
      if (!active) {
        return { preventDefault: false, offset: currentOffset, changed: false };
      }

      const dx = clientX - startX;
      const dy = clientY - startY;

      if (!dragging) {
        if (Math.abs(dx) > Math.abs(dy) * 1.1 && Math.abs(dx) > ENGAGE_THRESHOLD_PX) {
          active = false;
          return { preventDefault: false, offset: currentOffset, changed: false };
        }
        if (Math.abs(dy) < ENGAGE_THRESHOLD_PX) {
          return { preventDefault: false, offset: currentOffset, changed: false };
        }

        const atTop = top <= BOUNDARY_TOLERANCE_PX;
        const atBottom = top >= maxTop - BOUNDARY_TOLERANCE_PX;

        if (atTop && dy > 0) {
          dragging = true;
          direction = 1;
          anchorY = clientY;
          return { preventDefault: true, offset: currentOffset, changed: false };
        }
        if (atBottom && dy < 0) {
          dragging = true;
          direction = -1;
          anchorY = clientY;
          return { preventDefault: true, offset: currentOffset, changed: false };
        }
        return { preventDefault: false, offset: currentOffset, changed: false };
      }

      const rawPull = clientY - anchorY;
      if ((direction === 1 && rawPull < 0) || (direction === -1 && rawPull > 0)) {
        const wasNonZero = currentOffset !== 0;
        currentOffset = 0;
        dragging = false;
        direction = 0;
        return { preventDefault: false, offset: 0, changed: wasNonZero };
      }

      const cap = maxTop > 16 ? MAX_OVERSCROLL_PX : SHORT_PAGE_MAX_OVERSCROLL_PX;
      const nextOffset = computeElasticOffset(rawPull, { maxOffset: cap });
      const changed = Math.abs(nextOffset - currentOffset) >= 0.1;
      currentOffset = nextOffset;
      return { preventDefault: true, offset: currentOffset, changed };
    },

    end() {
      const shouldSpring = dragging || Math.abs(currentOffset) >= 0.2;
      active = false;
      dragging = false;
      direction = 0;
      currentOffset = 0;
      return { shouldSpring };
    },
  };
}

function isInteractiveDragTarget(target, rootEl) {
  if (!target || typeof target.closest !== 'function') return false;
  if (target.closest('input, textarea, select, [contenteditable="true"], [data-no-overscroll]')) {
    return true;
  }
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
 * Applies restrained, native-feel damped rubber-band overscroll + fling edge cushion
 * to a content wrapper while keeping fixed headers and bottom tabs completely solid.
 */
export function useElasticOverscroll({ contentRef, scrollerRef = null, enabled = true }) {
  useEffect(() => {
    if (!enabled || typeof window === 'undefined') return undefined;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return undefined;

    const scrollerEl = scrollerRef ? scrollerRef.current : null;
    const contentElAtSetup = contentRef.current;
    const listenTarget = scrollerRef ? scrollerEl : window;
    if (!listenTarget) return undefined;

    const pull = createElasticPullController();
    let cleanupTimer = null;
    let flingTimer = null;

    // Velocity tracking for momentum fling impact bounce
    let lastScrollTop = 0;
    let lastScrollTs = 0;
    let lastVelocity = 0;
    let lastFlingBounceAt = 0;

    const getScrollState = () => {
      if (scrollerEl) {
        return {
          top: scrollerEl.scrollTop,
          maxTop: Math.max(0, scrollerEl.scrollHeight - scrollerEl.clientHeight),
        };
      }
      const doc = document.documentElement;
      const body = document.body;
      const scrollHeight = Math.max(doc.scrollHeight, body ? body.scrollHeight : 0);
      const top = window.scrollY || doc.scrollTop || (body ? body.scrollTop : 0) || 0;
      const maxTop = Math.max(0, scrollHeight - window.innerHeight);
      return { top, maxTop };
    };

    const clearTimers = () => {
      if (cleanupTimer) {
        clearTimeout(cleanupTimer);
        cleanupTimer = null;
      }
      if (flingTimer) {
        clearTimeout(flingTimer);
        flingTimer = null;
      }
    };

    const applyOffset = (px) => {
      const el = contentRef.current;
      if (!el) return;
      clearTimers();
      el.style.transition = 'none';
      el.style.willChange = 'transform';
      el.style.transform = `translate3d(0, ${px.toFixed(1)}px, 0)`;
    };

    const springBack = () => {
      const el = contentRef.current;
      if (!el) return;
      el.style.transition = `transform ${SPRING_BACK_MS}ms ${SPRING_BACK_EASING}`;
      el.style.transform = 'translate3d(0, 0, 0)';
      clearTimers();
      cleanupTimer = setTimeout(() => {
        if (contentRef.current) {
          contentRef.current.style.transform = '';
          contentRef.current.style.transition = '';
          contentRef.current.style.willChange = '';
        }
        cleanupTimer = null;
      }, SPRING_BACK_MS + 30);
    };

    const triggerFlingBounce = (impulsePx) => {
      const el = contentRef.current;
      if (!el || !impulsePx) return;
      clearTimers();
      el.style.willChange = 'transform';
      el.style.transition = 'transform 110ms cubic-bezier(0.22, 1, 0.36, 1)';
      el.style.transform = `translate3d(0, ${impulsePx}px, 0)`;
      flingTimer = setTimeout(() => {
        flingTimer = null;
        springBack();
      }, 115);
    };

    const onTouchStart = (e) => {
      if (e.touches.length !== 1) {
        const { shouldSpring } = pull.end();
        if (shouldSpring) springBack();
        return;
      }
      if (!scrollerEl && e.target?.closest?.('[data-side-drawer="true"]')) {
        pull.end();
        return;
      }
      if (isInteractiveDragTarget(e.target, scrollerEl)) {
        pull.end();
        return;
      }
      const touch = e.touches[0];
      pull.start(touch.clientX, touch.clientY);
      const { top } = getScrollState();
      lastScrollTop = top;
      lastScrollTs = performance.now();
      lastVelocity = 0;
    };

    const onTouchMove = (e) => {
      if (!pull.isActive() || e.touches.length !== 1) return;
      const touch = e.touches[0];
      const step = pull.move(touch.clientX, touch.clientY, getScrollState());
      if (step.preventDefault && e.cancelable) {
        e.preventDefault();
      }
      if (step.changed) {
        applyOffset(step.offset);
      }
    };

    const onTouchEnd = () => {
      const { shouldSpring } = pull.end();
      if (shouldSpring) {
        springBack();
      }
    };

    const onScroll = () => {
      const now = performance.now();
      const { top, maxTop } = getScrollState();
      if (maxTop <= 16) {
        lastScrollTop = top;
        lastScrollTs = now;
        return;
      }

      const dt = now - lastScrollTs;
      if (dt > 0 && dt < 220) {
        const instantV = (top - lastScrollTop) / dt;
        if (Math.abs(instantV) > 0.05) {
          lastVelocity = instantV;
        }
      }

      const hitTopFromBelow = lastScrollTop > 4 && top <= 1 && lastVelocity < -FLING_MIN_VELOCITY;
      const hitBottomFromAbove =
        lastScrollTop < maxTop - 4 &&
        top >= maxTop - BOUNDARY_TOLERANCE_PX &&
        lastVelocity > FLING_MIN_VELOCITY;

      if (!pull.isDragging() && !pull.isActive() && now - lastFlingBounceAt > FLING_COOLDOWN_MS) {
        if (hitTopFromBelow || hitBottomFromAbove) {
          const impulse = computeFlingImpulse(lastVelocity);
          if (impulse !== 0) {
            lastFlingBounceAt = now;
            lastVelocity = 0;
            triggerFlingBounce(impulse);
          }
        }
      }

      lastScrollTop = top;
      lastScrollTs = now;
    };

    listenTarget.addEventListener('touchstart', onTouchStart, { passive: true });
    listenTarget.addEventListener('touchmove', onTouchMove, { passive: false });
    listenTarget.addEventListener('touchend', onTouchEnd, { passive: true });
    listenTarget.addEventListener('touchcancel', onTouchEnd, { passive: true });
    listenTarget.addEventListener('scroll', onScroll, { passive: true });

    return () => {
      clearTimers();
      listenTarget.removeEventListener('touchstart', onTouchStart);
      listenTarget.removeEventListener('touchmove', onTouchMove);
      listenTarget.removeEventListener('touchend', onTouchEnd);
      listenTarget.removeEventListener('touchcancel', onTouchEnd);
      listenTarget.removeEventListener('scroll', onScroll);
      if (contentElAtSetup) {
        contentElAtSetup.style.transform = '';
        contentElAtSetup.style.transition = '';
        contentElAtSetup.style.willChange = '';
      }
    };
  }, [contentRef, scrollerRef, enabled]);
}
