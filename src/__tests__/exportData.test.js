import { describe, expect, it } from 'vitest';
import { parseBackupJson } from '@/utils/exportData';

describe('exportData.parseBackupJson', () => {
  it('parses v2 wrapped backup and preserves provider keys and achievements', () => {
    const raw = JSON.stringify({
      app: 'evening-diary-broadcast',
      backupVersion: 2,
      exportedAt: '2027-01-01T10:00:00.000Z',
      data: {
        theme: 'prts',
        entries: {
          '2027-01-01': { date: '2027-01-01', diary: '测试记录', statusValue: 100, statusMax: 135 },
        },
        apiConfig: {
          baseUrl: 'https://api.deepseek.com',
          model: 'deepseek-flash',
          apiKey: '',
          keysByProvider: { deepseek: 'sk-test-123' },
        },
        achievements: {
          checkIns: { dates: ['2027-01-01'] },
          medals: { 'no-01': { unlockedAt: '2027-01-01T10:00:00.000Z' } },
        },
      },
    });

    const { normalized, stats } = parseBackupJson(raw);
    expect(normalized.theme).toBe('prts');
    expect(normalized.apiConfig.provider).toBe('deepseek');
    expect(normalized.apiConfig.keysByProvider.deepseek).toBe('sk-test-123');
    expect(normalized.ambientConfig.enabled).toBe(false);
    expect(stats.entries).toBe(1);
    expect(stats.medals).toBe(1);
    expect(stats.checkInDays).toBe(1);
    expect(stats.hasApiKeys).toBe(true);
  });

  it('infers provider and migrates legacy v1 flat backup apiKey into keysByProvider', () => {
    const raw = JSON.stringify({
      entries: {},
      apiConfig: {
        baseUrl: 'https://api.siliconflow.cn/v1',
        model: 'deepseek-ai/DeepSeek-V3',
        apiKey: 'sk-sf-legacy',
      },
    });

    const { normalized, stats } = parseBackupJson(raw);
    expect(normalized.apiConfig.provider).toBe('siliconflow');
    expect(normalized.apiConfig.keysByProvider.siliconflow).toBe('sk-sf-legacy');
    expect(stats.hasApiKeys).toBe(true);
  });

  it('rejects invalid JSON or unrelated objects', () => {
    expect(() => parseBackupJson('not json')).toThrow();
    expect(() => parseBackupJson(JSON.stringify({ hello: 'world' }))).toThrow(/未在文件中识别/);
  });
});
