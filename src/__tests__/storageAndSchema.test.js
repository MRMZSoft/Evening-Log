import { describe, expect, it } from 'vitest';
import {
  CURRENT_SCHEMA_VERSION,
  isValidDateKey,
  migrateAndValidateState,
  sanitizeAnniversary,
  sanitizeAvatarsMap,
  sanitizeBroadcast,
  sanitizeEntry,
} from '@/utils/schema';
import {
  createDefaultState,
  hasInlineHeavyData,
  splitLightPrefsForLocalStorage,
} from '@/utils/storage';
import { parseBackupJson } from '@/utils/exportData';

describe('schema validation and v1/v2 -> v3 migration', () => {
  it('validates real calendar date keys accurately', () => {
    expect(isValidDateKey('2027-01-01')).toBe(true);
    expect(isValidDateKey('2024-02-29')).toBe(true);
    expect(isValidDateKey('2027-02-29')).toBe(false);
    expect(isValidDateKey('2027-13-01')).toBe(false);
    expect(isValidDateKey('not-a-date')).toBe(false);
  });

  it('clamps and sanitizes diary entries and drops malformed records', () => {
    expect(sanitizeEntry(null, '2027-01-01')).toBeNull();
    expect(sanitizeEntry({ diary: 'no date' }, 'bad-key')).toBeNull();

    const clean = sanitizeEntry(
      {
        statusValue: 999,
        statusMax: 135,
        diary: '测试正文',
        bodyTags: ['疲惫', ' 疲惫 ', '', 123],
        fragments: [
          { id: 'f1', time: '14:20', text: '闪念一条' },
          { id: 'f2', time: '14:21', text: '   ' },
          null,
        ],
        savedBroadcast: { text: '晚安，博士。', personaName: '凯尔希' },
      },
      '2027-01-02'
    );

    expect(clean.date).toBe('2027-01-02');
    expect(clean.statusValue).toBe(135);
    expect(clean.statusMax).toBe(135);
    expect(clean.bodyTags).toEqual(['疲惫']);
    expect(clean.fragments).toHaveLength(1);
    expect(clean.fragments[0].text).toBe('闪念一条');
    expect(clean.savedBroadcast.text).toBe('晚安，博士。');
  });

  it('sanitizes broadcasts and avatar URLs strictly', () => {
    expect(sanitizeBroadcast({ text: '   ' })).toBeNull();
    const bc = sanitizeBroadcast(
      {
        date: '2027-01-02',
        text: '播报正文',
        contextKey: '["2027-01-02","kaltsit"]',
        keywords: ['工作', ' 休息 ', ''],
      },
      0
    );
    expect(bc.id).toBeTruthy();
    expect(bc.text).toBe('播报正文');
    expect(bc.contextKey).toBe('["2027-01-02","kaltsit"]');
    expect(bc.keywords).toEqual(['工作', '休息']);

    const warnings = [];
    const avatars = sanitizeAvatarsMap(
      {
        kaltsit: 'data:image/png;base64,abc',
        badScript: 'javascript:alert(1)',
        badType: 42,
      },
      warnings
    );
    expect(Object.keys(avatars)).toEqual(['kaltsit']);
    expect(warnings.length).toBe(1);
  });

  it('migrates legacy v1/v2 state to v3 and reports cleaned invalid items', () => {
    const legacy = {
      version: 2,
      theme: 'prts',
      activePersonaId: 'deleted-persona-id',
      ambientConfig: { enabled: true, type: 'bgm-secret-channel', volume: 0.3 },
      apiConfig: {
        baseUrl: 'https://api.deepseek.com',
        model: 'deepseek-chat',
        apiKey: '',
      },
      entries: {
        '2027-01-01': { date: '2027-01-01', diary: '合法日记', statusValue: 110, statusMax: 135 },
        'bad-date': { diary: '损坏记录' },
      },
      schedules: [
        { id: 's1', title: '开会', date: '2027-01-02', time: '09:00' },
        { id: 's2', title: '', date: '2027-01-02' },
      ],
    };

    const { state, warnings, migratedFromVersion } = migrateAndValidateState(
      legacy,
      createDefaultState()
    );

    expect(migratedFromVersion).toBe(2);
    expect(state.version).toBe(CURRENT_SCHEMA_VERSION);
    expect(state.ambientConfig.enabled).toBe(false);
    expect(state.ambientConfig.type).toBe('rain');
    expect(state.apiConfig.model).toBe('deepseek-flash');
    expect(state.activePersonaId).not.toBe('deleted-persona-id');
    expect(Object.keys(state.entries)).toEqual(['2027-01-01']);
    expect(state.schedules).toHaveLength(1);
    expect(warnings.length).toBe(2);
  });

  it('preserves recurring and one-time lunar anniversaries as well as solar anniversaries', () => {
    const recurringLunar = sanitizeAnniversary({
      id: 'ann-lunar-1',
      name: '中秋聚会',
      calendarType: 'lunar',
      date: '',
      lunarYear: null,
      lunarMonth: 8,
      lunarDay: 15,
      repeatYearly: true,
    });
    expect(recurringLunar).not.toBeNull();
    expect(recurringLunar.calendarType).toBe('lunar');
    expect(recurringLunar.lunarMonth).toBe(8);
    expect(recurringLunar.lunarDay).toBe(15);
    expect(recurringLunar.lunarYear).toBeNull();

    const oneTimeLunar = sanitizeAnniversary({
      id: 'ann-lunar-2',
      name: '一次性农历节点',
      calendarType: 'lunar',
      date: '',
      lunarYear: 2027,
      lunarMonth: 5,
      lunarDay: 5,
      repeatYearly: false,
    });
    expect(oneTimeLunar).not.toBeNull();
    expect(oneTimeLunar.lunarYear).toBe(2027);
    expect(oneTimeLunar.repeatYearly).toBe(false);

    const solar = sanitizeAnniversary({
      id: 'ann-solar-1',
      name: '公历纪念日',
      calendarType: 'solar',
      date: '2027-05-01',
      lunarMonth: null,
      lunarDay: null,
      repeatYearly: true,
    });
    expect(solar).not.toBeNull();
    expect(solar.lunarMonth).toBeNull();
    expect(solar.lunarDay).toBeNull();

    expect(
      sanitizeAnniversary({
        name: '非法农历',
        calendarType: 'lunar',
        date: '',
        lunarMonth: 15,
        lunarDay: 99,
      })
    ).toBeNull();

    const rawBackup = JSON.stringify({
      backupVersion: 3,
      data: {
        anniversaries: [
          {
            id: 'a1',
            name: '公历日',
            calendarType: 'solar',
            date: '2027-05-01',
            lunarMonth: null,
            lunarDay: null,
            repeatYearly: true,
          },
          {
            id: 'a2',
            name: '农历日',
            calendarType: 'lunar',
            date: '',
            lunarMonth: 8,
            lunarDay: 15,
            lunarYear: null,
            repeatYearly: true,
          },
        ],
      },
    });
    const { normalized, stats, warnings } = parseBackupJson(rawBackup);
    expect(stats.anniversaries).toBe(2);
    expect(warnings).toHaveLength(0);
    expect(normalized.anniversaries[1].calendarType).toBe('lunar');
    expect(normalized.anniversaries[1].lunarMonth).toBe(8);
  });
});

describe('storage light/heavy split helpers', () => {
  it('strips heavy fields while preserving theme and lightweight prefs for localStorage', () => {
    const full = {
      ...createDefaultState(),
      theme: 'prts',
      userName: '博士',
      entries: {
        '2027-01-01': { date: '2027-01-01', diary: '很长的日记正文' },
      },
      broadcasts: [{ id: 'b1', date: '2027-01-01', text: '很长的播报' }],
      avatars: { kaltsit: 'data:image/png;base64,AAAA' },
    };

    expect(hasInlineHeavyData(full)).toBe(true);

    const light = splitLightPrefsForLocalStorage(full);
    expect(light.theme).toBe('prts');
    expect(light.userName).toBe('博士');
    expect(light.idbMigrated).toBe(true);
    expect(light.version).toBe(CURRENT_SCHEMA_VERSION);
    expect(light.entries).toEqual({});
    expect(light.broadcasts).toEqual([]);
    expect(light.avatars).toEqual({});
    expect(hasInlineHeavyData(light)).toBe(false);
  });

  it('surfaces schema validation warnings when importing partially malformed backups', () => {
    const raw = JSON.stringify({
      backupVersion: 3,
      data: {
        entries: {
          '2027-01-01': { date: '2027-01-01', diary: '有效内容', statusValue: 80, statusMax: 100 },
          '2027-99-99': { diary: '无效日期' },
        },
        avatars: {
          ok: 'data:image/webp;base64,xyz',
          bad: 'javascript:void(0)',
        },
      },
    });

    const { normalized, stats, warnings } = parseBackupJson(raw);
    expect(stats.entries).toBe(1);
    expect(Object.keys(normalized.avatars)).toEqual(['ok']);
    expect(warnings.length).toBe(2);
  });
});
