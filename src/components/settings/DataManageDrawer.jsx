import React, { useRef, useState } from 'react';
import { Download, FileText, RotateCcw, Trash2, Upload } from 'lucide-react';
import { SideDrawer } from '@/components/ui/SideDrawer';
import {
  exportEntriesToMarkdown,
  exportFullBackupJson,
  parseBackupJson,
} from '@/utils/exportData';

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
  const [dataFeedback, setDataFeedback] = useState(null);
  const [restorePreview, setRestorePreview] = useState(null);
  const [confirmClear, setConfirmClear] = useState(false);
  const backupFileInputRef = useRef(null);

  const handleExportMarkdown = () => {
    const count = exportEntriesToMarkdown(state.entries, state.userName);
    setDataFeedback({
      type: 'ok',
      msg: count > 0 ? `已导出 ${count} 篇日记 (.md)` : '暂无日记，已生成空模板',
    });
  };

  const handleExportJsonBackup = () => {
    exportFullBackupJson(state, { includeApiKeys: includeKeysInBackup });
    setDataFeedback({
      type: 'ok',
      msg: includeKeysInBackup ? '已导出完整备份（含 API Key）' : '已导出完整备份（已脱敏 Key）',
    });
  };

  const handlePickBackupFile = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setDataFeedback(null);
    try {
      const text = await file.text();
      const preview = parseBackupJson(text);
      setRestorePreview(preview);
    } catch (err) {
      setDataFeedback({
        type: 'err',
        msg: `解析失败：${err?.message || '请确认选择了有效的 JSON 备份文件'}`,
      });
    }
  };

  const handleConfirmRestore = () => {
    if (!restorePreview?.normalized) return;
    onRestoreBackup?.(restorePreview.normalized);
    const { entries, schedules, anniversaries, customPersonas } = restorePreview.stats;
    setRestorePreview(null);
    setDataFeedback({
      type: 'ok',
      msg: `已恢复 ${entries} 篇日记、${schedules} 条日程、${anniversaries} 个纪念日、${customPersonas} 套风格`,
    });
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
          <button
            type="button"
            onClick={handleExportMarkdown}
            className="theme-btn-ghost flex w-full items-center justify-between px-3.5 py-2.5 text-xs"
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
                className="theme-btn-ghost flex items-center justify-center gap-1.5 bg-card py-2 text-xs"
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
              导入后将覆盖当前本地数据，建议先导出一份当前备份。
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
              <div className="flex justify-between border-t border-line-subtle pt-2">
                <span className="text-ink-muted">包含 API Key</span>
                <span className={restorePreview.stats.hasApiKeys ? 'text-accent' : 'text-ink-secondary'}>
                  {restorePreview.stats.hasApiKeys ? '是' : '否'}
                </span>
              </div>
            </div>
            <button
              type="button"
              onClick={handleConfirmRestore}
              className="theme-btn-primary w-full py-2.5 font-medium"
            >
              确认恢复并覆盖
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
