import React, { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  ExternalLink,
  Headphones,
  Loader2,
  RefreshCw,
  Smartphone,
} from 'lucide-react';
import {
  checkMediaPermission,
  checkUsagePermission,
  formatMinutesCompact,
  formatMinutesDisplay,
  getTodaySongs,
  getTodayUsageStats,
  isDeviceInsightsAvailable,
  openMediaSettings,
  openUsageSettings,
} from '@/services/deviceInsights';

export function DeviceInsightsPanel({
  theme,
  usageStats,
  songsData,
  onSyncInsights,
  compact = false,
}) {
  const isPrts = theme === 'prts';
  const available = isDeviceInsightsAvailable();

  const [usageGranted, setUsageGranted] = useState(false);
  const [mediaGranted, setMediaGranted] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [notice, setNotice] = useState('');

  const refreshPermissions = useCallback(async () => {
    if (!available) return;
    const [u, m] = await Promise.all([
      checkUsagePermission(),
      checkMediaPermission(),
    ]);
    setUsageGranted(Boolean(u?.granted));
    setMediaGranted(Boolean(m?.granted));
  }, [available]);

  const handleRefreshData = useCallback(async () => {
    if (!available) return;
    setRefreshing(true);
    setNotice('');
    try {
      const [uPerm, mPerm] = await Promise.all([
        checkUsagePermission(),
        checkMediaPermission(),
      ]);
      const uOk = Boolean(uPerm?.granted);
      const mOk = Boolean(mPerm?.granted);
      setUsageGranted(uOk);
      setMediaGranted(mOk);

      const [stats, songs] = await Promise.all([
        uOk ? getTodayUsageStats() : Promise.resolve(null),
        mOk ? getTodaySongs() : Promise.resolve(null),
      ]);

      onSyncInsights?.({ usageStats: stats, songsData: songs });

      if (uOk || mOk) {
        setNotice(
          `已同步：${uOk ? `今日屏幕 ${formatMinutesCompact(stats?.totalMinutes || 0)}` : '时长未授权'} · ${
            mOk ? `今日歌曲 ${songs?.songs?.length || 0} 首` : '听歌未授权'
          }`
        );
      } else {
        setNotice('请先开启上方至少一项系统权限后再刷新。');
      }
    } finally {
      setRefreshing(false);
    }
  }, [available, onSyncInsights]);

  useEffect(() => {
    refreshPermissions();
    const onVisible = () => {
      if (document.visibilityState === 'visible') {
        refreshPermissions();
      }
    };
    window.addEventListener('focus', refreshPermissions);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.removeEventListener('focus', refreshPermissions);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [refreshPermissions]);

  return (
    <div className="space-y-3">
      {!available && (
        <div className="rounded-xl bg-card-elevated/60 px-3 py-2 text-[0.6875rem] text-ink-muted">
          仅在 Android APK 中可用，网页端已自动降级。
        </div>
      )}

      {/* Usage Stats permission row */}
      <div className="flex items-start justify-between gap-3 rounded-xl bg-card-elevated/55 p-3">
        <div className="flex min-w-0 items-start gap-2.5">
          <Smartphone className="mt-0.5 h-4 w-4 shrink-0 text-accent" />
          <div className="min-w-0 space-y-0.5">
            <div className="flex items-center gap-1.5">
              <span className="text-xs font-medium text-ink">使用情况访问权限</span>
              <span
                className={`meta-label rounded px-1.5 py-0.5 text-[0.5625rem] ${
                  usageGranted
                    ? 'bg-ok/15 text-ok'
                    : 'bg-card text-ink-muted'
                }`}
              >
                {usageGranted ? '已授权' : available ? '未授权' : '仅安卓端'}
              </span>
            </div>
            <p className="text-[0.6875rem] text-ink-muted">
              统计今日亮屏与夜间（22:00–02:00）用屏时长
            </p>
          </div>
        </div>

        {available && !usageGranted ? (
          <button
            type="button"
            onClick={() => openUsageSettings()}
            className="theme-btn-primary inline-flex shrink-0 items-center gap-1 px-2.5 py-1.5 text-[0.6875rem]"
          >
            <span>去授权</span>
            <ExternalLink className="h-3 w-3" />
          </button>
        ) : usageGranted ? (
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-ok" />
        ) : null}
      </div>

      {/* Media Notification Listener permission row */}
      <div className="flex items-start justify-between gap-3 rounded-xl bg-card-elevated/55 p-3">
        <div className="flex min-w-0 items-start gap-2.5">
          <Headphones className="mt-0.5 h-4 w-4 shrink-0 text-accent" />
          <div className="min-w-0 space-y-0.5">
            <div className="flex items-center gap-1.5">
              <span className="text-xs font-medium text-ink">通知使用权（听歌记录）</span>
              <span
                className={`meta-label rounded px-1.5 py-0.5 text-[0.5625rem] ${
                  mediaGranted
                    ? 'bg-ok/15 text-ok'
                    : 'bg-card text-ink-muted'
                }`}
              >
                {mediaGranted ? '已授权' : available ? '未授权' : '仅安卓端'}
              </span>
            </div>
            <p className="text-[0.6875rem] text-ink-muted">
              监听音乐播放通知识别今日一歌（次数为基于通知栏的启发式估算）
            </p>
          </div>
        </div>

        {available && !mediaGranted ? (
          <button
            type="button"
            onClick={() => openMediaSettings()}
            className="theme-btn-primary inline-flex shrink-0 items-center gap-1 px-2.5 py-1.5 text-[0.6875rem]"
          >
            <span>去授权</span>
            <ExternalLink className="h-3 w-3" />
          </button>
        ) : mediaGranted ? (
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-ok" />
        ) : null}
      </div>

      {/* Refresh test button when in Android app */}
      {available && (usageGranted || mediaGranted) && (
        <button
          type="button"
          onClick={handleRefreshData}
          disabled={refreshing}
          className="theme-btn-ghost flex w-full items-center justify-center gap-1.5 py-2 text-xs disabled:opacity-45"
        >
          {refreshing ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <RefreshCw className="h-3.5 w-3.5 text-accent" />
          )}
          <span>{refreshing ? '读取中…' : '立即刷新测试'}</span>
        </button>
      )}

      {notice && (
        <div className="rounded-lg bg-card-elevated px-3 py-1.5 text-[0.6875rem] text-ink-secondary">
          {notice}
        </div>
      )}

      {/* Preview fetched data in Settings (non-compact mode) */}
      {!compact && (usageStats?.granted || songsData?.topSong) && (
        <div className="space-y-2.5 rounded-xl bg-bg/50 p-3 text-[0.6875rem]">
          {usageStats?.granted && (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-ink">
                <span className="meta-label text-[0.625rem] text-accent">
                  {isPrts ? 'SCREEN TIME // 今日读数' : '今日屏幕使用'}
                </span>
                <span className="metric-num font-medium">
                  {formatMinutesDisplay(usageStats.totalMinutes)}
                  {usageStats.nightMinutes > 0
                    ? ` · 夜间 ${formatMinutesCompact(usageStats.nightMinutes)}`
                    : ''}
                </span>
              </div>
              {usageStats.topApps?.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {usageStats.topApps.slice(0, 5).map((app) => (
                    <span
                      key={app.packageName}
                      className="rounded-lg bg-card-elevated px-2 py-0.5 text-[0.625rem] text-ink-secondary"
                    >
                      {app.appName} <span className="metric-num text-ink">{app.minutes}m</span>
                    </span>
                  ))}
                </div>
              )}
            </div>
          )}

          {songsData?.topSong && (
            <div className="flex items-center justify-between border-t border-line-subtle pt-2 text-ink-secondary">
              <span className="truncate">
                今日常听：<span className="text-ink">{songsData.topSong.title}</span>
                {songsData.topSong.artist ? ` - ${songsData.topSong.artist}` : ''}
              </span>
              <span className="metric-num shrink-0 text-accent">
                ×{songsData.topSong.count}
              </span>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
