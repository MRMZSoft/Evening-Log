import React, { useMemo, useState } from 'react';
import {
  CalendarHeart,
  Check,
  ChevronDown,
  Footprints,
  Headphones,
  Hourglass,
  Loader2,
  MoonStar,
  Plus,
  Radio,
  Save,
  SlidersHorizontal,
  Smartphone,
  Sparkles,
  Tag,
  X,
} from 'lucide-react';
import { TodayTasksPrompt } from '@/components/features/TodayTasksPrompt';
import { DailyQuoteCard } from '@/components/features/DailyQuoteCard';
import { FragmentNotesCard } from '@/components/features/FragmentNotesCard';
import { Collapsible } from '@/components/ui/Collapsible';
import { formatMinutesCompact, formatMinutesDisplay } from '@/services/deviceInsights';
import { hapticSliderTick } from '@/utils/haptics';
import {
  formatDateDisplay,
  formatTimeShort,
  getStatusLabel,
  getTimeGreeting,
  getTodayKey,
  parseDateKey,
} from '@/utils/date';
import {
  formatOffsetLabel,
  getNearestAnniversary,
  getTodayLunarLabel,
  getUpcomingCalendarEvents,
} from '@/utils/calendarEvents';

export function RecordView({
  theme,
  userName,
  restTime,
  entry,
  bodyTagsPool,
  anniversaries = [],
  todayUncompletedTasks = [],
  quoteConfig,
  deviceInsights,
  dueCapsules = [],
  capsuleCount = 0,
  achievements,
  zeroInputLoading = false,
  onZeroInputBriefing,
  onOpenCapsules,
  onManualCheckIn,
  onFragmentsChange,
  onQuoteChange,
  quickNoteFocusSignal = 0,
  onConsumedQuickNoteFocus,
  onUpdateEntry,
  onSaveEntry,
  onAddBodyTag,
  onToggleSchedule,
  onGoSchedule,
  onOpenAnniversaries,
  onGoBroadcast,
  onBackToToday,
  savedFlash,
  saveError = '',
}) {
  const isPrts = theme === 'prts';
  const isToday = entry.date === getTodayKey();
  const max = isPrts ? 135 : 100;
  const statusVal = Math.min(max, Math.max(0, Number(entry.statusValue) || 0));
  const progressPct = `${(statusVal / max) * 100}%`;
  const minutesToFull = (max - statusVal) * 6; // 明日方舟：每 6 分钟恢复 1 点理智
  const fullAt = new Date(Date.now() + minutesToFull * 60000);
  const recoveryText =
    minutesToFull > 0
      ? `回满 ${String(fullAt.getHours()).padStart(2, '0')}:${String(fullAt.getMinutes()).padStart(2, '0')}${
          fullAt.getDate() !== new Date().getDate() ? ' 次日' : ''
        } · ${Math.floor(minutesToFull / 60)}h${minutesToFull % 60}m`
      : '已回满';
  const statusMeta = getStatusLabel(statusVal, max, theme);
  const greeting = getTimeGreeting(theme);
  const displayName = userName?.trim() || (isPrts ? '博士' : '');

  const [detailsOpen, setDetailsOpen] = useState(false);
  const [addingTag, setAddingTag] = useState(false);
  const [newTagText, setNewTagText] = useState('');
  const [usageExpanded, setUsageExpanded] = useState(false);

  const usageStats = deviceInsights?.usageStats;
  const dailySong = entry.dailySong || { title: '', artist: '', count: 0 };

  const todayStr = getTodayKey();
  const { lunarLabel, topEvents, nearestAnn } = useMemo(() => {
    const now = parseDateKey(todayStr);
    const events = getUpcomingCalendarEvents(now, anniversaries, 3);
    const nearest = getNearestAnniversary(now, anniversaries, 30);
    return {
      lunarLabel: getTodayLunarLabel(now),
      topEvents: events.slice(0, 2),
      nearestAnn:
        nearest && !events.some((e) => e.kind === 'anniversary' && e.name === nearest.name)
          ? nearest
          : null,
    };
  }, [todayStr, anniversaries]);

  const toggleTag = (tag) => {
    const exists = entry.bodyTags.includes(tag);
    const next = exists
      ? entry.bodyTags.filter((t) => t !== tag)
      : [...entry.bodyTags, tag];
    onUpdateEntry({ bodyTags: next });
  };

  const handleConfirmAddTag = () => {
    const trimmed = newTagText.trim();
    if (!trimmed) {
      setAddingTag(false);
      return;
    }
    onAddBodyTag(trimmed);
    if (!entry.bodyTags.includes(trimmed)) {
      onUpdateEntry({ bodyTags: [...entry.bodyTags, trimmed] });
    }
    setNewTagText('');
    setAddingTag(false);
  };

  const bumpSteps = (delta) => {
    const current = Math.max(0, Number(entry.steps) || 0);
    onUpdateEntry({ steps: String(current + delta) });
  };

  const diaryLength = (entry.diary || '').trim().length;
  const hasAnyDetail = Boolean(
    entry.steps ||
      entry.sleepHours ||
      entry.bodyTags.length > 0 ||
      dailySong.title?.trim() ||
      (usageStats?.granted && usageStats.totalMinutes > 0)
  );

  return (
    <div className="animate-soft-in view-safe-pb space-y-4 px-5 pt-2">
      {/* Compact Header */}
      <section className="space-y-2 pt-1">
        <div className="flex items-center justify-between text-xs text-ink-muted">
          <div className="flex items-center gap-2">
            <span className="meta-label">{formatDateDisplay(entry.date, theme)}</span>
            {!isToday && onBackToToday && (
              <button
                type="button"
                onClick={onBackToToday}
                className="meta-label rounded bg-accent-soft px-1.5 py-0.5 text-[0.625rem] text-accent"
              >
                返回今天
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            {/* Compact Low-Anxiety Check-In Pill */}
            {(() => {
              const checkIns = achievements?.checkIns || { dates: [], totalDays: 0 };
              const done = checkIns.dates?.includes(todayStr);
              return (
                <button
                  type="button"
                  onClick={() => {
                    if (!done) onManualCheckIn?.();
                  }}
                  disabled={done}
                  className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[0.625rem] transition-colors ${
                    done
                      ? 'bg-ok/12 text-ok'
                      : 'bg-accent-soft text-accent hover:opacity-85'
                  }`}
                  title={done ? `今日已报到 · 累计 ${checkIns.totalDays} 天` : '点击完成今日报到'}
                >
                  {done ? <Check className="h-3 w-3" /> : <Sparkles className="h-3 w-3" />}
                  <span className="metric-num">
                    {done ? `已报到 ${checkIns.totalDays}d` : '今日报到'}
                  </span>
                </button>
              );
            })()}
            {/* Voice Time Capsule compact trigger */}
            <button
              type="button"
              onClick={onOpenCapsules}
              className="relative inline-flex items-center gap-1 rounded-lg bg-card px-2 py-1 text-[0.6875rem] text-ink-secondary transition-colors hover:text-accent"
              aria-label="语音时光胶囊"
              title="语音时光胶囊"
            >
              <Hourglass className="h-3.5 w-3.5 text-accent" />
              {capsuleCount > 0 && <span className="metric-num text-[0.625rem]">{capsuleCount}</span>}
              {dueCapsules.length > 0 && (
                <span className="absolute -right-0.5 -top-0.5 h-2 w-2 rounded-full bg-accent" />
              )}
            </button>
            <span className="meta-label flex items-center gap-1">
              <MoonStar className="h-3 w-3 text-accent" />
              {restTime || '23:00'}
            </span>
          </div>
        </div>

        <h1 className="text-[1.375rem] font-semibold tracking-tight text-ink">
          {isPrts ? (
            <>
              <span className="text-accent">{displayName}</span>
              <span className="mx-2 text-ink-muted">//</span>
              <span className="text-base font-normal text-ink-secondary">
                {greeting.split(' · ')[0]}
              </span>
            </>
          ) : displayName ? (
            `${greeting}，${displayName}`
          ) : (
            greeting
          )}
        </h1>

        {/* Compact festival / lunar / anniversary strip */}
        {(lunarLabel || topEvents.length > 0 || nearestAnn) && (
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[0.6875rem] text-ink-muted">
            {lunarLabel && <span>{lunarLabel}</span>}
            {topEvents.map((ev) => (
              <span key={ev.id} className={isPrts ? 'text-accent' : ''}>
                · {formatOffsetLabel(ev.offsetDays, theme)} {ev.name}
              </span>
            ))}
            {nearestAnn && (
              <button
                type="button"
                onClick={onOpenAnniversaries}
                className="inline-flex items-center gap-1 hover:text-accent"
              >
                <CalendarHeart className="h-3 w-3 text-accent" />
                <span>
                  {nearestAnn.name} · {nearestAnn.offsetDays}天后
                </span>
              </button>
            )}
          </div>
        )}

        {/* Slim inline Daily Quote */}
        <div className="pt-1">
          <DailyQuoteCard
            theme={theme}
            quoteMode={quoteConfig?.mode || 'auto'}
            customQuotes={quoteConfig?.customQuotes || []}
            todayKey={todayStr}
            onQuoteChange={onQuoteChange}
          />
        </div>
      </section>

      {/* Due Time Capsule unlock banner (only appears when unlocked) */}
      {dueCapsules.length > 0 && (
        <button
          type="button"
          onClick={onOpenCapsules}
          className="surface-card flex w-full items-center justify-between gap-3 border border-accent/50 bg-accent-soft px-4 py-3 text-left"
        >
          <div className="flex min-w-0 items-center gap-2.5">
            <Hourglass className="h-4 w-4 shrink-0 text-accent" />
            <span className="truncate text-xs font-medium text-ink">
              「{dueCapsules[0].title}」已到期
              {dueCapsules.length > 1 ? ` 等 ${dueCapsules.length} 个胶囊` : ''}
            </span>
          </div>
          <span className="meta-label shrink-0 text-xs text-accent">拆封 →</span>
        </button>
      )}

      {/* Responsive Workspace: Single-column on mobile portrait, Two-column on landscape/tablet/desktop */}
      <div className="flex flex-col gap-4 md:grid md:grid-cols-[minmax(0,1.25fr)_minmax(0,0.85fr)] md:grid-rows-[auto_auto_auto_1fr] md:gap-x-5 md:gap-y-4">
        {/* 1. Status / Sanity Slider Card */}
        <section className="surface-card space-y-3 p-4 md:col-start-2 md:row-start-1">
        <div className="flex items-baseline justify-between gap-3">
          <div className="flex items-baseline gap-2">
            <span className="meta-label text-xs text-ink-secondary">
              {isPrts ? '理智' : '今日状态'}
            </span>
            <span className="text-[0.6875rem] text-ink-muted">
              {isPrts ? statusMeta.sub : statusMeta.text}
            </span>
          </div>
          <div className="flex items-baseline gap-1">
            <span className="metric-num text-2xl font-semibold tracking-tight text-accent">
              {statusVal}
            </span>
            <span className="metric-num text-xs text-ink-muted">/ {max}</span>
          </div>
        </div>

        <div className="space-y-1.5">
          <input
            type="range"
            min={0}
            max={max}
            step={1}
            value={statusVal}
            style={{ '--progress': progressPct }}
            onChange={(e) => {
              hapticSliderTick();
              onUpdateEntry({ statusValue: Number(e.target.value), statusMax: max });
            }}
            className="app-slider"
            aria-label={isPrts ? '理智值滑块' : '状态值滑块'}
          />
          {isPrts && (
            <>
              <div className="grid grid-cols-9 gap-1">
                {Array.from({ length: 9 }).map((_, idx) => {
                  const threshold = (idx + 1) * 15;
                  const lit = statusVal >= threshold - 7;
                  return (
                    <div
                      key={threshold}
                      className={`h-1 transition-colors ${
                        lit ? 'bg-accent' : 'bg-card-elevated'
                      }`}
                    />
                  );
                })}
              </div>
              <div className="metric-num text-right text-[0.625rem] text-ink-muted">
                {recoveryText}
              </div>
            </>
          )}
        </div>
      </section>

        {/* 2. Primary Diary Entry Card (front-and-center on mobile, left writing column on wide/landscape) */}
        <section className="surface-card space-y-3 p-4 md:col-start-1 md:row-start-1 md:row-span-4 md:self-start md:flex md:flex-col">
        <div className="flex items-center justify-between">
          <h2 className="meta-label text-xs text-ink-secondary">
            {isPrts ? '作战记录' : '今晚想记什么'}
          </h2>
          <div className="flex items-center gap-2">
            {entry.autoGenerated && (
              <span className="rounded-md bg-accent-soft px-1.5 py-0.5 text-[0.625rem] text-accent">
                自动汇总
              </span>
            )}
            <span className="metric-num text-[0.6875rem] text-ink-muted">{diaryLength} 字</span>
          </div>
        </div>

        <textarea
          rows={5}
          value={entry.diary}
          onChange={(e) => onUpdateEntry({ diary: e.target.value, autoGenerated: false })}
          placeholder={isPrts ? '记下今日事件或想法…' : '想到什么就写一句…'}
          className="surface-control w-full resize-none px-3.5 py-3 text-sm leading-relaxed placeholder:text-ink-muted md:min-h-[14.5rem]"
        />

        {/* Built-in lightweight zero-input trigger when diary is empty or auto-generated */}
        {(!entry.diary?.trim() || entry.autoGenerated) && (
          <button
            type="button"
            onClick={onZeroInputBriefing}
            disabled={zeroInputLoading}
            className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-accent-soft/80 py-2 text-xs text-accent transition-opacity hover:opacity-90 disabled:opacity-55"
          >
            {zeroInputLoading ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Sparkles className="h-3.5 w-3.5" />
            )}
            <span>
              {zeroInputLoading ? '正在汇总今日数据…' : '太累不想写？自动汇总今日简报'}
            </span>
          </button>
        )}

        {saveError && (
          <div
            role="alert"
            className="rounded-xl bg-danger/12 px-3 py-2 text-[0.6875rem] leading-relaxed text-danger"
          >
            {saveError}
          </div>
        )}

        <div className="flex items-center justify-between gap-2 pt-0.5">
          <span className={`text-[0.6875rem] ${saveError ? 'text-danger' : 'text-ink-muted'}`}>
            {saveError
              ? '保存未完成'
              : savedFlash
                ? isPrts
                  ? '已归档'
                  : '已保存'
                : entry.updatedAt
                  ? `保存于 ${formatTimeShort(entry.updatedAt)}`
                  : '自动暂存草稿'}
          </span>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onSaveEntry}
              className="theme-btn-ghost inline-flex items-center gap-1.5 px-3.5 py-2 text-xs"
            >
              {savedFlash ? <Check className="h-3.5 w-3.5 text-ok" /> : <Save className="h-3.5 w-3.5" />}
              <span>{savedFlash ? '已存' : '保存'}</span>
            </button>
            <button
              type="button"
              onClick={async () => {
                const ok = await onSaveEntry();
                if (ok !== false) onGoBroadcast();
              }}
              className="theme-btn-primary inline-flex items-center gap-1.5 px-3.5 py-2 text-xs"
            >
              <Radio className="h-3.5 w-3.5" />
              <span>去播报</span>
            </button>
          </div>
        </div>
      </section>

        {/* 3. Collapsible Vitals, Body Tags, Daily Song & Usage Summary */}
        <section className="surface-card overflow-hidden md:col-start-2 md:row-start-2">
        <button
          type="button"
          onClick={() => setDetailsOpen((v) => !v)}
          className="flex w-full items-center justify-between gap-3 px-4 py-3.5 text-left"
        >
          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex items-center gap-1.5 text-xs font-medium text-ink">
              <SlidersHorizontal className="h-3.5 w-3.5 text-accent" />
              <span>{isPrts ? '体征与曲目' : '体征 · 标签 · 每日一歌'}</span>
            </div>
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[0.6875rem] text-ink-muted">
              {hasAnyDetail ? (
                <>
                  {entry.steps ? <span className="metric-num">{entry.steps} 步</span> : null}
                  {entry.sleepHours ? <span className="metric-num">睡 {entry.sleepHours}h</span> : null}
                  {entry.bodyTags.length > 0 ? (
                    <span>{entry.bodyTags.slice(0, 3).join(' · ')}{entry.bodyTags.length > 3 ? '…' : ''}</span>
                  ) : null}
                  {dailySong.title?.trim() ? (
                    <span className="truncate">♪ {dailySong.title.trim()}</span>
                  ) : null}
                  {usageStats?.granted && usageStats.totalMinutes > 0 ? (
                    <span className="metric-num">屏幕 {formatMinutesCompact(usageStats.totalMinutes)}</span>
                  ) : null}
                </>
              ) : (
                <span>选填步数、睡眠、身体标签与今日一歌</span>
              )}
            </div>
          </div>
          <ChevronDown
            className={`h-4 w-4 shrink-0 text-ink-muted transition-transform duration-200 ${
              detailsOpen ? 'rotate-180' : ''
            }`}
          />
        </button>

        <Collapsible open={detailsOpen}>
          <div className="space-y-4 border-t border-line-subtle px-4 pb-4 pt-3.5">
            {/* Steps & Sleep */}
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label className="flex items-center gap-1.5 text-[0.6875rem] text-ink-secondary">
                  <Footprints className="h-3.5 w-3.5 text-accent" />
                  步数
                </label>
                <input
                  type="number"
                  inputMode="numeric"
                  min={0}
                  max={100000}
                  value={entry.steps}
                  onChange={(e) => onUpdateEntry({ steps: e.target.value })}
                  placeholder="0"
                  className="surface-control metric-num w-full px-3 py-2 text-sm placeholder:text-ink-muted"
                />
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    onClick={() => bumpSteps(1000)}
                    className="meta-label flex-1 rounded-lg bg-card-elevated py-1 text-[0.625rem] text-ink-secondary hover:text-ink"
                  >
                    +1K
                  </button>
                  <button
                    type="button"
                    onClick={() => bumpSteps(3000)}
                    className="meta-label flex-1 rounded-lg bg-card-elevated py-1 text-[0.625rem] text-ink-secondary hover:text-ink"
                  >
                    +3K
                  </button>
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="flex items-center gap-1.5 text-[0.6875rem] text-ink-secondary">
                  <MoonStar className="h-3.5 w-3.5 text-accent" />
                  昨晚睡眠（小时）
                </label>
                <input
                  type="number"
                  inputMode="decimal"
                  step="0.5"
                  min={0}
                  max={24}
                  value={entry.sleepHours}
                  onChange={(e) => onUpdateEntry({ sleepHours: e.target.value })}
                  placeholder="7.0"
                  className="surface-control metric-num w-full px-3 py-2 text-sm placeholder:text-ink-muted"
                />
                <div className="flex gap-1.5">
                  {['6', '7', '8'].map((h) => (
                    <button
                      key={h}
                      type="button"
                      onClick={() => onUpdateEntry({ sleepHours: h })}
                      className="meta-label flex-1 rounded-lg bg-card-elevated py-1 text-[0.625rem] text-ink-secondary hover:text-ink"
                    >
                      {h}h
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Body Tags */}
            <div className="space-y-2">
              <div className="flex items-center gap-1.5 text-[0.6875rem] text-ink-secondary">
                <Tag className="h-3.5 w-3.5 text-accent" />
                身体状态
              </div>
              <div className="flex flex-wrap gap-1.5">
                {bodyTagsPool.map((tag) => {
                  const active = entry.bodyTags.includes(tag);
                  return (
                    <button
                      key={tag}
                      type="button"
                      onClick={() => toggleTag(tag)}
                      className={`theme-pill px-2.5 py-1 text-xs transition-all ${
                        active
                          ? isPrts
                            ? 'border border-accent bg-accent-soft font-medium text-accent'
                            : 'bg-accent font-medium text-accent-ink'
                          : isPrts
                            ? 'border border-line bg-bg text-ink-secondary hover:border-line-strong hover:text-ink'
                            : 'bg-card-elevated text-ink-secondary hover:text-ink'
                      }`}
                    >
                      {tag}
                    </button>
                  );
                })}

                {!addingTag ? (
                  <button
                    type="button"
                    onClick={() => setAddingTag(true)}
                    className="theme-pill inline-flex items-center gap-1 border border-dashed border-line-strong px-2.5 py-1 text-xs text-ink-muted hover:text-ink"
                  >
                    <Plus className="h-3 w-3" />
                    自定义
                  </button>
                ) : (
                  <div className="flex items-center gap-1">
                    <input
                      type="text"
                      autoFocus
                      value={newTagText}
                      onChange={(e) => setNewTagText(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') handleConfirmAddTag();
                        if (e.key === 'Escape') {
                          setAddingTag(false);
                          setNewTagText('');
                        }
                      }}
                      placeholder="标签名"
                      maxLength={10}
                      className="surface-control w-24 px-2.5 py-1 text-xs"
                    />
                    <button
                      type="button"
                      onClick={handleConfirmAddTag}
                      className="rounded-lg bg-accent p-1.5 text-accent-ink"
                      aria-label="添加标签"
                    >
                      <Check className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setAddingTag(false);
                        setNewTagText('');
                      }}
                      className="p-1 text-ink-muted hover:text-ink"
                      aria-label="取消"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </div>
                )}
              </div>
            </div>

            {/* Daily Song */}
            <div className="space-y-2 border-t border-line-subtle pt-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-[0.6875rem] text-ink-secondary">
                  <Headphones className="h-3.5 w-3.5 text-accent" />
                  每日一歌
                </div>
                {dailySong.count > 0 && (
                  <span className="metric-num rounded-md bg-accent-soft px-1.5 py-0.5 text-[0.625rem] text-accent">
                    ×{dailySong.count}
                  </span>
                )}
              </div>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  value={dailySong.title || ''}
                  onChange={(e) =>
                    onUpdateEntry({
                      dailySong: { ...dailySong, title: e.target.value, autoFilled: false },
                    })
                  }
                  placeholder="歌名"
                  maxLength={50}
                  className="surface-control px-3 py-2 text-xs placeholder:text-ink-muted"
                />
                <input
                  type="text"
                  value={dailySong.artist || ''}
                  onChange={(e) =>
                    onUpdateEntry({
                      dailySong: { ...dailySong, artist: e.target.value, autoFilled: false },
                    })
                  }
                  placeholder="歌手（选填）"
                  maxLength={36}
                  className="surface-control px-3 py-2 text-xs placeholder:text-ink-muted"
                />
              </div>
            </div>

            {/* Android Screen Usage Summary (if granted) */}
            {usageStats?.granted && usageStats.totalMinutes > 0 && (
              <div className="border-t border-line-subtle pt-3">
                <button
                  type="button"
                  onClick={() => setUsageExpanded((v) => !v)}
                  className="flex w-full items-center justify-between text-[0.6875rem] text-ink-secondary"
                >
                  <span className="inline-flex items-center gap-1.5">
                    <Smartphone className="h-3.5 w-3.5 text-accent" />
                    <span className="metric-num">
                      屏幕 {formatMinutesCompact(usageStats.totalMinutes)}
                      {usageStats.nightMinutes > 0
                        ? ` · 22点后 ${formatMinutesCompact(usageStats.nightMinutes)}`
                        : ''}
                    </span>
                  </span>
                  <ChevronDown
                    className={`h-3.5 w-3.5 text-ink-muted transition-transform duration-200 ${
                      usageExpanded ? 'rotate-180' : ''
                    }`}
                  />
                </button>

                {usageStats.topApps?.length > 0 && (
                  <Collapsible open={usageExpanded}>
                    <div className="mt-2 space-y-1.5 rounded-xl bg-bg/50 p-2.5 text-[0.6875rem]">
                      <div className="flex justify-between text-ink-muted">
                        <span>总计</span>
                        <span className="metric-num text-ink">
                          {formatMinutesDisplay(usageStats.totalMinutes)}
                        </span>
                      </div>
                      {usageStats.topApps.slice(0, 5).map((app) => (
                        <div key={app.packageName} className="flex justify-between text-ink-secondary">
                          <span className="truncate pr-2">{app.appName}</span>
                          <span className="metric-num shrink-0 text-ink">{app.minutes}m</span>
                        </div>
                      ))}
                    </div>
                  </Collapsible>
                )}
              </div>
            )}
          </div>
        </Collapsible>
      </section>

        {/* Gentle check-off prompt if today still has uncompleted schedules */}
        <div className="md:col-start-2 md:row-start-3">
          <TodayTasksPrompt
            theme={theme}
            tasks={todayUncompletedTasks}
            onToggleComplete={onToggleSchedule}
            onGoSchedule={onGoSchedule}
          />
        </div>

        {/* 4. Timestamped Fragment Notes (Flash Log) */}
        <FragmentNotesCard
          theme={theme}
          fragments={entry.fragments || []}
          focusSignal={quickNoteFocusSignal}
          onConsumedFocus={onConsumedQuickNoteFocus}
          onChangeFragments={(nextFragments) => {
            const prevLen = Array.isArray(entry.fragments) ? entry.fragments.length : 0;
            onUpdateEntry({ fragments: nextFragments });
            onFragmentsChange?.(nextFragments, { added: nextFragments.length > prevLen });
          }}
        />
      </div>
    </div>
  );
}
