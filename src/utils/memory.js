// 轻量化跨时间记忆 (Local RAG) 工具：
// 1. 兼容正式日记 + 碎片速记的关键词与 <=20字摘要提取
// 2. 近 7 天相对时间标注（昨天 / 前天 / N天前）与连续趋势检测（连续低理智、睡眠亏空、重复标签/话题、断档回归）
// 3. 跨时间关键词关联召回（最多 2 条）

const STOPWORDS = new Set([
  '今天', '今晚', '昨天', '明天', '早上', '下午', '晚上', '觉得', '感觉', '有点', '还是',
  '因为', '所以', '但是', '不过', '如果', '虽然', '已经', '可能', '大概', '应该', '可以',
  '没有', '不是', '就是', '自己', '这个', '那个', '什么', '怎么', '为什么', '一点', '一些',
  '一下', '比较', '非常', '特别', '真的', '其实', '然后', '或者', '而且', '时候', '事情',
  '开始', '结束', '继续', '希望', '想要', '需要', '准备', '进行', '一直', '回来', '出来',
  '进去', '过去', '起来', '下去', '看到', '听到', '知道', '想到', '发现', '完成', '处理',
]);

const DOMAIN_HINTS = [
  '熬夜', '加班', '开会', '会议', '项目', '汇报', '考试', '复习', '跑步', '散步', '健身',
  '失眠', '早睡', '咖啡', '奶茶', '电影', '读书', '游戏', '方舟', '朋友', '家人', '父母',
  '下雨', '降温', '通勤', '地铁', '出差', '旅行', '感冒', '发烧', '头痛', '胃疼', '颈椎',
  '焦虑', '开心', '平静', '崩溃', '委屈', '放松', '写作', '代码', '设计', '学习', '作业',
];

function getCombinedEntryText(entry) {
  const diary = String(entry?.diary || '').trim();
  const fragText = Array.isArray(entry?.fragments)
    ? entry.fragments
        .map((f) => String(f?.text || '').trim())
        .filter(Boolean)
        .join('；')
    : '';
  return { diary, fragText, combined: [diary, fragText].filter(Boolean).join('\n') };
}

export function extractLocalKeywords(entry, limit = 3) {
  const candidates = new Map();
  const push = (word, score) => {
    const clean = String(word || '').trim();
    if (!clean || clean.length < 2 || clean.length > 6) return;
    if (STOPWORDS.has(clean)) return;
    candidates.set(clean, (candidates.get(clean) || 0) + score);
  };

  // Body tags carry strong semantic signal
  if (Array.isArray(entry?.bodyTags)) {
    entry.bodyTags.forEach((tag) => push(tag, 5));
  }

  const { combined } = getCombinedEntryText(entry);
  if (combined) {
    DOMAIN_HINTS.forEach((hint) => {
      if (combined.includes(hint)) push(hint, 6);
    });

    const segments = combined
      .split(/[\s，。！？；：、,.!?;:“”"'‘’（）()\[\]【】\n\r]+/)
      .map((s) => s.trim())
      .filter((s) => /^[\u4e00-\u9fa5]{2,}$/.test(s));

    segments.forEach((seg) => {
      if (seg.length <= 4) {
        push(seg, 2);
      } else {
        for (let i = 0; i <= seg.length - 2; i += 1) {
          const bi = seg.slice(i, i + 2);
          if (!STOPWORDS.has(bi)) {
            push(bi, 0.8);
          }
        }
      }
    });
  }

  // Add notable daily song / sleep / step hints
  const sleep = Number(entry?.sleepHours);
  if (sleep > 0 && sleep < 6) push('睡眠不足', 4);
  const steps = Number(entry?.steps);
  if (steps >= 10000) push('高步数', 3);

  return Array.from(candidates.entries())
    .sort((a, b) => b[1] - a[1])
    .map(([word]) => word)
    .slice(0, limit);
}

export function buildLocalSummary(entry) {
  const { diary, fragText } = getCombinedEntryText(entry);
  const source = diary || fragText;
  if (source) {
    const first = source
      .split(/[。！？；\n]+/)
      .map((s) => s.trim())
      .find(Boolean);
    if (first) {
      return first.length > 20 ? `${first.slice(0, 19)}…` : first;
    }
  }

  const parts = [];
  const ratio = Number(entry?.statusValue || 0) / (Number(entry?.statusMax) || 100);
  if (ratio < 0.35) parts.push('状态偏低');
  else if (ratio < 0.7) parts.push('状态平稳');
  else parts.push('状态良好');

  if (Array.isArray(entry?.bodyTags) && entry.bodyTags.length > 0) {
    parts.push(entry.bodyTags.slice(0, 2).join('、'));
  } else if (Number(entry?.sleepHours) > 0) {
    parts.push(`睡眠${entry.sleepHours}h`);
  }
  const out = parts.join('，');
  return out.length > 20 ? `${out.slice(0, 19)}…` : out;
}

export function enrichEntryMemory(entry) {
  const keywords = extractLocalKeywords(entry, 3);
  const summary = buildLocalSummary(entry);
  return {
    ...entry,
    keywords,
    summary,
  };
}

function daysBetween(dateA, dateB) {
  const [ya, ma, da] = String(dateA).split('-').map(Number);
  const [yb, mb, db] = String(dateB).split('-').map(Number);
  if ([ya, ma, da, yb, mb, db].some(Number.isNaN)) return 0;
  const a = new Date(ya, ma - 1, da).getTime();
  const b = new Date(yb, mb - 1, db).getTime();
  return Math.round((b - a) / (24 * 60 * 60 * 1000));
}

function formatRelativeDay(diffDays) {
  if (diffDays === 1) return '昨天';
  if (diffDays === 2) return '前天';
  if (diffDays > 2 && diffDays <= 14) return `${diffDays}天前`;
  return '';
}

export function buildMemoryContext(currentEntry, allEntries = {}) {
  const currentDate = currentEntry?.date;
  const currentKeywords = new Set(
    Array.isArray(currentEntry?.keywords) && currentEntry.keywords.length > 0
      ? currentEntry.keywords
      : extractLocalKeywords(currentEntry, 3)
  );
  const todayRatio =
    Number(currentEntry?.statusValue || 0) / (Number(currentEntry?.statusMax) || 100);
  const todaySleep = Number(currentEntry?.sleepHours) || 0;

  const others = Object.values(allEntries || {})
    .filter((item) => item && item.date && item.date !== currentDate)
    .sort((a, b) => String(b.date).localeCompare(String(a.date)));

  // Recent 7 days summaries (1..7 days ago) with relative day labels
  const recent7 = others
    .map((item) => ({ item, diffDays: daysBetween(item.date, currentDate) }))
    .filter(({ diffDays }) => diffDays >= 1 && diffDays <= 7)
    .sort((a, b) => b.diffDays - a.diffDays) // chronological: oldest -> yesterday
    .map(({ item, diffDays }) => {
      const summary = item.summary || buildLocalSummary(item);
      const keywords = item.keywords?.length ? item.keywords : extractLocalKeywords(item, 3);
      return {
        date: item.date,
        diffDays,
        relativeLabel: formatRelativeDay(diffDays),
        summary,
        keywords,
        bodyTags: Array.isArray(item.bodyTags) ? item.bodyTags : [],
        sleepHours: Number(item.sleepHours) || 0,
        statusRatio: Number(item.statusValue || 0) / (Number(item.statusMax) || 100),
        songTitle: item.dailySong?.title?.trim() || '',
      };
    });

  // Yesterday / most recent entry highlight for smooth night-to-night continuity
  const latestPast = others[0] || null;
  const latestPastGap = latestPast ? daysBetween(latestPast.date, currentDate) : 0;
  const yesterday = recent7.find((d) => d.diffDays === 1) || null;

  // Recall up to 2 past entries sharing keywords (prefer entries >7 days old for genuine cross-time memory)
  const related = [];
  if (currentKeywords.size > 0) {
    const scored = others
      .map((item) => {
        const kw = item.keywords?.length ? item.keywords : extractLocalKeywords(item, 3);
        const overlap = kw.filter((k) => currentKeywords.has(k));
        const ageDays = daysBetween(item.date, currentDate);
        return {
          item,
          kw,
          overlap,
          ageDays,
          score: overlap.length * 10 + (ageDays > 7 ? 3 : 0),
        };
      })
      .filter((x) => x.overlap.length > 0 && x.ageDays >= 1)
      .sort((a, b) => b.score - a.score || b.ageDays - a.ageDays);

    scored.slice(0, 2).forEach((hit) => {
      related.push({
        date: hit.item.date,
        ageDays: hit.ageDays,
        summary: hit.item.summary || buildLocalSummary(hit.item),
        matchedKeywords: hit.overlap,
      });
    });
  }

  // Richer trend detection across recent 7 days + today
  const trends = [];

  // 1. Sleep deficit & consecutive low sleep
  const recentLowSleep = recent7.filter((d) => d.sleepHours > 0 && d.sleepHours < 6.5).length;
  const todayLowSleep = todaySleep > 0 && todaySleep < 6.5;
  if (recentLowSleep + (todayLowSleep ? 1 : 0) >= 3) {
    trends.push(`近一周已有 ${recentLowSleep + (todayLowSleep ? 1 : 0)} 天睡眠不足 6.5 小时`);
  } else if (todayLowSleep && yesterday && yesterday.sleepHours > 0 && yesterday.sleepHours < 6.5) {
    trends.push(`连续两天睡眠不足 6.5 小时`);
  }

  // 2. Status delta vs 7-day average & consecutive low sanity/status
  if (recent7.length >= 2) {
    const avgRecent = recent7.reduce((s, d) => s + d.statusRatio, 0) / recent7.length;
    if (todayRatio - avgRecent <= -0.18) {
      trends.push('今晚状态明显低于近 7 天均值');
    } else if (todayRatio - avgRecent >= 0.18) {
      trends.push('今晚状态较近 7 天有明显回升');
    }
  }
  const lowPastStreak = recent7
    .slice()
    .reverse() // yesterday backwards
    .reduce((acc, d) => {
      if (acc.broken) return acc;
      if (d.statusRatio < 0.45) return { count: acc.count + 1, broken: false };
      return { count: acc.count, broken: true };
    }, { count: 0, broken: false }).count;
  if (todayRatio < 0.45 && lowPastStreak >= 2) {
    trends.push(`状态已连续 ${lowPastStreak + 1} 天处于偏低区间`);
  }

  // 3. Repeated body tags or recurring topics across recent 7 days + today
  const tagCounts = new Map();
  recent7.forEach((d) => {
    d.bodyTags.forEach((t) => {
      tagCounts.set(t, (tagCounts.get(t) || 0) + 1);
    });
  });
  (currentEntry?.bodyTags || []).forEach((t) => {
    if (tagCounts.has(t)) tagCounts.set(t, tagCounts.get(t) + 1);
  });
  const topRepeatedTag = Array.from(tagCounts.entries())
    .filter(([, count]) => count >= 2)
    .sort((a, b) => b[1] - a[1])[0];
  if (topRepeatedTag) {
    trends.push(`近一周「${topRepeatedTag[0]}」已反复出现 ${topRepeatedTag[1]} 次`);
  }

  const kwCounts = new Map();
  recent7.forEach((d) => {
    d.keywords.forEach((k) => {
      if (tagCounts.has(k)) return; // avoid duplicating repeated body tag
      kwCounts.set(k, (kwCounts.get(k) || 0) + 1);
    });
  });
  currentKeywords.forEach((k) => {
    if (!tagCounts.has(k) && kwCounts.has(k)) {
      kwCounts.set(k, kwCounts.get(k) + 1);
    }
  });
  const topRepeatedKw = Array.from(kwCounts.entries())
    .filter(([, count]) => count >= 2)
    .sort((a, b) => b[1] - a[1])[0];
  if (topRepeatedKw) {
    trends.push(`近几日多次提到「${topRepeatedKw[0]}」（${topRepeatedKw[1]} 次）`);
  }

  // 4. Gentle notice when returning after a gap >= 3 days
  if (latestPast && latestPastGap >= 3 && trends.length < 3) {
    trends.push(`距离上次记录已隔了 ${latestPastGap} 天，今晚重新回到这里记录`);
  }

  return {
    currentKeywords: Array.from(currentKeywords),
    currentSummary: currentEntry?.summary || buildLocalSummary(currentEntry),
    yesterday,
    recent7,
    related,
    trends,
  };
}

export function formatMemoryForPrompt(memory) {
  if (!memory) return '';
  const blocks = [];

  if (memory.recent7?.length > 0) {
    const lines = memory.recent7.map((d) => {
      const label = d.relativeLabel ? `${d.relativeLabel}（${d.date.slice(5)}）` : d.date.slice(5);
      const extras = [
        d.sleepHours > 0 ? `睡${d.sleepHours}h` : '',
        d.bodyTags?.length ? d.bodyTags.slice(0, 2).join('、') : '',
      ]
        .filter(Boolean)
        .join(' · ');
      return `  · ${label}：${d.summary}${extras ? `（${extras}）` : ''}`;
    });
    blocks.push(`- 近 7 天摘要（供承接昨日与近期脉络）：\n${lines.join('\n')}`);
  }

  if (memory.related?.length > 0) {
    const lines = memory.related.map((r) => {
      const when = r.ageDays > 7 ? `${r.ageDays}天前（${r.date}）` : `${r.date}`;
      return `  · ${when}（共同关键词：${r.matchedKeywords.join('、')}）：${r.summary}`;
    });
    blocks.push(`- 历史相关记忆：\n${lines.join('\n')}`);
  }

  if (memory.trends?.length > 0) {
    blocks.push(`- 近期趋势观察：${memory.trends.join('；')}`);
  }

  return blocks.join('\n');
}
