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

// 根据理智/状态比例生成当前档位的专属语气指令，确保不同理智区间语气差异鲜明且绝不崩人设
function buildSanityTierDirective(persona, entry, theme) {
  const max = Number(entry?.statusMax) || (theme === 'prts' ? 135 : 100);
  const val = Math.min(max, Math.max(0, Number(entry?.statusValue) || 0));
  const ratio = max > 0 ? val / max : 0.7;
  const pct = Math.round(ratio * 100);

  if (persona?.id === 'kaltsit-prts') {
    if (ratio < 0.25) {
      return `- 【当前理智档位：临界枯竭（${val}/${max}，${pct}%）】今晚语气必须转为“医疗部强制介入”的冷峻严肃：直接指出读数已跌破安全阈值，任何继续作业的企图都是毫无收益的透支；不商量、不哄劝，以医生的权威下达立刻停工休整的指令（仍严禁感叹号）。`;
    }
    if (ratio < 0.55) {
      return `- 【当前理智档位：偏低消耗（${val}/${max}，${pct}%）】今晚语气采用“冷静止损与点破逞强”：熟稔而克制地指出博士今天的消耗已经偏高，继续硬撑只会拉长明天的恢复周期，要求按时收束事务。`;
    }
    if (ratio < 0.85) {
      return `- 【当前理智档位：平稳可控（${val}/${max}，${pct}%）】今晚语气采用“例行医疗复核”：语调平稳低沉，客观确认博士今日状态尚在可维持区间，像深夜舰桥偶遇时的简短交谈。`;
    }
    return `- 【当前理智档位：充沛满盈（${val}/${max}，${pct}%）】今晚语气采用“难得的节制认可与远虑”：不夸奖不喧哗，但可平淡承认博士今天把自身节律控制得不错，并提醒充沛的理智应当留给明天真正棘手的议题，而非在深夜挥霍。`;
  }

  if (persona?.id === 'amiya-prts') {
    if (ratio < 0.25) {
      return `- 【当前理智档位：临界枯竭（${val}/${max}，${pct}%）】今晚语气需流露真切的心疼与年轻领袖的小小坚定：不再顺着博士熬夜，半认真地要求“没收”今晚剩余的工作由自己分担，甚至轻声搬出“再不休息我真的要去请凯尔希医生了”来劝博士立刻回宿舍。`;
    }
    if (ratio < 0.55) {
      return `- 【当前理智档位：偏低消耗（${val}/${max}，${pct}%）】今晚语气格外轻柔共情：先心疼并肯定博士今天撑过了很耗神的一天，告诉博士剩下的事明天一起分担，劝博士喝杯温水早些休息。`;
    }
    if (ratio < 0.85) {
      return `- 【当前理智档位：平稳可控（${val}/${max}，${pct}%）】今晚语气安心、柔和而从容：像下班后并肩走过罗德岛安静走廊时的日常陪伴，替博士的状态平稳感到放心。`;
    }
    return `- 【当前理智档位：充沛满盈（${val}/${max}，${pct}%）】今晚语气带一分轻快欣慰与眼中有光的暖意（仍保持睡前柔和不吵闹）：真诚替博士今天的好状态开心，提醒把这份充沛精力稳稳存进今晚的好梦里。`;
  }

  if (ratio < 0.35) {
    return `- 【当前状态档位：偏低疲惫（${val}/${max}）】语调请更放轻放缓，多一分接纳与安抚，不要给对方任何压力。`;
  }
  if (ratio >= 0.85) {
    return `- 【当前状态档位：充沛舒展（${val}/${max}）】语调可带一分温和的松弛与轻盈，替对方留住这份好心情。`;
  }
  return '';
}

function buildFestivalDirective(persona, calendarEvents = []) {
  if (!Array.isArray(calendarEvents) || calendarEvents.length === 0) return '';
  const todayAnniversaries = calendarEvents.filter((e) => e.kind === 'anniversary' && e.offsetDays === 0);
  const upcomingAnniversaries = calendarEvents.filter((e) => e.kind === 'anniversary' && e.offsetDays > 0);
  const todayFestivals = calendarEvents.filter((e) => e.kind !== 'anniversary' && e.offsetDays === 0);
  const upcomingFestivals = calendarEvents.filter((e) => e.kind !== 'anniversary' && e.offsetDays > 0);
  const lines = [];

  // 1. 用户自定义纪念日（高优先级，独立于普通节令，贴合个人意义且不崩人设）
  if (todayAnniversaries.length > 0) {
    const names = todayAnniversaries
      .map((e) => `「${e.name}」${e.yearsElapsed > 0 ? `（第${e.yearsElapsed}周年）` : ''}`)
      .join('、');
    if (persona?.id === 'kaltsit-prts') {
      lines.push(
        `- 【今日个人纪念日（必须融入，绝不崩人设）】今天是用户亲手在终端记下的重要纪念日：${names}。你必须在播报中单独提及这个日子，但严禁使用感叹号或轻浮的欢呼；请用凯尔希特有的冷静而有分量的口吻，承认“既然你亲手在终端里标下了这一天，就说明它对你足够重要，漫长旅途中能被记住的节点本身就有重量”，祝愿博士今夜不必被琐事裹挟、安稳记住这一天。`
      );
    } else if (persona?.id === 'amiya-prts') {
      lines.push(
        `- 【今日个人纪念日（必须融入，绝不崩人设）】今天是博士在终端里特别记下的纪念日：${names}。你必须在播报中真诚温暖地提及并送上贴合阿米娅身份的祝愿，表达替博士记住这个重要日子的细心与陪伴感，温柔真挚、不喧闹出戏。`
      );
    } else {
      lines.push(
        `- 【今日个人纪念日（必须融入）】今天是听众特别标记的纪念日：${names}。请在播报中以符合当前人设的温柔/克制口吻自然提及，并送上一句走心的祝愿。`
      );
    }
  }

  if (upcomingAnniversaries.length > 0) {
    const preview = upcomingAnniversaries
      .slice(0, 2)
      .map(
        (e) =>
          `${e.offsetDays === 1 ? '明天' : e.offsetDays === 2 ? '后天' : `${e.offsetDays}天后`}的「${e.name}」${
            e.yearsElapsed > 0 ? `（第${e.yearsElapsed}周年）` : ''
          }`
      )
      .join('、');
    if (persona?.id === 'kaltsit-prts') {
      lines.push(
        `- 【临近个人纪念日提醒】终端日历记录了即将到来的个人纪念日：${preview}。请以凯尔希克制细心的口吻自然提醒博士提前理顺排期、留出余量，不要让琐碎事务冲淡了本想留出的时间。`
      );
    } else if (persona?.id === 'amiya-prts') {
      lines.push(
        `- 【临近个人纪念日提醒】即将迎来博士记下的纪念日：${preview}。请以阿米娅细心搭档的口吻自然提一句“我也替博士记在心里了”，提醒提前留出轻松的空档。`
      );
    } else {
      lines.push(
        `- 【临近个人纪念日提醒】即将迎来听众标记的纪念日：${preview}。请在独白中自然带过一句轻柔的提醒。`
      );
    }
  }

  // 2. 公历/农历节日与二十四节气
  if (todayFestivals.length > 0) {
    const names = todayFestivals.map((e) => `「${e.name}」`).join('、');
    if (persona?.id === 'kaltsit-prts') {
      lines.push(
        `- 【节日/节气当晚问候（绝不崩人设）】今天正逢 ${names}。请在播报中给出属于凯尔希的当晚问候，严禁使用感叹号、严禁喊“××快乐”等热闹套话；用凯尔希特有的冷静哲思（如人们借特定历法节点确认时间向前、本舰今晚比平日喧闹些也并非坏事），祝愿博士平安度过。`
      );
    } else if (persona?.id === 'amiya-prts') {
      lines.push(
        `- 【节日/节气当晚问候（绝不崩人设）】今天正逢 ${names}。请向博士送上真诚温柔的当晚问候（如“${todayFestivals[0].name}安康”或温和祝福），结合罗德岛舰内的温暖灯火或干员氛围，表达并肩度过的庆幸与祝愿。`
      );
    } else {
      lines.push(
        `- 【节日/节气当晚问候】今天正逢 ${names}，请在播报中以符合当前人设的温和口吻送上一句自然的节日问候。`
      );
    }
  }

  if (upcomingFestivals.length > 0) {
    const preview = upcomingFestivals
      .slice(0, 2)
      .map((e) => `${e.offsetDays}天后的「${e.name}」`)
      .join('、');
    if (persona?.id === 'kaltsit-prts') {
      lines.push(
        `- 【节日即将到来提示】近期即将迎来 ${preview}。请以罗德岛后勤整备、时令交接或排期余量的克制口吻顺带点出，不要像日历播报员一样生硬念日期。`
      );
    } else if (persona?.id === 'amiya-prts') {
      lines.push(
        `- 【节日即将到来提示】近期即将迎来 ${preview}。请带着罗德岛舰内生活气息（如后勤部/食堂的准备或小小的期待）温柔提醒博士，并叮嘱那天也给自己留一点放松时间。`
      );
    } else {
      lines.push(`- 【节日即将到来提示】近期即将迎来 ${preview}，可在独白里自然带过一句小小的期盼或提醒。`);
    }
  }

  return lines.join('\n');
}

function buildSystemPrompt(
  persona,
  userName,
  restTime,
  {
    theme,
    entry,
    calendarEvents = [],
    hasWeather,
    hasMemory,
    hasCalendar,
    hasSchedule,
    hasEarlyMorning,
    hasInsights,
    hasCapsules,
  } = {}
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

  const sanityTierInstruction = entry ? buildSanityTierDirective(persona, entry, theme) : '';
  const festivalInstruction = buildFestivalDirective(persona, calendarEvents);

  const weatherInstruction = hasWeather
    ? theme === 'prts' || persona.id === 'kaltsit-prts'
      ? '- 请自然融入提供的天气数据，并以冷静、克制的气象/环境监测报告口吻播报当前气温、明日温差及降雨提醒（例如简短提示携带雨具或增减衣物）。'
      : '- 请在播报中自然带出当前气温、明日温差变化与降雨提醒，像深夜里的贴心叮嘱。'
    : '';

  const memoryInstruction = hasMemory
    ? persona?.id === 'kaltsit-prts'
      ? '- 【近日记忆融入】已提供近 7 天摘要、历史关联记忆与趋势观察。请用医生复诊式的冷静口吻自然串联一至两处（如“这并非孤立现象”、连续熬夜或理智走低的累积代价、或承接昨晚的状态），切忌逐日背诵日期清单。'
      : persona?.id === 'amiya-prts'
        ? '- 【近日记忆融入】已提供近 7 天摘要、历史关联记忆与趋势观察。请以细心搭档的口吻温柔呼应一至两处（如“昨天你提到的……我一直留意着”“这几天状态好像慢慢回升了呢”或轻声心疼连续晚睡），切忌生硬罗列日期。'
        : '- 【近日记忆融入】若提供了近 7 天摘要、历史相关记忆或趋势观察，请像熟悉的老朋友一样自然点出（最多提及一两处最相关的细节，如承接昨晚的话、连续睡得少或反复提到某件事），切忌生硬罗列日期。'
    : '';

  const calendarScheduleInstruction =
    hasCalendar || hasSchedule
      ? `- 严禁像报菜名或念清单一样生硬罗列节日、节气或日程，必须严格遵循「${persona.name}」的语言风格，把节日/节气氛围、明日日程和重要事项的提前预告自然地揉进晚间独白中。${
          hasEarlyMorning ? '明早有早间日程，请在结尾顺势温和或克制地提醒对方早点休息。' : ''
        }`
      : '';

  const insightsInstruction = hasInsights
    ? '- 若提供了今日手机使用统计或“每日一歌”，请结合当前人设口吻（如凯尔希冷静复核专注度与夜间屏幕负荷、阿米娅温柔聊起博士循环听的那首歌、深夜电台顺口带过）自然点评一处细节即可，切忌像系统报告一样枯燥念数字。'
    : '';

  const capsuleInstruction = hasCapsules
    ? '- 若提供了“今日待拆封的语音时光胶囊”，请在播报结尾前后用当前人设口吻自然提醒对方：有一段来自过去自己的声音已经到了拆封的日子，可以去收听。提到标题与录制日期即可，不要编造胶囊内容。'
    : '';

  const extraInstructions = [
    sanityTierInstruction,
    festivalInstruction,
    weatherInstruction,
    memoryInstruction,
    calendarScheduleInstruction,
    insightsInstruction,
    capsuleInstruction,
  ]
    .filter(Boolean)
    .join('\n');

  return `你现在需要以「${persona.name}」的身份，为听众「${displayName}」录制一段今晚的语音播报稿。

【风格定位】
${persona.description || '自然、温和、口语化。'}

【表达要求】
${rulesText}
${extraInstructions}
- 播报将直接交给语音合成 (TTS) 朗读，因此只能输出纯净的口语正文。
- 禁止输出标题、序号、markdown 符号（如 *、#、-）、表情符号或括号里的动作/音效提示。
- 篇幅严格控制在 170 到 265 个汉字之间，节奏适合睡前听完。
- 听众设定的晚间休息时间为 ${restTime || '23:00'}，可在结尾自然呼应。

【参考台词（仅学习语气、句式与克制感，不要照抄原文）】
${samplesText}`;
}

function formatFragmentsText(fragments = []) {
  if (!Array.isArray(fragments) || fragments.length === 0) return '';
  return fragments
    .filter((f) => f && f.text?.trim())
    .map((f) => `[${f.time || '--:--'}] ${f.text.trim()}`)
    .join('\n');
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
  const fragmentsText = formatFragmentsText(entry.fragments);
  const hasDiary = Boolean(entry.diary?.trim());
  const diary = hasDiary
    ? entry.diary.trim()
    : fragmentsText
      ? '今晚未写长篇正式日记，请主要依据下方白天记录的碎片速记生成完整晚间播报。'
      : '今天没有写下具体文字，只是停下来记录了一下状态。';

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

  if (fragmentsText) {
    sections.push(`【今日碎片速记（按时间戳顺序，可自然串联进播报）】\n${fragmentsText}`);
  }

  const weatherText = formatWeatherForPrompt(weather);
  if (weatherText) {
    sections.push(`【外部气象/天气观测数据】\n${weatherText}`);
  }

  const memoryText = formatMemoryForPrompt(memory);
  if (memoryText) {
    sections.push(`【跨时间记忆参考（供自然串联，勿逐条背诵）】\n${memoryText}`);
  }

  const anniversaryEvents = (calendarEvents || []).filter((e) => e.kind === 'anniversary');
  const otherCalendarEvents = (calendarEvents || []).filter((e) => e.kind !== 'anniversary');

  const anniversaryText = formatCalendarForPrompt(anniversaryEvents);
  if (anniversaryText) {
    sections.push(`【用户自定义纪念日（高优先级，请务必贴合人设自然融入播报）】\n${anniversaryText}`);
  }

  const calendarText = formatCalendarForPrompt(otherCalendarEvents);
  if (calendarText) {
    sections.push(`【今日及未来 3 天节日 / 节气】\n${calendarText}`);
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
              entry,
              calendarEvents,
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
  const fragmentsText = formatFragmentsText(entry?.fragments);
  if (!apiKey || (!entry?.diary?.trim() && !fragmentsText)) return null;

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
            content: `日记：${entry.diary || '（无正式正文）'}${fragmentsText ? `\n碎片速记：\n${fragmentsText}` : ''}\n体征标签：${(entry.bodyTags || []).join('、') || '无'}`,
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
  const validFragments = Array.isArray(entry.fragments)
    ? entry.fragments.filter((f) => f && f.text?.trim())
    : [];
  const diarySnippet = hasDiary
    ? entry.diary.trim().replace(/\s+/g, ' ').slice(0, 28)
    : validFragments.length > 0
      ? validFragments[validFragments.length - 1].text.trim().slice(0, 28)
      : '';
  const hasContent = hasDiary || validFragments.length > 0;
  const targetRest = restTime || '23:00';

  const todayAnn = (calendarEvents || []).find((e) => e.kind === 'anniversary' && e.offsetDays === 0) || null;
  const upcomingAnn = (calendarEvents || []).find((e) => e.kind === 'anniversary' && e.offsetDays > 0) || null;
  const todayFest = (calendarEvents || []).find((e) => e.kind !== 'anniversary' && e.offsetDays === 0) || null;
  const upcomingFest = (calendarEvents || []).find((e) => e.kind !== 'anniversary' && e.offsetDays > 0) || null;

  const formatOffsetCn = (d) => (d === 1 ? '明天' : d === 2 ? '后天' : `${d}天后`);

  const eventNoteKaltsit = [
    todayAnn
      ? `今天是你亲手在终端里标下的「${todayAnn.name}」${todayAnn.yearsElapsed > 0 ? `第 ${todayAnn.yearsElapsed} 周年` : ''}。漫长日程里能被你特意记住的节点本身就有它的重量，今晚不必再被琐事裹挟，愿你安稳度过这一晚。`
      : '',
    !todayAnn && upcomingAnn
      ? `终端日历显示，${formatOffsetCn(upcomingAnn.offsetDays)}便是你标记的「${upcomingAnn.name}」，手头事务不妨提前腾出空档，不要让琐事冲淡了你本想留出的时间。`
      : '',
    todayFest
      ? `按历法推算，今天正值${todayFest.name}。人们总需要借由特定的节点来确认时间仍在向前，今晚本舰的走廊比平日喧闹一些，这并非坏事；至少在今夜不必只做那个权衡代价的人，愿你平安。`
      : '',
    !todayFest && upcomingFest && !upcomingAnn
      ? `再过${upcomingFest.offsetDays === 1 ? '一天' : `${upcomingFest.offsetDays}天`}便是${upcomingFest.name}，后勤部已开始为此做例行整备，你手头的排期也应提前留出余量。`
      : '',
  ].join('');

  const eventNoteAmiya = [
    todayAnn
      ? `今天是${name || '博士'}特别记在终端里的「${todayAnn.name}」${todayAnn.yearsElapsed > 0 ? `第 ${todayAnn.yearsElapsed} 周年` : ''}呢，能陪你一起走过这个重要的日子，我真的很开心，愿这份珍贵的记忆一直温暖着你。`
      : '',
    !todayAnn && upcomingAnn
      ? `${formatOffsetCn(upcomingAnn.offsetDays)}就是${name || '博士'}记下的「${upcomingAnn.name}」了，我也替你记在心里了呢，记得提前给自己留一点从容的空档哦。`
      : '',
    todayFest
      ? `今天正好是${todayFest.name}，${todayFest.kind === 'solar_term' ? '顺祝节气安康' : `${todayFest.name}安康`}。能在罗德岛温暖的灯火下和${name || '博士'}并肩度过这一天，我真的觉得很庆幸。`
      : '',
    !todayFest && upcomingFest && !upcomingAnn
      ? `说起来，再过${upcomingFest.offsetDays === 1 ? '一天' : `${upcomingFest.offsetDays}天`}就是${upcomingFest.name}了，后勤部已经在悄悄准备那天的点心，到时候也请给自己留一点放松的时间吧。`
      : '',
  ].join('');

  const eventNoteMinimal = [
    todayAnn
      ? `今天是你特别记下的「${todayAnn.name}」${todayAnn.yearsElapsed > 0 ? `第 ${todayAnn.yearsElapsed} 周年` : ''}，希望这个属于你的特别日子被温柔以待。`
      : '',
    !todayAnn && upcomingAnn
      ? `${formatOffsetCn(upcomingAnn.offsetDays)}就是你记下的「${upcomingAnn.name}」了，提前留一点好心情给那天吧。`
      : '',
    todayFest
      ? `今天是${todayFest.name}，希望这个夜晚也替你留住了一点温柔的仪式感，节日安好。`
      : '',
    !todayFest && upcomingFest && !upcomingAnn
      ? `再过${upcomingFest.offsetDays === 1 ? '一天' : `${upcomingFest.offsetDays}天`}就是${upcomingFest.name}了，时间过得总是比想象中轻快。`
      : '',
  ].join('');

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
      ? `综合近七日记录来看，${memory.trends[0]}，这并非孤立现象。`
      : memory?.related?.[0]
        ? `你此前在 ${memory.related[0].date} 也记录过与「${memory.related[0].matchedKeywords[0]}」相关的状态，注意避免同类消耗持续累积。`
        : memory?.yesterday
          ? `对比昨晚的记录，终端留存了「${memory.yesterday.summary}」，今天的节奏仍在延续。`
          : '';

  const memorySentenceMinimal =
    memory?.trends?.[0]
      ? `翻了一下这几天的记录，${memory.trends[0]}，今晚更要好好歇一歇。`
      : memory?.related?.[0]
        ? `说起来，前些天你也在日记里提过「${memory.related[0].matchedKeywords[0]}」，事情一点点来就好。`
        : memory?.yesterday
          ? `还记得昨晚你记下的「${memory.yesterday.summary}」，转眼又是新的一夜了。`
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
      `${call}，夜间医疗与事务简报已整理完毕。`,
    ];
    const opening = openings[variant % openings.length];

    let statusNote = '';
    let closing = '';
    if (ratio < 0.25) {
      statusNote = `当前理智读数仅余 ${entry.statusValue} / ${max}，已经跌破医疗部允许的安全底线。任何继续作业的企图都只会带来判断力失准，这不是可以讨价还价的区间。`;
      const lowClosings = [
        `这不是建议，是医疗部的处置结论。在 ${targetRest} 前立刻关闭终端休整，我不希望明早在病历上看见你的名字。晚安，${call}。`,
        `未尽的事务由终端封存即可，立刻停止一切用脑并去休息，Mon3tr 不需要多一个夜间看护对象。晚安，${call}。`,
      ];
      closing = lowClosings[variant % lowClosings.length];
    } else if (ratio < 0.55) {
      statusNote = `当前理智值 ${entry.statusValue} / ${max}，消耗已经偏高。边际收益正在低于你的精力支出，没有必要继续硬撑。`;
      const midLowClosings = [
        `把多余的思绪留在今晚之前，在 ${targetRest} 前按时停止作业并入睡，这是及时止损最合理的选择。晚安，${call}。`,
        `逞强不会缩短任务的周期，只会拉长你明天的恢复时间。在 ${targetRest} 前关闭终端去休息。晚安，${call}。`,
      ];
      closing = midLowClosings[variant % midLowClosings.length];
    } else if (ratio < 0.85) {
      statusNote = `当前理智值 ${entry.statusValue} / ${max}，各项读数尚处于可维持的平稳区间。`;
      const normalClosings = [
        `将未处理的事务保留到明天，在 ${targetRest} 前关闭终端并进入休整状态。晚安，${call}。`,
        `保持现有的作息节律比事后补救有效得多，${targetRest} 前结束用屏去休息吧。晚安，${call}。`,
      ];
      closing = normalClosings[variant % normalClosings.length];
    } else {
      statusNote = `当前理智值维持在 ${entry.statusValue} / ${max}，难得你今天把自身的消耗与节律控制得还算妥当。`;
      const highClosings = [
        `充沛的精力应当留给明天真正棘手的议题，而不是在深夜挥霍殆尽。${targetRest} 前准时休息，晚安，${call}。`,
        `数据尚可，但不要因此放松对作息的约束。在 ${targetRest} 前合上终端，维持这份状态，晚安，${call}。`,
      ];
      closing = highClosings[variant % highClosings.length];
    }

    const sleepNote =
      sleep > 0
        ? sleep < 6.5
          ? `昨晚睡眠时长仅为 ${sleep} 小时，睡眠亏空只会在明天向你索取更高的利息。`
          : `昨晚睡眠记录为 ${sleep} 小时，基本满足基础代谢恢复需求。`
        : '';
    const stepNote = steps > 0 ? `今日步数 ${steps} 步。` : '';
    const tagNote = tags.length > 0 ? `体征标签记录到 ${tags.slice(0, 3).join('、')}。` : '';
    const diaryNote = hasContent
      ? `至于你记录的“${diarySnippet}${diarySnippet.length >= 28 ? '……' : ''}”，今晚不会得出更优解。`
      : '';

    return `${opening}${eventNoteKaltsit}${statusNote}${sleepNote}${stepNote}${usageNotePrts}${songNotePrts}${tagNote}${memorySentencePrts}${weatherSentencePrts}${scheduleNotePrts}${diaryNote}${capsuleNotePrts}${closing}`;
  }

  if (persona?.id === 'amiya-prts') {
    const call = name || '博士';
    const openings = [
      `${call}，晚上好。今晚的作战记录我都一页页认真看过了。`,
      `${call}，今天也辛苦了。本舰的走廊已经慢慢安静下来了。`,
      `${call}，忙完这一天，终于可以稍微松一口气了呢。`,
    ];
    const opening = openings[variant % openings.length];

    let moodPart = '';
    let closing = '';
    if (ratio < 0.25) {
      moodPart = `看到你的理智值只剩下 ${entry.statusValue} / ${max}，我的心都跟着揪起来了……今天一定撑过了非常吃力的事吧。`;
      const lowClosings = [
        `今晚剩下的文件我就先替${call}收起来了，${targetRest} 前必须回宿舍休息，再熬下去的话，我真的要去请凯尔希医生过来了哦。晚安，${call}。`,
        `请别再一个人硬撑了，未完成的事明天我们一起分担就好，现在就去躺下好好睡一觉吧。晚安，${call}。`,
      ];
      closing = lowClosings[variant % lowClosings.length];
    } else if (ratio < 0.55) {
      moodPart = `今晚的理智停在 ${entry.statusValue} / ${max}，消耗了不少精力呢，去喝杯温水缓一缓好吗？`;
      const midLowClosings = [
        `剩下的事务明天我们再一起处理就好，差不多到 ${targetRest} 了，先回宿舍安心睡一觉吧。晚安，${call}。`,
        `终端会替你把待办妥善收好的，${targetRest} 前请早点放下屏幕去休息，明天见。晚安，${call}。`,
      ];
      closing = midLowClosings[variant % midLowClosings.length];
    } else if (ratio < 0.85) {
      moodPart = `今晚的理智维持在 ${entry.statusValue} / ${max}，看到${call}的状态还算平稳，我也安心了不少。`;
      const normalClosings = [
        `把房间灯光调暗一点，在 ${targetRest} 前回宿舍好好睡一觉吧，明天我也会继续陪在${call}身边的。晚安，${call}。`,
        `夜已经深了，${targetRest} 前早点休息，愿你今晚有个安稳的好梦。晚安，${call}。`,
      ];
      closing = normalClosings[variant % normalClosings.length];
    } else {
      moodPart = `看到${call}今天的理智有 ${entry.statusValue} / ${max} 这么充沛，连我整理起本舰的文书都觉得轻快了许多呢。`;
      const highClosings = [
        `把这份好状态稳稳存进今晚的梦里吧，${targetRest} 前按时休息，明天一定也能顺顺利利的。晚安，${call}。`,
        `状态这么好就更不能因为熬夜浪费掉啦，${targetRest} 前早点回宿舍休息吧。晚安，${call}。`,
      ];
      closing = highClosings[variant % highClosings.length];
    }

    const sleepPart =
      sleep > 0
        ? sleep < 6.5
          ? `昨晚只睡了 ${sleep} 小时，我会有点担心的。`
          : `昨晚睡了 ${sleep} 小时，算是有好好补充精力。`
        : '';
    const stepPart = steps > 0 ? `今天一共走了 ${steps} 步，回到宿舍记得放松一下腿脚。` : '';
    const tagPart = tags.length > 0 ? `体征里记着${tags.slice(0, 2).join('和')}，别硬撑着哦。` : '';
    const diaryPart = hasContent
      ? `你写下的“${diarySnippet}${diarySnippet.length >= 28 ? '……' : ''}”，我都记在心里了。`
      : '';

    return `${opening}${eventNoteAmiya}${moodPart}${sleepPart}${stepPart}${tagPart}${usageNoteMinimal}${songNoteMinimal}${memorySentenceMinimal}${weatherSentenceMinimal}${scheduleNoteMinimal}${diaryPart}${capsuleNoteMinimal}${closing}`;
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
    const diaryPart = hasContent
      ? `你写下的“${diarySnippet}${diarySnippet.length >= 28 ? '……' : ''}”，我替你轻轻收好了。`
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
