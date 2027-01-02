import React from 'react';
import { Award, Sparkles } from 'lucide-react';

// 极简克制的顶部 3 秒自动消失 Toast（严禁全屏烟花或打断操作弹窗）
export function AchievementToast({ toast, theme }) {
  if (!toast) return null;
  const isPrts = theme === 'prts';
  const isTrim = toast.type === 'trim';

  return (
    <div
      role="status"
      aria-live="polite"
      className="toast-safe-top pointer-events-none fixed inset-x-0 z-[70] flex justify-center px-4"
    >
      <div
        key={toast._toastId || `${toast.type}-${toast.medal?.id || ''}`}
        className={`animate-toast-in flex w-full max-w-[26rem] items-center gap-2.5 rounded-xl border px-3.5 py-2.5 text-xs shadow-xl backdrop-blur-md ${
          isPrts
            ? 'border-accent/40 bg-[#14171C]/95 text-ink'
            : 'border-white/10 bg-[#181A1D]/95 text-ink'
        }`}
      >
        {isTrim ? (
          <Sparkles className="h-4 w-4 shrink-0 text-[#F59E0B]" />
        ) : (
          <Award className="h-4 w-4 shrink-0 text-accent" />
        )}
        <div className="min-w-0 flex-1 truncate">
          <span className="meta-label mr-1.5 text-[0.6875rem] text-accent">
            {isTrim ? '[蚀刻章已镀层]' : '[蚀刻章已解锁]'}
          </span>
          <span className="font-medium text-ink">
            {isPrts ? toast.medal.name : toast.medal.minimalName || toast.medal.name}
          </span>
          {toast.bgmName && (
            <span className="text-ink-secondary"> · 新声景《{toast.bgmName}》已就绪</span>
          )}
        </div>
      </div>
    </div>
  );
}
