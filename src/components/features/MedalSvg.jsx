import React, { useId } from 'react';
import { MEDAL_TIERS } from '@/data/medals';
import rhodesLogoUrl from '@/assets/faction/rhodes.png';

// 精密机加工尖顶正六边形（上下尖角、左右竖直边，极微倒角呈现明日方舟「光荣之路」金属冲压质感）
const HEX_OUTER_PATH =
  'M 48.6,3.8 Q 50,3 51.4,3.8 L 89.3,25.7 Q 90.7,26.5 90.7,28.1 L 90.7,71.9 Q 90.7,73.5 89.3,74.3 L 51.4,96.2 Q 50,97 48.6,96.2 L 10.7,74.3 Q 9.3,73.5 9.3,71.9 L 9.3,28.1 Q 9.3,26.5 10.7,25.7 Z';

// 内层金属斜面边框 (R ≈ 42)
const HEX_BEVEL_PATH =
  'M 50,8 L 86.4,29 L 86.4,71 L 50,92 L 13.6,71 L 13.6,29 Z';

// 核心珐琅底板区域 (R ≈ 39.5)
const HEX_ENAMEL_PATH =
  'M 50,10.5 L 84.2,30.25 L 84.2,69.75 L 50,89.5 L 15.8,69.75 L 15.8,30.25 Z';

// 内嵌战术线框 (R ≈ 35.5)
const HEX_INNER_LINE =
  'M 50,14.5 L 80.7,32.25 L 80.7,67.75 L 50,85.5 L 19.3,67.75 L 19.3,32.25 Z';

// 12 枚蚀刻章独立工业珐琅与阳极氧化金属配色（拒绝千篇一律，每枚拥有独立色块构成）
const MEDAL_PALETTES = {
  // EX.00 永不消逝的电波：全息深普鲁士蓝 + 虹彩青金
  'ex-00': {
    baseA: '#0A1526',
    baseB: '#132B4C',
    band: '#0E7490',
    rim: '#7DD3FC',
    bevelLight: '#E0F2FE',
    bevelDark: '#0C4A6E',
    pip: '#FDE68A',
    glow: '#38BDF8',
  },
  // SP.01 独行之人（凯尔希）：白大褂冷米白 + 立绘橄榄青绿 + 医疗部黑曜肩章 + Mon3tr 翡翠晶绿
  'sp-01': {
    baseA: '#131D1A',
    baseB: '#1E3129',
    band: '#A3BE3C',
    rim: '#C4D95B',
    bevelLight: '#EFECE0',
    bevelDark: '#1A2E25',
    pip: '#D9EB78',
    glow: '#10B981',
  },
  // SP.02 不离不弃（阿米娅）：战术黑曜外套 + 皇家宝蓝内衬 + 碧青翻领 + 琥珀橙织带 + 暖栗棕
  'sp-02': {
    baseA: '#111624',
    baseB: '#1B3878',
    band: '#1D4ED8',
    rim: '#38BDF8',
    bevelLight: '#BAE6FD',
    bevelDark: '#172554',
    pip: '#7DD3FC',
    glow: '#38BDF8',
  },
  // H.01 你的后盾（罗德岛）：黑曜钛金 + 琥珀暗金斜切 + 官方白色棋塔徽记
  'h-01': {
    baseA: '#10131A',
    baseB: '#1B202C',
    band: '#78350F',
    rim: '#F59E0B',
    bevelLight: '#FDE68A',
    bevelDark: '#451A03',
    pip: '#FDE68A',
    glow: '#F59E0B',
  },
  // NO.04 理智平稳：深矿石青 + 鼠尾草碧青斜切
  'no-04': {
    baseA: '#0D2224',
    baseB: '#173C3E',
    band: '#0F766E',
    rim: '#5EEAD4',
    bevelLight: '#CCFBF1',
    bevelDark: '#134E4A',
    pip: '#99F6E4',
    glow: '#2DD4BF',
  },
  // NO.05 时空封存：黑曜古铜 + 琥珀黄铜斜切
  'no-05': {
    baseA: '#18120C',
    baseB: '#332211',
    band: '#B45309',
    rim: '#FBBF24',
    bevelLight: '#FEF3C7',
    bevelDark: '#78350F',
    pip: '#FDE68A',
    glow: '#F59E0B',
  },
  // H.02 守夜人：深邃星夜靛蓝 + 暮光紫罗兰斜切
  'h-02': {
    baseA: '#0D132B',
    baseB: '#1E1B4B',
    band: '#3730A3',
    rim: '#A5B4FC',
    bevelLight: '#E0E7FF',
    bevelDark: '#1E1B4B',
    pip: '#FDE68A',
    glow: '#818CF8',
  },
  // H.03 理智告急：焦炭暗红 + 警示工业橙斜切（镀层注入复苏青蓝）
  'h-03': {
    baseA: '#1C1012',
    baseB: '#381718',
    band: '#C2410C',
    rim: '#FB923C',
    bevelLight: '#FED7AA',
    bevelDark: '#7C2D12',
    pip: '#FDBA74',
    glow: '#F97316',
  },
  // NO.01 终端握手：冷钢灰蓝 + 钛银蓝斜切
  'no-01': {
    baseA: '#121924',
    baseB: '#223247',
    band: '#334155',
    rim: '#CBD5E1',
    bevelLight: '#F1F5F9',
    bevelDark: '#1E293B',
    pip: '#E2E8F0',
    glow: '#38BDF8',
  },
  // NO.02 碎片捕手：暗晶紫 + 电光鸢尾紫斜切
  'no-02': {
    baseA: '#161226',
    baseB: '#2C224A',
    band: '#5B21B6',
    rim: '#C4B5FD',
    bevelLight: '#EDE9FE',
    bevelDark: '#3B0764',
    pip: '#DDD6FE',
    glow: '#A78BFA',
  },
  // NO.03 高频共振：黑曜酒红 + 绯红波段斜切
  'no-03': {
    baseA: '#1D1018',
    baseB: '#3B1A2B',
    band: '#9F1239',
    rim: '#FDA4AF',
    bevelLight: '#FFE4E6',
    bevelDark: '#4C0519',
    pip: '#FECDD3',
    glow: '#FB7185',
  },
  // NO.06 早安,晚安：拂晓暖金与深宵钴蓝对角双色分界
  'no-06': {
    baseA: '#3B2212',
    baseB: '#102344',
    band: '#1D4ED8',
    rim: '#FCD34D',
    bevelLight: '#FEF08A',
    bevelDark: '#1E3A8A',
    pip: '#FDE68A',
    glow: '#FBBF24',
  },
};

// 明日方舟标志性菱形阶位标 ◆ / ◆◆ / ◆◆◆
function renderDiamondPips(pips, color) {
  const spacing = 5.6;
  const startX = 50 - ((pips - 1) * spacing) / 2;
  const cy = 14.8;
  const r = 2.05;
  return (
    <g>
      {/* 顶部阶位暗槽衬底 */}
      <polygon
        points={`${50 - pips * 3.8 - 2},11.5 ${50 + pips * 3.8 + 2},11.5 ${50 + pips * 3.2},18.2 ${50 - pips * 3.2},18.2`}
        fill="rgba(7,10,16,0.68)"
      />
      {Array.from({ length: pips }).map((_, i) => {
        const cx = startX + i * spacing;
        return (
          <polygon
            key={i}
            points={`${cx},${cy - r} ${cx + r},${cy} ${cx},${cy + r} ${cx - r},${cy}`}
            fill={color}
          />
        );
      })}
    </g>
  );
}

// 罗德岛医疗部官方六辐标志（精准还原参考图：中心连通倒Y骨架 + 左上/右上/正下 3 枚带 120° 内尖角的分离短柱）
function RhodesMedicalEmblem({ mainFill = '#F7F6F0', accentFill = '#C4D95B', bottomFill = '#F7F6F0', scale = 1 }) {
  const detachedBar = 'M 0,7.5 L 3.05,9.3 L 3.05,18.4 L -3.05,18.4 L -3.05,9.3 Z';
  return (
    <g transform={`scale(${scale})`}>
      {/* 中心连通倒 Y 骨架（12点竖柱 + 4点/8点 120°双翼） */}
      <path
        d="M -3.05,-18.4 L 3.05,-18.4 L 3.05,-1.76 L 17.46,6.56 L 14.41,11.84 L 0,3.52 L -14.41,11.84 L -17.46,6.56 L -3.05,-1.76 Z"
        fill={mainFill}
      />
      {/* 正下分离短柱 (6点钟) */}
      <path d={detachedBar} fill={bottomFill} />
      {/* 右上分离短柱 (2点钟, 旋转 -120°) */}
      <path d={detachedBar} transform="rotate(-120)" fill={accentFill} />
      {/* 左上分离短柱 (10点钟, 旋转 120°) */}
      <path d={detachedBar} transform="rotate(120)" fill={accentFill} />
    </g>
  );
}

function renderInnerMotif(id, { trimmed, minimal }) {
  const sat = minimal ? 0.85 : 1;

  switch (id) {
    // =========================================================================
    // 1) EX.00 永不消逝的电波：全息斜切色带 + 源石棱镜信号方尖碑 + 交错星轨 + 11座标节点
    // =========================================================================
    case 'ex-00': {
      const ringNodes = Array.from({ length: 11 }).map((_, idx) => {
        const deg = -165 + idx * 30;
        const rad = (deg * Math.PI) / 180;
        return {
          x: 50 + Math.cos(rad) * 28.5,
          y: 50 + Math.sin(rad) * 28.5,
          major: idx % 3 === 0,
        };
      });
      return (
        <g opacity={sat}>
          {/* 不对称全息青金斜切色块 */}
          <polygon points="14,62 86,26 86,44 14,80" fill="rgba(14,165,233,0.22)" />
          <polygon points="14,74 86,38 86,46 14,82" fill="rgba(245,158,11,0.24)" />

          {/* 同心精密方位刻度环 + 11 枚微光菱形坐标点 */}
          <circle cx="50" cy="50" r="28.5" fill="none" stroke="rgba(125,211,252,0.28)" strokeWidth="0.9" strokeDasharray="3 2.5" />
          <circle cx="50" cy="50" r="20.5" fill="none" stroke="rgba(253,230,138,0.32)" strokeWidth="0.8" />
          {ringNodes.map((n, i) => (
            <circle
              key={i}
              cx={n.x.toFixed(1)}
              cy={n.y.toFixed(1)}
              r={n.major ? '1.65' : '1.15'}
              fill={i % 2 === 0 ? '#FDE68A' : '#38BDF8'}
            />
          ))}

          {/* 倾斜椭圆轨道 */}
          <ellipse
            cx="50"
            cy="51"
            rx="31"
            ry="11"
            transform="rotate(-22 50 51)"
            fill="none"
            stroke="#38BDF8"
            strokeWidth="1.25"
            opacity="0.85"
          />

          {/* 中央抽象源石棱镜信号塔（深钛与亮白/青金双面切分） */}
          <polygon points="50,21 59.5,51 50,77 40.5,51" fill="#0B192C" stroke="#E0F2FE" strokeWidth="1.2" />
          <polygon points="50,21 59.5,51 50,77" fill="rgba(56,189,248,0.38)" />
          <polygon points="50,31 55,51 50,67 45,51" fill="#FDE68A" opacity="0.92" />

          {/* 横向贯穿高精度脉冲折线 */}
          <polyline
            points="17,51 33,51 37,43 42,58 47,37 52,61 57,45 62,53 66,51 83,51"
            fill="none"
            stroke="#FFFFFF"
            strokeWidth="1.55"
            strokeLinejoin="round"
          />
          {/* 塔尖十字星芒 */}
          <polygon points="50,17.5 51.6,21 55,22.2 51.6,23.4 50,27 48.4,23.4 45,22.2 48.4,21" fill="#FDE68A" />
        </g>
      );
    }

    // =========================================================================
    // 2) SP.01 独行之人（凯尔希）：白大褂米白 + 橄榄绿裙装斜切色块 + 黑曜肩章 + Mon3tr晶脊 + 医疗部六辐徽记
    // =========================================================================
    case 'sp-01':
      return (
        <g opacity={sat}>
          {/* 左上：凯尔希标志性冷米白实验外套几何斜切面 */}
          <polygon points="10,18 55,10 35,88 10,75" fill="#EAE6D9" opacity="0.92" />
          {/* 右下：凯尔希立绘橄榄青绿几何色块 */}
          <polygon points="55,10 90,26 90,76 35,88" fill="#9BB33A" opacity="0.86" />
          {/* 外套黑色滚边与服装纵向压线细节 */}
          <line x1="55" y1="10" x2="35" y2="88" stroke="#111618" strokeWidth="2.4" />
          <line x1="27" y1="24" x2="21" y2="73" stroke="#182022" strokeWidth="0.9" opacity="0.45" />
          <line x1="71" y1="26" x2="64" y2="78" stroke="#13221B" strokeWidth="0.9" opacity="0.35" />

          {/* 横跨中场的黑曜战术肩带色块（呼应立绘右肩印有医疗部标志的黑色肩章） */}
          <polygon
            points="12,39 88,27 88,65 12,77"
            fill="#12171A"
            stroke={trimmed ? '#FDE68A' : '#C4D95B'}
            strokeWidth="1.1"
          />

          {/* 顶部抽象锐利几何猞猁双耳冠饰（纯平面几何构成，黑曜底+橄榄金尖角） */}
          <polygon points="35,34 39,20 45,32" fill="#12171A" stroke="#EAE6D9" strokeWidth="1" />
          <polygon points="38.2,29 39.3,22.2 42.5,28.5" fill={trimmed ? '#FDE68A' : '#C4D95B'} />
          <polygon points="65,29.5 61,17.5 55,30.5" fill="#12171A" stroke="#EAE6D9" strokeWidth="1" />
          <polygon points="61.8,25.5 60.7,19.5 57.5,26.2" fill={trimmed ? '#FDE68A' : '#C4D95B'} />

          {/* 背景层：抽象 Mon3tr 翡翠源石晶簇菱柱 */}
          <polygon
            points="50,24 64,51 50,79 36,51"
            fill="rgba(16,185,129,0.24)"
            stroke={trimmed ? '#FDE68A' : '#10B981'}
            strokeWidth="1.1"
          />

          {/* 右侧极简战术刻度条（呼应肩章 ЛИНКС 工业排版感） */}
          <rect x="72" y="33" width="8" height="1.8" fill="#C4D95B" opacity="0.85" />
          <rect x="75" y="36.5" width="5" height="1.4" fill="#EAE6D9" opacity="0.6" />

          {/* 核心主体：精准还原罗德岛医疗部六辐标志 */}
          <g transform="translate(50 52.5)">
            <circle cx="0" cy="0" r="20.5" fill="rgba(12,17,19,0.72)" stroke="rgba(196,217,91,0.35)" strokeWidth="0.85" />
            <RhodesMedicalEmblem
              mainFill="#F7F6F0"
              accentFill={trimmed ? '#FDE68A' : '#C4D95B'}
              bottomFill={trimmed ? '#6EE7B7' : '#34D399'}
              scale={0.92}
            />
          </g>
        </g>
      );

    // =========================================================================
    // 3) SP.02 不离不弃（阿米娅）：黑曜外套 + 皇家宝蓝内衬 + 碧青领口 + 琥珀橙拉链带 + 抽象魔王兔耳冠冕与十环星轨
    // =========================================================================
    case 'sp-02': {
      // 十枚戒指星轨节点（镀层转为琥珀金星轨）
      const tenRings = Array.from({ length: 10 }).map((_, i) => {
        const a = (i * 36 - 90) * (Math.PI / 180);
        const rx = 27.5;
        const ry = 11.5;
        const x0 = Math.cos(a) * rx;
        const y0 = Math.sin(a) * ry;
        const tilt = (-18 * Math.PI) / 180;
        return {
          x: 50 + x0 * Math.cos(tilt) - y0 * Math.sin(tilt),
          y: 55 + x0 * Math.sin(tilt) + y0 * Math.cos(tilt),
        };
      });

      return (
        <g opacity={sat}>
          {/* 左上：阿米娅战术黑色外套色块 */}
          <polygon points="10,15 64,10 34,90 10,76" fill="#121620" />
          {/* 右下：立绘标志性皇家宝蓝大衣内衬斜切面 */}
          <polygon points="64,10 90,25 90,76 34,90" fill="#1B3B82" />
          {/* 中央微露白色百褶内搭几何三角切面 */}
          <polygon points="50,36 61,86 38,86" fill="#EEF2F8" opacity="0.16" />

          {/* 立绘标志性亮碧青翻领斜带 (#22BBFF) */}
          <polygon points="59,10 66,10 39,90 32,90" fill="#22BBFF" opacity="0.9" />
          {/* 立绘右胸标志性琥珀橙垂直拉链织带 (#F59E0B) */}
          <rect x="28.5" y="34" width="2.4" height="28" fill="#F59E0B" opacity="0.95" />
          <circle cx="29.7" cy="33" r="1.4" fill="#FDE68A" />

          {/* 中心抽象提琴双弦纵轴 */}
          <line x1="48.6" y1="26" x2="48.6" y2="79" stroke="rgba(226,232,240,0.38)" strokeWidth="0.8" />
          <line x1="51.4" y1="26" x2="51.4" y2="79" stroke="rgba(226,232,240,0.38)" strokeWidth="0.8" />

          {/* 抽象卡特斯修长双耳几何图腾（凌厉修长双折线刀锋剪影，无任何卡通五官，融合暖栗棕与高光切面） */}
          {/* 左耳刃 */}
          <polygon
            points="47.2,50 37.5,21.5 42.8,24.5 49.4,47.5"
            fill="#7D5342"
            stroke="#E5D3C8"
            strokeWidth="0.95"
            strokeLinejoin="round"
          />
          <polygon points="46.2,45 39.6,24.8 42.4,26.8 47.8,44" fill="#CFA693" opacity="0.85" />
          {/* 右耳刃 */}
          <polygon
            points="52.8,50 63.5,19.5 57.6,23.5 50.6,47.5"
            fill="#7D5342"
            stroke="#E5D3C8"
            strokeWidth="0.95"
            strokeLinejoin="round"
          />
          <polygon points="53.8,45 61.2,23.2 58.1,25.8 52.2,44" fill="#CFA693" opacity="0.85" />

          {/* 顶部极简双折线魔王冠冕轮廓 */}
          <polyline
            points="35,34 43,29 50,35 57,29 65,34"
            fill="none"
            stroke={trimmed ? '#FDE68A' : '#38BDF8'}
            strokeWidth="1.2"
          />

          {/* 核心抽象源石菱形晶核（阿米娅瞳色/源石技艺结晶） */}
          <polygon
            points="50,43 59.5,55 50,69 40.5,55"
            fill="#0D182E"
            stroke={trimmed ? '#FDE68A' : '#38BDF8'}
            strokeWidth="1.5"
          />
          <polygon points="50,46.5 56,55 50,64.5 44,55" fill="#22BBFF" opacity="0.88" />
          <polygon points="50,46.5 56,55 50,64.5" fill={trimmed ? '#FDE68A' : '#BAE6FD'} opacity="0.55" />

          {/* 十环星轨（未镀层为碧青源石抑制作战环，镀层化为琥珀金十环星轨） */}
          <ellipse
            cx="50"
            cy="55"
            rx="27.5"
            ry="11.5"
            transform="rotate(-18 50 55)"
            fill="none"
            stroke={trimmed ? '#F59E0B' : '#38BDF8'}
            strokeWidth="1.35"
          />
          {tenRings.map((pt, idx) => (
            <circle
              key={idx}
              cx={pt.x.toFixed(1)}
              cy={pt.y.toFixed(1)}
              r={idx % 5 === 0 ? '2.0' : '1.45'}
              fill={trimmed ? '#FDE68A' : '#7DD3FC'}
              stroke="#0F172A"
              strokeWidth="0.5"
            />
          ))}
        </g>
      );
    }

    // =========================================================================
    // 4) H.01 你的后盾：黑曜暗金战术斜切底板 + 双层交错护盾线框 + 直接呈现官方罗德岛标志
    // =========================================================================
    case 'h-01':
      return (
        <g opacity={sat}>
          {/* 黑曜底板上的暗琥珀金斜切装甲带 */}
          <polygon points="10,66 90,26 90,54 10,94" fill="rgba(245,158,11,0.14)" />
          <line x1="12" y1="65" x2="88" y2="27" stroke="rgba(245,158,11,0.42)" strokeWidth="1" />

          {/* 精密战术网格暗纹与内六边形护盾框 */}
          <path
            d={HEX_INNER_LINE}
            fill="none"
            stroke="rgba(253,230,138,0.32)"
            strokeWidth="0.9"
            strokeDasharray="6 3"
          />
          {/* 四角战术准星折角 */}
          <polyline points="24,35 24,30 29,30" fill="none" stroke="#F59E0B" strokeWidth="1.2" />
          <polyline points="76,35 76,30 71,30" fill="none" stroke="#F59E0B" strokeWidth="1.2" />
          <polyline points="24,67 24,72 29,72" fill="none" stroke="#F59E0B" strokeWidth="1.2" />
          <polyline points="76,67 76,72 71,72" fill="none" stroke="#F59E0B" strokeWidth="1.2" />

          {/* 琥珀暖金背光环 */}
          <circle cx="50" cy="51" r="22" fill="rgba(245,158,11,0.12)" />

          {/* 直接使用罗德岛官方标志 */}
          <image
            href={rhodesLogoUrl}
            x="23.5"
            y="22.5"
            width="53"
            height="53"
            preserveAspectRatio="xMidYMid meet"
          />
        </g>
      );

    // =========================================================================
    // 5) NO.04 理智平稳：矿石青与碧玉斜切色块 + 抽象陀螺仪水平稳定环 + 几何谐振脉冲
    // =========================================================================
    case 'no-04':
      return (
        <g opacity={sat}>
          {/* 碧玉色不对称斜切色块 */}
          <polygon points="12,54 88,32 88,72 12,90" fill="rgba(45,212,191,0.18)" />
          <line x1="12" y1="54" x2="88" y2="32" stroke="rgba(94,234,212,0.32)" strokeWidth="0.9" />

          {/* 双层断开式陀螺仪校准环 */}
          <path d="M 27,43 A 24,24 0 0 1 73,43" fill="none" stroke="#5EEAD4" strokeWidth="1.5" />
          <path d="M 73,59 A 24,24 0 0 1 27,59" fill="none" stroke={trimmed ? '#FDE68A' : '#2DD4BF'} strokeWidth="1.5" />
          <circle cx="50" cy="51" r="16.5" fill="rgba(13,34,36,0.72)" stroke="rgba(153,246,228,0.3)" strokeWidth="0.9" />

          {/* 中央几何平衡锚点与克制脉冲折线 */}
          <polygon
            points="50,37 58,51 50,65 42,51"
            fill="rgba(45,212,191,0.22)"
            stroke={trimmed ? '#FDE68A' : '#5EEAD4'}
            strokeWidth="1.2"
          />
          <polyline
            points="18,51 37,51 41.5,43 46.5,58 51.5,40 56,55 60,51 82,51"
            fill="none"
            stroke="#F8FAFC"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
          {/* 左右水平配重刻度块 */}
          <rect x="21" y="48.5" width="4.5" height="5" fill={trimmed ? '#F59E0B' : '#2DD4BF'} />
          <rect x="74.5" y="48.5" width="4.5" height="5" fill={trimmed ? '#F59E0B' : '#2DD4BF'} />
        </g>
      );

    // =========================================================================
    // 6) NO.05 时空封存：古铜琥珀斜切色块 + 双层六角密封舱 + 抽象对顶棱镜沙漏与机械锁扣
    // =========================================================================
    case 'no-05': {
      // 镀层后左右机械锁扣向外侧移开呈解封态
      const dx = trimmed ? 4.2 : 0;
      return (
        <g opacity={sat}>
          {/* 暖琥珀斜切色带 */}
          <polygon points="12,30 88,52 88,82 12,60" fill="rgba(217,119,6,0.24)" />

          {/* 计时精密刻度外环 */}
          <circle
            cx="50"
            cy="52"
            r="24"
            fill="rgba(24,18,12,0.65)"
            stroke="rgba(251,191,36,0.4)"
            strokeWidth="1.1"
            strokeDasharray="5 2.5"
          />

          {/* 抽象对顶双三角棱镜沙漏 */}
          <polygon
            points="37,33 63,33 50,51"
            fill="rgba(251,191,36,0.25)"
            stroke="#FDE68A"
            strokeWidth="1.4"
            strokeLinejoin="round"
          />
          <polygon
            points="50,53 63,71 37,71"
            fill="#D97706"
            stroke="#FDE68A"
            strokeWidth="1.4"
            strokeLinejoin="round"
          />
          {/* 下半棱镜黄金流沙切面 */}
          <polygon points="50,57 59,69.5 41,69.5" fill="#FDE68A" opacity="0.88" />

          {/* 中心奇点晶核（镀层解封后迸发高亮星芒） */}
          <polygon
            points={trimmed ? '50,46.5 55.5,52 50,57.5 44.5,52' : '50,49 53,52 50,55 47,52'}
            fill="#FFFFFF"
          />

          {/* 左右机械密封舱锁扣（镀层后向两侧滑开） */}
          <path
            d={`M ${33 - dx},44 L ${27 - dx},44 L ${27 - dx},60 L ${33 - dx},60`}
            fill="none"
            stroke={trimmed ? '#38BDF8' : '#F59E0B'}
            strokeWidth="2"
          />
          <path
            d={`M ${67 + dx},44 L ${73 + dx},44 L ${73 + dx},60 L ${67 + dx},60`}
            fill="none"
            stroke={trimmed ? '#38BDF8' : '#F59E0B'}
            strokeWidth="2"
          />
        </g>
      );
    }

    // =========================================================================
    // 7) H.02 守夜人：深靛星夜与暮紫斜切 + 03:00 星盘象限扇区 + 几何切面弯月刃 + 十字北极星
    // =========================================================================
    case 'h-02':
      return (
        <g opacity={sat}>
          {/* 暮光紫斜切面 */}
          <polygon points="50,10 90,28 90,75 24,86" fill="rgba(79,70,229,0.25)" />

          {/* 星盘刻度外圈 */}
          <circle cx="50" cy="52" r="24.5" fill="none" stroke="rgba(165,180,252,0.28)" strokeWidth="0.9" />

          {/* 03:00 90°象限扇区（12点至3点方位角高亮） */}
          <path
            d="M 50,52 L 50,27.5 A 24.5,24.5 0 0 1 74.5,52 Z"
            fill={trimmed ? 'rgba(251,191,36,0.26)' : 'rgba(129,140,248,0.28)'}
            stroke={trimmed ? '#FDE68A' : '#A5B4FC'}
            strokeWidth="1.1"
          />

          {/* 凌厉几何切面弯月刃 */}
          <path
            d="M 46,29 A 21,21 0 1 0 68,65 A 16.5,16.5 0 1 1 46,29 Z"
            fill="#E0E7FF"
          />
          <path
            d="M 46,29 A 21,21 0 0 0 33,64 L 41,56 A 16.5,16.5 0 0 1 46,29 Z"
            fill={trimmed ? '#FDE68A' : '#818CF8'}
            opacity="0.75"
          />

          {/* 锐利十字星芒（北极星）+ 两枚微星标 */}
          <polygon
            points="61,33 62.5,39.5 69,41 62.5,42.5 61,49 59.5,42.5 53,41 59.5,39.5"
            fill="#FDE68A"
          />
          <polygon points="71,57 72,59.2 74.2,60.2 72,61.2 71,63.4 70,61.2 67.8,60.2 70,59.2" fill="#A5B4FC" />
          <circle cx="53" cy="24" r="1.3" fill="#FDE68A" />
        </g>
      );

    // =========================================================================
    // 8) H.03 理智告急：工业警示斜纹色带 + 错位断裂源石菱形（镀层后由青蓝稳定光束弥合）
    // =========================================================================
    case 'h-03':
      return (
        <g opacity={sat}>
          {/* 底部战术警示斜切带 */}
          <polygon points="10,58 90,34 90,56 10,80" fill="rgba(234,88,12,0.22)" />

          {/* 断续警示外框 */}
          <polygon
            points="50,23 77,51 50,79 23,51"
            fill="none"
            stroke={trimmed ? '#38BDF8' : '#F97316'}
            strokeWidth="1.3"
            strokeDasharray={trimmed ? 'none' : '5 3.5'}
          />

          {/* 沿对角线错位裂开的双半源石菱形晶片 */}
          {/* 左上裂片（向左上方错位偏移） */}
          <polygon
            points="48,27 62,41 36,63 29,49"
            fill="#FB923C"
            stroke="#FED7AA"
            strokeWidth="1.1"
          />
          <polygon points="48,27 55,34 33,54 29,49" fill="#EA580C" />

          {/* 右下裂片（向右下方错位偏移） */}
          <polygon
            points="64,43 71,53 52,75 38,65"
            fill={trimmed ? '#0284C7' : '#DC2626'}
            stroke={trimmed ? '#BAE6FD' : '#FCA5A5'}
            strokeWidth="1.1"
          />

          {/* 飞散微晶碎片 */}
          <polygon points="27,36 32,34 30,40" fill="#FDBA74" />
          <polygon points="73,62 68,65 70,59" fill={trimmed ? '#38BDF8' : '#F97316'} />

          {/* 裂缝核心：未镀层为暗红裂隙闪电，镀层后由一道高亮青蓝光束重新锚定弥合 */}
          {trimmed ? (
            <>
              <line x1="25" y1="72" x2="75" y2="30" stroke="#38BDF8" strokeWidth="3.2" opacity="0.4" />
              <line x1="25" y1="72" x2="75" y2="30" stroke="#E0F2FE" strokeWidth="1.7" />
              <polygon points="50,45.5 55.5,51 50,56.5 44.5,51" fill="#38BDF8" stroke="#FFFFFF" strokeWidth="1" />
            </>
          ) : (
            <polyline
              points="28,70 45,55 48,58 60,46 72,34"
              fill="none"
              stroke="#FEF2F2"
              strokeWidth="1.4"
              strokeDasharray="3 2"
            />
          )}
        </g>
      );

    // =========================================================================
    // 9) NO.01 终端握手：钢蓝斜切色块 + 左右不对称精密折线传导臂咬合中心发光菱形节点
    // =========================================================================
    case 'no-01':
      return (
        <g opacity={sat}>
          <polygon points="10,28 90,48 90,86 10,66" fill="rgba(56,189,248,0.14)" />

          {/* 左侧银白终端接入折臂 */}
          <polygon
            points="16,42 36,42 46,52 36,62 29,62 39,52 16,52"
            fill="#E2E8F0"
          />
          {/* 右侧青蓝/琥珀响应折臂 */}
          <polygon
            points="84,62 64,62 54,52 64,42 71,42 61,52 84,52"
            fill={trimmed ? '#F59E0B' : '#38BDF8'}
          />

          {/* 上下垂直同步准星线 */}
          <line x1="50" y1="26" x2="50" y2="41" stroke="rgba(226,232,240,0.45)" strokeWidth="1.2" />
          <line x1="50" y1="63" x2="50" y2="78" stroke="rgba(226,232,240,0.45)" strokeWidth="1.2" />

          {/* 中心握手发光菱形核心 */}
          <polygon
            points="50,41 61,52 50,63 39,52"
            fill="#0F172A"
            stroke={trimmed ? '#FDE68A' : '#7DD3FC'}
            strokeWidth="1.6"
          />
          <polygon
            points="50,45.5 56.5,52 50,58.5 43.5,52"
            fill={trimmed ? '#FDE68A' : '#38BDF8'}
          />
        </g>
      );

    // =========================================================================
    // 10) NO.02 碎片捕手：鸢尾紫斜切色块 + 捕获准星弧 + 三道错落平行四边形电报脉冲刃
    // =========================================================================
    case 'no-02':
      return (
        <g opacity={sat}>
          <polygon points="14,72 86,28 86,62 14,92" fill="rgba(167,139,250,0.2)" />

          {/* 信号截获雷达弧圈 */}
          <circle cx="50" cy="52" r="22" fill="none" stroke="rgba(196,181,253,0.3)" strokeWidth="1.1" strokeDasharray="8 4" />

          {/* 三道错落斜切电报脉冲短刃 + 左侧菱形时间戳标 */}
          {/* 第一道 */}
          <polygon points="27,36 30,39 27,42 24,39" fill="#FDE68A" />
          <polygon points="34,36.5 67,36.5 63.5,41.5 30.5,41.5" fill="#EDE9FE" />

          {/* 第二道（主脉冲） */}
          <polygon points="33,49 36,52 33,55 30,52" fill={trimmed ? '#F59E0B' : '#38BDF8'} />
          <polygon
            points="40,49.5 77,49.5 73.5,54.5 36.5,54.5"
            fill={trimmed ? '#FBBF24' : '#A78BFA'}
          />

          {/* 第三道 */}
          <polygon points="24,62 27,65 24,68 21,65" fill="#C4B5FD" />
          <polygon points="31,62.5 58,62.5 54.5,67.5 27.5,67.5" fill="#DDD6FE" opacity="0.85" />
        </g>
      );

    // =========================================================================
    // 11) NO.03 高频共振：绯红酒红斜切底板 + 垂直谐振塔针 + 三阶同心扩散干涉波弧
    // =========================================================================
    case 'no-03':
      return (
        <g opacity={sat}>
          <polygon points="10,48 90,26 90,74 10,92" fill="rgba(244,63,94,0.2)" />

          {/* 三道向上扩散的精密同心弧波 */}
          <path d="M 38,48 A 14,14 0 0 1 62,48" fill="none" stroke="#FFE4E6" strokeWidth="1.8" />
          <path
            d="M 31,44 A 21,21 0 0 1 69,44"
            fill="none"
            stroke={trimmed ? '#FDE68A' : '#FDA4AF'}
            strokeWidth="1.5"
          />
          <path
            d="M 24,40 A 28,28 0 0 1 76,40"
            fill="none"
            stroke={trimmed ? '#F59E0B' : '#FB7185'}
            strokeWidth="1.2"
            strokeDasharray="4 2.5"
          />

          {/* 左右对称音频频谱柱 */}
          <rect x="31" y="55" width="3.2" height="11" fill="#FDA4AF" opacity="0.8" />
          <rect x="37" y="51" width="3.2" height="17" fill="#FECDD3" />
          <rect x="59.8" y="51" width="3.2" height="17" fill="#FECDD3" />
          <rect x="65.8" y="55" width="3.2" height="11" fill="#FDA4AF" opacity="0.8" />

          {/* 底部锐利三角广播谐振塔尖 */}
          <polygon
            points="50,41 56.5,75 43.5,75"
            fill="#1F1018"
            stroke={trimmed ? '#FDE68A' : '#FFE4E6'}
            strokeWidth="1.5"
          />
          <line x1="50" y1="42" x2="50" y2="75" stroke={trimmed ? '#F59E0B' : '#FB7185'} strokeWidth="1.6" />
          <circle cx="50" cy="41" r="2.6" fill="#FDE68A" />
        </g>
      );

    // =========================================================================
    // 12) NO.06 早安,晚安：拂晓暖琥珀与深宵钴蓝 45° 对角分界 + 抽象日月蚀双生几何徽记
    // =========================================================================
    case 'no-06':
    default:
      return (
        <g opacity={sat}>
          {/* 左上拂晓琥珀金区块 vs 右下深宵钴蓝区块 */}
          <polygon points="10,10 90,10 10,90" fill="#78350F" opacity="0.72" />
          <polygon points="90,10 90,90 10,90" fill="#0F2652" opacity="0.88" />

          {/* 45° 昼夜分界黄金分割轴线 */}
          <line x1="18" y1="82" x2="82" y2="18" stroke="#FDE68A" strokeWidth="1.35" opacity="0.9" />

          {/* 左上：抽象几何半日冕（沿对角线切分的金色太阳半盘 + 几何放射刻度） */}
          <path d="M 38.7,61.3 A 16,16 0 0 1 61.3,38.7 Z" fill="#FBBF24" />
          <path d="M 34.5,65.5 A 22,22 0 0 1 65.5,34.5" fill="none" stroke="#FDE68A" strokeWidth="1.2" strokeDasharray="3.5 3" />
          <line x1="36" y1="36" x2="31" y2="31" stroke="#FDE68A" strokeWidth="1.8" />
          <line x1="48" y1="29" x2="47" y2="23" stroke="#FDE68A" strokeWidth="1.6" />
          <line x1="29" y1="48" x2="23" y2="47" stroke="#FDE68A" strokeWidth="1.6" />

          {/* 右下：与半日冕负空间咬合的凌厉冰蓝新月弧 + 晚间锚定星标 */}
          <path
            d="M 62.5,40.5 A 16.5,16.5 0 0 1 40.5,62.5 A 13.5,12.5 -45 0 0 62.5,40.5 Z"
            fill="#0B1730"
          />
          <path
            d="M 64,42 A 17.5,17.5 0 0 1 42,64 A 21,21 0 0 0 64,42 Z"
            fill="#7DD3FC"
          />
          <path
            d="M 66.5,44.5 A 19,19 0 0 1 44.5,66.5 A 14.5,14.5 0 0 0 66.5,44.5 Z"
            fill={trimmed ? '#FDE68A' : '#93C5FD'}
          />
          <polygon points="66,62 67.3,65 70.3,66.3 67.3,67.6 66,70.6 64.7,67.6 61.7,66.3 64.7,65" fill="#E0F2FE" />
        </g>
      );
  }
}

export function MedalSvg({
  medal,
  unlocked = false,
  trimmed = false,
  theme = 'prts',
  size,
  sheenOffset = 0, // -1 .. 1 用于 3D 检视实时金属扫光
  className = '',
}) {
  const uid = useId().replace(/:/g, '');
  const isPrts = theme === 'prts';
  const tierMeta = MEDAL_TIERS[medal.tier] || MEDAL_TIERS.T1;
  const resolvedSize = size || tierMeta.size;
  const isHiddenLocked = medal.hidden && !unlocked;
  const palette = MEDAL_PALETTES[medal.id] || MEDAL_PALETTES['no-01'];

  const outerStroke = !unlocked
    ? isPrts
      ? 'rgba(148,163,184,0.28)'
      : 'rgba(226,228,233,0.18)'
    : trimmed
      ? `url(#trim-${uid})`
      : isPrts
        ? palette.rim
        : 'rgba(226,228,233,0.62)';

  const pipColor = !unlocked
    ? 'rgba(148,163,184,0.28)'
    : trimmed
      ? '#FDE68A'
      : isPrts
        ? palette.pip
        : '#E2E8F0';

  return (
    <svg
      width={resolvedSize}
      height={resolvedSize}
      viewBox="0 0 100 100"
      className={`select-none ${className}`}
      role="img"
      aria-label={isHiddenLocked ? '未解锁隐藏蚀刻章' : medal.name}
    >
      <defs>
        <clipPath id={`enamel-clip-${uid}`}>
          <path d={HEX_ENAMEL_PATH} />
        </clipPath>
        <clipPath id={`outer-clip-${uid}`}>
          <path d={HEX_OUTER_PATH} />
        </clipPath>

        {/* 金属外框立体明暗渐变（左上受光金属亮面 → 右下深色阳极氧化暗面） */}
        <linearGradient id={`metal-${uid}`} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor={trimmed ? '#FEF3C7' : palette.bevelLight} stopOpacity={isPrts ? '0.9' : '0.55'} />
          <stop offset="48%" stopColor={trimmed ? '#D97706' : palette.rim} stopOpacity={isPrts ? '0.72' : '0.42'} />
          <stop offset="100%" stopColor={palette.bevelDark} stopOpacity="0.95" />
        </linearGradient>

        {/* 核心珐琅底板双色渐变 */}
        <linearGradient id={`bg-${uid}`} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor={palette.baseA} />
          <stop offset="100%" stopColor={palette.baseB} />
        </linearGradient>

        {/* 镀层青金/琥珀双色流彩边线 */}
        <linearGradient id={`trim-${uid}`} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#FEF08A" />
          <stop offset="48%" stopColor="#F59E0B" />
          <stop offset="100%" stopColor={palette.rim} />
        </linearGradient>

        {/* 隐藏章未解锁斜纹装甲遮罩 */}
        <pattern id={`hatch-${uid}`} width="6.5" height="6.5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <line x1="0" y1="0" x2="0" y2="6.5" stroke="rgba(148,163,184,0.16)" strokeWidth="1.7" />
        </pattern>

        {/* 金属斜向动态扫光 */}
        <linearGradient
          id={`sheen-${uid}`}
          x1={`${12 + sheenOffset * 36}%`}
          y1="0%"
          x2={`${76 + sheenOffset * 36}%`}
          y2="100%"
        >
          <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0" />
          <stop offset="45%" stopColor="#FDE68A" stopOpacity={trimmed ? '0.24' : '0.1'} />
          <stop offset="52%" stopColor="#FFFFFF" stopOpacity={trimmed ? '0.35' : '0.16'} />
          <stop offset="60%" stopColor={palette.glow} stopOpacity={trimmed ? '0.16' : '0'} />
          <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
        </linearGradient>
      </defs>

      {/* 镀层外溢微光 */}
      {unlocked && trimmed && (
        <path
          d={HEX_OUTER_PATH}
          fill="none"
          stroke={palette.glow}
          strokeWidth="3.6"
          opacity={isPrts ? '0.28' : '0.16'}
        />
      )}

      {/* 外层机加工金属底座（T3/T2 展现立体倒角边框） */}
      <path
        d={HEX_OUTER_PATH}
        fill={
          !unlocked
            ? isHiddenLocked
              ? `url(#hatch-${uid})`
              : 'rgba(255,255,255,0.02)'
            : `url(#metal-${uid})`
        }
        stroke={outerStroke}
        strokeWidth={!unlocked ? '1.3' : medal.tier === 'T3' ? '2.1' : medal.tier === 'T2' ? '1.6' : '1.3'}
        strokeDasharray={!unlocked && !isHiddenLocked ? '4 3' : undefined}
        strokeLinejoin="round"
      />

      {/* 已解锁态：金属斜面切角线 + 下沉式彩色珐琅内芯 */}
      {unlocked && (
        <>
          {medal.tier === 'T3' && (
            <path
              d={HEX_BEVEL_PATH}
              fill="#090D14"
              stroke="rgba(255,255,255,0.25)"
              strokeWidth="0.7"
            />
          )}
          <path
            d={HEX_ENAMEL_PATH}
            fill={`url(#bg-${uid})`}
            stroke="rgba(15,23,42,0.9)"
            strokeWidth="1"
          />
        </>
      )}

      {/* 内部抽象徽章主视觉（严格裁剪于珐琅正六边形内） */}
      {unlocked ? (
        <g clipPath={`url(#enamel-clip-${uid})`}>
          {renderInnerMotif(medal.id, {
            trimmed,
            minimal: !isPrts,
          })}
          {/* T3 双层精密内框刻度线 */}
          {medal.tier === 'T3' && (
            <path
              d={HEX_INNER_LINE}
              fill="none"
              stroke={trimmed ? 'rgba(253,230,138,0.38)' : 'rgba(255,255,255,0.18)'}
              strokeWidth="0.75"
            />
          )}
        </g>
      ) : isHiddenLocked ? (
        <g opacity="0.58">
          <path d={HEX_INNER_LINE} fill="none" stroke="rgba(148,163,184,0.24)" strokeWidth="0.9" strokeDasharray="3 2.5" />
          <text
            x="50"
            y="54"
            textAnchor="middle"
            fontSize="10.5"
            fontFamily="monospace"
            fill="rgba(148,163,184,0.78)"
            letterSpacing="1.2"
          >
            ???
          </text>
        </g>
      ) : (
        <g clipPath={`url(#enamel-clip-${uid})`} opacity="0.18">
          {renderInnerMotif(medal.id, {
            trimmed: false,
            minimal: true,
          })}
        </g>
      )}

      {/* 顶部明日方舟标准菱形阶位标 ◆◆◆ / ◆◆ / ◆ */}
      {renderDiamondPips(tierMeta.pips, pipColor)}

      {/* 底部战术铭牌编号烙印（仅解锁后展示） */}
      {unlocked && (
        <g>
          <polygon
            points="37,81.5 63,81.5 59.5,88.2 40.5,88.2"
            fill="rgba(7,10,16,0.76)"
          />
          <text
            x="50"
            y="86.7"
            textAnchor="middle"
            fontSize="5.9"
            fontFamily="monospace"
            fontWeight="600"
            fill={trimmed ? '#FDE68A' : 'rgba(226,232,240,0.86)'}
            letterSpacing="0.7"
          >
            {medal.code}
          </text>
        </g>
      )}

      {/* 整体斜向金属流彩扫光层 */}
      {unlocked && (trimmed || sheenOffset !== 0) && (
        <g clipPath={`url(#outer-clip-${uid})`}>
          <path d={HEX_OUTER_PATH} fill={`url(#sheen-${uid})`} />
        </g>
      )}
    </svg>
  );
}
