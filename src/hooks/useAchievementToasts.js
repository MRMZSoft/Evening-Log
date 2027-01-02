import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * 顶部成就/蚀刻章极简 3 秒自动消失通知队列：
 * 每次展示 1 条，追加新事件时不会重置当前条目的倒计时。
 */
export function useAchievementToasts() {
  const [toastQueue, setToastQueue] = useState([]);
  const toastSeqRef = useRef(0);

  const enqueueAchievementToasts = useCallback((events = []) => {
    if (!Array.isArray(events) || events.length === 0) return;
    const stamped = events.map((ev) => ({
      ...ev,
      _toastId: ++toastSeqRef.current,
    }));
    setToastQueue((prev) => [...prev, ...stamped]);
  }, []);

  const activeToastId = toastQueue[0]?._toastId ?? null;

  useEffect(() => {
    if (activeToastId == null) return undefined;
    const timer = setTimeout(() => {
      setToastQueue((prev) => prev.slice(1));
    }, 3000);
    return () => clearTimeout(timer);
  }, [activeToastId]);

  return {
    currentToast: toastQueue[0] || null,
    enqueueAchievementToasts,
  };
}
