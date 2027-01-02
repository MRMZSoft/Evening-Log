import React, { useEffect, useRef } from 'react';

const MIN_THUMB_HEIGHT_PX = 28;
const MAX_THUMB_RATIO = 0.52;
const FADE_OUT_DELAY_MS = 650;

/**
 * Pure thumb geometry helper for the ultra-subtle overlay scroll indicator.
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
  const height = Math.max(MIN_THUMB_HEIGHT_PX, Math.min(trackHeight * MAX_THUMB_RATIO, trackHeight * ratio));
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
 * Hair-thin (2.5px) auto-fading overlay scrollbar:
 * completely invisible at rest, softly fades in while scrolling, then fades out cleanly.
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
        scrollTop = window.scrollY || doc.scrollTop || 0;
        scrollHeight = doc.scrollHeight;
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
        thumb.style.opacity = '1';
        if (hideTimer) clearTimeout(hideTimer);
        hideTimer = setTimeout(() => {
          if (thumbRef.current) {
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
      className={`pointer-events-none z-[25] w-[3px] ${className}`}
    >
      <div
        ref={thumbRef}
        className="subtle-scroll-thumb w-[2.5px] rounded-full opacity-0 transition-opacity duration-300"
      />
    </div>
  );
}
