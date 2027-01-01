export function getTodayKey(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function parseDateKey(dateKey) {
  const parts = String(dateKey || '').split('-').map(Number);
  if (parts.length === 3 && !parts.some(Number.isNaN)) {
    return new Date(parts[0], parts[1] - 1, parts[2]);
  }
  return new Date();
}

const WEEKDAYS = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];
const WEEKDAYS_EN = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];

export function formatDateDisplay(dateKey, theme = 'minimal') {
  const parts = String(dateKey || getTodayKey()).split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return dateKey;
  const dt = new Date(parts[0], parts[1] - 1, parts[2]);
  if (theme === 'prts') {
    return `${parts[0]}.${String(parts[1]).padStart(2, '0')}.${String(parts[2]).padStart(2, '0')} // ${WEEKDAYS_EN[dt.getDay()]}`;
  }
  return `${parts[1]} 月 ${parts[2]} 日 · ${WEEKDAYS[dt.getDay()]}`;
}

export function formatTimeShort(iso) {
  if (!iso) return '';
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return '';
  return `${String(dt.getHours()).padStart(2, '0')}:${String(dt.getMinutes()).padStart(2, '0')}`;
}

export function getTimeGreeting(theme = 'minimal') {
  const h = new Date().getHours();
  if (theme === 'prts') {
    if (h < 5) return '深夜值守 · LATE NIGHT';
    if (h < 12) return '晨间简报 · BRIEFING';
    if (h < 18) return '午后作战记录 · LOG';
    return '晚间汇报 · DEBRIEF';
  }
  if (h < 5) return '夜深了';
  if (h < 12) return '早上好';
  if (h < 18) return '下午好';
  return '晚上好';
}

export function getStatusLabel(value, max, theme = 'minimal') {
  const ratio = Math.min(1, Math.max(0, value / (max || 100)));
  if (theme === 'prts') {
    if (ratio < 0.25) return { text: 'CRITICAL', sub: '理智濒危' };
    if (ratio < 0.5) return { text: 'LOW SANITY', sub: '负荷偏高' };
    if (ratio < 0.78) return { text: 'STABLE', sub: '运行平稳' };
    return { text: 'OPTIMAL', sub: '状态充沛' };
  }
  if (ratio < 0.25) return { text: '很疲惫', sub: '需要好好缓一缓' };
  if (ratio < 0.5) return { text: '有点累', sub: '放慢节奏' };
  if (ratio < 0.78) return { text: '还不错', sub: '平稳的一天' };
  return { text: '很舒畅', sub: '状态很好' };
}
