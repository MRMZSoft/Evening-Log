import { BUILTIN_PERSONAS, DEFAULT_API_CONFIG, DEFAULT_TTS_CONFIG, DEFAULT_WEATHER_CONFIG } from '../data/presets';
import { getTodayKey } from './date';
import { createDefaultState } from './storage';
import { writeExportFile } from './exportLocation';
import { normalizeAchievements } from './achievementEngine';

const WEEKDAYS = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];

function getWeekdayLabel(dateKey) {
  const parts = String(dateKey || '').split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return '';
  const dt = new Date(parts[0], parts[1] - 1, parts[2]);
  return WEEKDAYS[dt.getDay()] || '';
}

// 一键导出所有历史日记为排版清晰的 Markdown (.md)
export async function exportEntriesToMarkdown(entries = {}, userName = '') {
  const sorted = Object.values(entries || {})
    .filter((item) => item && item.date)
    .sort((a, b) => String(b.date).localeCompare(String(a.date)));

  const today = getTodayKey();
  const header = [
    '# 晚间简报 · 日记导出',
    '',
    `- **导出日期**：${today}`,
    userName?.trim() ? `- **记录者**：${userName.trim()}` : null,
    `- **总篇数**：${sorted.length} 篇`,
    '',
    '---',
    '',
  ]
    .filter((line) => line !== null)
    .join('\n');

  if (sorted.length === 0) {
    const result = await writeExportFile({
      content: `${header}\n暂无已保存的日记记录。\n`,
      filename: `evening-diary-${today}.md`,
      mimeType: 'text/markdown;charset=utf-8',
    });
    return { count: 0, ...result };
  }

  const body = sorted
    .map((item) => {
      const weekday = getWeekdayLabel(item.date);
      const max = item.statusMax || 100;
      const statusLabel = max === 135 ? '理智值' : '状态值';
      const meta = [
        `- **${statusLabel}**：${item.statusValue ?? '--'} / ${max}`,
        item.steps ? `- **今日步数**：${item.steps} 步` : null,
        item.sleepHours ? `- **昨晚睡眠**：${item.sleepHours} 小时` : null,
        item.bodyTags?.length ? `- **身体状态**：${item.bodyTags.join('、')}` : null,
        item.keywords?.length ? `- **关键词**：${item.keywords.map((k) => `#${k}`).join(' ')}` : null,
      ]
        .filter(Boolean)
        .join('\n');

      const summary = item.summary?.trim()
        ? `\n> 摘要：${item.summary.trim()}\n`
        : '';

      const diary = item.diary?.trim() ? item.diary.trim() : '*（未填写日记正文）*';
      const fragmentsBlock =
        Array.isArray(item.fragments) && item.fragments.length > 0
          ? `\n### 碎片速记\n\n${item.fragments
              .filter((f) => f && f.text?.trim())
              .map((f) => `- \`[${f.time || '--:--'}]\` ${f.text.trim()}`)
              .join('\n')}\n`
          : '';
      const broadcastBlock = item.savedBroadcast?.text?.trim()
        ? `\n### 当日播报${item.savedBroadcast.personaName ? `（${item.savedBroadcast.personaName}）` : ''}${item.savedBroadcast.model ? ` · ${item.savedBroadcast.model}` : ''}\n\n${item.savedBroadcast.text.trim()}\n`
        : '';

      return [
        `## ${item.date}${weekday ? `（${weekday}）` : ''}`,
        '',
        meta,
        summary,
        diary,
        fragmentsBlock,
        broadcastBlock,
        '',
        '---',
        '',
      ].join('\n');
    })
    .join('\n');

  const result = await writeExportFile({
    content: `${header}\n${body}`,
    filename: `evening-diary-${today}.md`,
    mimeType: 'text/markdown;charset=utf-8',
  });
  return { count: sorted.length, ...result };
}

// 完整 JSON 备份导出（可选是否包含 API Key）
export async function exportFullBackupJson(state, { includeApiKeys = false } = {}) {
  const payload = {
    app: 'evening-diary-broadcast',
    backupVersion: 2,
    exportedAt: new Date().toISOString(),
    includesApiKeys: Boolean(includeApiKeys),
    data: {
      ...state,
      apiConfig: {
        ...DEFAULT_API_CONFIG,
        ...(state.apiConfig || {}),
        apiKey: includeApiKeys ? state.apiConfig?.apiKey || '' : '',
        keysByProvider: includeApiKeys ? state.apiConfig?.keysByProvider || {} : {},
      },
      ttsConfig: {
        ...DEFAULT_TTS_CONFIG,
        ...(state.ttsConfig || {}),
        apiKey: includeApiKeys ? state.ttsConfig?.apiKey || '' : '',
      },
      weatherConfig: {
        ...DEFAULT_WEATHER_CONFIG,
        ...(state.weatherConfig || {}),
        qweatherApiKey: includeApiKeys ? state.weatherConfig?.qweatherApiKey || '' : '',
      },
    },
  };

  return await writeExportFile({
    content: JSON.stringify(payload, null, 2),
    filename: `evening-diary-backup-${getTodayKey()}.json`,
    mimeType: 'application/json;charset=utf-8',
  });
}

// 校验并解析导入的 JSON 备份文件（兼容新版 { data: ... } 和旧版扁平结构）
export function parseBackupJson(rawText) {
  const parsed = JSON.parse(rawText);
  if (!parsed || typeof parsed !== 'object') {
    throw new Error('备份文件格式无效：根节点必须是 JSON 对象。');
  }
  const source =
    parsed.data && typeof parsed.data === 'object' ? parsed.data : parsed;

  const hasKnownField =
    'entries' in source ||
    'schedules' in source ||
    'anniversaries' in source ||
    'customPersonas' in source ||
    'broadcasts' in source;

  if (!hasKnownField) {
    throw new Error('未在文件中识别到日记、日程、纪念日或风格包数据。');
  }

  const rawApi = source.apiConfig && typeof source.apiConfig === 'object' ? source.apiConfig : {};
  const inferredProvider =
    rawApi.provider ||
    (!rawApi.baseUrl || String(rawApi.baseUrl).includes('api.deepseek.com')
      ? 'deepseek'
      : String(rawApi.baseUrl).includes('api.openai.com')
        ? 'openai'
        : String(rawApi.baseUrl).includes('siliconflow')
          ? 'siliconflow'
          : String(rawApi.baseUrl).includes('bigmodel.cn')
            ? 'zhipu'
            : 'custom');
  const mergedKeysByProvider = {
    ...(rawApi.keysByProvider && typeof rawApi.keysByProvider === 'object'
      ? rawApi.keysByProvider
      : {}),
  };
  if (rawApi.apiKey?.trim() && !mergedKeysByProvider[inferredProvider]) {
    mergedKeysByProvider[inferredProvider] = rawApi.apiKey;
  }

  const defaults = createDefaultState();
  const normalized = {
    ...defaults,
    ...source,
    apiConfig: {
      ...DEFAULT_API_CONFIG,
      ...rawApi,
      provider: inferredProvider,
      keysByProvider: mergedKeysByProvider,
    },
    weatherConfig: {
      ...DEFAULT_WEATHER_CONFIG,
      ...(source.weatherConfig || {}),
    },
    ttsConfig: {
      ...DEFAULT_TTS_CONFIG,
      ...(source.ttsConfig || {}),
    },
    ambientConfig: {
      ...defaults.ambientConfig,
      ...(source.ambientConfig || {}),
      enabled: false,
    },
    customPersonas: Array.isArray(source.customPersonas) ? source.customPersonas : [],
    customBodyTags: Array.isArray(source.customBodyTags) ? source.customBodyTags : [],
    entries: source.entries && typeof source.entries === 'object' ? source.entries : {},
    broadcasts: Array.isArray(source.broadcasts) ? source.broadcasts : [],
    schedules: Array.isArray(source.schedules) ? source.schedules : [],
    anniversaries: Array.isArray(source.anniversaries) ? source.anniversaries : [],
    avatars: source.avatars && typeof source.avatars === 'object' ? source.avatars : {},
    easterEggUnlocked: Boolean(source.easterEggUnlocked),
    flipToMuteEnabled: source.flipToMuteEnabled !== false,
    quoteConfig: {
      ...defaults.quoteConfig,
      ...(source.quoteConfig || {}),
      customQuotes: Array.isArray(source.quoteConfig?.customQuotes)
        ? source.quoteConfig.customQuotes
        : [],
    },
    morningPushConfig: {
      ...defaults.morningPushConfig,
      ...(source.morningPushConfig || {}),
    },
    chargeInviteConfig: {
      ...defaults.chargeInviteConfig,
      ...(source.chargeInviteConfig || {}),
    },
    capsules: Array.isArray(source.capsules) ? source.capsules : [],
    achievements: normalizeAchievements(source.achievements),
    onboardingCompleted: true,
  };

  // Preserve valid active persona ID
  const validPersonaIds = new Set([
    ...BUILTIN_PERSONAS.map((p) => p.id),
    ...normalized.customPersonas.map((p) => p.id),
  ]);
  if (!validPersonaIds.has(normalized.activePersonaId)) {
    normalized.activePersonaId = BUILTIN_PERSONAS[0].id;
  }

  const unlockedMedalsCount = Object.values(normalized.achievements?.medals || {}).filter(
    (m) => Boolean(m?.unlockedAt)
  ).length;

  const stats = {
    entries: Object.keys(normalized.entries).length,
    schedules: normalized.schedules.length,
    anniversaries: normalized.anniversaries.length,
    customPersonas: normalized.customPersonas.length,
    broadcasts: normalized.broadcasts.length,
    capsules: normalized.capsules.length,
    medals: unlockedMedalsCount,
    checkInDays: normalized.achievements?.checkIns?.totalDays || 0,
    hasApiKeys: Boolean(
      normalized.apiConfig.apiKey?.trim() ||
        Object.values(normalized.apiConfig.keysByProvider || {}).some((k) => String(k || '').trim()) ||
        normalized.ttsConfig.apiKey?.trim() ||
        normalized.weatherConfig.qweatherApiKey?.trim()
    ),
  };

  return { normalized, stats, exportedAt: parsed.exportedAt || null };
}
