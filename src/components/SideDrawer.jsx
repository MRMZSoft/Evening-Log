import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { useBackHandler } from '../hooks/useBackHandler';
import { BACK_PRIORITY, isTopBackHandler } from '../utils/backNavigation';

let openDrawerCount = 0;
let savedBodyOverflow = '';

export function SideDrawer({ open, onClose, title, subtitle, children }) {
  const backIdRef = useBackHandler(open, onClose, {
    priority: BACK_PRIORITY.DRAWER,
    depth: 1,
  });

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape' && isTopBackHandler(backIdRef.current)) {
        onClose();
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
  }, [open, onClose, backIdRef]);

  if (!open || typeof document === 'undefined') return null;

  return createPortal(
    <div className="pointer-events-none fixed inset-y-0 left-1/2 z-50 h-[100dvh] w-full max-w-[480px] -translate-x-1/2 overflow-hidden">
      <div
        className="drawer-backdrop pointer-events-auto absolute inset-0 bg-black/55"
        onClick={onClose}
      />
      <aside className="drawer-panel pointer-events-auto absolute inset-y-0 right-0 flex w-[86%] max-w-[360px] flex-col bg-card pt-[env(safe-area-inset-top)]">
        <header className="flex shrink-0 items-start justify-between gap-3 px-5 pb-3 pt-5">
          <div className="min-w-0">
            {subtitle && <div className="meta-label text-[10px] text-accent">{subtitle}</div>}
            <h3 className="text-base font-semibold text-ink">{title}</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-ink-muted transition-colors hover:text-ink"
            aria-label="关闭"
          >
            <X className="h-4 w-4" />
          </button>
        </header>
        <div className="flex-1 overflow-y-auto overscroll-contain px-5 pb-[max(2rem,env(safe-area-inset-bottom))]">
          {children}
        </div>
      </aside>
    </div>,
    document.body
  );
}
