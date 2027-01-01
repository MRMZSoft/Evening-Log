// 零输入自动日志：把今天自动采集到的数据整理成「事实清单」，交给 DeepSeek 写成一段今日回顾

export function buildAutoDiaryFacts({
  entry,
  usageStats,
  dailySong,
  weather,
  todaySchedules = [],
  theme = 'minimal',
}) {
  const lines = [];
  const max = entry?.statusMax || (theme === 'prts' ? 135 : 100);
  const label = theme === 'prts' ? '理智值' : '状态值';

  if (entry && Number.isFinite(Number(entry.statusValue))) {
    lines.push(`- ${label}：${entry.statusValue} / ${max}`);
  }
  if (entry?.steps !== '' && entry?.steps != null) lines.push(`- 今日步数：${entry.steps} 步`);
  if (entry?.sleepHours !== '' && entry?.sleepHours != null) {
    lines.push(`- 昨晚睡眠：${entry.sleepHours} 小时`);
  }
  if (entry?.bodyTags?.length) lines.push(`- 身体状态：${entry.bodyTags.join('、')}`);

  if (Array.isArray(entry?.fragments) && entry.fragments.length > 0) {
    const frags = entry.fragments
      .filter((f) => f && f.text?.trim())
      .map((f) => `[${f.time || '--:--'}] ${f.text.trim()}`)
      .join('；');
    if (frags) lines.push(`- 今日碎片速记：${frags}`);
  }

  if (usageStats?.granted && usageStats.totalMinutes > 0) {
    const top = (usageStats.topApps || [])
      .slice(0, 3)
      .map((a) => `${a.appName}${a.minutes}分钟`)
      .join('、');
    lines.push(`- 手机屏幕使用：共 ${usageStats.totalMinutes} 分钟${top ? `，主要是 ${top}` : ''}`);
    if (usageStats.nightMinutes > 0) {
      lines.push(`- 22:00 之后又使用了 ${usageStats.nightMinutes} 分钟`);
    }
  }

  if (dailySong?.title?.trim()) {
    lines.push(
      `- 今日常听的歌：${dailySong.title.trim()}${dailySong.artist ? `（${dailySong.artist}）` : ''}${
        dailySong.count > 1 ? `，循环 ${dailySong.count} 次` : ''
      }`
    );
  }

  if (weather) {
    lines.push(
      `- 今日天气：${weather.cityName}，${weather.weatherText}，${weather.currentTemp}℃（今日 ${weather.todayMin}~${weather.todayMax}℃）`
    );
  }

  if (todaySchedules.length > 0) {
    const done = todaySchedules.filter((s) => s.completed);
    const undone = todaySchedules.filter((s) => !s.completed);
    lines.push(`- 今日日程：共 ${todaySchedules.length} 项，已完成 ${done.length} 项`);
    if (done.length) lines.push(`  · 已完成：${done.map((s) => s.title).join('、')}`);
    if (undone.length) lines.push(`  · 未完成：${undone.map((s) => s.title).join('、')}`);
  }

  return lines.join('\n');
}

export function generateLocalAutoDiary({
  entry,
  usageStats,
  dailySong,
  weather,
  todaySchedules = [],
  theme = 'minimal',
}) {
  const max = entry?.statusMax || (theme === 'prts' ? 135 : 100);
  const ratio = Math.min(1, Math.max(0, Number(entry?.statusValue || 0) / max));
  const parts = [];

  parts.push(
    ratio < 0.4
      ? '今天整体有些疲惫，状态偏低。'
      : ratio < 0.75
        ? '今天状态平稳，没有太大的波动。'
        : '今天状态不错，精力比较充沛。'
  );

  if (weather) {
    parts.push(`${weather.cityName}今天${weather.weatherText}，气温 ${weather.currentTemp}℃。`);
  }
  if (Number(entry?.steps) > 0) parts.push(`走了 ${entry.steps} 步。`);
  if (usageStats?.granted && usageStats.totalMinutes > 0) {
    parts.push(
      `手机屏幕用了大约 ${usageStats.totalMinutes} 分钟${
        usageStats.nightMinutes > 0 ? `，其中 22 点之后有 ${usageStats.nightMinutes} 分钟` : ''
      }。`
    );
  }
  if (todaySchedules.length > 0) {
    const done = todaySchedules.filter((s) => s.completed).length;
    parts.push(`今天的 ${todaySchedules.length} 项日程完成了 ${done} 项。`);
  }
  if (dailySong?.title?.trim()) {
    parts.push(`反复听的歌是《${dailySong.title.trim()}》${dailySong.artist ? `（${dailySong.artist}）` : ''}。`);
  }
  if (entry?.bodyTags?.length) parts.push(`身体上的感觉：${entry.bodyTags.join('、')}。`);

  return parts.join('');
}
