import React from 'react';
import { AlertTriangle, Download, RotateCw } from 'lucide-react';
import { exportRawLocalStorageBackup } from '@/utils/storage';

export class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null, exported: false };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, errorInfo) {
    console.error('Unhandled application error:', error, errorInfo);
  }

  handleExportRaw = async () => {
    const ok = await exportRawLocalStorageBackup();
    if (ok) {
      this.setState({ exported: true });
    }
  };

  handleReload = () => {
    window.location.reload();
  };

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    const message = this.state.error?.message || String(this.state.error || '未知运行错误');

    return (
      <div className="flex min-h-[100dvh] w-full items-center justify-center px-5 py-10">
        <div className="surface-card w-full max-w-[28.75rem] space-y-4 p-5 text-xs md:p-6">
          <div className="flex items-start gap-3">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-danger" />
            <div className="space-y-1">
              <h1 className="text-base font-semibold text-ink">界面发生意外错误</h1>
              <p className="leading-relaxed text-ink-secondary">
                你的本地日记数据仍保存在本机，尚未被清空。建议先导出原始数据备份，再尝试重新加载页面。
              </p>
            </div>
          </div>

          <div className="rounded-xl bg-card-elevated px-3 py-2 font-mono text-[0.6875rem] leading-relaxed text-ink-muted break-all">
            {message}
          </div>

          {this.state.exported && (
            <div className="rounded-lg bg-ok/10 px-3 py-2 text-ok">
              已导出当前本地原始数据备份文件，请妥善保存。
            </div>
          )}

          <div className="space-y-2 pt-1">
            <button
              type="button"
              onClick={this.handleExportRaw}
              className="theme-btn-primary flex w-full items-center justify-center gap-2 py-2.5 text-xs"
            >
              <Download className="h-3.5 w-3.5" />
              <span>导出本地原始数据备份</span>
            </button>
            <button
              type="button"
              onClick={this.handleReload}
              className="theme-btn-ghost flex w-full items-center justify-center gap-2 py-2.5 text-xs"
            >
              <RotateCw className="h-3.5 w-3.5" />
              <span>重新加载页面</span>
            </button>
          </div>
        </div>
      </div>
    );
  }
}
