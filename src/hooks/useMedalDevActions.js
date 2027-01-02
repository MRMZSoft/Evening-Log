import { useCallback } from 'react';
import { MEDAL_DEFINITIONS, MEDAL_MAP } from '@/data/medals';
import { createDefaultAchievements, normalizeAchievements } from '@/utils/achievementEngine';

/**
 * 隐藏开发者蚀刻章实验室的状态操作钩子。
 */
export function useMedalDevActions({ draftEntry, theme, setState, enqueueAchievementToasts }) {
  return useCallback(
    (action) => {
      if (!action?.type) return;
      const nowIso = new Date().toISOString();
      const snap = {
        at: nowIso,
        sanityValue: draftEntry?.statusValue ?? (theme === 'prts' ? 120 : 88),
        sanityMax: draftEntry?.statusMax ?? (theme === 'prts' ? 135 : 100),
      };

      if (action.type === 'test_toast') {
        const sample = MEDAL_MAP['sp-01'] || MEDAL_DEFINITIONS[0];
        enqueueAchievementToasts([{ type: 'unlock', medal: sample, bgmName: sample.unlocksBgmName }]);
        return;
      }

      setState((prev) => {
        const prevAch = normalizeAchievements(prev.achievements);
        const nextMedals = { ...prevAch.medals };

        if (action.type === 'reset_all') {
          const freshAch = { ...createDefaultAchievements(), backfilledV1: true };
          const curType = prev.ambientConfig?.type || 'rain';
          const isLockedBgm =
            curType === 'rhodes-bgm' ||
            curType === 'bgm-lone-walker' ||
            curType === 'bgm-lifeflow';
          return {
            ...prev,
            easterEggUnlocked: false,
            ambientConfig: isLockedBgm
              ? { ...prev.ambientConfig, enabled: false, type: 'rain' }
              : prev.ambientConfig,
            achievements: freshAch,
          };
        }

        if (action.type === 'unlock_all') {
          MEDAL_DEFINITIONS.forEach((m) => {
            const cur = nextMedals[m.id] || {};
            nextMedals[m.id] = {
              unlockedAt: cur.unlockedAt || nowIso,
              trimmedAt: cur.trimmedAt || (m.autoTrim ? nowIso : null),
              snapshot: cur.snapshot || snap,
            };
          });
          enqueueAchievementToasts([{ type: 'unlock', medal: MEDAL_MAP['ex-00'], bgmName: null }]);
          return {
            ...prev,
            easterEggUnlocked: true,
            achievements: {
              ...prevAch,
              backfilledV1: true,
              stats: { ...prevAch.stats, aboutEasterEgg: true },
              medals: nextMedals,
            },
          };
        }

        if (action.type === 'trim_all') {
          MEDAL_DEFINITIONS.forEach((m) => {
            const cur = nextMedals[m.id] || {};
            nextMedals[m.id] = {
              unlockedAt: cur.unlockedAt || nowIso,
              trimmedAt: cur.trimmedAt || nowIso,
              snapshot: cur.snapshot || snap,
            };
          });
          enqueueAchievementToasts([{ type: 'trim', medal: MEDAL_MAP['ex-00'] }]);
          return {
            ...prev,
            easterEggUnlocked: true,
            achievements: {
              ...prevAch,
              backfilledV1: true,
              stats: { ...prevAch.stats, aboutEasterEgg: true },
              medals: nextMedals,
            },
          };
        }

        if (action.type === 'toggle_unlock' && action.medalId) {
          const def = MEDAL_MAP[action.medalId];
          const cur = nextMedals[action.medalId];
          if (cur?.unlockedAt) {
            delete nextMedals[action.medalId];
          } else if (def) {
            nextMedals[action.medalId] = {
              unlockedAt: nowIso,
              trimmedAt: def.autoTrim ? nowIso : null,
              snapshot: snap,
            };
            enqueueAchievementToasts([
              { type: 'unlock', medal: def, bgmName: def.unlocksBgmName || null },
            ]);
          }
          return {
            ...prev,
            achievements: { ...prevAch, backfilledV1: true, medals: nextMedals },
          };
        }

        if (action.type === 'toggle_trim' && action.medalId) {
          const def = MEDAL_MAP[action.medalId];
          const cur = nextMedals[action.medalId] || {};
          if (cur.trimmedAt) {
            nextMedals[action.medalId] = { ...cur, trimmedAt: null };
          } else if (def) {
            nextMedals[action.medalId] = {
              unlockedAt: cur.unlockedAt || nowIso,
              trimmedAt: nowIso,
              snapshot: cur.snapshot || snap,
            };
            enqueueAchievementToasts([{ type: 'trim', medal: def }]);
          }
          return {
            ...prev,
            achievements: { ...prevAch, backfilledV1: true, medals: nextMedals },
          };
        }

        return prev;
      });
    },
    [draftEntry, theme, setState, enqueueAchievementToasts]
  );
}
