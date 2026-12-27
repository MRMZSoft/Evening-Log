import React, { useMemo, useState } from 'react';
import {
  CalendarHeart,
  Check,
  ChevronDown,
  ChevronUp,
  Footprints,
  Headphones,
  Hourglass,
  Loader2,
  MoonStar,
  Plus,
  Radio,
  Save,
  Smartphone,
  Sparkles,
  Tag,
  X,
} from 'lucide-react';
import { TodayTasksPrompt } from './TodayTasksPrompt';
import { DailyQuoteCard } from './DailyQuoteCard';
import { formatMinutesCompact, formatMinutesDisplay } from '../services/deviceInsights';
import { hapticSliderTick } from '../utils/haptics';
import {
  formatDateDisplay,
  formatTimeShort,
  getStatusLabel,
  getTimeGreeting,
  getTodayKey,
} from '../utils/date';
import {
  formatOffsetLabel,
  getNearestAnniversary,
  getTodayLunarLabel,
  getUpcomingCalendarEvents,
} from '../utils/calendarEvents';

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
  zeroInputLoading = false,
  onZeroInputBriefing,
  onOpenCapsules,
  onUpdateEntry,
  onSaveEntry,
  onAddBodyTag,
  onToggleSchedule,
  onGoSchedule,
  onOpenAnniversaries,
  onGoBroadcast,
  onBackToToday,
  savedFlash,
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
      ? `理智将于 ${String(fullAt.getHours()).padStart(2, '0')}:${String(fullAt.getMinutes()).padStart(2, '0')}${
          fullAt.getDate() !== new Date().getDate() ? '（次日）' : ''
        } 完全恢复 · 约 ${Math.floor(minutesToFull / 60)}h${minutesToFull % 60}m`
      : '理智已完全恢复';
  const statusMeta = getStatusLabel(statusVal, max, theme);
  const greeting = getTimeGreeting(theme);
  const displayName = userName?.trim() || (isPrts ? '博士' : '');

  const [addingTag, setAddingTag] = useState(false);
  const [newTagText, setNewTagText] = useState('');
  const [usageExpanded, setUsageExpanded] = useState(false);

  const usageStats = deviceInsights?.usageStats;
  const dailySong = entry.dailySong || { title: '', artist: '', count: 0 };

  const todayStr = getTodayKey();
  const { lunarLabel, topEvents, nearestAnn } = useMemo(() => {
    const now = new Date();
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

  return (
    <div className="animate-soft-in view-safe-pb space-y-5 px-5 pt-2">
      {/* Greeting Header */}
      <section className="space-y-1 pt-1">
        <div className="flex items-center justify-between text-xs text-ink-muted">
          <div className="flex items-center gap-2">
            <span className="meta-label">{formatDateDisplay(entry.date, theme)}</span>
            {!isToday && onBackToToday && (
              <button
                type="button"
                onClick={onBackToToday}
                className="meta-label bg-accent-soft px-1.5 py-0.5 text-[10px] text-accent"
              >
                返回今天
              </button>
            )}
          </div>
          <span className="meta-label flex items-center gap-1">
            <MoonStar className="h-3 w-3 text-accent" />
            {restTime || '23:00'}
          </span>
        </div>
        <h1 className="text-[22px] font-semibold tracking-tight text-ink">
          {isPrts ? (
            <>
              <span className="text-accent">{displayName}</span>
              <span className="mx-2 text-ink-muted">//</span>
              <span className="text-base font-normal text-ink-secondary">{greeting}</span>
            </>
          ) : displayName ? (
            `${greeting}，${displayName}`
          ) : (
            greeting
          )}
        </h1>

        {/* Subtle festival / solar term / anniversary countdown strip */}
        {(lunarLabel || topEvents.length > 0 || nearestAnn) && (
          <div className="flex flex-wrap items-center gap-1.5 pt-1">
            {isPrts ? (
              <>
                {lunarLabel && (
                  <span className="meta-label rounded-md bg-card px-2 py-0.5 text-[10px] text-ink-muted">
                    {lunarLabel}
                  </span>
                )}
                {topEvents.map((ev) => (
                  <span
                    key={ev.id}
                    className="meta-label rounded-md bg-accent-soft px-2 py-0.5 text-[10px] text-accent"
                  >
                    {formatOffsetLabel(ev.offsetDays, 'prts')} // {ev.name}
                  </span>
                ))}
                {nearestAnn && (
                  <button
                    type="button"
                    onClick={onOpenAnniversaries}
                    className="meta-label inline-flex items-center gap-1 rounded-md bg-card px-2 py-0.5 text-[10px] text-ink-secondary hover:text-accent"
                  >
                    <CalendarHeart className="h-2.5 w-2.5 text-accent" />
                    T-{nearestAnn.offsetDays}D // {nearestAnn.name}
                  </button>
                )}
              </>
            ) : (
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-ink-muted">
                {lunarLabel && <span>{lunarLabel}</span>}
                {topEvents.map((ev) => (
                  <span key={ev.id}>
                    · {formatOffsetLabel(ev.offsetDays, 'minimal')}{ev.name}
                  </span>
                ))}
                {nearestAnn && (
                  <button
                    type="button"
                    onClick={onOpenAnniversaries}
                    className="hover:text-ink-secondary"
                  >
                    · 距离「{nearestAnn.name}」还有 {nearestAnn.offsetDays} 天
                  </button>
                )}
              </div>
            )}
          </div>
        )}
      </section>

      {/* Daily Quote Card (Minimal Hitokoto / PRTS Terra Quotes) */}
      <DailyQuoteCard
        theme={theme}
        quoteMode={quoteConfig?.mode || 'auto'}
        customQuotes={quoteConfig?.customQuotes || []}
        todayKey={todayStr}
      />

      {/* Due Time Capsule unlock prompt (shows on the unlock day and until opened) */}
      {dueCapsules.length > 0 && (
        <button
          type="button"
          onClick={onOpenCapsules}
          className="surface-card flex w-full items-center justify-between gap-3 border border-accent/50 bg-accent-soft p-4 text-left"
        >
          <div className="flex min-w-0 items-center gap-3">
            <Hourglass className="h-5 w-5 shrink-0 text-accent" />
            <div className="min-w-0">
              <div className="text-sm font-medium text-ink">
                {isPrts ? '时光胶囊已解封' : '有胶囊可以拆封了'}
              </div>
              <div className="truncate text-[11px] text-ink-secondary">
                {dueCapsules.length} 个语音胶囊已到期：「{dueCapsules[0].title}」
                {dueCapsules.length > 1 ? ' 等' : ''}
              </div>
            </div>
          </div>
          <span className="meta-label shrink-0 text-xs text-accent">拆封 →</span>
        </button>
      )}

      {/* Status / Sanity Slider Card */}
      <section className="surface-card space-y-4 p-5">
        <div className="flex items-baseline justify-between gap-3">
          <div className="space-y-0.5">
            <div className="meta-label text-xs text-ink-secondary">
              {isPrts ? 'SANITY // 理智' : '今日状态'}
            </div>
            <div className="text-xs text-ink-muted">
              {statusMeta.text} · {statusMeta.sub}
            </div>
          </div>
          <div className="flex items-baseline gap-1">
            <span className="metric-num text-3xl font-semibold tracking-tight text-accent">
              {statusVal}
            </span>
            <span className="metric-num text-sm text-ink-muted">/ {max}</span>
          </div>
        </div>

        <div className="space-y-2">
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
          {isPrts ? (
            <div className="grid grid-cols-9 gap-1 pt-0.5">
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
          ) : null}
          {isPrts && <div className="metric-num pt-1 text-[11px] text-ink-secondary">{recoveryText}</div>}
          <div className="meta-label flex justify-between text-[10px] text-ink-muted">
            <span>{isPrts ? '0' : '疲惫'}</span>
            <span>{isPrts ? Math.round(max / 2) : '平稳'}</span>
            <span>{isPrts ? String(max) : '充沛'}</span>
          </div>
        </div>
      </section>

      {/* Manual Vitals Card */}
      <section className="surface-card space-y-5 p-5">
        <div className="flex items-center justify-between">
          <h2 className="meta-label text-xs text-ink-secondary">
            {isPrts ? 'DOCTOR STATUS // 博士体征' : '今日体征'}
          </h2>
          {isPrts && (
            <span className="meta-label text-[10px] text-ink-muted">MANUAL INPUT</span>
          )}
        </div>

        <div className="grid grid-cols-2 gap-3">
          {/* Steps */}
          <div className="space-y-2">
            <label className="flex items-center gap-1.5 text-xs text-ink-secondary">
              <Footprints className="h-3.5 w-3.5 text-accent" />
              今日步数
            </label>
            <input
              type="number"
              inputMode="numeric"
              min={0}
              max={100000}
              value={entry.steps}
              onChange={(e) => onUpdateEntry({ steps: e.target.value })}
              placeholder="0"
              className="surface-control metric-num w-full px-3 py-2.5 text-base placeholder:text-ink-muted"
            />
            <div className="flex gap-1.5">
              <button
                type="button"
                onClick={() => bumpSteps(1000)}
                className="meta-label flex-1 bg-card-elevated py-1 text-[10px] text-ink-secondary transition-colors hover:text-ink"
              >
                +1K
              </button>
              <button
                type="button"
                onClick={() => bumpSteps(3000)}
                className="meta-label flex-1 bg-card-elevated py-1 text-[10px] text-ink-secondary transition-colors hover:text-ink"
              >
                +3K
              </button>
            </div>
          </div>

          {/* Sleep Hours */}
          <div className="space-y-2">
            <label className="flex items-center gap-1.5 text-xs text-ink-secondary">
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
              className="surface-control metric-num w-full px-3 py-2.5 text-base placeholder:text-ink-muted"
            />
            <div className="flex gap-1.5">
              {['6', '7', '8'].map((h) => (
                <button
                  key={h}
                  type="button"
                  onClick={() => onUpdateEntry({ sleepHours: h })}
                  className="meta-label flex-1 bg-card-elevated py-1 text-[10px] text-ink-secondary transition-colors hover:text-ink"
                >
                  {h}h
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Body Status Quick Tags */}
        <div className="space-y-2.5">
          <div className="flex items-center gap-1.5 text-xs text-ink-secondary">
            <Tag className="h-3.5 w-3.5 text-accent" />
            身体状态标签
          </div>
          <div className="flex flex-wrap gap-2">
            {bodyTagsPool.map((tag) => {
              const active = entry.bodyTags.includes(tag);
              return (
                <button
                  key={tag}
                  type="button"
                  onClick={() => toggleTag(tag)}
                  className={`theme-pill px-3 py-1.5 text-xs transition-all ${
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
                className="theme-pill inline-flex items-center gap-1 border border-dashed border-line-strong px-2.5 py-1.5 text-xs text-ink-muted transition-colors hover:text-ink"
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
                  placeholder="输入标签"
                  maxLength={10}
                  className="surface-control w-24 px-2.5 py-1 text-xs"
                />
                <button
                  type="button"
                  onClick={handleConfirmAddTag}
                  className="bg-accent p-1.5 text-accent-ink"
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
      </section>

      {/* Daily Song & Screen Usage Summary */}
      <section className="surface-card space-y-3 p-4">
        <div className="flex items-center justify-between gap-2">
          <div className="meta-label flex items-center gap-1.5 text-xs text-ink-secondary">
            <Headphones className="h-3.5 w-3.5 text-accent" />
            {isPrts ? 'DAILY TRACK // 每日一歌' : '每日一歌'}
          </div>
          {dailySong.count > 0 && (
            <span className="metric-num rounded-md bg-accent-soft px-1.5 py-0.5 text-[10px] text-accent">
              今日循环 ×{dailySong.count}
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
            placeholder="歌名（自动监听或手填）"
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

        {usageStats?.granted && usageStats.totalMinutes > 0 && (
          <div className="border-t border-line-subtle pt-2.5">
            <button
              type="button"
              onClick={() => setUsageExpanded((v) => !v)}
              className="flex w-full items-center justify-between text-[11px] text-ink-secondary"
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
              {usageExpanded ? (
                <ChevronUp className="h-3.5 w-3.5 text-ink-muted" />
              ) : (
                <ChevronDown className="h-3.5 w-3.5 text-ink-muted" />
              )}
            </button>

            {usageExpanded && usageStats.topApps?.length > 0 && (
              <div className="mt-2 space-y-1.5 rounded-xl bg-bg/50 p-2.5 text-[11px]">
                <div className="flex justify-between text-ink-muted">
                  <span>今日总计</span>
                  <span className="metric-num text-ink">
                    {formatMinutesDisplay(usageStats.totalMinutes)}
                  </span>
                </div>
                {usageStats.topApps.slice(0, 5).map((app) => (
                  <div key={app.packageName} className="flex justify-between text-ink-secondary">
                    <span className="truncate pr-2">{app.appName}</span>
                    <span className="metric-num shrink-0 text-ink">{app.minutes} 分钟</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </section>

      {/* Zero-input auto briefing (fallback when too tired to write) */}
      <button
        type="button"
        onClick={onZeroInputBriefing}
        disabled={zeroInputLoading}
        className="surface-card flex w-full items-center justify-between gap-3 p-4 text-left transition-all hover:border-accent disabled:opacity-60"
      >
        <div className="flex min-w-0 items-center gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-accent-soft text-accent">
            {zeroInputLoading ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Sparkles className="h-4 w-4" />
            )}
          </div>
          <div className="min-w-0">
            <div className="text-sm font-medium text-ink">
              {zeroInputLoading ? '正在汇总今日数据…' : '零输入·自动生成今日简报'}
            </div>
            <div className="text-[11px] text-ink-muted">
              太累不想写？自动汇总使用时长、每日一歌、天气与日程，写成回顾并播报
            </div>
          </div>
        </div>
        <span className="meta-label shrink-0 text-xs text-accent">AUTO →</span>
      </button>

      {/* Diary Entry Card */}
      <section className="surface-card space-y-3 p-5">
        <div className="flex items-center justify-between">
          <h2 className="meta-label text-xs text-ink-secondary">
            {isPrts ? 'OPERATION LOG // 作战记录' : '今天想记下来的事'}
          </h2>
          <span className="flex items-center gap-1.5">
            {entry.autoGenerated && (
              <span className="meta-label rounded-md bg-accent-soft px-1.5 py-0.5 text-[9px] text-accent">
                自动生成
              </span>
            )}
            <span className="metric-num text-[11px] text-ink-muted">{diaryLength} 字</span>
          </span>
        </div>

        <textarea
          rows={5}
          value={entry.diary}
          onChange={(e) => onUpdateEntry({ diary: e.target.value, autoGenerated: false })}
          placeholder={
            isPrts
              ? '记录今日关键事件、情绪波动或尚未收束的想法……'
              : '不用写得很工整，想到什么就写下来吧。哪怕只有一句话。'
          }
          className="surface-control w-full resize-none px-3.5 py-3 text-sm leading-relaxed placeholder:text-ink-muted"
        />

        <div className="flex items-center justify-between gap-3 pt-1">
          <span className="text-[11px] text-ink-muted">
            {savedFlash
              ? '已保存至本地'
              : entry.updatedAt
                ? `上次保存 ${formatTimeShort(entry.updatedAt)}`
                : '内容仅保存于本地浏览器'}
          </span>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onSaveEntry}
              className="theme-btn-primary inline-flex items-center gap-1.5 px-4 py-2.5 text-xs"
            >
              {savedFlash ? <Check className="h-3.5 w-3.5" /> : <Save className="h-3.5 w-3.5" />}
              <span>{savedFlash ? (isPrts ? '已归档' : '已保存') : '保存'}</span>
            </button>
          </div>
        </div>
      </section>

      {/* Gentle prompt if today still has uncompleted schedules */}
      <TodayTasksPrompt
        theme={theme}
        tasks={todayUncompletedTasks}
        onToggleComplete={onToggleSchedule}
        onGoSchedule={onGoSchedule}
      />

      {/* Voice Time Capsule entry */}
      <button
        type="button"
        onClick={onOpenCapsules}
        className="surface-card flex w-full items-center justify-between p-4 text-left transition-all hover:border-accent"
      >
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-full bg-accent-soft text-accent">
            <Hourglass className="h-4 w-4" />
          </div>
          <div>
            <div className="text-sm font-medium text-ink">
              {isPrts ? '语音时光胶囊 // TIME CAPSULE' : '语音时光胶囊'}
            </div>
            <div className="text-[11px] text-ink-muted">
              给未来的自己留一段声音，到期才能拆封{capsuleCount > 0 ? `（已封存 ${capsuleCount}）` : ''}
            </div>
          </div>
        </div>
        <span className="meta-label text-xs text-accent">OPEN →</span>
      </button>

      {/* Direct shortcut to Broadcast */}
      <button
        type="button"
        onClick={() => {
          onSaveEntry();
          onGoBroadcast();
        }}
        className="surface-card flex w-full items-center justify-between p-4 text-left transition-all hover:border-accent"
      >
        <div className="flex items-center gap-3">
          <div
            className={`flex h-9 w-9 items-center justify-center bg-accent-soft text-accent ${
              isPrts ? 'rounded-full' : 'rounded-full'
            }`}
          >
            <Radio className="h-4 w-4" />
          </div>
          <div>
            <div className="text-sm font-medium text-ink">生成今晚播报</div>
            <div className="text-[11px] text-ink-muted">
              打包今日状态、体征与日记，朗读一段晚间总结
            </div>
          </div>
        </div>
        <span className="meta-label text-xs text-accent">GO →</span>
      </button>
    </div>
  );
}
