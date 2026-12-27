import React from 'react';
import { Moon, Terminal } from 'lucide-react';

export function ThemeToggle({ theme, onToggle, compact = false }) {
  const isPrts = theme === 'prts';

  return (
    <button
      type="button"
      onClick={onToggle}
      aria-label={isPrts ? '切换为极简暗夜风' : '切换为 PRTS 终端风'}
      title={isPrts ? '切换为极简暗夜风' : '切换为 PRTS 终端风'}
      className={`theme-btn-ghost inline-flex items-center gap-1.5 text-xs font-medium ${
        compact ? 'px-2.5 py-1.5' : 'px-3 py-2'
      }`}
    >
      {isPrts ? (
        <>
          <Terminal className="h-3.5 w-3.5 text-accent" />
          <span className="meta-label text-[11px] text-accent">PRTS</span>
        </>
      ) : (
        <>
          <Moon className="h-3.5 w-3.5 text-ink-secondary" />
          <span className="text-[11px] text-ink-secondary">极简</span>
        </>
      )}
    </button>
  );
}
