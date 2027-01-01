import { Solar } from 'lunar-javascript';

export function formatDateKeyFromDate(dt) {
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, '0');
  const d = String(dt.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function addDaysToDate(baseDate, offsetDays) {
  return new Date(
    baseDate.getFullYear(),
    baseDate.getMonth(),
    baseDate.getDate() + offsetDays
  );
}

export function diffDateKeys(fromKey, toKey) {
  const [y1, m1, d1] = String(fromKey).split('-').map(Number);
  const [y2, m2, d2] = String(toKey).split('-').map(Number);
  if ([y1, m1, d1, y2, m2, d2].some(Number.isNaN)) return 0;
  const a = new Date(y1, m1 - 1, d1).getTime();
  const b = new Date(y2, m2 - 1, d2).getTime();
  return Math.round((b - a) / (24 * 60 * 60 * 1000));
}

export function formatOffsetLabel(offsetDays, theme = 'minimal') {
  if (offsetDays === 0) return theme === 'prts' ? 'TODAY' : '今天';
  if (offsetDays === 1) return theme === 'prts' ? 'T-1D' : '明天';
  if (offsetDays === 2) return theme === 'prts' ? 'T-2D' : '后天';
  return theme === 'prts' ? `T-${offsetDays}D` : `${offsetDays}天后`;
}

export function getTodayLunarLabel(baseDate = new Date()) {
  try {
    const solar = Solar.fromYmd(
      baseDate.getFullYear(),
      baseDate.getMonth() + 1,
      baseDate.getDate()
    );
    const lunar = solar.getLunar();
    return `农历${lunar.getMonthInChinese()}月${lunar.getDayInChinese()}`;
  } catch {
    return '';
  }
}

function matchesAnniversaryOnDate(ann, dt, lunar) {
  if (!ann) return false;
  const calendarType = ann.calendarType === 'lunar' ? 'lunar' : 'solar';
  const repeat = ann.repeatYearly !== false;

  if (calendarType === 'solar') {
    const [ay, am, ad] = String(ann.date || '').split('-').map(Number);
    if (!am || !ad) return false;
    const m = dt.getMonth() + 1;
    const d = dt.getDate();
    if (repeat) return m === am && d === ad;
    return dt.getFullYear() === ay && m === am && d === ad;
  }

  // Lunar anniversary match (正月初一..腊月三十，跳过闰月重复触发)
  const lm = Number(ann.lunarMonth);
  const ld = Number(ann.lunarDay);
  if (!lm || !ld) return false;
  const rawMonth = lunar.getMonth(); // 闰月在 lunar-javascript 中为负数
  if (rawMonth < 0) return false;
  const curDay = lunar.getDay();
  if (repeat) return rawMonth === lm && curDay === ld;
  const ly = Number(ann.lunarYear);
  if (!ly) return false;
  return lunar.getYear() === ly && rawMonth === lm && curDay === ld;
}

export function getNextLunarYearForMonthDay(month, day, baseDate = new Date()) {
  try {
    const solar = Solar.fromYmd(
      baseDate.getFullYear(),
      baseDate.getMonth() + 1,
      baseDate.getDate()
    );
    const curLunar = solar.getLunar();
    const curY = curLunar.getYear();
    const curM = Math.abs(curLunar.getMonth());
    const curD = curLunar.getDay();
    if (month < curM || (month === curM && day < curD)) {
      return curY + 1;
    }
    return curY;
  } catch {
    return baseDate.getFullYear();
  }
}

// 获取当天及未来 lookaheadDays 天内的公历节日、农历节日、二十四节气及自定义纪念日
// 可单独指定 anniversaryLookaheadDays（如播报时提前 7 天感知个人纪念日）
export function getUpcomingCalendarEvents(
  baseDate = new Date(),
  anniversaries = [],
  lookaheadDays = 3,
  anniversaryLookaheadDays = lookaheadDays
) {
  const results = [];
  const seen = new Set();
  const maxOffset = Math.max(lookaheadDays, anniversaryLookaheadDays);

  for (let offset = 0; offset <= maxOffset; offset += 1) {
    const dt = addDaysToDate(baseDate, offset);
    const dateKey = formatDateKeyFromDate(dt);
    let solar;
    let lunar;
    try {
      solar = Solar.fromYmd(dt.getFullYear(), dt.getMonth() + 1, dt.getDate());
      lunar = solar.getLunar();
    } catch {
      continue;
    }

    const push = (name, kind, extra = {}) => {
      const clean = String(name || '').trim();
      if (!clean) return;
      const key = `${dateKey}_${kind === 'anniversary' ? 'ann_' : ''}${clean}`;
      if (seen.has(key)) return;
      seen.add(key);
      results.push({
        id: key,
        name: clean,
        kind, // 'anniversary' | 'solar_term' | 'lunar_festival' | 'solar_festival'
        offsetDays: offset,
        dateKey,
        ...extra,
      });
    };

    // 用户自定义纪念日优先级最高，放在当日最前，避免被同日节气/公历节日淹没
    if (offset <= anniversaryLookaheadDays) {
      (anniversaries || []).forEach((ann) => {
        if (matchesAnniversaryOnDate(ann, dt, lunar)) {
          let yearsElapsed = null;
          if (ann.calendarType !== 'lunar' && ann.repeatYearly !== false && ann.date) {
            const startYear = Number(String(ann.date).split('-')[0]);
            if (startYear > 1900 && dt.getFullYear() > startYear) {
              yearsElapsed = dt.getFullYear() - startYear;
            }
          }
          push(ann.name, 'anniversary', {
            calendarType: ann.calendarType === 'lunar' ? 'lunar' : 'solar',
            repeatYearly: ann.repeatYearly !== false,
            yearsElapsed,
          });
        }
      });
    }

    if (offset <= lookaheadDays) {
      // 二十四节气
      const jieQi = lunar.getJieQi?.();
      if (jieQi) push(jieQi, 'solar_term');

      // 农历传统节日
      const lunarFestivals = lunar.getFestivals?.() || [];
      lunarFestivals.forEach((f) => push(f, 'lunar_festival'));

      // 公历节日
      const solarFestivals = solar.getFestivals?.() || [];
      solarFestivals.forEach((f) => push(f, 'solar_festival'));
    }
  }

  return results;
}

// 查找未来 30 天内最近的一个自定义纪念日（用于首页顶部倒计时轻提示）
export function getNearestAnniversary(baseDate = new Date(), anniversaries = [], maxDays = 30) {
  if (!Array.isArray(anniversaries) || anniversaries.length === 0) return null;
  for (let offset = 0; offset <= maxDays; offset += 1) {
    const dt = addDaysToDate(baseDate, offset);
    let solar;
    let lunar;
    try {
      solar = Solar.fromYmd(dt.getFullYear(), dt.getMonth() + 1, dt.getDate());
      lunar = solar.getLunar();
    } catch {
      continue;
    }
    for (const ann of anniversaries) {
      if (matchesAnniversaryOnDate(ann, dt, lunar)) {
        return {
          ...ann,
          offsetDays: offset,
          dateKey: formatDateKeyFromDate(dt),
        };
      }
    }
  }
  return null;
}

// 汇总播报与提醒所需的日程上下文
export function buildScheduleContext(baseDate = new Date(), schedules = []) {
  const todayKey = formatDateKeyFromDate(baseDate);
  const tomorrowKey = formatDateKeyFromDate(addDaysToDate(baseDate, 1));

  const sortByTime = (a, b) => {
    const ta = a.time || '99:99';
    const tb = b.time || '99:99';
    return ta.localeCompare(tb);
  };

  const todayUncompleted = (schedules || [])
    .filter((s) => s && !s.completed && s.date === todayKey)
    .sort(sortByTime);

  const tomorrowUncompleted = (schedules || [])
    .filter((s) => s && !s.completed && s.date === tomorrowKey)
    .sort(sortByTime);

  const hasEarlyMorning = tomorrowUncompleted.some((s) => {
    if (!s.time) return false;
    const [h, m] = s.time.split(':').map(Number);
    if (Number.isNaN(h)) return false;
    return h < 9 || (h === 9 && (m || 0) <= 30);
  });

  const upcomingImportant = (schedules || [])
    .filter((s) => {
      if (!s || s.completed || !s.important) return false;
      const diff = diffDateKeys(todayKey, s.date);
      return diff >= 2 && diff <= 3;
    })
    .map((s) => ({
      ...s,
      offsetDays: diffDateKeys(todayKey, s.date),
    }))
    .sort((a, b) => a.offsetDays - b.offsetDays || sortByTime(a, b));

  return {
    todayKey,
    tomorrowKey,
    todayUncompleted,
    tomorrowUncompleted,
    hasEarlyMorning,
    upcomingImportant,
  };
}

export function formatCalendarForPrompt(events = []) {
  if (!Array.isArray(events) || events.length === 0) return '';
  const kindMap = {
    solar_term: '节气',
    lunar_festival: '传统节日',
    solar_festival: '节日',
    anniversary: '用户自定义纪念日',
  };
  return events
    .map((e) => {
      const when =
        e.offsetDays === 0
          ? '今天'
          : e.offsetDays === 1
            ? '明天'
            : e.offsetDays === 2
              ? '后天'
              : `${e.offsetDays}天后`;
      const yearsPart = e.yearsElapsed > 0 ? `（第 ${e.yearsElapsed} 周年）` : '';
      return `- ${when}（${e.dateKey}）：${e.name}${yearsPart} [${kindMap[e.kind] || '节点'}]`;
    })
    .join('\n');
}

export function formatScheduleForPrompt(scheduleCtx) {
  if (!scheduleCtx) return '';
  const parts = [];

  if (scheduleCtx.tomorrowUncompleted?.length > 0) {
    const lines = scheduleCtx.tomorrowUncompleted.map(
      (s) =>
        `  · ${s.time ? `${s.time} ` : ''}${s.title}${s.important ? '（重要）' : ''}`
    );
    parts.push(`- 明日未完成日程：\n${lines.join('\n')}`);
    if (scheduleCtx.hasEarlyMorning) {
      parts.push('- 早间提醒信号：明早有 09:30 前的早间安排，请在结尾自然提醒早点休息。');
    }
  }

  if (scheduleCtx.upcomingImportant?.length > 0) {
    const lines = scheduleCtx.upcomingImportant.map(
      (s) =>
        `  · ${s.offsetDays === 2 ? '后天' : `${s.offsetDays}天后`}（${s.date}${s.time ? ` ${s.time}` : ''}）：${s.title} [重要]`
    );
    parts.push(`- 未来 2-3 天重要事项提前预告：\n${lines.join('\n')}`);
  }

  return parts.join('\n');
}
