import React, { useState } from 'react';
import { ChevronDown, CloudRain, Lock, Music, Radio, Ship, Timer, Waves } from 'lucide-react';
import { UNLOCKABLE_BGMS } from '@/data/medals';
import { isBgmUnlocked } from '@/utils/achievementEngine';
import { Collapsible } from '@/components/ui/Collapsible';

const AMBIENT_OPTIONS = [
  { id: 'rain', label: '雨声', icon: CloudRain },
  { id: 'bridge', label: '舰桥引擎', icon: Ship },
  { id: 'radio', label: '电台底噪', icon: Radio },
];

const EASTER_EGG_AMBIENT = {
  id: 'rhodes-bgm',
  label: '罗德岛伴你前行',
  icon: Music,
};

const TIMER_OPTIONS = [
  { value: 0, label: '常开' },
  { value: 5, label: '5m' },
  { value: 15, label: '15m' },
  { value: 30, label: '30m' },
];

function formatCountdown(sec) {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function AmbientMixerPanel({
  theme,
  ambientConfig,
  ambient,
  easterEggUnlocked = false,
  achievements,
  onChangeAmbientConfig,
  className = '',
}) {
  const isPrts = theme === 'prts';
  const ambientOn = Boolean(ambientConfig?.enabled);
  const [ambientExpanded, setAmbientExpanded] = useState(false);

  const currentAmbientLabel = (() => {
    const t = ambientConfig?.type || 'rain';
    if (t === EASTER_EGG_AMBIENT.id) return EASTER_EGG_AMBIENT.label;
    const unlockable = UNLOCKABLE_BGMS.find((b) => b.id === t);
    if (unlockable) return isPrts ? unlockable.title : unlockable.minimalTitle || unlockable.title;
    return AMBIENT_OPTIONS.find((o) => o.id === t)?.label || '雨声';
  })();

  return (
    <section className={`surface-card overflow-hidden ${className}`}>
      <div className="flex items-center justify-between gap-3 px-4 py-3">
        <button
          type="button"
          onClick={() => setAmbientExpanded((v) => !v)}
          className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
        >
          <Waves className={`h-4 w-4 shrink-0 ${ambientOn ? 'text-accent' : 'text-ink-muted'}`} />
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5 text-xs font-medium text-ink">
              <span>助眠环境音</span>
              <span className="truncate text-[0.6875rem] font-normal text-ink-muted">
                · {currentAmbientLabel}
                {ambientOn
                  ? ambient?.isDucking
                    ? ' · 避让中'
                    : ambient?.remainingSec > 0
                      ? ` · ${formatCountdown(ambient.remainingSec)}`
                      : ` · ${Math.round(Math.min(0.6, ambientConfig?.volume ?? 0.2) * 100)}%`
                  : ''}
              </span>
            </div>
          </div>
          <ChevronDown
            className={`h-3.5 w-3.5 shrink-0 text-ink-muted transition-transform duration-200 ${
              ambientExpanded ? 'rotate-180' : ''
            }`}
          />
        </button>

        <button
          type="button"
          role="switch"
          aria-checked={ambientOn}
          onClick={() => {
            ambient?.ensureContext?.();
            onChangeAmbientConfig({ enabled: !ambientOn });
          }}
          className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border transition-colors ${
            ambientOn ? 'border-accent bg-accent' : 'border-line-strong bg-card-elevated'
          }`}
          aria-label={ambientOn ? '关闭环境音' : '开启环境音'}
        >
          <span
            className={`pointer-events-none block h-4 w-4 rounded-full shadow-sm transition-transform duration-200 ${
              ambientOn
                ? 'translate-x-[1.4375rem] bg-accent-ink'
                : 'translate-x-[0.1875rem] bg-ink-secondary'
            }`}
          />
        </button>
      </div>

      <Collapsible open={ambientExpanded}>
        <div className="space-y-3 border-t border-line-subtle px-4 pb-4 pt-3">
          <div className="grid grid-cols-3 gap-2">
            {AMBIENT_OPTIONS.map((opt) => {
              const Icon = opt.icon;
              const active = (ambientConfig?.type || 'rain') === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    ambient?.ensureContext?.();
                    onChangeAmbientConfig({ type: opt.id, enabled: true });
                  }}
                  className={`flex items-center justify-center gap-1 rounded-xl px-2 py-2 text-[0.6875rem] transition-colors ${
                    active && ambientOn
                      ? 'bg-accent-soft font-medium text-accent ring-1 ring-accent/45'
                      : active
                        ? 'bg-card-elevated text-ink ring-1 ring-line-subtle'
                        : 'bg-bg/40 text-ink-muted hover:text-ink-secondary'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5 shrink-0" />
                  <span className="whitespace-nowrap">{opt.label}</span>
                </button>
              );
            })}
          </div>

          {easterEggUnlocked && (
            <button
              type="button"
              onClick={() => {
                ambient?.ensureContext?.();
                onChangeAmbientConfig({ type: EASTER_EGG_AMBIENT.id, enabled: true });
              }}
              className={`flex w-full items-center justify-between rounded-xl px-3 py-2 text-xs transition-colors ${
                (ambientConfig?.type || 'rain') === EASTER_EGG_AMBIENT.id && ambientOn
                  ? 'bg-accent-soft font-medium text-accent ring-1 ring-accent/45'
                  : (ambientConfig?.type || 'rain') === EASTER_EGG_AMBIENT.id
                    ? 'bg-card-elevated text-ink ring-1 ring-line-subtle'
                    : 'bg-bg/40 text-ink-secondary hover:text-ink'
              }`}
            >
              <span className="inline-flex items-center gap-2">
                <Music className="h-3.5 w-3.5 shrink-0 text-accent" />
                <span>{EASTER_EGG_AMBIENT.label}</span>
              </span>
              <span className="meta-label text-[0.5625rem] text-accent">SPECIAL</span>
            </button>
          )}

          {/* Unlockable Medal BGMs / Soundscapes */}
          <div className="space-y-1.5 border-t border-line-subtle pt-2.5">
            <div className="meta-label text-[0.5625rem] text-ink-muted">
              {isPrts ? 'UNLOCKABLE SOUNDSCAPES // 蚀刻章声景' : '解锁专属声景'}
            </div>
            {UNLOCKABLE_BGMS.map((bgm) => {
              const unlocked = isBgmUnlocked(bgm.id, achievements, easterEggUnlocked);
              const active = (ambientConfig?.type || 'rain') === bgm.id;
              const label = isPrts ? bgm.title : bgm.minimalTitle || bgm.title;
              const prog = bgm.progressText(achievements?.stats || {});

              if (unlocked) {
                return (
                  <button
                    key={bgm.id}
                    type="button"
                    onClick={() => {
                      ambient?.ensureContext?.();
                      onChangeAmbientConfig({ type: bgm.id, enabled: true });
                    }}
                    className={`flex w-full items-center justify-between rounded-xl px-3 py-2 text-xs transition-colors ${
                      active && ambientOn
                        ? 'bg-accent-soft font-medium text-accent ring-1 ring-accent/45'
                        : active
                          ? 'bg-card-elevated text-ink ring-1 ring-line-subtle'
                          : 'bg-bg/40 text-ink-secondary hover:text-ink'
                    }`}
                  >
                    <span className="inline-flex min-w-0 items-center gap-2">
                      <Music
                        className="h-3.5 w-3.5 shrink-0"
                        style={{ color: isPrts ? bgm.accent : undefined }}
                      />
                      <span className="truncate">{label}</span>
                    </span>
                    <span className="meta-label shrink-0 text-[0.5625rem] text-accent">
                      {active && ambientOn ? 'PLAYING' : 'BGM'}
                    </span>
                  </button>
                );
              }

              return (
                <div
                  key={bgm.id}
                  className="flex items-center justify-between gap-2 rounded-xl bg-bg/30 px-3 py-2 opacity-55"
                  title={bgm.unlockHint}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 text-[0.6875rem] text-ink-muted">
                      <Lock className="h-3 w-3 shrink-0" />
                      <span className="truncate">{bgm.hiddenHint ? 'ENCRYPTED // ???' : label}</span>
                    </div>
                    <div className="truncate pl-4 text-[0.5625rem] text-ink-muted">
                      {bgm.unlockHint}
                    </div>
                  </div>
                  <span className="metric-num shrink-0 text-[0.5625rem] text-ink-muted">{prog}</span>
                </div>
              );
            })}
          </div>

          <div className="space-y-2">
            <div className="flex items-center gap-3">
              <span className="shrink-0 text-[0.625rem] text-ink-muted">音量</span>
              <input
                type="range"
                min={0.02}
                max={0.6}
                step={0.02}
                value={Math.min(0.6, ambientConfig?.volume ?? 0.2)}
                style={{
                  '--progress': `${((Math.min(0.6, ambientConfig?.volume ?? 0.2) - 0.02) / 0.58) * 100}%`,
                }}
                onChange={(e) => onChangeAmbientConfig({ volume: Number(e.target.value) })}
                className="app-slider flex-1"
                aria-label="环境音音量"
              />
              <span className="metric-num w-9 text-right text-[0.625rem] text-ink-secondary">
                {Math.round(Math.min(0.6, ambientConfig?.volume ?? 0.2) * 100)}%
              </span>
            </div>

            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1 text-[0.625rem] text-ink-muted">
                <Timer className="h-3 w-3" />
                定时关闭
              </span>
              <div className="flex gap-1">
                {TIMER_OPTIONS.map((t) => {
                  const active = (ambientConfig?.timerMinutes ?? 0) === t.value;
                  return (
                    <button
                      key={t.value}
                      type="button"
                      onClick={() => onChangeAmbientConfig({ timerMinutes: t.value })}
                      className={`metric-num rounded-lg px-2 py-1 text-[0.625rem] transition-colors ${
                        active
                          ? 'bg-accent font-medium text-accent-ink'
                          : 'bg-card-elevated text-ink-secondary hover:text-ink'
                      }`}
                    >
                      {t.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </Collapsible>
    </section>
  );
}
