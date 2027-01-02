import React, { useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { Award, Check, Lock, Sparkles, X } from 'lucide-react';
import { MEDAL_DEFINITIONS, MEDAL_TIERS } from '@/data/medals';
import { MedalSvg } from '@/components/features/MedalSvg';
import { formatSnapshotTimestamp } from '@/utils/achievementEngine';
import { useBackHandler } from '@/hooks/useBackHandler';
import { BACK_PRIORITY } from '@/utils/backNavigation';
import { getTodayKey } from '@/utils/date';
import { hapticTap } from '@/utils/haptics';

const TIER_ORDER = ['T3', 'T2', 'T1'];

export function MedalInspectModal({ medal, record, stats, medals, theme, onClose }) {
  const isPrts = theme === 'prts';
  const [tilt, setTilt] = useState({ rx: 0, ry: 0, sheen: 0 });
  const unlocked = Boolean(record?.unlockedAt);
  const trimmed = Boolean(record?.trimmedAt);
  const tierMeta = MEDAL_TIERS[medal.tier] || MEDAL_TIERS.T1;
  const progress = medal.getProgress(stats, medals);

  useBackHandler(Boolean(medal), onClose, {
    priority: BACK_PRIORITY.MODAL,
    id: `medal-modal-${medal?.id}`,
  });

  const updateTiltFromEvent = (e) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = ((e.clientX - rect.left) / rect.width - 0.5) * 2; // -1..1
    const ny = ((e.clientY - rect.top) / rect.height - 0.5) * 2; // -1..1
    setTilt({
      rx: Math.max(-18, Math.min(18, -ny * 16)),
      ry: Math.max(-18, Math.min(18, nx * 16)),
      sheen: Math.max(-1, Math.min(1, nx * 0.85 + ny * 0.35)),
    });
  };

  const resetTilt = () => setTilt({ rx: 0, ry: 0, sheen: 0 });

  const displayName = isPrts ? medal.name : medal.minimalName || medal.name;
  const isHiddenLocked = Boolean(medal.hidden && !unlocked);
  const modalTitle = isHiddenLocked ? 'ENCRYPTED // ???' : displayName;
  const progressPct =
    progress.target > 0 ? Math.min(100, Math.round((progress.current / progress.target) * 100)) : 0;
  const snap = record?.snapshot;

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 px-5 pb-[calc(1.25rem+var(--safe-bottom))] pt-[calc(1.25rem+var(--safe-top))] backdrop-blur-md animate-soft-in"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={modalTitle}
    >
      <div
        className="surface-card relative w-full max-w-[23.5rem] space-y-4 overflow-hidden border border-line bg-card/95 p-5 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top bar */}
        <div className="flex items-start justify-between gap-2">
          <div className="space-y-0.5">
            <div className="meta-label flex items-center gap-1.5 text-[0.625rem] text-accent">
              <span>{medal.code}</span>
              <span>//</span>
              <span>{isHiddenLocked ? 'ENCRYPTED' : medal.enName}</span>
            </div>
            <div className="flex items-center gap-2">
              <h2 className="text-base font-semibold text-ink">{modalTitle}</h2>
              {trimmed && (
                <span className="inline-flex items-center gap-0.5 rounded-md bg-[#F59E0B]/15 px-1.5 py-0.5 text-[0.625rem] font-medium text-[#F59E0B]">
                  <Sparkles className="h-2.5 w-2.5" />
                  镀层
                </span>
              )}
              {!unlocked && (
                <span className="inline-flex items-center gap-0.5 rounded-md bg-card-elevated px-1.5 py-0.5 text-[0.625rem] text-ink-muted">
                  <Lock className="h-2.5 w-2.5" />
                  未解锁
                </span>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-ink-muted hover:text-ink"
            aria-label="关闭详情"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* 3D Interactive Medal Stage */}
        <div
          className="relative flex flex-col items-center justify-center rounded-2xl bg-bg/65 py-6 touch-none"
          style={{ perspective: '720px' }}
          onPointerDown={unlocked ? updateTiltFromEvent : undefined}
          onPointerMove={unlocked ? updateTiltFromEvent : undefined}
          onPointerUp={unlocked ? resetTilt : undefined}
          onPointerLeave={unlocked ? resetTilt : undefined}
          onPointerCancel={unlocked ? resetTilt : undefined}
        >
          <div
            style={{
              transform: unlocked ? `rotateX(${tilt.rx}deg) rotateY(${tilt.ry}deg)` : undefined,
              transition: tilt.rx === 0 && tilt.ry === 0 ? 'transform 320ms ease-out' : 'transform 45ms linear',
              transformStyle: 'preserve-3d',
            }}
          >
            <MedalSvg
              medal={medal}
              unlocked={unlocked}
              trimmed={trimmed}
              theme={theme}
              size={148}
              sheenOffset={unlocked ? tilt.sheen : 0}
            />
          </div>
          <div className="mt-2.5 text-[0.625rem] text-ink-muted">
            {unlocked
              ? '拖动或移动指针查看金属折光'
              : isHiddenLocked
                ? '隐藏蚀刻章 · 达成特殊条件后显现'
                : `尚未解锁 · 当前进度 ${progress.text}`}
          </div>
        </div>

        {/* Quote (only shown once unlocked) */}
        {unlocked ? (
          <p className="prts-serif text-center text-xs leading-relaxed text-ink">
            “{medal.quote}”
          </p>
        ) : (
          <p className="text-center text-[0.6875rem] text-ink-muted">
            {isHiddenLocked ? 'ENCRYPTED // 铭文已加密' : '达成下方条件后解锁蚀刻章与专属铭文'}
          </p>
        )}

        {/* Metadata & Conditions */}
        <div className="space-y-2.5 rounded-xl bg-card-elevated/65 p-3 text-[0.6875rem]">
          <div className="flex items-center justify-between text-ink-muted">
            <span>权重阶位</span>
            <span className="metric-num text-ink">{tierMeta.label}</span>
          </div>
          <div className="space-y-1">
            <div className="flex items-center justify-between">
              <span className="text-ink-muted">解锁条件</span>
              {!unlocked && !isHiddenLocked && (
                <span className="metric-num text-[0.625rem] text-accent">{progress.text}</span>
              )}
            </div>
            <div className={unlocked ? 'text-ink-secondary' : 'font-medium text-ink'}>
              {isHiddenLocked ? 'ENCRYPTED // ???（在日常使用中探索发现）' : medal.unlockCondition}
            </div>
            {!unlocked && !isHiddenLocked && (
              <div className="pt-1">
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-bg/70">
                  <div
                    className="h-full rounded-full bg-accent transition-all duration-300"
                    style={{ width: `${progressPct}%` }}
                  />
                </div>
              </div>
            )}
          </div>
          {!isHiddenLocked && (
            <div className="space-y-0.5">
              <div className="flex items-center justify-between">
                <span className="text-ink-muted">镀层条件</span>
                {unlocked && (
                  <span className="metric-num text-[0.625rem] text-accent">{progress.text}</span>
                )}
              </div>
              <div className="text-ink-secondary">{medal.trimCondition}</div>
            </div>
          )}
        </div>

        {/* Private Memory Snapshot Engraving */}
        {unlocked && snap && (
          <div className="metric-num border-t border-line-subtle pt-2.5 text-center text-[0.625rem] tracking-wider text-ink-muted">
            ARCHIVED · {formatSnapshotTimestamp(snap.at)} // {isPrts ? 'SANITY' : 'STATE'}{' '}
            {snap.sanityValue}/{snap.sanityMax}
          </div>
        )}
      </div>
    </div>,
    document.body
  );
}

export function MedalShowcase({ theme, achievements, onManualCheckIn }) {
  const isPrts = theme === 'prts';
  const [inspectId, setInspectId] = useState(null);
  const todayKey = getTodayKey();

  const checkIns = achievements?.checkIns || { dates: [], totalDays: 0, currentStreak: 0 };
  const stats = achievements?.stats || {};
  const medals = useMemo(() => achievements?.medals || {}, [achievements?.medals]);
  const checkedInToday = checkIns.dates?.includes(todayKey);

  const unlockedCount = useMemo(
    () => MEDAL_DEFINITIONS.filter((m) => Boolean(medals[m.id]?.unlockedAt)).length,
    [medals]
  );
  const trimmedCount = useMemo(
    () => MEDAL_DEFINITIONS.filter((m) => Boolean(medals[m.id]?.trimmedAt)).length,
    [medals]
  );

  const groupedByTier = useMemo(
    () =>
      TIER_ORDER.map((tier) => ({
        tier,
        meta: MEDAL_TIERS[tier],
        items: MEDAL_DEFINITIONS.filter((m) => m.tier === tier),
      })),
    []
  );

  const inspectingMedal = inspectId ? MEDAL_DEFINITIONS.find((m) => m.id === inspectId) : null;

  return (
    <div className="space-y-4">
      {/* Low-Anxiety Check-in Bar */}
      <div className="surface-card flex flex-wrap items-center justify-between gap-3 px-4 py-3.5">
        <div className="space-y-0.5">
          <div className="meta-label text-[0.625rem] text-accent">
            {isPrts ? 'GLORY PATH // 报到与蚀刻章' : '签到与纪念章'}
          </div>
          <div className="flex flex-wrap items-baseline gap-2.5 text-xs text-ink-secondary">
            <span>
              累计 <span className="metric-num font-semibold text-ink">{checkIns.totalDays || 0}</span> 天
            </span>
            <span className="text-ink-muted">·</span>
            <span>
              连续 <span className="metric-num text-ink">{checkIns.currentStreak || 0}</span> 天
            </span>
            <span className="text-ink-muted">·</span>
            <span className="inline-flex items-center gap-1">
              <Award className="h-3 w-3 text-accent" />
              <span className="metric-num text-ink">{unlockedCount}/12</span>
              {trimmedCount > 0 && (
                <span className="metric-num text-[0.625rem] text-[#F59E0B]">({trimmedCount}镀)</span>
              )}
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            if (!checkedInToday) {
              hapticTap();
              onManualCheckIn?.();
            }
          }}
          disabled={checkedInToday}
          className={`inline-flex shrink-0 items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs transition-colors ${
            checkedInToday
              ? 'bg-ok/15 text-ok'
              : 'theme-btn-primary'
          }`}
        >
          {checkedInToday ? <Check className="h-3.5 w-3.5" /> : <Sparkles className="h-3.5 w-3.5" />}
          <span>{checkedInToday ? '今日已报到' : '今日报到'}</span>
        </button>
      </div>

      {/* 12 Hexagonal Medals Stepped Honeycomb Board (T3 -> T2 -> T1) */}
      <div className="surface-card space-y-5 p-4">
        <div className="flex items-center justify-between">
          <div className="meta-label text-left text-[0.625rem] text-ink-muted">
            {isPrts ? 'MEDAL SUITE // 光荣之路（T3 → T1）' : '纪念章展板'}
          </div>
          <span className="text-[0.625rem] text-ink-muted">断签不清零进度 · 点击查看条件或检视</span>
        </div>

        <div className="space-y-5">
          {groupedByTier.map(({ tier, meta, items }) => (
            <div key={tier} className="space-y-2.5">
              <div className="flex items-center justify-between border-b border-line-subtle pb-1">
                <span className="meta-label text-[0.625rem] text-ink-secondary">
                  {isPrts ? `${meta.shortLabel} // ${meta.label.split('· ')[1]}` : meta.label}
                </span>
                <span className="metric-num text-[0.625rem] text-ink-muted">
                  {'◆'.repeat(meta.pips)}
                </span>
              </div>

              <div
                className={`grid gap-3 ${
                  tier === 'T3'
                    ? 'grid-cols-2 sm:grid-cols-4'
                    : 'grid-cols-2 sm:grid-cols-4'
                }`}
              >
                {items.map((medal) => {
                  const rec = medals[medal.id];
                  const unlocked = Boolean(rec?.unlockedAt);
                  const trimmed = Boolean(rec?.trimmedAt);
                  const isHiddenLocked = medal.hidden && !unlocked;
                  const progress = medal.getProgress(stats, medals);
                  const title = isHiddenLocked
                    ? 'ENCRYPTED // ???'
                    : isPrts
                      ? medal.name
                      : medal.minimalName || medal.name;

                  return (
                    <button
                      key={medal.id}
                      type="button"
                      onClick={() => {
                        hapticTap();
                        setInspectId(medal.id);
                      }}
                      className={`group flex cursor-pointer flex-col items-center justify-start rounded-2xl px-2 py-2.5 text-center transition-all hover:bg-card-elevated/60 active:scale-[0.98] ${
                        unlocked ? '' : 'opacity-85 hover:opacity-100'
                      }`}
                    >
                      <div className="flex h-[6.75rem] items-center justify-center">
                        <MedalSvg
                          medal={medal}
                          unlocked={unlocked}
                          trimmed={trimmed}
                          theme={theme}
                          size={meta.size}
                          className={unlocked ? 'transition-transform duration-200 group-hover:scale-105' : ''}
                        />
                      </div>

                      <div className="mt-1.5 w-full space-y-0.5">
                        <div className="flex items-center justify-center gap-1">
                          {isHiddenLocked && <Lock className="h-2.5 w-2.5 shrink-0 text-ink-muted" />}
                          <span
                            className={`truncate text-[0.6875rem] font-medium ${
                              unlocked ? 'text-ink' : 'text-ink-muted'
                            }`}
                          >
                            {title}
                          </span>
                        </div>
                        <div className="metric-num truncate text-[0.5625rem] text-ink-muted">
                          {isHiddenLocked
                            ? '隐藏条件'
                            : unlocked
                              ? trimmed
                                ? `${medal.code} · 已镀层`
                                : `${medal.code} · ${progress.text}`
                              : progress.text}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </div>

      {inspectingMedal && (
        <MedalInspectModal
          medal={inspectingMedal}
          record={medals[inspectingMedal.id]}
          stats={stats}
          medals={medals}
          theme={theme}
          onClose={() => setInspectId(null)}
        />
      )}
    </div>
  );
}
