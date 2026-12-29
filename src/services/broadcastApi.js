import { formatWeatherForPrompt } from './weatherApi';
import { formatMemoryForPrompt } from '../utils/memory';
import { formatInsightsForPrompt } from './deviceInsights';
import { formatCapsulesForPrompt } from '../utils/capsuleStore';
import {
  formatCalendarForPrompt,
  formatScheduleForPrompt,
} from '../utils/calendarEvents';

function resolveChatEndpoint(baseUrl) {
  const cleaned = String(baseUrl || 'https://api.deepseek.com')
    .trim()
    .replace(/\/+$/, '');
  if (/\/chat\/completions$/i.test(cleaned)) {
    return cleaned;
  }
  return `${cleaned}/chat/completions`;
}

// DeepSeek V4 系列默认可能开启思考模式；播报文稿不需要思考，关闭后更快、更省额度且不会出现正文为空
function noThinkingParams(model) {
  return /deepseek-v4/i.test(String(model || '')) ? { thinking: { type: 'disabled' } } : {};
}

async function fetchJsonWithTimeout(url, options, timeoutMs = 30000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } catch (err) {
    if (err?.name === 'AbortError') {
      throw new Error('请求超时，请检查网络或 API 地址。');
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

function buildSystemPrompt(
  persona,
  userName,
  restTime,
  { theme, hasWeather, hasMemory, hasCalendar, hasSchedule, hasEarlyMorning, hasInsights, hasCapsules } = {}
) {
  const isRhodesPersona = persona.id === 'kaltsit-prts' || persona.id === 'amiya-prts';
  const displayName = userName?.trim() || (isRhodesPersona ? '博士' : '你');
  const rulesText =
    Array.isArray(persona.rules) && persona.rules.length > 0
      ? persona.rules.map((r, i) => `${i + 1}. ${r}`).join('\n')
      : '1. 语气自然口语化\n2. 不要输出 markdown 或括号动作提示\n3. 字数控制在 150-250 字';

  const samplesText =
    Array.isArray(persona.sampleLines) && persona.sampleLines.length > 0
      ? persona.sampleLines.map((l) => `「${l}」`).join('\n')
      : '（无额外参考台词）';

  const weatherInstruction = hasWeather
    ? theme === 'prts' || persona.id === 'kaltsit-prts'
      ? '- 请自然融入提供的天气数据，并以冷静、克制的气象/环境监测报告口吻播报当前气温、明日温差及降雨提醒（例如简短提示携带雨具或增减衣物）。'
      : '- 请在播报中自然带出当前气温、明日温差变化与降雨提醒，像深夜电台里的顺口叮嘱。'
    : '';

  const memoryInstruction = hasMemory
    ? '- 若提供了近 7 天摘要、历史相关记忆或趋势观察，请像熟悉的老朋友/常驻搭档一样自然点出（最多提及一两处最相关的细节，如连续睡得少或反复提到某件事），切忌生硬罗列日期。'
    : '';

  const calendarScheduleInstruction =
    hasCalendar || hasSchedule
      ? `- 严禁像报菜名或念清单一样生硬罗列节日、节气或日程，必须严格遵循「${persona.name}」的语言风格，把节日/节气氛围、明日日程和重要事项的提前预告自然地揉进晚间独白中。${
          hasEarlyMorning ? '明早有早间日程，请在结尾顺势温和或克制地提醒对方早点休息。' : ''
        }`
      : '';

  const insightsInstruction = hasInsights
    ? '- 若提供了今日手机使用统计或“每日一歌”，请结合当前人设口吻（如凯尔希冷静复核专注度与夜间屏幕负荷、深夜电台顺口聊起单曲循环的那首歌）自然点评一处细节即可，切忌像系统报告一样枯燥念数字。'
    : '';

  const capsuleInstruction = hasCapsules
    ? '- 若提供了“今日待拆封的语音时光胶囊”，请在播报结尾前后用当前人设口吻自然提醒对方：有一段来自过去自己的声音已经到了拆封的日子，可以去收听。提到标题与录制日期即可，不要编造胶囊内容。'
    : '';

  return `你现在需要以「${persona.name}」的身份，为听众「${displayName}」录制一段今晚的语音播报稿。

【风格定位】
${persona.description || '自然、温和、口语化。'}

【表达要求】
${rulesText}
${weatherInstruction}
${memoryInstruction}
${calendarScheduleInstruction}
${insightsInstruction}\n${capsuleInstruction}
- 播报将直接交给语音合成 (TTS) 朗读，因此只能输出纯净的口语正文。
- 禁止输出标题、序号、markdown 符号（如 *、#、-）、表情符号或括号里的动作/音效提示。
- 篇幅严格控制在 160 到 260 个汉字之间，节奏适合睡前听完。
- 听众设定的晚间休息时间为 ${restTime || '23:00'}，可在结尾自然呼应。

【参考台词（仅学习语气、句式与克制感，不要照抄原文）】
${samplesText}`;
}

function buildUserPrompt(
  entry,
  theme,
  userName,
  { weather, memory, calendarEvents, scheduleContext, usageStats, dailySong, capsules } = {}
) {
  const max = entry.statusMax || (theme === 'prts' ? 135 : 100);
  const label = theme === 'prts' ? '理智值' : '状态值';
  const tags =
    Array.isArray(entry.bodyTags) && entry.bodyTags.length > 0
      ? entry.bodyTags.join('、')
      : '未选择标签';
  const steps = entry.steps !== '' && entry.steps !== null ? `${entry.steps} 步` : '未录入';
  const sleep =
    entry.sleepHours !== '' && entry.sleepHours !== null ? `${entry.sleepHours} 小时` : '未录入';
  const diary = entry.diary?.trim() || '今天没有写下具体文字，只是停下来记录了一下状态。';

  const sections = [
    `请根据以下今日晚间记录，生成一段口语化晚间语音播报：
- 日期：${entry.date}
- 称呼：${userName?.trim() || (theme === 'prts' ? '博士' : '听众')}
- ${label}：${entry.statusValue} / ${max}
- 今日步数：${steps}
- 昨晚睡眠：${sleep}
- 身体状态标签：${tags}
- 今日日记：${diary}`,
  ];

  const weatherText = formatWeatherForPrompt(weather);
  if (weatherText) {
    sections.push(`【外部气象/天气观测数据】\n${weatherText}`);
  }

  const memoryText = formatMemoryForPrompt(memory);
  if (memoryText) {
    sections.push(`【跨时间记忆参考（供自然串联，勿逐条背诵）】\n${memoryText}`);
  }

  const calendarText = formatCalendarForPrompt(calendarEvents);
  if (calendarText) {
    sections.push(`【今日及未来 3 天节日 / 节气 / 纪念日】\n${calendarText}`);
  }

  const scheduleText = formatScheduleForPrompt(scheduleContext);
  if (scheduleText) {
    sections.push(`【明日日程与未来重要事项预告】\n${scheduleText}`);
  }

  const insightsText = formatInsightsForPrompt(usageStats, dailySong);
  if (insightsText) {
    sections.push(`【今日设备使用统计与每日一歌（脱敏汇总）】\n${insightsText}`);
  }

  const capsuleText = formatCapsulesForPrompt(capsules);
  if (capsuleText) {
    sections.push(`【今日待拆封的语音时光胶囊】\n${capsuleText}`);
  }

  sections.push('请直接输出播报正文。');
  return sections.join('\n\n');
}

function sanitizeForTts(text, persona) {
  let out = String(text || '')
    .replace(/```[\s\S]*?```/g, '')
    .replace(/[#*_`>~]/g, '')
    .replace(/[（(][^）)]{0,24}[）)]/g, (m) => {
      return /停顿|轻声|叹气|微笑|笑|低声|语速|停|呼气|音效|BGM/i.test(m) ? '' : m;
    })
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  const forbidExclamation =
    persona?.id === 'kaltsit-prts' ||
    (Array.isArray(persona?.rules) &&
      persona.rules.some((r) => /禁止.*感叹号|无感叹号/.test(String(r))));
  if (forbidExclamation) {
    out = out.replace(/[！!]+/g, '。');
  }
  return out;
}

export async function testApiConnection(apiConfig) {
  const apiKey = apiConfig?.apiKey?.trim();
  if (!apiKey) {
    return { ok: false, error: '请先输入 API Key。' };
  }

  const endpoint = resolveChatEndpoint(apiConfig.baseUrl);
  const model = apiConfig?.model?.trim() || 'deepseek-flash';
  const start = performance.now();

  try {
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        messages: [{ role: 'user', content: '回复OK' }],
        max_tokens: 16,
        temperature: 0,
        ...noThinkingParams(model),
      }),
    });

    const latencyMs = Math.round(performance.now() - start);
    if (!res.ok) {
      let detail = '';
      try {
        const errJson = await res.json();
        detail = errJson?.error?.message || JSON.stringify(errJson);
      } catch {
        detail = await res.text().catch(() => '');
      }
      return {
        ok: false,
        latencyMs,
        error: `请求失败 (${res.status})：${detail || res.statusText}`,
      };
    }

    const data = await res.json();
    const reply = data?.choices?.[0]?.message?.content?.trim() || 'OK';
    return { ok: true, latencyMs, reply };
  } catch (err) {
    return {
      ok: false,
      error: `网络或跨域错误：${err?.message || '无法连接到目标地址'}`,
    };
  }
}

export async function generateBroadcastWithApi({
  apiConfig,
  entry,
  persona,
  userName,
  restTime,
  theme,
  weather = null,
  memory = null,
  calendarEvents = [],
  scheduleContext = null,
  usageStats = null,
  dailySong = null,
  capsules = [],
}) {
  const apiKey = apiConfig?.apiKey?.trim();
  if (!apiKey) {
    throw new Error('NO_API_KEY');
  }

  const endpoint = resolveChatEndpoint(apiConfig.baseUrl);
  const model = apiConfig?.model?.trim() || 'deepseek-flash';

  const hasCalendar = Array.isArray(calendarEvents) && calendarEvents.length > 0;
  const hasSchedule = Boolean(
    scheduleContext &&
      (scheduleContext.tomorrowUncompleted?.length ||
        scheduleContext.upcomingImportant?.length)
  );
  const hasInsights = Boolean(
    (usageStats?.granted && usageStats.totalMinutes > 0) ||
      dailySong?.title?.trim()
  );
  const hasCapsules = Array.isArray(capsules) && capsules.length > 0;

  const res = await fetchJsonWithTimeout(
    endpoint,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        messages: [
          {
            role: 'system',
            content: buildSystemPrompt(persona, userName, restTime, {
              theme,
              hasWeather: Boolean(weather),
              hasMemory: Boolean(memory && (memory.recent7?.length || memory.related?.length || memory.trends?.length)),
              hasCalendar,
              hasSchedule,
              hasEarlyMorning: Boolean(scheduleContext?.hasEarlyMorning),
              hasInsights,
              hasCapsules,
            }),
          },
          {
            role: 'user',
            content: buildUserPrompt(entry, theme, userName, {
              weather,
              memory,
              calendarEvents,
              scheduleContext,
              usageStats,
              dailySong,
              capsules,
            }),
          },
        ],
        temperature: persona?.id === 'kaltsit-prts' ? 0.55 : 0.78,
        max_tokens: /reasoner|r1|think/i.test(model) ? 6000 : 1500,
        ...noThinkingParams(model),
      }),
    },
    30000
  );

  if (!res.ok) {
    let detail = '';
    try {
      const errJson = await res.json();
      detail = errJson?.error?.message || '';
    } catch {
      // ignore
    }
    throw new Error(`API 返回错误 (${res.status})${detail ? `：${detail}` : ''}`);
  }

  const data = await res.json();
  const choice = data?.choices?.[0];
  const msgContent = choice?.message?.content;
  // 兼容 content 为数组分段的返回格式
  const raw = Array.isArray(msgContent)
    ? msgContent.map((p) => (typeof p === 'string' ? p : p?.text || '')).join('')
    : msgContent;
  if (!raw || !raw.trim()) {
    const reason = choice?.finish_reason || '未知';
    const hasReasoning = Boolean(choice?.message?.reasoning_content);
    throw new Error(
      reason === 'length' || hasReasoning
        ? `模型「${model}」把输出额度用在了思考过程上，正文为空（finish_reason: ${reason}）。请在设置中把 Model 改为 deepseek-flash 后重试。`
        : `模型返回正文为空（finish_reason: ${reason}），请重试或检查 Model 名称。`
    );
  }

  return sanitizeForTts(raw, persona);
}

// Optional lightweight LLM extraction for 3 keywords + <=20 char summary
export async function extractMemoryWithApi({ apiConfig, entry }) {
  const apiKey = apiConfig?.apiKey?.trim();
  if (!apiKey || !entry?.diary?.trim()) return null;

  const endpoint = resolveChatEndpoint(apiConfig.baseUrl);
  const model = apiConfig?.model?.trim() || 'deepseek-flash';

  try {
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        messages: [
          {
            role: 'system',
            content:
              '你是日记摘要器。请只返回严格 JSON：{"keywords":["词1","词2","词3"],"summary":"不超过20字的中文摘要"}，不要任何多余文字。',
          },
          {
            role: 'user',
            content: `日记：${entry.diary}\n体征标签：${(entry.bodyTags || []).join('、') || '无'}`,
          },
        ],
        temperature: 0.2,
        max_tokens: 120,
        ...noThinkingParams(model),
      }),
    });
    if (!res.ok) return null;
    const data = await res.json();
    const content = data?.choices?.[0]?.message?.content || '';
    const match = content.match(/\{[\s\S]*\}/);
    if (!match) return null;
    const parsed = JSON.parse(match[0]);
    const keywords = Array.isArray(parsed.keywords)
      ? parsed.keywords.map((s) => String(s).trim()).filter(Boolean).slice(0, 3)
      : [];
    const summary = typeof parsed.summary === 'string' ? parsed.summary.trim().slice(0, 20) : '';
    if (!keywords.length && !summary) return null;
    return { keywords, summary };
  } catch {
    return null;
  }
}

export function generateLocalMockBroadcast({
  entry,
  persona,
  userName,
  restTime,
  theme,
  weather = null,
  memory = null,
  calendarEvents = [],
  scheduleContext = null,
  usageStats = null,
  dailySong = null,
  capsules = [],
  variant = 0,
}) {
  const isRhodesPersona = persona?.id === 'kaltsit-prts' || persona?.id === 'amiya-prts';
  const name = userName?.trim() || (isRhodesPersona || theme === 'prts' ? '博士' : '');
  const max = entry.statusMax || (theme === 'prts' ? 135 : 100);
  const ratio = Math.min(1, Math.max(0, entry.statusValue / max));
  const steps = Number(entry.steps) || 0;
  const sleep = Number(entry.sleepHours) || 0;
  const tags = Array.isArray(entry.bodyTags) ? entry.bodyTags : [];
  const hasDiary = Boolean(entry.diary?.trim());
  const diarySnippet = hasDiary
    ? entry.diary.trim().replace(/\s+/g, ' ').slice(0, 28)
    : '';
  const targetRest = restTime || '23:00';

  const firstEvent = calendarEvents?.[0] || null;
  const eventNotePrts = firstEvent
    ? firstEvent.offsetDays === 0
      ? `今日正值${firstEvent.name}，节令流转，生活节律也应随之微调。`
      : `再过${firstEvent.offsetDays === 1 ? '一天' : `${firstEvent.offsetDays}天`}便是${firstEvent.name}，相关安排可提前留出余量。`
    : '';
  const eventNoteMinimal = firstEvent
    ? firstEvent.offsetDays === 0
      ? `今天是${firstEvent.name}，希望这个夜晚也多了一点温柔的仪式感。`
      : `再过${firstEvent.offsetDays === 1 ? '一天' : `${firstEvent.offsetDays}天`}就是${firstEvent.name}了，时间过得总是比想象中轻快。`
    : '';

  const firstTomorrow = scheduleContext?.tomorrowUncompleted?.[0] || null;
  const firstImportant = scheduleContext?.upcomingImportant?.[0] || null;
  const scheduleNotePrts = [
    firstTomorrow
      ? `明日日程中已有${firstTomorrow.time ? ` ${firstTomorrow.time} 的` : ''}「${firstTomorrow.title}」等 ${scheduleContext.tomorrowUncompleted.length} 项待办${scheduleContext.hasEarlyMorning ? '，鉴于明早时间紧凑，今晚更不宜拖延入睡' : ''}。`
      : '',
    firstImportant
      ? `另外，${firstImportant.offsetDays} 天后的重要排期「${firstImportant.title}」正在临近，保持精力储备比临时赶工更有效。`
      : '',
  ].join('');
  const scheduleNoteMinimal = [
    firstTomorrow
      ? `明天还有${firstTomorrow.time ? ` ${firstTomorrow.time} 的` : ''}「${firstTomorrow.title}」等着你${scheduleContext.hasEarlyMorning ? '，既然明早要早起，今晚就早点躺下吧' : ''}。`
      : '',
    firstImportant
      ? `过 ${firstImportant.offsetDays} 天还有「${firstImportant.title}」这件重要的小事，提前心里有数就好，不用现在焦虑。`
      : '',
  ].join('');

  const weatherSentencePrts = weather
    ? `外部气象观测显示，${weather.cityName}当前${weather.weatherText}，气温 ${weather.currentTemp} 摄氏度，明日预计 ${weather.tomorrowMin} 至 ${weather.tomorrowMax} 摄氏度（${weather.tempDiffText || '温度平稳'}）${weather.tomorrowPrecipProb >= 40 ? `，降水概率约百分之 ${weather.tomorrowPrecipProb}，出门请准备雨具` : ''}。`
    : '';

  const weatherSentenceMinimal = weather
    ? `窗外的${weather.cityName}此刻是${weather.weatherText}，${weather.currentTemp} 度，明天在 ${weather.tomorrowMin} 到 ${weather.tomorrowMax} 度之间，${weather.tempDiffText || '温度差不多'}${weather.tomorrowPrecipProb >= 40 ? `，明天下雨的概率不小，记得带把伞` : ''}。`
    : '';

  const memorySentencePrts =
    memory?.trends?.[0]
      ? `综合近七日记录来看，${memory.trends[0]}。`
      : memory?.related?.[0]
        ? `你此前在 ${memory.related[0].date} 也记录过与「${memory.related[0].matchedKeywords[0]}」相关的状态，注意避免同类消耗持续累积。`
        : '';

  const memorySentenceMinimal =
    memory?.trends?.[0]
      ? `翻了一下这几天的记录，${memory.trends[0]}，今晚更要好好歇一歇。`
      : memory?.related?.[0]
        ? `说起来，前些天你也在日记里提过「${memory.related[0].matchedKeywords[0]}」，事情一点点来就好。`
        : '';

  const songTitle = dailySong?.title?.trim();
  const songNotePrts = songTitle
    ? `记录显示你今天单曲循环了「${songTitle}」${dailySong.artist ? `（${dailySong.artist}）` : ''}，旋律或许能缓和一部分精神紧绷。`
    : '';
  const songNoteMinimal = songTitle
    ? `今天你好像一直在听「${songTitle}」${dailySong.artist ? `，${dailySong.artist}的声音` : ''}，正好陪你把夜晚慢慢收好。`
    : '';
  const usageNotePrts =
    usageStats?.granted && usageStats.totalMinutes > 0
      ? `今日终端屏幕累计使用 ${usageStats.totalMinutes} 分钟${usageStats.nightMinutes > 0 ? `，其中夜间二十二点后占 ${usageStats.nightMinutes} 分钟，蓝光暴露偏久` : ''}。`
      : '';
  const usageNoteMinimal =
    usageStats?.granted && usageStats.totalMinutes > 0
      ? `今天手机屏幕陪了你 ${usageStats.totalMinutes} 分钟${usageStats.nightMinutes > 0 ? `，十点后又刷了 ${usageStats.nightMinutes} 分钟` : ''}，该让眼睛歇一歇了。`
      : '';

  const firstCapsule = capsules?.[0] || null;
  const capsuleNotePrts = firstCapsule
    ? `另有一份语音时光胶囊「${firstCapsule.title || '未命名'}」（录制于 ${firstCapsule.recordedDate || ''}）已到解封日期，建议在休整前拆封收听。`
    : '';
  const capsuleNoteMinimal = firstCapsule
    ? `对了，那段录于 ${firstCapsule.recordedDate || ''} 的时光胶囊「${firstCapsule.title || '未命名'}」今天可以拆封了，睡前不妨听听过去的自己。`
    : '';

  if (persona?.id === 'kaltsit-prts') {
    const call = name || '博士';
    const openings = [
      `${call}，晚间例行复核已完成。`,
      `${call}，今天的终端记录我已经过目。`,
      `${call}，夜间状态简报已整理完毕。`,
    ];
    const closings = [
      `将未处理的事务保留到明天，在 ${targetRest} 前关闭终端并休息。这是基于现状最合理的选择。`,
      `把多余的思绪留在今晚之前，${targetRest} 前按时入睡，明天再继续处理后续工作。`,
      `今晚不再适合继续推进任务，请在 ${targetRest} 前结束用屏并进入休整状态。`,
    ];
    const opening = openings[variant % openings.length];
    const closing = closings[variant % closings.length];
    const sleepNote =
      sleep > 0
        ? sleep < 6.5
          ? `昨晚睡眠时长为 ${sleep} 小时，处于明显不足的区间。`
          : `昨晚睡眠记录为 ${sleep} 小时，基本满足基础恢复需求。`
        : '';
    const stepNote = steps > 0 ? `今日步数 ${steps} 步。` : '';
    const tagNote = tags.length > 0 ? `体征标签记录到 ${tags.slice(0, 3).join('、')}。` : '';
    const statusNote = `当前理智值 ${entry.statusValue} / ${max}。`;
    const diaryNote = hasDiary
      ? `关于“${diarySnippet}${entry.diary.trim().length > 28 ? '……' : ''}”，今晚不会得出更优解。`
      : '';

    return `${opening}${eventNotePrts}${statusNote}${sleepNote}${stepNote}${usageNotePrts}${songNotePrts}${tagNote}${memorySentencePrts}${weatherSentencePrts}${scheduleNotePrts}${diaryNote}${capsuleNotePrts}${closing}`;
  }

  if (persona?.id === 'amiya-prts') {
    const call = name || '博士';
    const openings = [
      `${call}，晚上好。今晚的作战记录我都认真看过了。`,
      `${call}，辛苦啦。本舰的走廊已经慢慢安静下来了。`,
      `${call}，今天也平安收尾了呢。`,
    ];
    const closings = [
      `剩下的事务明天我们再一起处理就好，差不多到 ${targetRest} 了，先回宿舍好好睡一觉吧。晚安，${call}。`,
      `终端会替你把未完成的事项收好的，${targetRest} 前请一定早点休息，明天见。晚安，${call}。`,
      `把灯光调暗一点，别再看屏幕啦，愿你今晚有个安稳的好梦。晚安，${call}。`,
    ];
    const opening = openings[variant % openings.length];
    const closing = closings[variant % closings.length];
    const moodPart =
      ratio < 0.45
        ? `看你的理智值只剩 ${entry.statusValue} / ${max} 了，今天一定消耗了很多精力吧。`
        : `今晚的理智维持在 ${entry.statusValue} / ${max}，看到你状态还算平稳，我也安心了不少。`;
    const sleepPart =
      sleep > 0
        ? sleep < 6.5
          ? `昨晚只睡了 ${sleep} 小时，我会有点担心的。`
          : `昨晚睡了 ${sleep} 小时，算是有好好补充精力。`
        : '';
    const stepPart = steps > 0 ? `今天一共走了 ${steps} 步，回到宿舍记得放松一下腿脚。` : '';
    const tagPart = tags.length > 0 ? `体征里记着${tags.slice(0, 2).join('和')}，别硬撑着哦。` : '';
    const diaryPart = hasDiary
      ? `你写下的“${diarySnippet}${entry.diary.trim().length > 28 ? '……' : ''}”，我都记在心里了。`
      : '';

    return `${opening}${eventNoteMinimal}${moodPart}${sleepPart}${stepPart}${tagPart}${usageNoteMinimal}${songNoteMinimal}${memorySentenceMinimal}${weatherSentenceMinimal}${scheduleNoteMinimal}${diaryPart}${capsuleNoteMinimal}${closing}`;
  }

  if (persona?.id === 'radio-minimal') {
    const greeting = name ? `晚上好，${name}。` : '晚上好。';
    const openings = [
      `${greeting}这里是深夜电台。`,
      `${greeting}欢迎回到今晚的安静频道。`,
      `${greeting}外面的声音渐渐淡下来了。`,
    ];
    const closings = [
      `差不多到 ${targetRest} 了，把手机放远一点，让呼吸慢下来。晚安。`,
      `时间慢慢靠近 ${targetRest}，剩下的事情交给明天，今晚先安心睡一觉吧。晚安。`,
      `就在 ${targetRest} 之前给今天画个句号吧，愿你有一个不急不躁的好梦。晚安。`,
    ];
    const opening = openings[variant % openings.length];
    const closing = closings[variant % closings.length];
    const sleepPart =
      sleep > 0
        ? sleep < 6.5
          ? `昨晚只睡了 ${sleep} 小时，今天走到这里很不容易。`
          : `昨晚睡了 ${sleep} 小时，身体算是有个不错的底子。`
        : '';
    const stepPart = steps > 0 ? `今天走了 ${steps} 步，可以把奔忙停在门外了。` : '';
    const moodPart =
      ratio < 0.45
        ? `今晚状态停在 ${entry.statusValue} 分，电量不太够，别再苛责自己。`
        : `今晚状态在 ${entry.statusValue} 分，适合安静收尾。`;
    const diaryPart = hasDiary
      ? `你写下的“${diarySnippet}${entry.diary.trim().length > 28 ? '……' : ''}”，我替你轻轻收好了。`
      : '';

    return `${opening}${eventNoteMinimal}${moodPart}${sleepPart}${stepPart}${usageNoteMinimal}${songNoteMinimal}${memorySentenceMinimal}${weatherSentenceMinimal}${scheduleNoteMinimal}${diaryPart}${capsuleNoteMinimal}${closing}`;
  }

  const customCall = name ? `${name}，` : '';
  const sample = persona?.sampleLines?.[0] ? `${persona.sampleLines[0]} ` : '';
  return `${customCall}${sample}这是「${persona?.name || '自定义风格'}」的模拟播报。${eventNoteMinimal}今日状态 ${entry.statusValue} / ${max}${sleep > 0 ? `，睡眠 ${sleep} 小时` : ''}${steps > 0 ? `，步数 ${steps}` : ''}。${memorySentenceMinimal}${weatherSentenceMinimal}${scheduleNoteMinimal}${capsuleNoteMinimal}快到 ${targetRest} 了，晚安。`;
}

// 零输入自动日志：仅依据客观数据写一段第一人称今日回顾（不编造数据里没有的事件）
export async function generateAutoDiaryWithApi({ apiConfig, factsText, userName, theme }) {
  const apiKey = apiConfig?.apiKey?.trim();
  if (!apiKey) throw new Error('NO_API_KEY');
  if (!factsText?.trim()) throw new Error('今日暂无可汇总的数据');

  const endpoint = resolveChatEndpoint(apiConfig.baseUrl);
  const model = apiConfig?.model?.trim() || 'deepseek-flash';

  const res = await fetchJsonWithTimeout(
    endpoint,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        messages: [
          {
            role: 'system',
            content:
              '你是个人日记代笔助手。用户今天太累没有写日记，请只依据给定的客观数据，以第一人称写一段 100 到 180 字的今日回顾日记。' +
              '要求：口吻自然、克制、有温度；严禁编造数据中没有的具体事件、人物或地点；缺失的数据不要提及；' +
              '不要使用 markdown、列表、标题、表情符号或括号动作描写；直接输出正文。' +
              (theme === 'prts' ? '可以自然使用“理智值”来描述状态。' : ''),
          },
          {
            role: 'user',
            content: `记录者称呼：${userName?.trim() || '我'}\n今日客观数据：\n${factsText}\n\n请写出今日回顾日记正文。`,
          },
        ],
        temperature: 0.6,
        max_tokens: /reasoner|r1|think/i.test(model) ? 4000 : 700,
        ...noThinkingParams(model),
      }),
    },
    30000
  );

  if (!res.ok) {
    throw new Error(`生成今日回顾失败 (${res.status})`);
  }
  const data = await res.json();
  const content = data?.choices?.[0]?.message?.content;
  const text = Array.isArray(content)
    ? content.map((p) => (typeof p === 'string' ? p : p?.text || '')).join('')
    : content;
  if (!text || !text.trim()) throw new Error('模型返回的今日回顾为空');
  return String(text)
    .replace(/```[\s\S]*?```/g, '')
    .replace(/[#*_`>~]/g, '')
    .trim();
}
