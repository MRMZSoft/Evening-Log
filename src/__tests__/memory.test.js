import { describe, expect, it } from 'vitest';
import {
  buildLocalSummary,
  buildMemoryContext,
  enrichEntryMemory,
  extractLocalKeywords,
} from '@/utils/memory';

describe('memory (Local RAG)', () => {
  it('extracts keywords from diary, fragments, bodyTags, and sleep deficit', () => {
    const entry = {
      date: '2027-01-01',
      statusValue: 60,
      statusMax: 135,
      sleepHours: '5.5',
      bodyTags: ['疲劳'],
      diary: '今天项目上线加班到很晚。',
      fragments: [{ id: 'f1', time: '14:20', text: '下午开了两个会议，喝了咖啡' }],
    };
    const keywords = extractLocalKeywords(entry, 3);
    expect(keywords.length).toBeGreaterThan(0);
    expect(keywords.length).toBeLessThanOrEqual(3);
    expect(keywords).toContain('加班');
  });

  it('caps local summary to 20 chars and falls back to fragments when diary is empty', () => {
    const summary = buildLocalSummary({
      diary: '',
      fragments: [{ id: 'f1', time: '19:00', text: '今晚散步走了很久，风很凉爽但是心情平静了下来' }],
      statusValue: 100,
      statusMax: 135,
    });
    expect(summary.length).toBeLessThanOrEqual(20);
    expect(summary.startsWith('今晚散步走了很久')).toBe(true);
  });

  it('builds 7-day relative labels, trend detection, and cross-time recall', () => {
    const allEntries = {
      '2026-12-20': enrichEntryMemory({
        date: '2026-12-20',
        statusValue: 90,
        statusMax: 135,
        diary: '复习考试压力有点大',
        bodyTags: ['焦虑'],
      }),
      '2026-12-30': enrichEntryMemory({
        date: '2026-12-30',
        statusValue: 40,
        statusMax: 135,
        sleepHours: '5',
        bodyTags: ['疲劳'],
        diary: '熬夜赶项目',
      }),
      '2026-12-31': enrichEntryMemory({
        date: '2026-12-31',
        statusValue: 38,
        statusMax: 135,
        sleepHours: '5.5',
        bodyTags: ['疲劳'],
        diary: '连续加班有点累',
      }),
    };
    const today = enrichEntryMemory({
      date: '2027-01-01',
      statusValue: 35,
      statusMax: 135,
      sleepHours: '5',
      bodyTags: ['疲劳'],
      diary: '明天还有考试复习',
    });

    const ctx = buildMemoryContext(today, allEntries);
    expect(ctx.yesterday?.relativeLabel).toBe('昨天');
    expect(ctx.recent7).toHaveLength(2);
    expect(ctx.trends.some((t) => t.includes('睡眠不足'))).toBe(true);
    expect(ctx.trends.some((t) => t.includes('连续 3 天处于偏低区间'))).toBe(true);
    expect(ctx.related.some((r) => r.date === '2026-12-20')).toBe(true);
  });
});
