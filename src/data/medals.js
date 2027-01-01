// 12 枚全六边形蚀刻章体系（对齐「光荣之路」三阶权重规范）+ 解锁声景配置

export const MEDAL_TIERS = {
  T3: { id: 'T3', label: 'T3 · 核心蚀刻章', shortLabel: 'T3', size: 104, pips: 3 },
  T2: { id: 'T2', label: 'T2 · 进阶蚀刻章', shortLabel: 'T2', size: 86, pips: 2 },
  T1: { id: 'T1', label: 'T1 · 基础蚀刻章', shortLabel: 'T1', size: 68, pips: 1 },
};

export const UNLOCKABLE_BGMS = [
  {
    id: 'bgm-lone-walker',
    title: '走过漫漫时空',
    minimalTitle: '漫漫时空',
    medalId: 'sp-01',
    audioPaths: ['./audio/bgm_lone_walker.mp3', './audio/bgm_lone_walker.ogg'],
    unlockHint: '使用「凯尔希」完成晚间播报累计 10 天解锁',
    progressText: (stats) => `${stats.kaltsitDays?.length || 0}/10 天`,
    accent: '#10B981',
  },
  {
    id: 'bgm-lifeflow',
    title: '生命流',
    minimalTitle: '生命流',
    medalId: 'sp-02',
    audioPaths: ['./audio/bgm_lifeflow.mp3', './audio/bgm_lifeflow.ogg'],
    unlockHint: '使用「阿米娅」完成晚间播报累计 10 天解锁',
    progressText: (stats) => `${stats.amiyaDays?.length || 0}/10 天`,
    accent: '#38BDF8',
  },
];

// 严格按权重降序排列：T3 (4) -> T2 (4) -> T1 (4)
export const MEDAL_DEFINITIONS = [
  // ===== 第一梯队：T3 大型章（4 枚） =====
  {
    id: 'ex-00',
    code: 'EX.00',
    tier: 'T3',
    name: '永不消逝的电波',
    minimalName: '长夜回声',
    enName: 'ETERNAL_SIGNAL',
    hidden: false,
    autoTrim: true,
    accent: '#38BDF8',
    trimAccent: '#F59E0B',
    unlockCondition: '解锁其余全部 11 枚蚀刻章',
    trimCondition: '授予即自带终极全息镀层',
    quote: '你找到了自我。只要终端仍亮着微光，属于你的电波就会穿过漫长黑夜，永不消逝',
    getProgress: (stats, medals) => {
      const others = MEDAL_DEFINITIONS.filter((m) => m.id !== 'ex-00');
      const count = others.filter((m) => Boolean(medals?.[m.id]?.unlockedAt)).length;
      return { current: count, target: 11, text: `${count}/11 枚` };
    },
  },
  {
    id: 'sp-01',
    code: 'SP.01',
    tier: 'T3',
    name: '独行之人',
    minimalName: '理性同行',
    enName: 'THE_LONE_WALKER',
    hidden: false,
    accent: '#C4D95B',
    trimAccent: '#F59E0B',
    unlocksBgm: 'bgm-lone-walker',
    unlocksBgmName: '走过漫漫时空',
    unlockCondition: '使用凯尔希完成晚间播报累计 10 天（同步解锁 BGM《走过漫漫时空》）',
    trimCondition: '使用凯尔希完成晚间播报累计 30 天',
    quote: '漫长旅途中，能与绝对的理性同行，本身就是一种稀缺的幸运',
    getProgress: (stats, medals) => {
      const n = stats.kaltsitDays?.length || 0;
      const unlocked = Boolean(medals?.['sp-01']?.unlockedAt);
      return unlocked
        ? { current: Math.min(30, n), target: 30, text: `镀层 ${n}/30 天` }
        : { current: Math.min(10, n), target: 10, text: `${n}/10 天` };
    },
  },
  {
    id: 'sp-02',
    code: 'SP.02',
    tier: 'T3',
    name: '不离不弃',
    minimalName: '长夜守望',
    enName: 'NEVER_FORSAKE',
    hidden: false,
    accent: '#38BDF8',
    trimAccent: '#F59E0B',
    unlocksBgm: 'bgm-lifeflow',
    unlocksBgmName: '生命流',
    unlockCondition: '使用阿米娅完成晚间播报累计 10 天（同步解锁 BGM《生命流》）',
    trimCondition: '使用阿米娅完成晚间播报累计 30 天',
    quote: '她等待着你,你守望着她',
    getProgress: (stats, medals) => {
      const n = stats.amiyaDays?.length || 0;
      const unlocked = Boolean(medals?.['sp-02']?.unlockedAt);
      return unlocked
        ? { current: Math.min(30, n), target: 30, text: `镀层 ${n}/30 天` }
        : { current: Math.min(10, n), target: 10, text: `${n}/10 天` };
    },
  },
  {
    id: 'h-01',
    code: 'H.01',
    tier: 'T3',
    name: '你的后盾',
    minimalName: '幕后微光',
    enName: 'YOUR_BACKING',
    hidden: true,
    autoTrim: true,
    accent: '#F59E0B',
    trimAccent: '#F59E0B',
    unlockCondition: '触发「关于」页面隐藏彩蛋（发现即自带暗金镀层）',
    trimCondition: '发现即自带暗金镀层',
    quote:
      '你掀开了终端最底层的外壳，看见的并非冰冷的指令与代码，而是始终站在身后的那道剪影。无论明日风浪几何，你都不是独自面对',
    getProgress: (stats) => ({
      current: stats.aboutEasterEgg ? 1 : 0,
      target: 1,
      text: stats.aboutEasterEgg ? '已发现' : 'ENCRYPTED',
    }),
  },

  // ===== 第二梯队：T2 中型章（4 枚） =====
  {
    id: 'no-04',
    code: 'NO.04',
    tier: 'T2',
    name: '理智平稳',
    minimalName: '平稳航道',
    enName: 'STABLE_STATE',
    hidden: false,
    accent: '#2DD4BF',
    trimAccent: '#F59E0B',
    unlockCondition: '连续 5 天记录理智值 ≥ 80',
    trimCondition: '连续 14 天记录理智值 ≥ 80',
    quote: '你的生活正沿着稳健的轨道匀速航行。保持这份克制而从容的节奏',
    getProgress: (stats, medals) => {
      const n = stats.maxHighSanityStreak || 0;
      const unlocked = Boolean(medals?.['no-04']?.unlockedAt);
      return unlocked
        ? { current: Math.min(14, n), target: 14, text: `镀层 ${n}/14 天` }
        : { current: Math.min(5, n), target: 5, text: `${n}/5 天` };
    },
  },
  {
    id: 'no-05',
    code: 'NO.05',
    tier: 'T2',
    name: '时空封存',
    minimalName: '时间琥珀',
    enName: 'TIME_CAPSULE',
    hidden: false,
    accent: '#FBBF24',
    trimAccent: '#F59E0B',
    unlockCondition: '封存第 1 枚语音时光胶囊',
    trimCondition: '到期并亲手拆封 1 枚语音时光胶囊',
    quote: '把此刻的声音锁进离线的时间琥珀里，寄给未来那个已经跨过眼前山丘的自己',
    getProgress: (stats, medals) => {
      const unlocked = Boolean(medals?.['no-05']?.unlockedAt);
      if (unlocked) {
        const opened = stats.capsulesOpened || 0;
        return { current: Math.min(1, opened), target: 1, text: `拆封 ${opened}/1 枚` };
      }
      const sealed = stats.capsulesSealed || 0;
      return { current: Math.min(1, sealed), target: 1, text: `封存 ${sealed}/1 枚` };
    },
  },
  {
    id: 'h-02',
    code: 'H.02',
    tier: 'T2',
    name: '守夜人',
    minimalName: '深夜微光',
    enName: 'NIGHT_WATCH',
    hidden: true,
    accent: '#60A5FA',
    trimAccent: '#F59E0B',
    unlockCondition: '凌晨 02:00–04:30 保存记录或收听播报',
    trimCondition: '凌晨 02:00–04:30 记录或收听累计 5 次',
    quote:
      '城市已经沉入最深的静默，只有屏幕的微光还映着你的思绪。这一刻的清醒值得被记录，但也请早些把明天交给睡眠',
    getProgress: (stats, medals) => {
      const n = stats.lateNightCount || 0;
      const unlocked = Boolean(medals?.['h-02']?.unlockedAt);
      return unlocked
        ? { current: Math.min(5, n), target: 5, text: `镀层 ${n}/5 次` }
        : { current: Math.min(1, n), target: 1, text: `${n}/1 次` };
    },
  },
  {
    id: 'h-03',
    code: 'H.03',
    tier: 'T2',
    name: '理智告急',
    minimalName: '低谷警报',
    enName: 'ZERO_SANITY',
    hidden: true,
    accent: '#F97316',
    trimAccent: '#38BDF8',
    unlockCondition: '理智值设为 0 并保存一次',
    trimCondition: '次日理智恢复至 ≥ 80 自动镀层',
    quote: '理智清空并非失控的证明，只是身体与情绪发出的诚实警报。继续前进！',
    getProgress: (stats, medals) => {
      const unlocked = Boolean(medals?.['h-03']?.unlockedAt);
      if (unlocked) {
        return {
          current: stats.zeroSanityRecovered ? 1 : 0,
          target: 1,
          text: stats.zeroSanityRecovered ? '次日已恢复' : '待次日恢复至 ≥80',
        };
      }
      return {
        current: stats.zeroSanityDates?.length ? 1 : 0,
        target: 1,
        text: 'ENCRYPTED',
      };
    },
  },

  // ===== 第三梯队：T1 小型章（4 枚） =====
  {
    id: 'no-01',
    code: 'NO.01',
    tier: 'T1',
    name: '终端握手',
    minimalName: '初次记录',
    enName: 'FIRST_HANDSHAKE',
    hidden: false,
    accent: '#94A3B8',
    trimAccent: '#F59E0B',
    unlockCondition: '保存第 1 篇日记',
    trimCondition: '累计记录满 30 天',
    quote: '首次连接已建立。从今天起，所有无处安放的思绪都有了只属于你自己的档案库',
    getProgress: (stats, medals) => {
      const n = stats.totalDiaryDays || 0;
      const unlocked = Boolean(medals?.['no-01']?.unlockedAt);
      return unlocked
        ? { current: Math.min(30, n), target: 30, text: `镀层 ${n}/30 天` }
        : { current: Math.min(1, n), target: 1, text: `${n}/1 篇` };
    },
  },
  {
    id: 'no-02',
    code: 'NO.02',
    tier: 'T1',
    name: '碎片捕手',
    minimalName: '闪念捕手',
    enName: 'SIGNAL_CATCHER',
    hidden: false,
    accent: '#A78BFA',
    trimAccent: '#F59E0B',
    unlockCondition: '单日记录满 3 条碎片速记',
    trimCondition: '累计记录满 50 条碎片速记',
    quote: '宏大的记忆往往由不起眼的瞬间拼成。你赶在它们消散前，截获了白昼里最真实的电报',
    getProgress: (stats, medals) => {
      const unlocked = Boolean(medals?.['no-02']?.unlockedAt);
      if (unlocked) {
        const total = stats.totalFragments || 0;
        return { current: Math.min(50, total), target: 50, text: `镀层 ${total}/50 条` };
      }
      const maxDay = stats.maxDailyFragments || 0;
      return { current: Math.min(3, maxDay), target: 3, text: `单日 ${maxDay}/3 条` };
    },
  },
  {
    id: 'no-03',
    code: 'NO.03',
    tier: 'T1',
    name: '高频共振',
    minimalName: '夜半调频',
    enName: 'MIDNIGHT_TUNER',
    hidden: false,
    accent: '#FB7185',
    trimAccent: '#F59E0B',
    unlockCondition: '收听完第 1 次晚间 AI 简报',
    trimCondition: '累计收听满 20 次晚间简报',
    quote: '在闭上眼睛前的几分钟里，把一整天的纷杂交给温和的声音去梳理，这是属于夜晚的专属频段',
    getProgress: (stats, medals) => {
      const n = stats.broadcastListenCount || 0;
      const unlocked = Boolean(medals?.['no-03']?.unlockedAt);
      return unlocked
        ? { current: Math.min(20, n), target: 20, text: `镀层 ${n}/20 次` }
        : { current: Math.min(1, n), target: 1, text: `${n}/1 次` };
    },
  },
  {
    id: 'no-06',
    code: 'NO.06',
    tier: 'T1',
    name: '早安,晚安',
    minimalName: '朝暮同行',
    enName: 'NIGHT_DOCKING',
    hidden: false,
    accent: '#FBBF24',
    trimAccent: '#F59E0B',
    unlockCondition: '首次触发早安播报以及首次通过晚间充电触发进入播报',
    trimCondition: '早安触发与充电触发各累计满 10 次',
    quote: '祝你早安,午安,晚安',
    getProgress: (stats, medals) => {
      const m = stats.morningTriggerCount || 0;
      const c = stats.chargeTriggerCount || 0;
      const unlocked = Boolean(medals?.['no-06']?.unlockedAt);
      return unlocked
        ? {
            current: Math.min(20, Math.min(10, m) + Math.min(10, c)),
            target: 20,
            text: `早${m}/10 · 充${c}/10`,
          }
        : {
            current: (m >= 1 ? 1 : 0) + (c >= 1 ? 1 : 0),
            target: 2,
            text: `早${Math.min(1, m)}/1 · 充${Math.min(1, c)}/1`,
          };
    },
  },
];

export const MEDAL_MAP = Object.fromEntries(MEDAL_DEFINITIONS.map((m) => [m.id, m]));
