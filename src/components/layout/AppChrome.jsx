import React, { useRef } from 'react';
import {
  AlertTriangle,
  BookOpen,
  CalendarClock,
  Download,
  PenLine,
  Radio,
  Settings,
} from 'lucide-react';
import { ThemeToggle } from '@/components/ui/ThemeToggle';
import { RhodesMark } from '@/components/ui/RhodesMark';
import { SubtleScrollIndicator } from '@/components/ui/SubtleScrollIndicator';

export const NAV_ITEMS = [
  { id: 'record', label: '记录', prts: '作战记录', code: 'LOG', icon: PenLine },
  { id: 'schedule', label: '日程', prts: '行动排期', code: 'OPS', icon: CalendarClock },
  { id: 'broadcast', label: '播报', prts: '通讯广播', code: 'COM', icon: Radio },
  { id: 'history', label: '历史', prts: '档案库', code: 'ARC', icon: BookOpen },
  { id: 'settings', label: '设置', prts: '终端设定', code: 'CFG', icon: Settings },
];

const SIDEBAR_MAIN_NAV = NAV_ITEMS.filter((item) => item.id !== 'settings');
const SETTINGS_NAV_ITEM = NAV_ITEMS.find((item) => item.id === 'settings');

export function ExitToast({ visible, theme }) {
  if (!visible) return null;
  return (
    <div
      role="status"
      aria-live="polite"
      className="pointer-events-none fixed inset-x-0 bottom-[calc(6rem+var(--safe-bottom))] z-[60] flex justify-center px-4"
    >
      <div className="animate-soft-in whitespace-nowrap rounded-full border border-line bg-card-elevated/95 px-4 py-2 text-xs text-ink shadow-lg backdrop-blur-md">
        {theme === 'prts' ? '再按一次返回退出终端' : '再按一次返回退出应用'}
      </div>
    </div>
  );
}

export function CorruptedStateView({
  corruptedState,
  exitToastVisible,
  theme,
  onExportRaw,
  onResetCorrupted,
}) {
  return (
    <div className="flex min-h-[100dvh] w-full items-center justify-center px-5 pb-[calc(2.5rem+var(--safe-bottom))] pt-[calc(2.5rem+var(--safe-top))]">
      <SubtleScrollIndicator className="fixed bottom-[calc(4.75rem+var(--safe-bottom))] right-[4px] top-[calc(var(--safe-top)+4.25rem)] md:bottom-3 md:top-3" />
      <ExitToast visible={exitToastVisible} theme={theme} />
      <div className="surface-card w-full max-w-[28.75rem] space-y-4 p-5 text-xs md:p-6">
        <div className="flex items-start gap-3">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-danger" />
          <div className="space-y-1">
            <h1 className="text-base font-semibold text-ink">检测到本地存储数据异常</h1>
            <p className="leading-relaxed text-ink-secondary">
              为了防止覆盖你的历史日记，应用已暂停自动写入并保留了原始数据副本。建议先导出原始数据，再选择初始化。
            </p>
          </div>
        </div>

        {corruptedState.error && (
          <div className="rounded-xl bg-card-elevated px-3 py-2 font-mono text-[0.6875rem] leading-relaxed text-ink-muted break-all">
            {corruptedState.error}
          </div>
        )}

        {corruptedState.exported && (
          <div className="rounded-lg bg-ok/10 px-3 py-2 text-ok">
            已导出原始损坏数据文件，请妥善保存以便后续修复。
          </div>
        )}

        <div className="space-y-2 pt-1">
          <button
            type="button"
            onClick={onExportRaw}
            className="theme-btn-primary flex w-full items-center justify-center gap-2 py-2.5 text-xs"
          >
            <Download className="h-3.5 w-3.5" />
            <span>导出原始损坏数据</span>
          </button>
          <button
            type="button"
            onClick={onResetCorrupted}
            className="theme-btn-ghost w-full py-2.5 text-xs text-danger"
          >
            忽略并初始化为默认状态
          </button>
        </div>
      </div>
    </div>
  );
}

export function DesktopSidebar({
  theme,
  activeTab,
  onNavigateTab,
  onToggleTheme,
  onSelectTheme,
}) {
  const isPrts = theme === 'prts';
  const lastSidebarMainIndexRef = useRef(0);
  const sidebarMainIndex = SIDEBAR_MAIN_NAV.findIndex((item) => item.id === activeTab);
  if (sidebarMainIndex >= 0) {
    lastSidebarMainIndexRef.current = sidebarMainIndex;
  }
  const trackedSidebarIndex =
    sidebarMainIndex >= 0 ? sidebarMainIndex : lastSidebarMainIndexRef.current;

  return (
    <aside
      className={`hidden md:sticky md:top-0 md:flex md:h-[100dvh] md:w-[4.75rem] md:shrink-0 md:flex-col md:justify-between md:px-2.5 md:pb-[calc(1.25rem+var(--safe-bottom))] md:pt-[calc(1.25rem+var(--safe-top))] lg:w-[14.5rem] lg:px-4 ${
        isPrts ? 'md:border-r md:border-line' : 'md:border-r md:border-white/[0.05]'
      } bg-bg/95`}
    >
      <div className="space-y-5">
        <div className="flex items-center justify-center lg:justify-start lg:px-2">
          {isPrts ? (
            <div className="flex items-center gap-2.5">
              <RhodesMark size={28} />
              <div className="hidden leading-tight lg:block">
                <div className="meta-label text-xs font-bold tracking-widest text-ink">
                  RHODES<span className="mx-1 text-accent">//</span>PRTS
                </div>
                <div className="flex items-center gap-1.5 text-[0.625rem] text-ink-muted">
                  <span className="prts-online" />
                  终端已连接
                </div>
              </div>
            </div>
          ) : (
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-accent-soft text-accent">
                <Radio className="h-4 w-4" />
              </div>
              <div className="hidden leading-tight lg:block">
                <div className="text-sm font-semibold tracking-wide text-ink">晚间简报</div>
                <div className="text-[0.625rem] text-ink-muted">Evening Log</div>
              </div>
            </div>
          )}
        </div>

        <nav className="relative flex flex-col gap-1" aria-label="主导航">
          {isPrts && (
            <span
              aria-hidden="true"
              style={{
                transform: `translateY(calc(${trackedSidebarIndex} * 2.75rem))`,
              }}
              className="pointer-events-none absolute left-1.5 top-0 z-10 flex h-10 items-center transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
            >
              <span
                className={`h-4 w-[3px] rounded-full bg-accent/90 shadow-[0_0_8px_rgba(34,187,255,0.55)] transition-[transform,opacity] duration-200 ${
                  sidebarMainIndex >= 0 ? 'scale-y-100 opacity-100' : 'scale-y-50 opacity-0'
                }`}
              />
            </span>
          )}
          {SIDEBAR_MAIN_NAV.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigateTab(item.id)}
                title={isPrts ? item.prts : item.label}
                className={`relative flex h-10 items-center justify-center gap-3 rounded-xl px-2.5 text-xs transition-colors duration-200 lg:justify-start lg:pl-4 lg:pr-3 ${
                  active
                    ? isPrts
                      ? 'bg-accent-soft font-medium text-accent ring-1 ring-inset ring-accent/25'
                      : 'bg-accent-soft font-medium text-accent'
                    : 'text-ink-muted hover:bg-card hover:text-ink'
                }`}
              >
                <Icon
                  className="h-[1.125rem] w-[1.125rem] shrink-0"
                  strokeWidth={active ? 2.2 : 1.75}
                />
                <span className="hidden lg:inline">{isPrts ? item.prts : item.label}</span>
                {isPrts && (
                  <span className="meta-label ml-auto hidden text-[0.5625rem] opacity-60 lg:inline">
                    {item.code}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </div>

      {/* Bottom utility cluster: Settings + Theme Switcher */}
      <div className="flex flex-col items-center gap-2.5 border-t border-line-subtle pt-3 lg:items-stretch">
        {SETTINGS_NAV_ITEM &&
          (() => {
            const Icon = SETTINGS_NAV_ITEM.icon;
            const active = activeTab === SETTINGS_NAV_ITEM.id;
            return (
              <button
                type="button"
                onClick={() => onNavigateTab(SETTINGS_NAV_ITEM.id)}
                title={isPrts ? SETTINGS_NAV_ITEM.prts : SETTINGS_NAV_ITEM.label}
                className={`relative flex h-10 w-full items-center justify-center gap-3 rounded-xl px-2.5 text-xs transition-colors duration-200 lg:justify-start lg:pl-4 lg:pr-3 ${
                  active
                    ? isPrts
                      ? 'bg-accent-soft font-medium text-accent ring-1 ring-inset ring-accent/25'
                      : 'bg-accent-soft font-medium text-accent'
                    : 'text-ink-muted hover:bg-card hover:text-ink'
                }`}
              >
                {isPrts && (
                  <span
                    aria-hidden="true"
                    className={`pointer-events-none absolute left-1.5 top-1/2 h-4 w-[3px] -translate-y-1/2 rounded-full bg-accent/90 shadow-[0_0_8px_rgba(34,187,255,0.55)] transition-[transform,opacity] duration-200 ${
                      active ? 'scale-y-100 opacity-100' : 'scale-y-50 opacity-0'
                    }`}
                  />
                )}
                <Icon
                  className="h-[1.125rem] w-[1.125rem] shrink-0"
                  strokeWidth={active ? 2.2 : 1.75}
                />
                <span className="hidden lg:inline">
                  {isPrts ? SETTINGS_NAV_ITEM.prts : SETTINGS_NAV_ITEM.label}
                </span>
                {isPrts && (
                  <span className="meta-label ml-auto hidden text-[0.5625rem] opacity-60 lg:inline">
                    {SETTINGS_NAV_ITEM.code}
                  </span>
                )}
              </button>
            );
          })()}

        <ThemeToggle
          theme={theme}
          onToggle={onToggleTheme}
          onSelectTheme={onSelectTheme}
          sidebarMode
        />
      </div>
    </aside>
  );
}

export function MobileTopHeader({ theme, onToggleTheme, onSelectTheme }) {
  const isPrts = theme === 'prts';
  return (
    <header className="top-safe-header sticky top-0 z-20 w-full bg-bg/92 backdrop-blur-md md:hidden">
      <div className="mx-auto flex w-full max-w-[680px] items-center justify-between px-5 py-3.5">
        <div className="flex items-center gap-2">
          {isPrts ? (
            <>
              <RhodesMark size={28} />
              <div className="leading-tight">
                <div className="meta-label text-xs font-bold tracking-widest text-ink">
                  RHODES ISLAND<span className="mx-1 text-accent">//</span>PRTS
                </div>
                <div className="flex items-center gap-1.5 text-[0.625rem] text-ink-muted">
                  <span className="prts-online" />
                  罗德岛终端 · 已连接
                </div>
              </div>
            </>
          ) : (
            <span className="text-sm font-medium tracking-wide text-ink">晚间简报</span>
          )}
        </div>

        <ThemeToggle
          theme={theme}
          onToggle={onToggleTheme}
          onSelectTheme={onSelectTheme}
          compact
        />
      </div>
      {isPrts && <div className="prts-stripe w-full" />}
    </header>
  );
}

export function AppStatusBanners({
  storageWarning,
  draftRestored,
  activeTab,
  onExportBackup,
  onDismissWarning,
  onDiscardDraft,
  onDismissDraftRestored,
}) {
  return (
    <>
      {storageWarning && (
        <div className="flex flex-wrap items-center justify-between gap-2 bg-danger/15 px-4 py-2 text-[0.6875rem] text-danger">
          <span>{storageWarning}</span>
          <div className="flex shrink-0 items-center gap-3">
            <button type="button" onClick={onExportBackup} className="font-medium underline">
              导出备份
            </button>
            <button type="button" onClick={onDismissWarning} className="underline opacity-80">
              知道了
            </button>
          </div>
        </div>
      )}
      {draftRestored && activeTab === 'record' && (
        <div className="flex flex-wrap items-center justify-between gap-2 bg-accent-soft px-4 py-2 text-[0.6875rem] text-accent">
          <span>已自动恢复上次未保存的草稿。</span>
          <div className="flex shrink-0 items-center gap-3">
            <button
              type="button"
              onClick={onDiscardDraft}
              className="underline opacity-85 hover:opacity-100"
            >
              丢弃草稿
            </button>
            <button
              type="button"
              onClick={onDismissDraftRestored}
              className="font-medium underline"
            >
              知道了
            </button>
          </div>
        </div>
      )}
    </>
  );
}

export function MobileBottomNav({ theme, activeTab, virtualKeyboardOpen, onNavigateTab }) {
  const isPrts = theme === 'prts';
  const activeNavIndex = Math.max(
    0,
    NAV_ITEMS.findIndex((item) => item.id === activeTab)
  );

  return (
    <nav
      className={`bottom-safe-nav fixed inset-x-0 bottom-0 z-30 w-full bg-bg/92 px-3 pt-2 backdrop-blur-md md:hidden ${
        virtualKeyboardOpen ? 'hidden' : ''
      } ${isPrts ? 'border-t border-line' : 'border-t border-white/[0.04]'}`}
    >
      <div className="relative mx-auto grid w-full max-w-[560px] grid-cols-5">
        {isPrts && (
          <span
            aria-hidden="true"
            style={{
              transform: `translateX(${activeNavIndex * 100}%)`,
            }}
            className="pointer-events-none absolute left-0 top-0 flex w-1/5 justify-center transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
          >
            <span className="h-[2.5px] w-7 rounded-full bg-accent/90 shadow-[0_0_8px_rgba(34,187,255,0.6)]" />
          </span>
        )}
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onNavigateTab(item.id)}
              className={`relative flex flex-col items-center justify-center gap-1 py-2 text-[0.6875rem] transition-colors duration-200 ${
                active ? 'text-accent' : 'text-ink-muted hover:text-ink-secondary'
              }`}
            >
              <Icon
                className="h-[1.125rem] w-[1.125rem]"
                strokeWidth={active ? 2.2 : 1.75}
              />
              <span className={isPrts ? 'meta-label text-[0.625rem]' : 'font-medium'}>
                {isPrts ? item.prts : item.label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
