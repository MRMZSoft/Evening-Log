import React, { useMemo, useState } from 'react';
import {
  CalendarHeart,
  CheckCircle2,
  Circle,
  Clock,
  Plus,
  Repeat,
  Star,
  Trash2,
} from 'lucide-react';
import { SideDrawer } from './SideDrawer';
import {
  addDaysToDate,
  diffDateKeys,
  formatDateKeyFromDate,
  formatOffsetLabel,
  getNextLunarYearForMonthDay,
  getUpcomingCalendarEvents,
} from '../utils/calendarEvents';
import { formatDateDisplay } from '../utils/date';

const LUNAR_MONTHS = [
  '正月', '二月', '三月', '四月', '五月', '六月',
  '七月', '八月', '九月', '十月', '冬月', '腊月',
];
const LUNAR_DAYS = [
  '初一', '初二', '初三', '初四', '初五', '初六', '初七', '初八', '初九', '初十',
  '十一', '十二', '十三', '十四', '十五', '十六', '十七', '十八', '十九', '二十',
  '廿一', '廿二', '廿三', '廿四', '廿五', '廿六', '廿七', '廿八', '廿九', '三十',
];

export function ScheduleView({
  theme,
  schedules = [],
  anniversaries = [],
  onAddSchedule,
  onToggleSchedule,
  onDeleteSchedule,
  onAddAnniversary,
  onDeleteAnniversary,
  initialOpenAnniversary = false,
  onConsumedOpenAnniversary,
}) {
  const isPrts = theme === 'prts';
  const now = new Date();
  const todayKey = formatDateKeyFromDate(now);
  const tomorrowKey = formatDateKeyFromDate(addDaysToDate(now, 1));
  const afterTomorrowKey = formatDateKeyFromDate(addDaysToDate(now, 2));

  const [addDrawerOpen, setAddDrawerOpen] = useState(false);
  const [annDrawerOpen, setAnnDrawerOpen] = useState(initialOpenAnniversary);

  // Sync external trigger to open anniversary drawer (e.g. from Settings or RecordView)
  React.useEffect(() => {
    if (initialOpenAnniversary) {
      setAnnDrawerOpen(true);
      onConsumedOpenAnniversary?.();
    }
  }, [initialOpenAnniversary, onConsumedOpenAnniversary]);

  // Add schedule form state
  const [title, setTitle] = useState('');
  const [date, setDate] = useState(tomorrowKey);
  const [time, setTime] = useState('');
  const [important, setImportant] = useState(false);

  // Add anniversary form state
  const [annName, setAnnName] = useState('');
  const [annType, setAnnType] = useState('solar'); // 'solar' | 'lunar'
  const [annSolarDate, setAnnSolarDate] = useState(todayKey);
  const [annLunarMonth, setAnnLunarMonth] = useState(1);
  const [annLunarDay, setAnnLunarDay] = useState(1);
  const [annRepeat, setAnnRepeat] = useState(true);

  const upcomingEvents = useMemo(
    () => getUpcomingCalendarEvents(now, anniversaries, 3),
    [todayKey, anniversaries] // eslint-disable-line react-hooks/exhaustive-deps
  );

  const grouped = useMemo(() => {
    const sortFn = (a, b) => {
      if (a.date !== b.date) return String(a.date).localeCompare(String(b.date));
      const ta = a.time || '99:99';
      const tb = b.time || '99:99';
      return ta.localeCompare(tb);
    };

    const today = [];
    const tomorrow = [];
    const future = [];
    const doneOrPast = [];

    (schedules || []).forEach((s) => {
      if (!s) return;
      const diff = diffDateKeys(todayKey, s.date);
      if (s.completed || diff < 0) {
        doneOrPast.push(s);
      } else if (diff === 0) {
        today.push(s);
      } else if (diff === 1) {
        tomorrow.push(s);
      } else {
        future.push(s);
      }
    });

    today.sort(sortFn);
    tomorrow.sort(sortFn);
    future.sort(sortFn);
    doneOrPast.sort((a, b) => String(b.date).localeCompare(String(a.date)));

    return { today, tomorrow, future, doneOrPast };
  }, [schedules, todayKey]);

  const handleSubmitSchedule = (e) => {
    e.preventDefault();
    const clean = title.trim();
    if (!clean || !date) return;
    onAddSchedule({
      id: `sch_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
      title: clean,
      date,
      time: time.trim(),
      important,
      completed: false,
      createdAt: new Date().toISOString(),
    });
    setTitle('');
    setTime('');
    setImportant(false);
    setAddDrawerOpen(false);
  };

  const handleSubmitAnniversary = (e) => {
    e.preventDefault();
    const clean = annName.trim();
    if (!clean) return;
    const lm = Number(annLunarMonth);
    const ld = Number(annLunarDay);
    onAddAnniversary({
      id: `ann_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
      name: clean,
      calendarType: annType,
      date: annType === 'solar' ? annSolarDate : '',
      lunarYear:
        annType === 'lunar' && !annRepeat
          ? getNextLunarYearForMonthDay(lm, ld, new Date())
          : null,
      lunarMonth: annType === 'lunar' ? lm : null,
      lunarDay: annType === 'lunar' ? ld : null,
      repeatYearly: annRepeat,
      createdAt: new Date().toISOString(),
    });
    setAnnName('');
  };

  const renderSection = (label, prtsLabel, items, showDate = false) => {
    if (items.length === 0) return null;
    return (
      <section className="space-y-2">
        <div className="flex items-center justify-between px-1">
          <span className="meta-label text-[11px] text-ink-muted">
            {isPrts ? prtsLabel : label}
          </span>
          <span className="metric-num text-[10px] text-ink-muted">{items.length}</span>
        </div>
        <div className="space-y-2">
          {items.map((item) => {
            const diff = diffDateKeys(todayKey, item.date);
            return (
              <div
                key={item.id}
                className={`surface-card flex items-center gap-3 px-4 py-3 transition-opacity ${
                  item.completed ? 'opacity-55' : ''
                }`}
              >
                <button
                  type="button"
                  onClick={() => onToggleSchedule(item.id)}
                  className="shrink-0 text-ink-muted transition-colors hover:text-accent"
                  aria-label={item.completed ? '标记未完成' : '标记完成'}
                >
                  {item.completed ? (
                    <CheckCircle2 className="h-[18px] w-[18px] text-ok" />
                  ) : (
                    <Circle className="h-[18px] w-[18px]" />
                  )}
                </button>

                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <span
                      className={`truncate text-sm ${
                        item.completed ? 'text-ink-muted line-through' : 'text-ink'
                      }`}
                    >
                      {item.title}
                    </span>
                    {item.important && !item.completed && (
                      <span className="inline-flex shrink-0 items-center gap-0.5 rounded-md bg-accent-soft px-1.5 py-0.5 text-[10px] font-medium text-accent">
                        <Star className="h-2.5 w-2.5 fill-current" />
                        重要
                      </span>
                    )}
                  </div>
                  {(showDate || item.time) && (
                    <div className="mt-0.5 flex items-center gap-2 text-[11px] text-ink-muted">
                      {showDate && (
                        <span className="metric-num">
                          {item.date.slice(5)}
                          {diff > 1 ? ` · ${diff}天后` : ''}
                        </span>
                      )}
                      {item.time && (
                        <span className="metric-num inline-flex items-center gap-1 text-ink-secondary">
                          <Clock className="h-3 w-3 text-accent" />
                          {item.time}
                        </span>
                      )}
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => onDeleteSchedule(item.id)}
                  className="shrink-0 p-1 text-ink-muted transition-colors hover:text-danger"
                  aria-label="删除日程"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            );
          })}
        </div>
      </section>
    );
  };

  const hasActive =
    grouped.today.length + grouped.tomorrow.length + grouped.future.length > 0;

  return (
    <div className="animate-soft-in view-safe-pb space-y-5 px-5 pt-2">
      {/* Header */}
      <section className="flex items-end justify-between gap-3 pt-1">
        <div className="space-y-1">
          <div className="meta-label text-xs text-ink-muted">
            {isPrts ? 'OPS SCHEDULE // 行动排期' : '日程与预告'}
          </div>
          <h1 className="text-[22px] font-semibold tracking-tight text-ink">
            {isPrts ? '行动排期' : '日程安排'}
          </h1>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={() => setAnnDrawerOpen(true)}
            className="theme-btn-ghost inline-flex items-center gap-1.5 px-3 py-2 text-xs"
          >
            <CalendarHeart className="h-3.5 w-3.5 text-accent" />
            <span>纪念日</span>
          </button>
          <button
            type="button"
            onClick={() => setAddDrawerOpen(true)}
            className="theme-btn-primary inline-flex items-center gap-1 px-3 py-2 text-xs"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>新建</span>
          </button>
        </div>
      </section>

      {/* Upcoming 3-day Festivals / Solar Terms / Anniversaries strip */}
      {upcomingEvents.length > 0 && (
        <section className="surface-card space-y-2 p-3.5">
          <div className="meta-label text-[10px] text-ink-muted">
            {isPrts ? 'UPCOMING SIGNALS // 近3日节气与节点' : '近期节日、节气与纪念日'}
          </div>
          <div className="flex flex-wrap gap-2">
            {upcomingEvents.map((ev) => (
              <span
                key={ev.id}
                className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-[11px] ${
                  ev.kind === 'anniversary'
                    ? 'bg-accent-soft text-accent'
                    : 'bg-card-elevated text-ink-secondary'
                }`}
              >
                <span className="meta-label text-[10px] text-accent">
                  {formatOffsetLabel(ev.offsetDays, theme)}
                </span>
                <span className="text-ink">{ev.name}</span>
              </span>
            ))}
          </div>
        </section>
      )}

      {/* Active Schedule Lists */}
      {!hasActive && grouped.doneOrPast.length === 0 ? (
        <div className="surface-card flex flex-col items-center justify-center gap-3 px-6 py-12 text-center">
          <Clock className="h-8 w-8 text-ink-muted" />
          <div className="space-y-1">
            <div className="text-sm font-medium text-ink">
              {isPrts ? '暂无排期中的行动' : '还没有安排日程'}
            </div>
            <p className="text-xs leading-relaxed text-ink-muted">
              添加明日待办或未来 2–3 天的重要事项，晚间播报会自动帮你自然提醒。
            </p>
          </div>
          <button
            type="button"
            onClick={() => setAddDrawerOpen(true)}
            className="theme-btn-primary mt-1 inline-flex items-center gap-1.5 px-4 py-2 text-xs"
          >
            <Plus className="h-3.5 w-3.5" />
            添加第一条日程
          </button>
        </div>
      ) : (
        <div className="space-y-5">
          {renderSection('今天', 'TODAY // 今日', grouped.today, false)}
          {renderSection('明天', 'TOMORROW // 明日', grouped.tomorrow, false)}
          {renderSection('未来', 'UPCOMING // 未来排期', grouped.future, true)}
          {renderSection('已完成 / 过往', 'COMPLETED // 已归档', grouped.doneOrPast.slice(0, 12), true)}
        </div>
      )}

      {/* Add Schedule SideDrawer */}
      <SideDrawer
        open={addDrawerOpen}
        onClose={() => setAddDrawerOpen(false)}
        title={isPrts ? '新建行动排期' : '添加日程'}
        subtitle={isPrts ? 'NEW OPERATION' : '日程'}
      >
        <form onSubmit={handleSubmitSchedule} className="space-y-4 text-xs">
          <div className="space-y-1.5">
            <label className="text-[11px] text-ink-secondary">事项名称 *</label>
            <input
              type="text"
              autoFocus
              required
              maxLength={40}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="例如：早会汇报 / 体检 / 交方案"
              className="surface-control w-full px-3 py-2.5 text-sm placeholder:text-ink-muted"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-[11px] text-ink-secondary">日期</label>
            <div className="grid grid-cols-3 gap-1.5">
              {[
                { label: '今天', val: todayKey },
                { label: '明天', val: tomorrowKey },
                { label: '后天', val: afterTomorrowKey },
              ].map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => setDate(preset.val)}
                  className={`rounded-xl py-1.5 text-[11px] transition-colors ${
                    date === preset.val
                      ? 'bg-accent font-medium text-accent-ink'
                      : 'bg-card-elevated text-ink-secondary hover:text-ink'
                  }`}
                >
                  {preset.label}
                </button>
              ))}
            </div>
            <input
              type="date"
              required
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="surface-control metric-num w-full px-3 py-2 text-sm"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-[11px] text-ink-secondary">具体时间（选填，如 08:30）</label>
            <input
              type="time"
              value={time}
              onChange={(e) => setTime(e.target.value)}
              className="surface-control metric-num w-full px-3 py-2 text-sm"
            />
            <p className="text-[10px] text-ink-muted">
              若为明早 09:30 前的日程，晚间播报会自动提醒你早点休息。
            </p>
          </div>

          <button
            type="button"
            onClick={() => setImportant((v) => !v)}
            className={`flex w-full items-center justify-between rounded-xl px-3.5 py-2.5 transition-colors ${
              important
                ? 'bg-accent-soft text-accent ring-1 ring-accent/40'
                : 'bg-card-elevated text-ink-secondary'
            }`}
          >
            <span className="inline-flex items-center gap-2 font-medium">
              <Star className={`h-3.5 w-3.5 ${important ? 'fill-current' : ''}`} />
              标记为「重要」事项
            </span>
            <span className="text-[10px]">{important ? '提前 2-3 天预告' : '普通'}</span>
          </button>

          <button
            type="submit"
            disabled={!title.trim()}
            className="theme-btn-primary w-full py-2.5 text-xs"
          >
            保存日程
          </button>
        </form>
      </SideDrawer>

      {/* Anniversary Manager SideDrawer */}
      <SideDrawer
        open={annDrawerOpen}
        onClose={() => setAnnDrawerOpen(false)}
        title="纪念日管理"
        subtitle={isPrts ? 'ANNIVERSARY // 自定义节点' : '纪念日'}
      >
        <div className="space-y-5 text-xs">
          <form onSubmit={handleSubmitAnniversary} className="space-y-3 rounded-2xl bg-card-elevated/60 p-3.5">
            <div className="space-y-1">
              <label className="text-[11px] text-ink-secondary">纪念日名称 *</label>
              <input
                type="text"
                maxLength={24}
                value={annName}
                onChange={(e) => setAnnName(e.target.value)}
                placeholder="例如：妈妈生日 / 周年纪念 / 发薪日"
                className="surface-control w-full px-3 py-2 text-xs placeholder:text-ink-muted"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setAnnType('solar')}
                className={`rounded-xl py-1.5 text-[11px] transition-colors ${
                  annType === 'solar'
                    ? 'bg-accent font-medium text-accent-ink'
                    : 'bg-card text-ink-secondary'
                }`}
              >
                公历
              </button>
              <button
                type="button"
                onClick={() => setAnnType('lunar')}
                className={`rounded-xl py-1.5 text-[11px] transition-colors ${
                  annType === 'lunar'
                    ? 'bg-accent font-medium text-accent-ink'
                    : 'bg-card text-ink-secondary'
                }`}
              >
                农历
              </button>
            </div>

            {annType === 'solar' ? (
              <input
                type="date"
                value={annSolarDate}
                onChange={(e) => setAnnSolarDate(e.target.value)}
                className="surface-control metric-num w-full px-3 py-2 text-xs"
              />
            ) : (
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={annLunarMonth}
                  onChange={(e) => setAnnLunarMonth(Number(e.target.value))}
                  className="surface-control px-2.5 py-2 text-xs"
                >
                  {LUNAR_MONTHS.map((m, idx) => (
                    <option key={m} value={idx + 1}>
                      农历{m}
                    </option>
                  ))}
                </select>
                <select
                  value={annLunarDay}
                  onChange={(e) => setAnnLunarDay(Number(e.target.value))}
                  className="surface-control px-2.5 py-2 text-xs"
                >
                  {LUNAR_DAYS.map((d, idx) => (
                    <option key={d} value={idx + 1}>
                      {d}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <button
              type="button"
              onClick={() => setAnnRepeat((v) => !v)}
              className="flex w-full items-center justify-between rounded-xl bg-card px-3 py-2 text-[11px] text-ink-secondary"
            >
              <span className="inline-flex items-center gap-1.5">
                <Repeat className="h-3 w-3 text-accent" />
                每年重复
              </span>
              <span className={annRepeat ? 'font-medium text-accent' : 'text-ink-muted'}>
                {annRepeat ? '开启' : '仅一次'}
              </span>
            </button>

            <button
              type="submit"
              disabled={!annName.trim()}
              className="theme-btn-primary w-full py-2 text-xs"
            >
              添加纪念日
            </button>
          </form>

          {/* Existing Anniversaries */}
          <div className="space-y-2">
            <div className="meta-label text-[10px] text-ink-muted">
              已保存的纪念日（{anniversaries.length}）
            </div>
            {anniversaries.length === 0 ? (
              <p className="py-4 text-center text-ink-muted">
                尚未添加自定义纪念日。
              </p>
            ) : (
              anniversaries.map((ann) => (
                <div
                  key={ann.id}
                  className="flex items-center justify-between gap-2 rounded-xl bg-card-elevated px-3 py-2.5"
                >
                  <div className="min-w-0">
                    <div className="truncate text-xs font-medium text-ink">{ann.name}</div>
                    <div className="mt-0.5 flex items-center gap-1.5 text-[10px] text-ink-muted">
                      <span className="rounded bg-card px-1.5 py-0.5 text-accent">
                        {ann.calendarType === 'lunar' ? '农历' : '公历'}
                      </span>
                      <span className="metric-num">
                        {ann.calendarType === 'lunar'
                          ? `${LUNAR_MONTHS[(ann.lunarMonth || 1) - 1] || ''}${LUNAR_DAYS[(ann.lunarDay || 1) - 1] || ''}`
                          : ann.repeatYearly
                            ? String(ann.date || '').slice(5)
                            : formatDateDisplay(ann.date, 'minimal')}
                      </span>
                      <span>· {ann.repeatYearly ? '每年重复' : '单次'}</span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onDeleteAnniversary(ann.id)}
                    className="p-1 text-ink-muted hover:text-danger"
                    aria-label="删除纪念日"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      </SideDrawer>
    </div>
  );
}
