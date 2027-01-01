import { describe, expect, it } from 'vitest';
import {
  buildScheduleContext,
  diffDateKeys,
  formatDateKeyFromDate,
  getTodayLunarLabel,
  getUpcomingCalendarEvents,
} from '@/utils/calendarEvents';
import { shouldRenewMorningNotification } from '@/services/morningNotification';

describe('calendarEvents', () => {
  it('computes accurate day differences across month and year boundaries', () => {
    expect(diffDateKeys('2026-12-30', '2027-01-01')).toBe(2);
    expect(diffDateKeys('2027-01-01', '2027-01-01')).toBe(0);
    expect(diffDateKeys('2027-01-05', '2027-01-01')).toBe(-4);
  });

  it('formats solar date keys and computes lunar labels', () => {
    const dt = new Date(2027, 0, 1);
    expect(formatDateKeyFromDate(dt)).toBe('2027-01-01');
    const lunar = getTodayLunarLabel(dt);
    expect(lunar.startsWith('农历')).toBe(true);
    expect(lunar).toContain('月');
  });

  it('prioritizes custom solar anniversaries and computes elapsed years', () => {
    const base = new Date(2027, 0, 1);
    const events = getUpcomingCalendarEvents(
      base,
      [
        {
          id: 'ann_1',
          name: '入职纪念日',
          calendarType: 'solar',
          date: '2024-01-02',
          repeatYearly: true,
        },
      ],
      3,
      7
    );
    const hit = events.find((e) => e.kind === 'anniversary');
    expect(hit).toBeTruthy();
    expect(hit.name).toBe('入职纪念日');
    expect(hit.offsetDays).toBe(1);
    expect(hit.yearsElapsed).toBe(3);
  });

  it('groups schedules into today/tomorrow/upcomingImportant and flags early morning tasks', () => {
    const base = new Date(2027, 0, 1);
    const ctx = buildScheduleContext(base, [
      { id: '1', date: '2027-01-01', time: '20:00', title: '晚间复盘', completed: false, important: false },
      { id: '2', date: '2027-01-02', time: '08:30', title: '早班汇报', completed: false, important: true },
      { id: '3', date: '2027-01-02', time: '15:00', title: '已完成项', completed: true, important: true },
      { id: '4', date: '2027-01-04', time: '10:00', title: '项目截止', completed: false, important: true },
    ]);
    expect(ctx.todayUncompleted).toHaveLength(1);
    expect(ctx.tomorrowUncompleted).toHaveLength(1);
    expect(ctx.hasEarlyMorning).toBe(true);
    expect(ctx.upcomingImportant).toHaveLength(1);
    expect(ctx.upcomingImportant[0].offsetDays).toBe(3);
  });

  it('renews morning notification when unscheduled, expired, or stale', () => {
    const now = Date.parse('2027-01-02T08:00:00+08:00');
    expect(shouldRenewMorningNotification(null, now)).toBe(true);
    expect(shouldRenewMorningNotification('2027-01-02T07:30:00+08:00', now)).toBe(true);
    expect(shouldRenewMorningNotification('2027-01-03T07:30:00+08:00', now)).toBe(false);
    expect(shouldRenewMorningNotification('2027-01-05T07:30:00+08:00', now)).toBe(true);
  });
});
