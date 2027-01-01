import React, { useMemo, useState } from 'react';
import { Activity, MoonStar } from 'lucide-react';
import { formatDateDisplay, getTodayKey, parseDateKey } from '@/utils/date';

const RANGES = [
  { id: 7, label: '近 7 天' },
  { id: 30, label: '近 30 天' },
];

function buildRecentDatePoints(entries, daysCount, targetMax, baseDate = new Date()) {
  const now = baseDate instanceof Date ? baseDate : new Date();
  const points = [];
  for (let i = daysCount - 1; i >= 0; i -= 1) {
    const dt = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
    const y = dt.getFullYear();
    const m = String(dt.getMonth() + 1).padStart(2, '0');
    const d = String(dt.getDate()).padStart(2, '0');
    const dateKey = `${y}-${m}-${d}`;
    const entry = entries?.[dateKey] || null;
    let value = null;
    if (entry && entry.statusValue !== undefined && entry.statusValue !== null) {
      const fromMax = Number(entry.statusMax) || 100;
      const ratio = Math.min(1, Math.max(0, Number(entry.statusValue) / fromMax));
      value = Math.round(ratio * targetMax);
    }
    points.push({
      index: daysCount - 1 - i,
      dateKey,
      label: `${dt.getMonth() + 1}/${dt.getDate()}`,
      value,
      sleepHours: entry?.sleepHours !== '' && entry?.sleepHours != null ? Number(entry.sleepHours) : null,
      entry,
    });
  }
  return points;
}

// Smooth Catmull-Rom / cubic Bezier path for recorded segments (clamped strictly inside plot bounds)
function buildSmoothPath(coords, minY, maxY) {
  if (coords.length === 0) return '';
  if (coords.length === 1) return `M ${coords[0].x} ${coords[0].y}`;
  const clampY = (y) => Math.max(minY, Math.min(maxY, y));
  let d = `M ${coords[0].x} ${coords[0].y}`;
  for (let i = 0; i < coords.length - 1; i += 1) {
    const p0 = coords[i - 1] || coords[i];
    const p1 = coords[i];
    const p2 = coords[i + 1];
    const p3 = coords[i + 2] || p2;

    const cp1x = p1.x + (p2.x - p0.x) / 6;
    const cp1y = clampY(p1.y + (p2.y - p0.y) / 6);
    const cp2x = p2.x - (p3.x - p1.x) / 6;
    const cp2y = clampY(p2.y - (p3.y - p1.y) / 6);
    d += ` C ${cp1x.toFixed(1)} ${cp1y.toFixed(1)}, ${cp2x.toFixed(1)} ${cp2y.toFixed(1)}, ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`;
  }
  return d;
}

export function SanityCurveChart({ theme, entries, onSelectDate }) {
  const isPrts = theme === 'prts';
  const targetMax = isPrts ? 135 : 100;
  const warningValue = Math.round(targetMax * 0.4); // 54 / 135 or 40 / 100

  const [rangeDays, setRangeDays] = useState(7);
  const [activeKey, setActiveKey] = useState(null);

  const todayKey = getTodayKey();
  const points = useMemo(
    () => buildRecentDatePoints(entries, rangeDays, targetMax, parseDateKey(todayKey)),
    [entries, rangeDays, targetMax, todayKey]
  );

  const recorded = useMemo(() => points.filter((p) => p.value !== null), [points]);
  const avgValue = useMemo(() => {
    if (recorded.length === 0) return null;
    const sum = recorded.reduce((acc, p) => acc + p.value, 0);
    return Math.round(sum / recorded.length);
  }, [recorded]);

  const activePoint = useMemo(() => {
    if (activeKey) {
      const found = points.find((p) => p.dateKey === activeKey);
      if (found) return found;
    }
    return recorded[recorded.length - 1] || null;
  }, [activeKey, points, recorded]);

  // SVG coordinate system
  const W = 360;
  const H = 152;
  const padL = 28;
  const padR = 12;
  const padT = 14;
  const padB = 24;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  const toX = (idx) => (points.length <= 1 ? padL + plotW / 2 : padL + (idx / (points.length - 1)) * plotW);
  const toY = (val) => padT + (1 - Math.min(1, Math.max(0, val / targetMax))) * plotH;

  const recordedCoords = recorded.map((p) => ({
    ...p,
    x: toX(p.index),
    y: toY(p.value),
  }));

  const linePath = buildSmoothPath(recordedCoords, padT, padT + plotH);
  const areaPath =
    recordedCoords.length >= 2
      ? `${linePath} L ${recordedCoords[recordedCoords.length - 1].x.toFixed(1)} ${(padT + plotH).toFixed(1)} L ${recordedCoords[0].x.toFixed(1)} ${(padT + plotH).toFixed(1)} Z`
      : '';

  const strokeColor = isPrts ? '#38BDF8' : 'rgba(226, 228, 233, 0.78)';
  const warningColor = isPrts ? 'rgba(255, 238, 34, 0.5)' : 'rgba(226, 228, 233, 0.25)';
  const avgColor = isPrts ? 'rgba(56, 189, 248, 0.45)' : 'rgba(226, 228, 233, 0.35)';
  const gradientId = isPrts ? 'sanity-grad-prts' : 'sanity-grad-min';

  return (
    <div className="surface-card space-y-3 p-4">
      {/* Header + 7d/30d Switch */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div
            className={`meta-label flex items-center gap-1.5 text-[0.625rem] ${
              isPrts ? 'text-[#38BDF8]' : 'text-ink-secondary'
            }`}
          >
            <Activity className="h-3.5 w-3.5" />
            <span>{isPrts ? 'DORM MONITOR // 理智曲线' : '状态变化曲线'}</span>
          </div>
          <div className="mt-0.5 text-xs text-ink-muted">
            {recorded.length > 0 ? (
              <>
                均值 <span className={`metric-num font-medium ${isPrts ? 'text-[#38BDF8]' : 'text-ink'}`}>{avgValue}</span> / {targetMax}
                {' · '}警戒 <span className="metric-num">{warningValue}</span>
              </>
            ) : (
              '当前区间暂无记录数据'
            )}
          </div>
        </div>

        <div className="flex rounded-xl bg-bg/60 p-0.5">
          {RANGES.map((r) => (
            <button
              key={r.id}
              type="button"
              onClick={() => {
                setRangeDays(r.id);
                setActiveKey(null);
              }}
              className={`metric-num rounded-lg px-2.5 py-1 text-[0.625rem] transition-colors ${
                rangeDays === r.id
                  ? isPrts
                    ? 'bg-[#38BDF8]/20 font-medium text-[#38BDF8] ring-1 ring-inset ring-[#38BDF8]/40'
                    : 'bg-accent font-medium text-accent-ink'
                  : 'text-ink-muted hover:text-ink'
              }`}
            >
              {r.label}
            </button>
          ))}
        </div>
      </div>

      {/* Pure SVG Chart */}
      <div className={`w-full overflow-hidden rounded-xl ${isPrts ? 'bg-bg/60' : 'bg-card-elevated/35'} px-1 py-2`}>
        <svg viewBox={`0 0 ${W} ${H}`} className="block h-auto w-full" role="img" aria-label="理智值变化曲线">
          <defs>
            <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={isPrts ? '#38BDF8' : '#E2E4E9'} stopOpacity={isPrts ? 0.34 : 0.22} />
              <stop offset="100%" stopColor={isPrts ? '#38BDF8' : '#E2E4E9'} stopOpacity={0.01} />
            </linearGradient>
          </defs>

          {/* Horizontal reference ticks */}
          {[0, Math.round(targetMax / 2), targetMax].map((tick) => {
            const y = toY(tick);
            return (
              <g key={tick}>
                <line
                  x1={padL}
                  y1={y}
                  x2={W - padR}
                  y2={y}
                  stroke="rgba(255,255,255,0.06)"
                  strokeWidth="1"
                />
                <text
                  x={padL - 5}
                  y={y + 3}
                  textAnchor="end"
                  fontSize="8.5"
                  fill="rgba(160,170,185,0.65)"
                  className="metric-num"
                >
                  {tick}
                </text>
              </g>
            );
          })}

          {/* Warning dashed line */}
          <line
            x1={padL}
            y1={toY(warningValue)}
            x2={W - padR}
            y2={toY(warningValue)}
            stroke={warningColor}
            strokeWidth="1"
            strokeDasharray="4 3"
          />

          {/* Average dashed line */}
          {avgValue !== null && (
            <line
              x1={padL}
              y1={toY(avgValue)}
              x2={W - padR}
              y2={toY(avgValue)}
              stroke={avgColor}
              strokeWidth="1"
              strokeDasharray="2 3"
            />
          )}

          {/* Area fill */}
          {areaPath && <path d={areaPath} fill={`url(#${gradientId})`} />}

          {/* Smooth line */}
          {linePath && (
            <path
              d={linePath}
              fill="none"
              stroke={strokeColor}
              strokeWidth={isPrts ? '2' : '1.75'}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          )}

          {/* X-axis edge labels */}
          {points.length > 0 && (
            <>
              <text
                x={padL}
                y={H - 6}
                textAnchor="start"
                fontSize="8.5"
                fill="rgba(160,170,185,0.65)"
                className="metric-num"
              >
                {points[0].label}
              </text>
              <text
                x={padL + plotW / 2}
                y={H - 6}
                textAnchor="middle"
                fontSize="8.5"
                fill="rgba(160,170,185,0.5)"
                className="metric-num"
              >
                {points[Math.floor(points.length / 2)].label}
              </text>
              <text
                x={W - padR}
                y={H - 6}
                textAnchor="end"
                fontSize="8.5"
                fill="rgba(160,170,185,0.65)"
                className="metric-num"
              >
                今天
              </text>
            </>
          )}

          {/* Interactive data nodes */}
          {recordedCoords.map((pt) => {
            const isSelected = activePoint?.dateKey === pt.dateKey;
            return (
              <g
                key={pt.dateKey}
                className="cursor-pointer"
                onMouseEnter={() => setActiveKey(pt.dateKey)}
                onClick={() => setActiveKey(pt.dateKey)}
              >
                {isSelected && (
                  <line
                    x1={pt.x}
                    y1={padT}
                    x2={pt.x}
                    y2={padT + plotH}
                    stroke={isPrts ? 'rgba(56,189,248,0.28)' : 'rgba(226,228,233,0.18)'}
                    strokeWidth="1"
                  />
                )}
                {/* Invisible larger touch target */}
                <circle cx={pt.x} cy={pt.y} r="10" fill="transparent" />
                <circle
                  cx={pt.x}
                  cy={pt.y}
                  r={isSelected ? 4.2 : rangeDays === 30 ? 2.2 : 3}
                  fill={isSelected ? (isPrts ? '#38BDF8' : '#E2E4E9') : isPrts ? '#141516' : '#181A1D'}
                  stroke={strokeColor}
                  strokeWidth={isSelected ? 2 : 1.5}
                />
              </g>
            );
          })}
        </svg>
      </div>

      {/* Active Node Detail Strip */}
      {activePoint && activePoint.value !== null && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-card-elevated/65 px-3 py-2 text-[0.6875rem]">
          <div className="flex flex-wrap items-center gap-2">
            <span className="metric-num font-medium text-ink">
              {formatDateDisplay(activePoint.dateKey, theme)}
            </span>
            <span
              className={`metric-num font-semibold ${
                isPrts ? 'text-[#38BDF8]' : 'text-ink'
              }`}
            >
              {isPrts ? '理智' : '状态'} {activePoint.value}/{targetMax}
            </span>
            {activePoint.sleepHours !== null && (
              <span className="metric-num inline-flex items-center gap-1 rounded-md bg-bg/55 px-1.5 py-0.5 text-[0.625rem] text-ink-secondary">
                <MoonStar className="h-2.5 w-2.5 text-accent" />
                睡眠 {activePoint.sleepHours}h
              </span>
            )}
          </div>
          {onSelectDate && (
            <button
              type="button"
              onClick={() => onSelectDate(activePoint.dateKey)}
              className="meta-label text-[0.625rem] text-accent hover:opacity-80"
            >
              详情 →
            </button>
          )}
        </div>
      )}
    </div>
  );
}
