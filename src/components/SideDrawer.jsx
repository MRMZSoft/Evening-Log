import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { useBackHandler } from '../hooks/useBackHandler';
import { BACK_PRIORITY, isTopBackHandler } from '../utils/backNavigation';

let openDrawerCount = 0;
let savedBodyOverflow = '';

const EXIT_DURATION_MS = 190;

export function SideDrawer({ open, onClose, title, subtitle, children }) {
  const [rendered, setRendered] = useState(open);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  // Keep the last open snapshot while sliding out so drawers whose parent clears state on close
  // (e.g. pendingDeleteItem / selectedDate) do not flash empty during the exit animation.
  const snapshotRef = useRef({ title, subtitle, children });
  if (open) {
    snapshotRef.current = { title, subtitle, children };
  }

  const backIdRef = useBackHandler(open, onClose, {
    priority: BACK_PRIORITY.DRAWER,
    depth: 1,
  });

  useEffect(() => {
    if (open) {
      setRendered(true);
      return undefined;
    }
    if (!rendered) return undefined;
    const timer = setTimeout(() => setRendered(false), EXIT_DURATION_MS);
    return () => clearTimeout(timer);
  }, [open, rendered]);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape' && isTopBackHandler(backIdRef.current)) {
        onCloseRef.current?.();
      }
    };
    window.addEventListener('keydown', onKey);
    if (openDrawerCount === 0) {
      savedBodyOverflow = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
    }
    openDrawerCount += 1;
    return () => {
      window.removeEventListener('keydown', onKey);
      openDrawerCount = Math.max(0, openDrawerCount - 1);
      if (openDrawerCount === 0) {
        document.body.style.overflow = savedBodyOverflow;
      }
    };
  }, [open, backIdRef]);

  const isMounted = open || rendered;
  if (!isMounted || typeof document === 'undefined') return null;

  const isClosing = !open;
  const content = open ? { title, subtitle, children } : snapshotRef.current;

  return createPortal(
    <div className="pointer-events-none fixed inset-0 z-50 h-[100dvh] w-full overflow-clip">
      <div
        className={`absolute inset-0 bg-black/55 ${
          isClosing
            ? 'drawer-backdrop-closing pointer-events-none'
            : 'drawer-backdrop pointer-events-auto'
        }`}
        onClick={isClosing ? undefined : onClose}
      />
      <aside
        className={`absolute inset-y-0 right-0 flex w-[88%] max-w-[25rem] flex-col bg-card pt-[env(safe-area-inset-top)] md:w-[27.5rem] md:max-w-[29rem] md:shadow-2xl ${
          isClosing
            ? 'drawer-panel-closing pointer-events-none'
            : 'drawer-panel pointer-events-auto'
        }`}
      >
        <header className="flex shrink-0 items-start justify-between gap-3 px-4 pb-3 pt-5 md:px-6">
          <div className="min-w-0">
            {content.subtitle && (
              <div className="meta-label text-[0.625rem] text-accent">{content.subtitle}</div>
            )}
            <h3 className="text-base font-semibold text-ink">{content.title}</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="shrink-0 p-1 text-ink-muted transition-colors hover:text-ink"
            aria-label="关闭"
          >
            <X className="h-4 w-4" />
          </button>
        </header>
        <div className="flex-1 overflow-y-auto overscroll-contain px-4 pb-[max(2rem,env(safe-area-inset-bottom))] md:px-6">
          {content.children}
        </div>
      </aside>
    </div>,
    document.body
  );
}
