import React from 'react';
import { Moon, Terminal } from 'lucide-react';

export function ThemeToggle({
  theme,
  onToggle,
  onSelectTheme,
  compact = false,
  sidebarMode = false,
}) {
  const isPrts = theme === 'prts';

  const handleSelect = (target) => {
    if (target === theme) return;
    if (onSelectTheme) {
      onSelectTheme(target);
    } else {
      onToggle?.();
    }
  };

  if (sidebarMode) {
    return (
      <div
        role="group"
        aria-label="切换主题风格"
        className="flex flex-col gap-1 rounded-xl border border-line-subtle bg-card p-1 lg:grid lg:w-full lg:grid-cols-2 lg:gap-1"
      >
        <button
          type="button"
          onClick={() => handleSelect('minimal')}
          aria-pressed={!isPrts}
          title="极简暗夜风"
          className={`flex h-8 w-8 items-center justify-center gap-1.5 rounded-lg text-[0.6875rem] transition-all lg:h-auto lg:w-auto lg:px-2 lg:py-1.5 ${
            !isPrts
              ? 'bg-card-elevated font-medium text-ink shadow-sm'
              : 'text-ink-muted hover:text-ink-secondary'
          }`}
        >
          <Moon className="h-3.5 w-3.5 shrink-0" />
          <span className="hidden lg:inline">极简</span>
        </button>

        <button
          type="button"
          onClick={() => handleSelect('prts')}
          aria-pressed={isPrts}
          title="PRTS 终端风"
          className={`flex h-8 w-8 items-center justify-center gap-1.5 rounded-lg text-[0.6875rem] transition-all lg:h-auto lg:w-auto lg:px-2 lg:py-1.5 ${
            isPrts
              ? 'bg-accent font-semibold text-accent-ink shadow-sm'
              : 'text-ink-muted hover:text-ink-secondary'
          }`}
        >
          <Terminal className="h-3.5 w-3.5 shrink-0" />
          <span className="meta-label hidden lg:inline">PRTS</span>
        </button>
      </div>
    );
  }

  return (
    <div
      role="group"
      aria-label="切换主题风格"
      className="inline-flex items-center gap-0.5 rounded-xl border border-line-subtle bg-card p-0.5"
    >
      <button
        type="button"
        onClick={() => handleSelect('minimal')}
        aria-pressed={!isPrts}
        title="切换为极简暗夜风"
        className={`inline-flex items-center gap-1 rounded-[10px] transition-all ${
          compact ? 'px-2 py-1 text-[0.6875rem]' : 'px-2.5 py-1.5 text-xs'
        } ${
          !isPrts
            ? 'bg-card-elevated font-medium text-ink shadow-sm'
            : 'text-ink-muted hover:text-ink-secondary'
        }`}
      >
        <Moon className="h-3 w-3 shrink-0" />
        <span>极简</span>
      </button>

      <button
        type="button"
        onClick={() => handleSelect('prts')}
        aria-pressed={isPrts}
        title="切换为 PRTS 终端风"
        className={`inline-flex items-center gap-1 rounded-[10px] transition-all ${
          compact ? 'px-2 py-1 text-[0.6875rem]' : 'px-2.5 py-1.5 text-xs'
        } ${
          isPrts
            ? 'bg-accent font-semibold text-accent-ink shadow-sm'
            : 'text-ink-muted hover:text-ink-secondary'
        }`}
      >
        <Terminal className="h-3 w-3 shrink-0" />
        <span className="meta-label">PRTS</span>
      </button>
    </div>
  );
}
