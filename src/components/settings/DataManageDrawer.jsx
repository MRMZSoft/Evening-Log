import React, { useEffect, useRef, useState } from 'react';
import { Download, FileText, FolderOpen, RotateCcw, Trash2, Upload, X } from 'lucide-react';
import { SideDrawer } from '@/components/ui/SideDrawer';
import {
  exportEntriesToMarkdown,
  exportFullBackupJson,
  parseBackupJson,
} from '@/utils/exportData';
import {
  clearExportLocation,
  getExportLocationCapabilities,
  getSavedExportLocation,
  pickExportLocation,
} from '@/utils/exportLocation';

export function DataManageDrawer({
  open,
  onClose,
  theme,
  state,
  onRestoreBackup,
  onRestartOnboarding,
  onResetAll,
}) {
  const isPrts = theme === 'prts';
  const [includeKeysInBackup, setIncludeKeysInBackup] = useState(false);
  const [keepLocalCapsules, setKeepLocalCapsules] = useState(false);
  const [dataFeedback, setDataFeedback] = useState(null);
  const [restorePreview, setRestorePreview] = useState(null);
  const [restoreBusy, setRestoreBusy] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);
  const [exportLoc, setExportLoc] = useState({ configured: false, displayName: '', mode: 'download' });
  const [exportBusy, setExportBusy] = useState(false);
  const backupFileInputRef = useRef(null);
  const exportCaps = getExportLocationCapabilities();

  useEffect(() => {
    if (!open) return;
    getSavedExportLocation().then(setExportLoc).catch(() => {});
  }, [open]);

  const handlePickExportLocation = async () => {
    setDataFeedback(null);
    try {
      const res = await pickExportLocation();
      if (res?.cancelled) return;
      if (res?.configured) {
        setExportLoc({
          configured: true,
          displayName: res.displayName,
          mode: res.mode,
        });
        setDataFeedback({
          type: 'ok',
          msg: `导出位置已设为「${res.displayName}」`,
        });
      }
    } catch (err) {
      setDataFeedback({
        type: 'err',
        msg: `设置导出位置失败：${err?.message || '请重试'}`,
      });
    }
  };

  const handleClearExportLocation = async () => {
    setDataFeedback(null);
    const next = await clearExportLocation();
    setExportLoc(next);
    setDataFeedback({
      type: 'ok',
      msg: exportCaps.mode === 'android-saf'
        ? '已清除固定目录，导出时将弹出系统保存位置选择'
        : '已恢复浏览器默认下载位置',
    });
  };

  const handleExportMarkdown = async () => {
    if (exportBusy) return;
    setExportBusy(true);
    setDataFeedback(null);
    try {
      const res = await exportEntriesToMarkdown(state.entries, state.userName);
      if (res?.cancelled) return;
      const where = res?.locationLabel ? ` → ${res.locationLabel}` : '';
      setDataFeedback({
        type: 'ok',
        msg: res.count > 0
          ? `已导出 ${res.count} 篇日记 (.md)${where}`
          : `暂无日记，已生成空模板${where}`,
      });
    } catch (err) {
      setDataFeedback({
        type: 'err',
        msg: `导出失败：${err?.message || '请重试'}`,
      });
    } finally {
      setExportBusy(false);
    }
  };

  const handleExportJsonBackup = async () => {
    if (exportBusy) return;
    setExportBusy(true);
    setDataFeedback(null);
    try {
      const res = await exportFullBackupJson(state, { includeApiKeys: includeKeysInBackup });
      if (res?.cancelled) return;
      const where = res?.locationLabel ? ` → ${res.locationLabel}` : '';
      setDataFeedback({
        type: 'ok',
        msg: `${includeKeysInBackup ? '已导出完整备份（含 API Key）' : '已导出完整备份（已脱敏 Key）'}${where}`,
      });
    } catch (err) {
      setDataFeedback({
        type: 'err',
        msg: `导出失败：${err?.message || '请重试'}`,
      });
    } finally {
      setExportBusy(false);
    }
  };

  const handlePickBackupFile = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setDataFeedback(null);
    try {
      const text = await file.text();
      const preview = parseBackupJson(text);
      setKeepLocalCapsules(false);
      setRestorePreview(preview);
    } catch (err) {
      setDataFeedback({
        type: 'err',
        msg: `解析失败：${err?.message || '请确认选择了有效的 JSON 备份文件'}`,
      });
    }
  };

  const handleConfirmRestore = async () => {
    if (!restorePreview?.normalized || restoreBusy) return;
    setRestoreBusy(true);
    try {
      const res = await onRestoreBackup?.(restorePreview.normalized, { keepLocalCapsules });
      if (res && res.ok === false) {
        setDataFeedback({
          type: 'err',
          msg: res.error || '恢复写入本地存储失败，未修改现有数据',
        });
        setRestorePreview(null);
        setKeepLocalCapsules(false);
        return;
      }
      const { entries, schedules, anniversaries, customPersonas } = restorePreview.stats;
      const warnSuffix =
        restorePreview.warnings?.length > 0
          ? `（校验时已自动清理 ${restorePreview.warnings.length} 类异常项）`
          : '';
      setRestorePreview(null);
      setKeepLocalCapsules(false);
      setDataFeedback({
        type: 'ok',
        msg: `已恢复 ${entries} 篇日记、${schedules} 条日程、${anniversaries} 个纪念日、${customPersonas} 套风格${warnSuffix}`,
      });
    } finally {
      setRestoreBusy(false);
    }
  };

  return (
    <>
      <SideDrawer
        open={open}
        onClose={onClose}
        title="数据备份与管理"
        subtitle={isPrts ? 'DATA' : undefined}
      >
        <div className="space-y-3 text-xs">
          {/* Custom Export Location */}
          <div className="space-y-2 rounded-xl bg-card-elevated/45 p-3">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex min-w-0 items-center gap-1.5 text-ink-secondary">
                <FolderOpen className="h-3.5 w-3.5 shrink-0 text-accent" />
                <span className="truncate font-medium text-ink">导出位置</span>
              </span>
              {exportCaps.canPickFolder && (
                <div className="flex shrink-0 items-center gap-1.5">
                  <button
                    type="button"
                    onClick={handlePickExportLocation}
                    className="rounded-lg bg-accent-soft px-2.5 py-1 text-[0.6875rem] font-medium text-accent transition-opacity hover:opacity-85"
                  >
                    {exportLoc.configured ? '更改' : '选择文件夹'}
                  </button>
                  {exportLoc.configured && (
                    <button
                      type="button"
                      onClick={handleClearExportLocation}
                      className="rounded-lg bg-card p-1 text-ink-muted hover:text-ink"
                      title="恢复默认位置"
                      aria-label="恢复默认位置"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              )}
            </div>
            <div className="metric-num truncate rounded-lg bg-bg/50 px-2.5 py-1.5 text-[0.6875rem] text-ink-secondary">
              {exportLoc.configured
                ? exportLoc.displayName
                : exportCaps.mode === 'android-saf'
                  ? '未设置（导出时弹出系统位置选择）'
                  : exportCaps.mode === 'web-fs'
                    ? '浏览器默认下载目录'
                    : '当前浏览器不支持自定义目录，使用默认下载'}
            </div>
          </div>

          <button
            type="button"
            onClick={handleExportMarkdown}
            disabled={exportBusy}
            className="theme-btn-ghost flex w-full items-center justify-between px-3.5 py-2.5 text-xs disabled:opacity-50"
          >
            <span className="inline-flex items-center gap-2">
              <FileText className="h-3.5 w-3.5 text-accent" />
              导出日记（Markdown）
            </span>
            <Download className="h-3.5 w-3.5 text-ink-muted" />
          </button>

          <div className="space-y-2.5 rounded-xl bg-card-elevated/45 p-3">
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={handleExportJsonBackup}
                disabled={exportBusy}
                className="theme-btn-ghost flex items-center justify-center gap-1.5 bg-card py-2 text-xs disabled:opacity-50"
              >
                <Download className="h-3.5 w-3.5 text-accent" />
                导出备份
              </button>
              <button
                type="button"
                onClick={() => backupFileInputRef.current?.click()}
                className="theme-btn-ghost flex items-center justify-center gap-1.5 bg-card py-2 text-xs"
              >
                <Upload className="h-3.5 w-3.5 text-accent" />
                导入恢复
              </button>
            </div>
            <input
              ref={backupFileInputRef}
              type="file"
              accept=".json,application/json"
              onChange={handlePickBackupFile}
              className="hidden"
            />
            <label className="flex cursor-pointer items-center gap-2 px-1 text-[0.6875rem] text-ink-secondary">
              <input
                type="checkbox"
                checked={includeKeysInBackup}
                onChange={(e) => setIncludeKeysInBackup(e.target.checked)}
                className="h-3.5 w-3.5 accent-[#22BBFF]"
              />
              <span>备份包含 API Key（默认脱敏）</span>
            </label>
          </div>

          {dataFeedback && (
            <div
              className={`rounded-lg px-3 py-2 text-xs ${
                dataFeedback.type === 'ok'
                  ? 'bg-ok/10 text-ok'
                  : 'bg-danger/10 text-danger'
              }`}
            >
              {dataFeedback.msg}
            </div>
          )}

          <div className="space-y-2 border-t border-line-subtle pt-3">
            <button
              type="button"
              onClick={() => {
                onClose();
                onRestartOnboarding();
              }}
              className="theme-btn-ghost flex w-full items-center justify-between px-3.5 py-2.5 text-xs"
            >
              <span>重新打开首次引导</span>
              <RotateCcw className="h-3.5 w-3.5 text-ink-muted" />
            </button>

            <button
              type="button"
              onClick={() => setConfirmClear(true)}
              className="flex w-full items-center justify-between px-3.5 py-2.5 text-xs text-danger/85 hover:text-danger"
            >
              <span>清空所有本地数据</span>
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </SideDrawer>

      <SideDrawer
        open={Boolean(restorePreview)}
        onClose={() => setRestorePreview(null)}
        title="确认恢复备份"
        subtitle={isPrts ? 'RESTORE' : undefined}
      >
        {restorePreview && (
          <div className="space-y-4 text-xs">
            <p className="leading-relaxed text-ink-secondary">
              导入后将覆盖当前本地数据并重置旧播报音频缓存（文本与设置完整保留），建议先导出一份当前备份。
            </p>
            <div className="space-y-2 rounded-2xl bg-card-elevated p-3.5">
              <div className="flex justify-between">
                <span className="text-ink-muted">历史日记</span>
                <span className="metric-num text-ink">{restorePreview.stats.entries} 篇</span>
              </div>
              <div className="flex justify-between">
                <span className="text-ink-muted">日程排期</span>
                <span className="metric-num text-ink">{restorePreview.stats.schedules} 条</span>
              </div>
              <div className="flex justify-between">
                <span className="text-ink-muted">纪念日</span>
                <span className="metric-num text-ink">{restorePreview.stats.anniversaries} 个</span>
              </div>
              <div className="flex justify-between">
                <span className="text-ink-muted">自定义风格</span>
                <span className="metric-num text-ink">{restorePreview.stats.customPersonas} 套</span>
              </div>
              <div className="flex justify-between">
                <span className="text-ink-muted">播报记录</span>
                <span className="metric-num text-ink">{restorePreview.stats.broadcasts} 条</span>
              </div>
              {restorePreview.stats.capsules > 0 && (
                <div className="flex justify-between">
                  <span className="text-ink-muted">时光胶囊</span>
                  <span className="metric-num text-ink">{restorePreview.stats.capsules} 个</span>
                </div>
              )}
              {(restorePreview.stats.medals > 0 || restorePreview.stats.checkInDays > 0) && (
                <div className="flex justify-between">
                  <span className="text-ink-muted">签到 / 蚀刻章</span>
                  <span className="metric-num text-ink">
                    {restorePreview.stats.checkInDays || 0} 天 · {restorePreview.stats.medals || 0}/12 枚
                  </span>
                </div>
              )}
              <div className="flex justify-between border-t border-line-subtle pt-2">
                <span className="text-ink-muted">包含 API Key</span>
                <span className={restorePreview.stats.hasApiKeys ? 'text-accent' : 'text-ink-secondary'}>
                  {restorePreview.stats.hasApiKeys ? '是' : '否'}
                </span>
              </div>
            </div>
            {restorePreview.stats.capsules > 0 && (
              <div className="rounded-xl bg-bg/50 px-3 py-2 text-[0.6875rem] leading-relaxed text-ink-muted">
                注：备份仅包含时光胶囊元数据，录音音频仍保留在原录制设备的本地 IndexedDB。
              </div>
            )}
            {(state.capsules?.length || 0) > 0 && (
              <label className="flex cursor-pointer items-start gap-2 rounded-xl bg-card-elevated/60 px-3 py-2.5 text-[0.6875rem] leading-relaxed text-ink-secondary">
                <input
                  type="checkbox"
                  checked={keepLocalCapsules}
                  onChange={(e) => setKeepLocalCapsules(e.target.checked)}
                  className="mt-0.5 h-3.5 w-3.5 shrink-0 accent-[#22BBFF]"
                />
                <span>
                  保留本机现有 {state.capsules.length} 个语音胶囊与录音（不勾选则按备份完全覆盖并清理未引用的本机胶囊录音）
                </span>
              </label>
            )}
            {restorePreview.warnings?.length > 0 && (
              <div className="rounded-xl bg-danger/10 px-3 py-2 text-[0.6875rem] leading-relaxed text-danger">
                校验提示：{restorePreview.warnings.join('；')}
              </div>
            )}
            <button
              type="button"
              onClick={handleConfirmRestore}
              disabled={restoreBusy}
              className="theme-btn-primary w-full py-2.5 font-medium disabled:opacity-50"
            >
              {restoreBusy ? '正在写入本地存储…' : '确认恢复并覆盖'}
            </button>
            <button
              type="button"
              onClick={() => setRestorePreview(null)}
              className="theme-btn-ghost w-full py-2.5"
            >
              取消
            </button>
          </div>
        )}
      </SideDrawer>

      <SideDrawer
        open={confirmClear}
        onClose={() => setConfirmClear(false)}
        title="清空所有本地数据"
        subtitle={isPrts ? 'WARNING' : undefined}
      >
        <div className="space-y-4 text-xs">
          <p className="leading-relaxed text-ink-secondary">
            将删除全部日记、播报记录、音频缓存、自定义风格、头像与设置，此操作无法撤销。
          </p>
          <button
            type="button"
            onClick={() => {
              setConfirmClear(false);
              onClose();
              onResetAll();
            }}
            className="w-full rounded-xl bg-danger py-2.5 font-medium text-white"
          >
            确认清空
          </button>
          <button
            type="button"
            onClick={() => setConfirmClear(false)}
            className="theme-btn-ghost w-full py-2.5"
          >
            取消
          </button>
        </div>
      </SideDrawer>
    </>
  );
}
