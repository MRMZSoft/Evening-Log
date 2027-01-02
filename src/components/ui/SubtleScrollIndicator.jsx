import React, { useEffect, useRef } from 'react';

const MIN_THUMB_HEIGHT_PX = 34;
const MAX_THUMB_RATIO = 0.52;
const FADE_OUT_DELAY_MS = 850;

/**
 * Pure thumb geometry helper for the subtle auto-fading overlay scroll indicator.
 */
export function computeScrollThumbMetrics({ scrollTop, scrollHeight, clientHeight, trackHeight }) {
  if (
    !Number.isFinite(scrollHeight) ||
    !Number.isFinite(clientHeight) ||
    !Number.isFinite(trackHeight) ||
    trackHeight <= 0 ||
    scrollHeight <= clientHeight + 8
  ) {
    return { visible: false, height: 0, offset: 0 };
  }

  const ratio = Math.min(MAX_THUMB_RATIO, Math.max(0.08, clientHeight / scrollHeight));
  const height = Math.max(
    MIN_THUMB_HEIGHT_PX,
    Math.min(trackHeight * MAX_THUMB_RATIO, trackHeight * ratio)
  );
  const maxScroll = Math.max(1, scrollHeight - clientHeight);
  const progress = Math.min(1, Math.max(0, (Number(scrollTop) || 0) / maxScroll));
  const offset = progress * Math.max(0, trackHeight - height);

  return {
    visible: true,
    height: Math.round(height),
    offset: Math.round(offset),
  };
}

/**
 * Refined 3px auto-fading overlay scrollbar:
 * invisible at rest so it never steals focus, smoothly fades in while scrolling,
 * and softly dissolves 850ms after scrolling stops.
 */
export function SubtleScrollIndicator({ scrollerRef = null, className = '' }) {
  const trackRef = useRef(null);
  const thumbRef = useRef(null);

  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    const scrollerEl = scrollerRef ? scrollerRef.current : null;
    const listenTarget = scrollerRef ? scrollerEl : window;
    if (!listenTarget) return undefined;

    let rafId = 0;
    let hideTimer = null;

    const update = (reveal) => {
      const track = trackRef.current;
      const thumb = thumbRef.current;
      if (!track || !thumb) return;

      const trackHeight = track.clientHeight;
      let scrollTop;
      let scrollHeight;
      let clientHeight;

      if (scrollerEl) {
        scrollTop = scrollerEl.scrollTop;
        scrollHeight = scrollerEl.scrollHeight;
        clientHeight = scrollerEl.clientHeight;
      } else {
        const doc = document.documentElement;
        const body = document.body;
        scrollTop = window.scrollY || doc.scrollTop || (body ? body.scrollTop : 0) || 0;
        scrollHeight = Math.max(doc.scrollHeight, body ? body.scrollHeight : 0);
        clientHeight = window.innerHeight;
      }

      const metrics = computeScrollThumbMetrics({
        scrollTop,
        scrollHeight,
        clientHeight,
        trackHeight,
      });

      if (!metrics.visible) {
        thumb.style.opacity = '0';
        return;
      }

      thumb.style.height = `${metrics.height}px`;
      thumb.style.transform = `translate3d(0, ${metrics.offset}px, 0)`;

      if (reveal) {
        thumb.style.transitionDuration = '120ms';
        thumb.style.opacity = '1';
        if (hideTimer) clearTimeout(hideTimer);
        hideTimer = setTimeout(() => {
          if (thumbRef.current) {
            thumbRef.current.style.transitionDuration = '450ms';
            thumbRef.current.style.opacity = '0';
          }
          hideTimer = null;
        }, FADE_OUT_DELAY_MS);
      }
    };

    const onScroll = () => {
      if (rafId) return;
      rafId = window.requestAnimationFrame(() => {
        rafId = 0;
        update(true);
      });
    };

    const onResize = () => update(false);

    listenTarget.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onResize, { passive: true });

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      if (hideTimer) clearTimeout(hideTimer);
      listenTarget.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onResize);
    };
  }, [scrollerRef]);

  return (
    <div
      ref={trackRef}
      aria-hidden="true"
      className={`pointer-events-none z-[35] w-[3px] ${className}`}
    >
      <div
        ref={thumbRef}
        className="subtle-scroll-thumb w-[3px] rounded-full opacity-0 transition-opacity ease-out"
      />
    </div>
  );
}
