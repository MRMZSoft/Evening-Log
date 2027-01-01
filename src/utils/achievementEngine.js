import { MEDAL_DEFINITIONS, MEDAL_MAP } from '@/data/medals';
import { diffDateKeys } from './calendarEvents';
import { getTodayKey } from './date';

// 签到激励 + 行为统计 + 12 枚蚀刻章解锁/镀层引擎
// 纯函数设计，无副作用，确保旧版本地数据与 JSON 备份恢复时平滑兼容并静默补发。

export function createDefaultAchievements() {
  return {
    backfilledV1: false,
    checkIns: {
      dates: [], // 去重 YYYY-MM-DD 升序列表
      totalDays: 0,
      currentStreak: 0,
      bestStreak: 0,
    },
    stats: {
      kaltsitDays: [], // 使用凯尔希完成晚间播报的自然日列表
      amiyaDays: [], // 使用阿米娅完成晚间播报的自然日列表
      totalDiaryDays: 0,
      totalFragments: 0,
      maxDailyFragments: 0,
      broadcastListenCount: 0,
      chargeTriggerCount: 0,
      morningTriggerCount: 0,
      lateNightCount: 0,
      highSanityStreak: 0,
      maxHighSanityStreak: 0,
      zeroSanityDates: [], // 曾将理智设为 0 保存的日期列表
      zeroSanityRecovered: false, // 是否存在某次理智归零后次日恢复 >=80
      capsulesSealed: 0,
      capsulesOpened: 0,
      aboutEasterEgg: false,
    },
    medals: {
      // [medalId]: { unlockedAt, trimmedAt, snapshot: { at, sanityValue, sanityMax } }
    },
  };
}

export function normalizeAchievements(raw) {
  const def = createDefaultAchievements();
  if (!raw || typeof raw !== 'object') return def;

  const uniqueSortedDates = (arr) =>
    Array.from(new Set((Array.isArray(arr) ? arr : []).filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(String(d))))).sort();

  const dates = uniqueSortedDates(raw.checkIns?.dates);
  const streaks = computeDateStreaks(dates, getTodayKey());

  return {
    backfilledV1: Boolean(raw.backfilledV1),
    checkIns: {
      dates,
      totalDays: dates.length,
      currentStreak: streaks.current,
      bestStreak: Math.max(Number(raw.checkIns?.bestStreak) || 0, streaks.best),
    },
    stats: {
      kaltsitDays: uniqueSortedDates(raw.stats?.kaltsitDays),
      amiyaDays: uniqueSortedDates(raw.stats?.amiyaDays),
      totalDiaryDays: Number(raw.stats?.totalDiaryDays) || 0,
      totalFragments: Number(raw.stats?.totalFragments) || 0,
      maxDailyFragments: Number(raw.stats?.maxDailyFragments) || 0,
      broadcastListenCount: Number(raw.stats?.broadcastListenCount) || 0,
      chargeTriggerCount: Number(raw.stats?.chargeTriggerCount) || 0,
      morningTriggerCount: Number(raw.stats?.morningTriggerCount) || 0,
      lateNightCount: Number(raw.stats?.lateNightCount) || 0,
      highSanityStreak: Number(raw.stats?.highSanityStreak) || 0,
      maxHighSanityStreak: Number(raw.stats?.maxHighSanityStreak) || 0,
      zeroSanityDates: uniqueSortedDates(raw.stats?.zeroSanityDates),
      zeroSanityRecovered: Boolean(raw.stats?.zeroSanityRecovered),
      capsulesSealed: Number(raw.stats?.capsulesSealed) || 0,
      capsulesOpened: Number(raw.stats?.capsulesOpened) || 0,
      aboutEasterEgg: Boolean(raw.stats?.aboutEasterEgg),
    },
    medals: raw.medals && typeof raw.medals === 'object' ? { ...raw.medals } : {},
  };
}

export function isLateNightNow(date = new Date()) {
  const mins = date.getHours() * 60 + date.getMinutes();
  return mins >= 120 && mins <= 270; // 02:00 ~ 04:30
}

export function getEquivSanity(entry) {
  if (!entry) return 0;
  const max = Number(entry.statusMax) || 100;
  const val = Math.max(0, Number(entry.statusValue) || 0);
  if (max === 135) return Math.round(val);
  // 极简模式 0-100 等比折算至 0-135 基准，保证两套主题下「理智 >= 80」标准一致且公平
  return Math.round((val / max) * 135);
}

export function computeDateStreaks(sortedDates = [], todayKey = getTodayKey()) {
  if (!sortedDates.length) return { current: 0, best: 0 };
  let best = 1;
  let run = 1;
  for (let i = 1; i < sortedDates.length; i += 1) {
    const diff = diffDateKeys(sortedDates[i - 1], sortedDates[i]);
    if (diff === 1) {
      run += 1;
      if (run > best) best = run;
    } else if (diff > 1) {
      run = 1;
    }
  }
  const last = sortedDates[sortedDates.length - 1];
  const gapFromToday = diffDateKeys(last, todayKey);
  const current = gapFromToday >= 0 && gapFromToday <= 1 ? run : 0;
  return { current, best };
}

export function addCheckInDate(achievements, dateKey = getTodayKey()) {
  const norm = normalizeAchievements(achievements);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(dateKey))) return norm;
  if (norm.checkIns.dates.includes(dateKey)) return norm;

  const dates = [...norm.checkIns.dates, dateKey].sort();
  const streaks = computeDateStreaks(dates, getTodayKey());
  return {
    ...norm,
    checkIns: {
      dates,
      totalDays: dates.length,
      currentStreak: streaks.current,
      bestStreak: Math.max(norm.checkIns.bestStreak, streaks.best),
    },
  };
}

export function deriveStatsFromState(state, baseStats = {}) {
  const entries = Object.values(state?.entries || {}).filter((e) => e && /^\d{4}-\d{2}-\d{2}$/.test(String(e.date)));
  const broadcasts = Array.isArray(state?.broadcasts) ? state.broadcasts : [];
  const capsules = Array.isArray(state?.capsules) ? state.capsules : [];

  // 1. Diary days & fragments & sanity streaks & zero-sanity recovery
  const entryDates = entries.map((e) => e.date).sort();
  let totalFragments = 0;
  let maxDailyFragments = 0;
  const highSanityDates = [];
  const zeroSanitySet = new Set(baseStats.zeroSanityDates || []);
  const entryMap = new Map();

  entries.forEach((e) => {
    entryMap.set(e.date, e);
    const fragCount = Array.isArray(e.fragments)
      ? e.fragments.filter((f) => f && f.text?.trim()).length
      : 0;
    totalFragments += fragCount;
    if (fragCount > maxDailyFragments) maxDailyFragments = fragCount;

    const eq = getEquivSanity(e);
    if (eq >= 80) highSanityDates.push(e.date);
    if (Number(e.statusValue) === 0) zeroSanitySet.add(e.date);
  });

  highSanityDates.sort();
  const sanityStreaks = computeDateStreaks(highSanityDates, getTodayKey());

  // Check if any zero-sanity date had next-day recovery >= 80
  let zeroSanityRecovered = Boolean(baseStats.zeroSanityRecovered);
  if (!zeroSanityRecovered && zeroSanitySet.size > 0) {
    for (const zDate of zeroSanitySet) {
      for (const e of entries) {
        if (diffDateKeys(zDate, e.date) === 1 && getEquivSanity(e) >= 80) {
          zeroSanityRecovered = true;
          break;
        }
      }
      if (zeroSanityRecovered) break;
    }
  }

  // 2. Kal'tsit / Amiya natural broadcast days (merge broadcasts + entry.savedBroadcast + existing stats)
  const kaltsitSet = new Set(baseStats.kaltsitDays || []);
  const amiyaSet = new Set(baseStats.amiyaDays || []);
  const inspectBc = (bc, fallbackDate) => {
    if (!bc) return;
    const d = bc.date || fallbackDate;
    if (!d || !/^\d{4}-\d{2}-\d{2}$/.test(String(d))) return;
    if (bc.personaId === 'kaltsit-prts' || /凯尔希/.test(String(bc.personaName || ''))) {
      kaltsitSet.add(d);
    } else if (bc.personaId === 'amiya-prts' || /阿米娅/.test(String(bc.personaName || ''))) {
      amiyaSet.add(d);
    }
  };
  broadcasts.forEach((b) => inspectBc(b, b?.date));
  entries.forEach((e) => inspectBc(e.savedBroadcast, e.date));

  // 3. Capsules
  const sealedCount = Math.max(Number(baseStats.capsulesSealed) || 0, capsules.length);
  const openedCount = Math.max(
    Number(baseStats.capsulesOpened) || 0,
    capsules.filter((c) => Boolean(c?.openedAt)).length
  );

  // 4. Late night records from existing entry updatedAt timestamps (only raises floor)
  let lateNightFromEntries = 0;
  entries.forEach((e) => {
    if (e.updatedAt) {
      const dt = new Date(e.updatedAt);
      if (!Number.isNaN(dt.getTime()) && isLateNightNow(dt)) {
        lateNightFromEntries += 1;
      }
    }
  });

  return {
    ...baseStats,
    kaltsitDays: Array.from(kaltsitSet).sort(),
    amiyaDays: Array.from(amiyaSet).sort(),
    totalDiaryDays: Math.max(Number(baseStats.totalDiaryDays) || 0, entryDates.length),
    totalFragments: Math.max(Number(baseStats.totalFragments) || 0, totalFragments),
    maxDailyFragments: Math.max(Number(baseStats.maxDailyFragments) || 0, maxDailyFragments),
    highSanityStreak: sanityStreaks.current,
    maxHighSanityStreak: Math.max(Number(baseStats.maxHighSanityStreak) || 0, sanityStreaks.best),
    zeroSanityDates: Array.from(zeroSanitySet).sort(),
    zeroSanityRecovered,
    capsulesSealed: sealedCount,
    capsulesOpened: openedCount,
    lateNightCount: Math.max(Number(baseStats.lateNightCount) || 0, lateNightFromEntries),
    aboutEasterEgg: Boolean(baseStats.aboutEasterEgg || state?.easterEggUnlocked),
  };
}

function makeSnapshot(entry, theme) {
  const max = Number(entry?.statusMax) || (theme === 'prts' ? 135 : 100);
  const val = Math.min(max, Math.max(0, Number(entry?.statusValue ?? (theme === 'prts' ? 96 : 70))));
  return {
    at: new Date().toISOString(),
    sanityValue: val,
    sanityMax: max,
  };
}

export function evaluateAchievements(state, { currentEntry = null, silent = false } = {}) {
  const prevAch = normalizeAchievements(state?.achievements);
  const nextStats = deriveStatsFromState(state, prevAch.stats);

  // Merge check-in dates from all historical entries & broadcasts during backfill / sync
  const checkInSet = new Set(prevAch.checkIns.dates);
  Object.keys(state?.entries || {}).forEach((d) => {
    if (/^\d{4}-\d{2}-\d{2}$/.test(d)) checkInSet.add(d);
  });
  const mergedDates = Array.from(checkInSet).sort();
  const streaks = computeDateStreaks(mergedDates, getTodayKey());

  const nextMedals = { ...prevAch.medals };
  const events = []; // { type: 'unlock' | 'trim', medal, bgmName? }
  const snap = makeSnapshot(currentEntry || state?.entries?.[getTodayKey()], state?.theme);
  const nowIso = snap.at;

  const checkCondition = (medalId) => {
    const s = nextStats;
    switch (medalId) {
      case 'sp-01':
        return { unlock: s.kaltsitDays.length >= 10, trim: s.kaltsitDays.length >= 30 };
      case 'sp-02':
        return { unlock: s.amiyaDays.length >= 10, trim: s.amiyaDays.length >= 30 };
      case 'h-01':
        return { unlock: Boolean(s.aboutEasterEgg), trim: Boolean(s.aboutEasterEgg) };
      case 'no-04':
        return { unlock: s.maxHighSanityStreak >= 5, trim: s.maxHighSanityStreak >= 14 };
      case 'no-05':
        return { unlock: s.capsulesSealed >= 1, trim: s.capsulesOpened >= 1 };
      case 'h-02':
        return { unlock: s.lateNightCount >= 1, trim: s.lateNightCount >= 5 };
      case 'h-03':
        return { unlock: s.zeroSanityDates.length >= 1, trim: Boolean(s.zeroSanityRecovered) };
      case 'no-01':
        return { unlock: s.totalDiaryDays >= 1, trim: s.totalDiaryDays >= 30 };
      case 'no-02':
        return { unlock: s.maxDailyFragments >= 3, trim: s.totalFragments >= 50 };
      case 'no-03':
        return { unlock: s.broadcastListenCount >= 1, trim: s.broadcastListenCount >= 20 };
      case 'no-06':
        return {
          unlock: s.morningTriggerCount >= 1 && s.chargeTriggerCount >= 1,
          trim: s.morningTriggerCount >= 10 && s.chargeTriggerCount >= 10,
        };
      default:
        return { unlock: false, trim: false };
    }
  };

  // Evaluate 11 base medals first
  MEDAL_DEFINITIONS.filter((m) => m.id !== 'ex-00').forEach((def) => {
    const existing = nextMedals[def.id] || {};
    const { unlock, trim } = checkCondition(def.id);
    let updated = { ...existing };
    let newlyUnlocked = false;
    let newlyTrimmed = false;

    if (unlock && !updated.unlockedAt) {
      updated.unlockedAt = nowIso;
      updated.snapshot = snap;
      newlyUnlocked = true;
    }
    if ((trim || (def.autoTrim && updated.unlockedAt)) && updated.unlockedAt && !updated.trimmedAt) {
      updated.trimmedAt = nowIso;
      newlyTrimmed = true;
    }

    if (newlyUnlocked || newlyTrimmed) {
      nextMedals[def.id] = updated;
      if (!silent) {
        if (newlyUnlocked) {
          events.push({
            type: 'unlock',
            medal: def,
            bgmName: def.unlocksBgmName || null,
          });
        } else if (newlyTrimmed) {
          events.push({
            type: 'trim',
            medal: def,
          });
        }
      }
    }
  });

  // Evaluate EX.00 (unlocks automatically once all other 11 medals are unlocked, auto-trimmed)
  const exDef = MEDAL_MAP['ex-00'];
  const all11Unlocked = MEDAL_DEFINITIONS.filter((m) => m.id !== 'ex-00').every((m) =>
    Boolean(nextMedals[m.id]?.unlockedAt)
  );
  if (all11Unlocked && !nextMedals['ex-00']?.unlockedAt) {
    nextMedals['ex-00'] = {
      unlockedAt: nowIso,
      trimmedAt: nowIso,
      snapshot: snap,
    };
    if (!silent) {
      events.push({ type: 'unlock', medal: exDef, bgmName: null });
    }
  }

  return {
    achievements: {
      backfilledV1: true,
      checkIns: {
        dates: mergedDates,
        totalDays: mergedDates.length,
        currentStreak: streaks.current,
        bestStreak: Math.max(prevAch.checkIns.bestStreak, streaks.best),
      },
      stats: nextStats,
      medals: nextMedals,
    },
    events,
  };
}

export function isBgmUnlocked(bgmId, achievements, easterEggUnlocked = false) {
  if (bgmId === 'rain' || bgmId === 'bridge' || bgmId === 'radio') return true;
  if (bgmId === 'rhodes-bgm') return Boolean(easterEggUnlocked);
  if (bgmId === 'bgm-lone-walker') return Boolean(achievements?.medals?.['sp-01']?.unlockedAt);
  if (bgmId === 'bgm-lifeflow') return Boolean(achievements?.medals?.['sp-02']?.unlockedAt);
  return false;
}

export function formatSnapshotTimestamp(iso) {
  if (!iso) return '--';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(iso).slice(0, 16);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${y}.${m}.${day} ${hh}:${mm}`;
}
