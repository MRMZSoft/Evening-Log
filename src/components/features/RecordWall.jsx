import React, { useMemo, useState } from 'react';
import { Footprints, MoonStar, Radio, Sparkles } from 'lucide-react';
import { SideDrawer } from '@/components/ui/SideDrawer';
import { SanityCurveChart } from '@/components/features/SanityCurveChart';
import { MedalShowcase } from '@/components/features/MedalShowcase';
import { formatDateDisplay, formatTimeShort, getTodayKey, parseDateKey } from '@/utils/date';
import { buildLocalSummary, extractLocalKeywords } from '@/utils/memory';

const DECK_GROUPS = [
  { label: 'B1 · 控制中枢 / CONTROL', count: 7 },
  { label: 'B2 · 宿舍 01 / DORM 01', count: 7 },
  { label: 'B3 · 宿舍 02 / DORM 02', count: 7 },
  { label: 'B4 · 生活区 / LIVING', count: 7 },
  { label: 'B5 · 医疗部 / MEDBAY', count: 7 },
];

function getRecentDays(total = 35, baseDate = new Date()) {
  const days = [];
  const now = baseDate instanceof Date ? baseDate : new Date();
  for (let i = total - 1; i >= 0; i -= 1) {
    const dt = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
    const y = dt.getFullYear();
    const m = String(dt.getMonth() + 1).padStart(2, '0');
    const d = String(dt.getDate()).padStart(2, '0');
    days.push({
      dateKey: `${y}-${m}-${d}`,
      dayNum: dt.getDate(),
      month: dt.getMonth() + 1,
      weekday: dt.getDay(),
    });
  }
  return days;
}

function getMinimalCellStyle(entry) {
  if (!entry) {
    return {
      className: 'bg-card-elevated/60 text-ink-muted/40',
      style: undefined,
    };
  }
  const ratio = Math.min(1, Math.max(0, Number(entry.statusValue || 0) / (Number(entry.statusMax) || 100)));
  if (ratio >= 0.78) {
    return {
      className: 'text-[#101113] font-medium',
      style: { backgroundColor: 'rgba(226, 228, 233, 0.90)' },
    };
  }
  if (ratio >= 0.55) {
    return {
      className: 'text-[#101113]',
      style: { backgroundColor: 'rgba(226, 228, 233, 0.62)' },
    };
  }
  if (ratio >= 0.32) {
    return {
      className: 'text-ink',
      style: { backgroundColor: 'rgba(226, 228, 233, 0.30)' },
    };
  }
  return {
    className: 'text-ink-secondary',
    style: { backgroundColor: 'rgba(226, 228, 233, 0.14)' },
  };
}

function getPrtsDormStyle(entry) {
  if (!entry) {
    return {
      className: 'border border-white/[0.06] bg-white/[0.02] text-ink-muted/45',
      style: undefined,
      lit: false,
    };
  }
  const ratio = Math.min(1, Math.max(0, Number(entry.statusValue || 0) / (Number(entry.statusMax) || 135)));
  if (ratio >= 0.75) {
    return {
      className: 'border border-[#22BBFF]/70 text-white font-medium',
      style: {
        backgroundColor: 'rgba(34, 187, 255, 0.38)',
        boxShadow: '0 0 12px rgba(34, 187, 255, 0.22)',
      },
      lit: true,
    };
  }
  if (ratio >= 0.45) {
    return {
      className: 'border border-[#FFEE22]/55 text-ink',
      style: {
        backgroundColor: 'rgba(255, 238, 34, 0.18)',
        boxShadow: '0 0 10px rgba(255, 238, 34, 0.12)',
      },
      lit: true,
    };
  }
  return {
    className: 'border border-[#22BBFF]/35 text-ink-secondary',
    style: {
      backgroundColor: 'rgba(34, 187, 255, 0.12)',
    },
    lit: true,
  };
}

export function RecordWall({
  theme,
  entries,
  broadcasts = [],
  achievements,
  onManualCheckIn,
  onSelectEntry,
}) {
  const isPrts = theme === 'prts';
  const todayKey = getTodayKey();
  const [selectedDate, setSelectedDate] = useState(null);

  const days = useMemo(() => getRecentDays(35, parseDateKey(todayKey)), [todayKey]);
  const litCount = useMemo(
    () => days.filter((d) => Boolean(entries?.[d.dateKey])).length,
    [days, entries]
  );

  const selectedEntry = selectedDate ? entries?.[selectedDate] || null : null;
  const selectedBroadcast = selectedEntry
    ? selectedEntry.savedBroadcast?.text?.trim()
      ? selectedEntry.savedBroadcast
      : (broadcasts || []).find((b) => b && b.date === selectedEntry.date && b.text?.trim()) || null
    : null;
  const selectedKeywords = selectedEntry
    ? selectedEntry.keywords?.length
      ? selectedEntry.keywords
      : extractLocalKeywords(selectedEntry, 3)
    : [];
  const selectedSummary = selectedEntry
    ? selectedEntry.summary || buildLocalSummary(selectedEntry)
    : '';

  return (
    <div className="space-y-4">
      {/* Sanity / Status Curve Monitor */}
      <SanityCurveChart
        theme={theme}
        entries={entries}
        onSelectDate={(dateKey) => setSelectedDate(dateKey)}
      />

      {/* Header stat bar */}
      <div className="surface-card space-y-4 p-4">
        <div className="flex items-end justify-between gap-3">
          <div>
            <div className="meta-label text-[0.625rem] text-accent">
              {isPrts ? 'RHODES DECK // 点亮宿舍' : '近 35 天情绪热力图'}
            </div>
            <div className="mt-0.5 text-sm font-medium text-ink">
              {isPrts ? (
                <>
                  近 35 日已点亮 <span className="metric-num text-accent">{litCount}</span> 间灯室
                </>
              ) : (
                <>
                  已安静记录 <span className="metric-num">{litCount}</span> 个夜晚
                </>
              )}
            </div>
          </div>
          <span className="text-[0.6875rem] text-ink-muted">
            {isPrts ? '空置无惩罚' : '按自己的节奏来'}
          </span>
        </div>

        {/* PRTS Rhodes Island Deck Grid OR Minimal Heatmap */}
        {isPrts ? (
          <div className="space-y-3">
            <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2 md:gap-4">
              {DECK_GROUPS.map((group, gIdx) => {
                const slice = days.slice(gIdx * 7, (gIdx + 1) * 7);
                return (
                  <div key={group.label} className="space-y-1">
                    <div className="flex items-center justify-between text-[0.5625rem] text-ink-muted">
                      <span className="meta-label tracking-wider">{group.label}</span>
                      <span className="metric-num">
                        {slice.filter((d) => Boolean(entries?.[d.dateKey])).length}/7
                      </span>
                    </div>
                    <div className="grid grid-cols-7 gap-1.5 rounded-xl bg-bg/60 p-1.5">
                      {slice.map((day) => {
                        const entry = entries?.[day.dateKey];
                        const style = getPrtsDormStyle(entry);
                        const isToday = day.dateKey === todayKey;
                        return (
                          <button
                            key={day.dateKey}
                            type="button"
                            onClick={() => setSelectedDate(day.dateKey)}
                            style={style.style}
                            className={`relative flex aspect-square flex-col items-center justify-center rounded-lg transition-transform active:scale-95 ${style.className} ${
                              isToday ? 'ring-1 ring-white/75' : ''
                            }`}
                            aria-label={`${day.dateKey} ${entry ? '已点亮' : '未记录'}`}
                          >
                            <span className="metric-num text-[0.625rem] leading-none">{day.dayNum}</span>
                            {style.lit && (
                              <span className="mt-1 h-1 w-3 rounded-full bg-current opacity-80" />
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Subtle legend */}
            <div className="flex items-center justify-end gap-3 pt-1 text-[0.625rem] text-ink-muted">
              <span className="inline-flex items-center gap-1">
                <span className="h-2.5 w-2.5 rounded-sm border border-white/10 bg-white/[0.03]" />
                静默
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="h-2.5 w-2.5 rounded-sm bg-[#22BBFF]/20 ring-1 ring-[#22BBFF]/40" />
                低理智
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="h-2.5 w-2.5 rounded-sm bg-[#FFEE22]/30 ring-1 ring-[#FFEE22]/60" />
                平稳
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="h-2.5 w-2.5 rounded-sm bg-[#22BBFF]/55 ring-1 ring-[#22BBFF]" />
                充沛
              </span>
            </div>
          </div>
        ) : (
          <div className="mx-auto max-w-[27.5rem] space-y-3">
            <div className="grid grid-cols-7 gap-2">
              {days.map((day) => {
                const entry = entries?.[day.dateKey];
                const cell = getMinimalCellStyle(entry);
                const isToday = day.dateKey === todayKey;
                return (
                  <button
                    key={day.dateKey}
                    type="button"
                    onClick={() => setSelectedDate(day.dateKey)}
                    style={cell.style}
                    className={`flex aspect-square items-center justify-center rounded-xl transition-transform active:scale-95 ${cell.className} ${
                      isToday ? 'ring-1 ring-ink/60' : ''
                    }`}
                    aria-label={`${day.dateKey} ${entry ? '已记录' : '未记录'}`}
                  >
                    <span className="metric-num text-[0.6875rem]">{day.dayNum}</span>
                  </button>
                );
              })}
            </div>
            <div className="flex items-center justify-between text-[0.625rem] text-ink-muted">
              <span>{days[0].month}/{days[0].dayNum} — 今天</span>
              <div className="flex items-center gap-1.5">
                <span>低</span>
                <span className="h-2.5 w-2.5 rounded-sm bg-card-elevated" />
                <span className="h-2.5 w-2.5 rounded-sm bg-[#E2E4E9]/20" />
                <span className="h-2.5 w-2.5 rounded-sm bg-[#E2E4E9]/55" />
                <span className="h-2.5 w-2.5 rounded-sm bg-[#E2E4E9]/90" />
                <span>高</span>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Low-Anxiety Check-in & 12 Hexagonal Medal Showcase (T3 -> T2 -> T1) */}
      <MedalShowcase
        theme={theme}
        achievements={achievements}
        onManualCheckIn={onManualCheckIn}
      />

      {/* Day detail side drawer */}
      <SideDrawer
        open={Boolean(selectedDate)}
        onClose={() => setSelectedDate(null)}
        title={selectedDate ? formatDateDisplay(selectedDate, theme) : ''}
        subtitle={
          isPrts
            ? selectedEntry
              ? 'DORM LIT // 档案详情'
              : 'DORM STANDBY // 空置日期'
            : selectedEntry
              ? '当日记忆'
              : '空白的夜晚'
        }
      >
        {selectedEntry ? (
          <div className="space-y-4 text-xs">
            <div className="flex items-center justify-between rounded-xl bg-card-elevated px-3.5 py-2.5">
              <span className="text-ink-secondary">{isPrts ? '理智值' : '状态值'}</span>
              <span className="metric-num text-base font-semibold text-accent">
                {selectedEntry.statusValue} / {selectedEntry.statusMax || (isPrts ? 135 : 100)}
              </span>
            </div>

            {selectedSummary && (
              <div className="space-y-1">
                <div className="meta-label text-[0.625rem] text-ink-muted">当日摘要</div>
                <p className="text-sm font-medium text-ink">{selectedSummary}</p>
              </div>
            )}

            {selectedKeywords.length > 0 && (
              <div className="space-y-1.5">
                <div className="meta-label flex items-center gap-1 text-[0.625rem] text-ink-muted">
                  <Sparkles className="h-3 w-3 text-accent" />
                  记忆关键词
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {selectedKeywords.map((kw) => (
                    <span
                      key={kw}
                      className="rounded-full bg-accent-soft px-2.5 py-1 text-[0.6875rem] text-accent"
                    >
                      #{kw}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {(selectedEntry.steps || selectedEntry.sleepHours) && (
              <div className="flex flex-wrap gap-2 text-[0.6875rem] text-ink-secondary">
                {selectedEntry.steps ? (
                  <span className="metric-num inline-flex items-center gap-1 rounded-lg bg-card-elevated px-2.5 py-1">
                    <Footprints className="h-3 w-3 text-accent" />
                    {selectedEntry.steps} 步
                  </span>
                ) : null}
                {selectedEntry.sleepHours ? (
                  <span className="metric-num inline-flex items-center gap-1 rounded-lg bg-card-elevated px-2.5 py-1">
                    <MoonStar className="h-3 w-3 text-accent" />
                    睡眠 {selectedEntry.sleepHours}h
                  </span>
                ) : null}
              </div>
            )}

            {selectedEntry.bodyTags?.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {selectedEntry.bodyTags.map((tag) => (
                  <span key={tag} className="rounded-lg bg-card-elevated px-2 py-0.5 text-[0.6875rem] text-ink-secondary">
                    {tag}
                  </span>
                ))}
              </div>
            )}

            {selectedEntry.diary?.trim() && (
              <div className="space-y-1 border-t border-line-subtle pt-3">
                <div className="meta-label text-[0.625rem] text-ink-muted">当日日记</div>
                <p className="prts-serif whitespace-pre-wrap text-sm leading-relaxed text-ink">
                  {selectedEntry.diary}
                </p>
              </div>
            )}

            {Array.isArray(selectedEntry.fragments) && selectedEntry.fragments.length > 0 && (
              <div className="space-y-1.5 border-t border-line-subtle pt-3">
                <div className="meta-label text-[0.625rem] text-ink-muted">
                  碎片速记（{selectedEntry.fragments.length}）
                </div>
                <div
                  className={`space-y-1 rounded-xl p-2.5 text-[0.6875rem] ${
                    isPrts ? 'bg-bg/60 font-mono' : 'bg-card-elevated/60'
                  }`}
                >
                  {selectedEntry.fragments.map((f, idx) => (
                    <div key={f.id || idx} className="flex gap-2 leading-relaxed">
                      <span className={`metric-num shrink-0 ${isPrts ? 'text-[#38BDF8]' : 'text-accent'}`}>
                        [{f.time || '--:--'}]
                      </span>
                      <span className="break-words text-ink-secondary">{f.text}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {selectedBroadcast && (
              <div className="space-y-1.5 border-t border-line-subtle pt-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="meta-label inline-flex items-center gap-1 text-[0.625rem] text-accent">
                    <Radio className="h-3 w-3" />
                    当日晚间简报{selectedBroadcast.personaName ? ` · ${selectedBroadcast.personaName}` : ''}
                  </span>
                  {selectedBroadcast.createdAt && (
                    <span className="metric-num text-[0.625rem] text-ink-muted">
                      {selectedBroadcast.model && selectedBroadcast.model !== 'local-mock'
                        ? `${selectedBroadcast.model} · `
                        : ''}
                      {formatTimeShort(selectedBroadcast.createdAt)}
                    </span>
                  )}
                </div>
                <div className="rounded-xl bg-card-elevated/75 p-3">
                  <p className="prts-serif whitespace-pre-wrap text-xs leading-relaxed text-ink-secondary">
                    {selectedBroadcast.text}
                  </p>
                </div>
              </div>
            )}

            <button
              type="button"
              onClick={() => {
                const target = selectedEntry.date;
                setSelectedDate(null);
                onSelectEntry(target);
              }}
              className="theme-btn-primary w-full py-2.5 text-xs"
            >
              载入编辑
            </button>
          </div>
        ) : (
          <div className="space-y-3 py-6 text-center text-xs text-ink-muted">
            <p className="text-sm text-ink-secondary">
              {isPrts ? '这间宿舍这一晚处于静默状态。' : '这一晚没有留下记录。'}
            </p>
            <p>断签没有任何惩罚，想写的时候随时回来就好。</p>
          </div>
        )}
      </SideDrawer>
    </div>
  );
}
