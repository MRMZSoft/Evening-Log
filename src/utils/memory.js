// 轻量化跨时间记忆 (Local RAG) 工具：关键词提取、<=20字摘要、近7天趋势与历史召回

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
  '焦虑', '开心', '平静', '崩溃', '委屈', '放松', '读书', '写作', '代码', '设计', '学习',
];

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

  const diary = String(entry?.diary || '').trim();
  if (diary) {
    // Domain hint exact match
    DOMAIN_HINTS.forEach((hint) => {
      if (diary.includes(hint)) push(hint, 6);
    });

    // Extract Chinese phrase segments and frequent 2-char bigrams
    const segments = diary
      .split(/[\s，。！？；：、,.!?;:“”"'‘’（）()\[\]【】\n\r]+/)
      .map((s) => s.trim())
      .filter((s) => /^[\u4e00-\u9fa5]{2,}$/.test(s));

    segments.forEach((seg) => {
      if (seg.length <= 4) {
        push(seg, 2);
      } else {
        // Count 2-char bigrams inside longer segments
        for (let i = 0; i <= seg.length - 2; i += 1) {
          const bi = seg.slice(i, i + 2);
          if (!STOPWORDS.has(bi)) {
            push(bi, 0.8);
          }
        }
      }
    });
  }

  // Add sleep/step trend keywords when notable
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
  const diary = String(entry?.diary || '').trim();
  if (diary) {
    const first = diary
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
  const a = new Date(ya, ma - 1, da).getTime();
  const b = new Date(yb, mb - 1, db).getTime();
  return Math.round((b - a) / (24 * 60 * 60 * 1000));
}

export function buildMemoryContext(currentEntry, allEntries = {}) {
  const currentDate = currentEntry?.date;
  const currentKeywords = new Set(
    Array.isArray(currentEntry?.keywords) && currentEntry.keywords.length > 0
      ? currentEntry.keywords
      : extractLocalKeywords(currentEntry, 3)
  );

  const others = Object.values(allEntries || {})
    .filter((item) => item && item.date && item.date !== currentDate)
    .sort((a, b) => String(b.date).localeCompare(String(a.date)));

  // Recent 7 days summaries (1..7 days ago)
  const recent7 = others
    .filter((item) => {
      const diff = daysBetween(item.date, currentDate);
      return diff >= 1 && diff <= 7;
    })
    .sort((a, b) => String(a.date).localeCompare(String(b.date)))
    .map((item) => {
      const summary = item.summary || buildLocalSummary(item);
      const keywords = item.keywords?.length ? item.keywords : extractLocalKeywords(item, 3);
      return {
        date: item.date,
        summary,
        keywords,
        sleepHours: Number(item.sleepHours) || 0,
        statusRatio: Number(item.statusValue || 0) / (Number(item.statusMax) || 100),
      };
    });

  // Recall up to 2 past entries sharing keywords (prefer older entries >7 days first for cross-time recall)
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
      .filter((x) => x.overlap.length > 0)
      .sort((a, b) => b.score - a.score || b.ageDays - a.ageDays);

    scored.slice(0, 2).forEach((hit) => {
      related.push({
        date: hit.item.date,
        summary: hit.item.summary || buildLocalSummary(hit.item),
        matchedKeywords: hit.overlap,
      });
    });
  }

  // Detect gentle trend hints
  const trends = [];
  const lowSleepDays = recent7.filter((d) => d.sleepHours > 0 && d.sleepHours < 6.5).length;
  const todayLowSleep = Number(currentEntry?.sleepHours) > 0 && Number(currentEntry?.sleepHours) < 6.5;
  if (lowSleepDays + (todayLowSleep ? 1 : 0) >= 3) {
    trends.push(`近一周已有 ${lowSleepDays + (todayLowSleep ? 1 : 0)} 天睡眠不足 6.5 小时`);
  }
  if (recent7.length >= 2) {
    const avgRecent = recent7.reduce((s, d) => s + d.statusRatio, 0) / recent7.length;
    const todayRatio = Number(currentEntry?.statusValue || 0) / (Number(currentEntry?.statusMax) || 100);
    if (todayRatio - avgRecent <= -0.18) {
      trends.push('今晚状态明显低于近 7 天均值');
    } else if (todayRatio - avgRecent >= 0.18) {
      trends.push('今晚状态较近 7 天有明显回升');
    }
  }

  return {
    currentKeywords: Array.from(currentKeywords),
    currentSummary: currentEntry?.summary || buildLocalSummary(currentEntry),
    recent7,
    related,
    trends,
  };
}

export function formatMemoryForPrompt(memory) {
  if (!memory) return '';
  const blocks = [];

  if (memory.recent7?.length > 0) {
    const lines = memory.recent7.map(
      (d) => `  · ${d.date.slice(5)}：${d.summary}${d.sleepHours > 0 ? `（睡眠${d.sleepHours}h）` : ''}`
    );
    blocks.push(`- 近 7 天摘要：\n${lines.join('\n')}`);
  }

  if (memory.related?.length > 0) {
    const lines = memory.related.map(
      (r) => `  · ${r.date}（共同关键词：${r.matchedKeywords.join('、')}）：${r.summary}`
    );
    blocks.push(`- 历史相关记忆：\n${lines.join('\n')}`);
  }

  if (memory.trends?.length > 0) {
    blocks.push(`- 近期趋势观察：${memory.trends.join('；')}`);
  }

  return blocks.join('\n');
}
