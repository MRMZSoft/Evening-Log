import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Award,
  BellRing,
  Check,
  Eye,
  RotateCcw,
  Sparkles,
  Terminal,
  Unlock,
} from 'lucide-react';
import { MEDAL_DEFINITIONS, MEDAL_TIERS } from '@/data/medals';
import { MedalSvg } from '@/components/features/MedalSvg';
import { useBackHandler } from '@/hooks/useBackHandler';
import { BACK_PRIORITY } from '@/utils/backNavigation';
import { hapticTap } from '@/utils/haptics';

const TIER_ORDER = ['T3', 'T2', 'T1'];

export function DevLabView({
  theme,
  achievements,
  onDevAction,
  onInspectMedal,
  onBack,
}) {
  const isPrts = theme === 'prts';
  const [previewMode, setPreviewMode] = useState('actual'); // 'actual' | 'unlocked' | 'trimmed'
  const medals = useMemo(() => achievements?.medals || {}, [achievements?.medals]);
  const stats = achievements?.stats || {};
  const checkIns = achievements?.checkIns || { totalDays: 0, currentStreak: 0 };

  useBackHandler(true, onBack, {
    priority: BACK_PRIORITY.SUBVIEW,
    id: 'dev-lab-page',
  });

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

  return (
    <div className="animate-soft-in view-safe-pb space-y-4 px-5 pt-2">
      {/* Standalone Top Bar */}
      <section className="flex items-center justify-between gap-3 pt-1">
        <div className="flex min-w-0 items-center gap-2.5">
          <button
            type="button"
            onClick={onBack}
            className="theme-btn-ghost inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl"
            aria-label="返回设置"
            title="返回设置"
          >
            <ArrowLeft className="h-4 w-4" />
          </button>
          <div className="min-w-0">
            <div className="meta-label flex items-center gap-1.5 text-[0.625rem] text-accent">
              <Terminal className="h-3 w-3" />
              <span>{isPrts ? 'DEV LAB // MEDAL SANDBOX' : '开发者模式'}</span>
            </div>
            <h1 className="truncate text-lg font-semibold tracking-tight text-ink">
              开发者测试台
            </h1>
          </div>
        </div>

        <div className="metric-num shrink-0 rounded-xl bg-card px-2.5 py-1.5 text-[0.6875rem] text-ink-secondary">
          <span className="font-semibold text-ink">{unlockedCount}</span>/12 ·{' '}
          <span className="text-[#F59E0B]">{trimmedCount}镀</span>
        </div>
      </section>

      {/* Top Controls Grid */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {/* Appearance Override + Batch Actions */}
        <section className="surface-card space-y-3.5 p-4 text-xs">
          <div className="space-y-2">
            <div className="meta-label flex items-center gap-1.5 text-[0.625rem] text-ink-muted">
              <Eye className="h-3.5 w-3.5 text-accent" />
              <span>外观预览模式（不改存档，点击六边形直接 3D 检视）</span>
            </div>
            <div className="grid grid-cols-3 gap-1.5">
              {[
                { id: 'actual', label: '真实存档态' },
                { id: 'unlocked', label: '全部已解锁' },
                { id: 'trimmed', label: '全部镀层态' },
              ].map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setPreviewMode(opt.id)}
                  className={`rounded-xl py-2 text-[0.6875rem] transition-colors ${
                    previewMode === opt.id
                      ? 'bg-accent font-medium text-accent-ink'
                      : 'bg-card-elevated text-ink-secondary hover:text-ink'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2 pt-0.5">
            <button
              type="button"
              onClick={() => {
                hapticTap();
                onDevAction?.({ type: 'unlock_all' });
              }}
              className="theme-btn-ghost flex items-center justify-center gap-1.5 py-2.5 text-xs"
            >
              <Unlock className="h-3.5 w-3.5 text-accent" />
              <span>全部解锁 (+BGM)</span>
            </button>
            <button
              type="button"
              onClick={() => {
                hapticTap();
                onDevAction?.({ type: 'trim_all' });
              }}
              className="theme-btn-ghost flex items-center justify-center gap-1.5 py-2.5 text-xs"
            >
              <Sparkles className="h-3.5 w-3.5 text-[#F59E0B]" />
              <span>全部升级镀层</span>
            </button>
            <button
              type="button"
              onClick={() => {
                hapticTap();
                onDevAction?.({ type: 'test_toast' });
              }}
              className="theme-btn-ghost flex items-center justify-center gap-1.5 py-2.5 text-xs"
            >
              <BellRing className="h-3.5 w-3.5 text-accent" />
              <span>测试顶部 Toast</span>
            </button>
            <button
              type="button"
              onClick={() => {
                hapticTap();
                onDevAction?.({ type: 'reset_all' });
              }}
              className="theme-btn-ghost flex items-center justify-center gap-1.5 py-2.5 text-xs text-danger/90 hover:text-danger"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>重置蚀刻章</span>
            </button>
          </div>
        </section>

        {/* Live Achievement Stats Telemetry */}
        <section className="surface-card space-y-3 p-4 text-xs">
          <div className="meta-label text-[0.625rem] text-ink-muted">
            {isPrts ? 'TELEMETRY // 实时成就计数' : '实时行为统计'}
          </div>
          <div className="grid grid-cols-3 gap-2">
            {[
              { label: '累计 / 连续签到', value: `${checkIns.totalDays || 0}d / ${checkIns.currentStreak || 0}d` },
              { label: '凯尔希 / 阿米娅', value: `${stats.kaltsitDays?.length || 0}d / ${stats.amiyaDays?.length || 0}d` },
              { label: '收听 / 凌晨记录', value: `${stats.broadcastListenCount || 0} / ${stats.lateNightCount || 0}` },
              { label: '高理智连续峰值', value: `${stats.maxHighSanityStreak || 0} 天` },
              { label: '碎片 (日峰 / 总)', value: `${stats.maxDailyFragments || 0} / ${stats.totalFragments || 0}` },
              { label: '早安 / 充电触发', value: `${stats.morningTriggerCount || 0} / ${stats.chargeTriggerCount || 0}` },
            ].map((item) => (
              <div key={item.label} className="rounded-xl bg-bg/55 p-2.5">
                <div className="truncate text-[0.625rem] text-ink-muted">{item.label}</div>
                <div className="metric-num mt-1 text-xs font-semibold text-ink">{item.value}</div>
              </div>
            ))}
          </div>
          <div className="rounded-xl bg-card-elevated/45 px-3 py-2 text-[0.6875rem] leading-relaxed text-ink-muted">
            入口：设置 → 关于本软件 → 连续点击版本号 7 次。点击下方任意蚀刻章可呼出 3D 金属折光检视。
          </div>
        </section>
      </div>

      {/* Tiered 12 Medals Preview & Individual Controls */}
      <div className="space-y-4">
        {groupedByTier.map(({ tier, meta, items }) => (
          <section key={tier} className="surface-card space-y-3 p-4">
            <div className="flex items-center justify-between border-b border-line-subtle pb-2">
              <span className="meta-label text-[0.625rem] text-accent">
                {meta.shortLabel} // {meta.label.split(' · ')[1]}
              </span>
              <span className="metric-num text-[0.625rem] text-ink-muted">
                {'◆'.repeat(meta.pips)}
              </span>
            </div>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {items.map((medal) => {
                const rec = medals[medal.id];
                const actualUnlocked = Boolean(rec?.unlockedAt);
                const actualTrimmed = Boolean(rec?.trimmedAt);
                const shownUnlocked = previewMode === 'actual' ? actualUnlocked : true;
                const shownTrimmed =
                  previewMode === 'trimmed'
                    ? true
                    : previewMode === 'unlocked'
                      ? Boolean(medal.autoTrim)
                      : actualTrimmed;

                return (
                  <div
                    key={medal.id}
                    className="flex items-center gap-3.5 rounded-2xl bg-card-elevated/50 p-3"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        hapticTap();
                        onInspectMedal?.({
                          medal,
                          record: {
                            unlockedAt: rec?.unlockedAt || new Date().toISOString(),
                            trimmedAt: shownTrimmed ? rec?.trimmedAt || new Date().toISOString() : null,
                            snapshot: rec?.snapshot || {
                              at: new Date().toISOString(),
                              sanityValue: isPrts ? 120 : 88,
                              sanityMax: isPrts ? 135 : 100,
                            },
                          },
                        });
                      }}
                      className="shrink-0 transition-transform hover:scale-105 active:scale-95"
                      title="点击 3D 放大检视"
                    >
                      <MedalSvg
                        medal={medal}
                        unlocked={shownUnlocked}
                        trimmed={shownTrimmed}
                        theme={theme}
                        size={74}
                      />
                    </button>

                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="metric-num rounded bg-card px-1.5 py-0.5 text-[0.5625rem] text-accent">
                          {medal.code}
                        </span>
                        <span className="truncate text-xs font-medium text-ink">{medal.name}</span>
                        {medal.hidden && (
                          <span className="rounded bg-[#F59E0B]/15 px-1.5 py-0.5 text-[0.5625rem] text-[#F59E0B]">
                            隐藏
                          </span>
                        )}
                      </div>
                      <div className="truncate text-[0.625rem] text-ink-muted">
                        {medal.enName} ·{' '}
                        {actualTrimmed ? '已镀层' : actualUnlocked ? '已解锁' : '未解锁'}
                      </div>
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        <button
                          type="button"
                          onClick={() => onDevAction?.({ type: 'toggle_unlock', medalId: medal.id })}
                          className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[0.625rem] transition-colors ${
                            actualUnlocked
                              ? 'bg-ok/15 text-ok'
                              : 'bg-card text-ink-secondary hover:text-ink'
                          }`}
                        >
                          {actualUnlocked ? <Check className="h-3 w-3" /> : <Award className="h-3 w-3" />}
                          <span>{actualUnlocked ? '取消解锁' : '解锁'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onDevAction?.({ type: 'toggle_trim', medalId: medal.id })}
                          className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[0.625rem] transition-colors ${
                            actualTrimmed
                              ? 'bg-[#F59E0B]/20 text-[#F59E0B]'
                              : 'bg-card text-ink-secondary hover:text-ink'
                          }`}
                        >
                          <Sparkles className="h-3 w-3" />
                          <span>{actualTrimmed ? '取消镀层' : '镀层'}</span>
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}
