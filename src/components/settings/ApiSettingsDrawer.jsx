import React, { useState } from 'react';
import { CheckCircle2, Eye, EyeOff, Loader2, XCircle } from 'lucide-react';
import { SideDrawer } from '@/components/ui/SideDrawer';
import { testApiConnection } from '@/services/broadcastApi';

export function ApiSettingsDrawer({ open, onClose, theme, apiConfig, onChangeApiConfig }) {
  const isPrts = theme === 'prts';
  const [showKey, setShowKey] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState(null);
  const hasApiKey = Boolean(apiConfig?.apiKey?.trim());

  const handleTest = async () => {
    setTesting(true);
    setTestResult(null);
    const res = await testApiConnection(apiConfig);
    setTestResult(res);
    setTesting(false);
  };

  return (
    <SideDrawer
      open={open}
      onClose={onClose}
      title="大模型 API"
      subtitle={isPrts ? 'LLM ENDPOINT' : undefined}
    >
      <div className="space-y-3.5 text-xs">
        <div className="space-y-1">
          <label className="text-[0.6875rem] text-ink-secondary">Base URL</label>
          <input
            type="url"
            value={apiConfig.baseUrl}
            onChange={(e) => onChangeApiConfig({ baseUrl: e.target.value })}
            placeholder="https://api.deepseek.com"
            className="surface-control metric-num w-full px-3 py-2 text-xs placeholder:text-ink-muted"
          />
        </div>

        <div className="space-y-1">
          <label className="text-[0.6875rem] text-ink-secondary">Model</label>
          <input
            type="text"
            value={apiConfig.model}
            onChange={(e) => onChangeApiConfig({ model: e.target.value })}
            placeholder="deepseek-flash"
            className="surface-control metric-num w-full px-3 py-2 text-xs placeholder:text-ink-muted"
          />
        </div>

        <div className="space-y-1">
          <label className="text-[0.6875rem] text-ink-secondary">API Key（仅存本机）</label>
          <div className="relative">
            <input
              type={showKey ? 'text' : 'password'}
              value={apiConfig.apiKey}
              onChange={(e) => {
                setTestResult(null);
                onChangeApiConfig({ apiKey: e.target.value });
              }}
              placeholder="sk-..."
              className="surface-control metric-num w-full py-2 pl-3 pr-9 text-xs placeholder:text-ink-muted"
            />
            <button
              type="button"
              onClick={() => setShowKey((v) => !v)}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-ink-muted hover:text-ink"
              aria-label={showKey ? '隐藏' : '显示'}
            >
              {showKey ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
            </button>
          </div>
        </div>

        <div className="flex gap-2 pt-1">
          <button
            type="button"
            onClick={handleTest}
            disabled={testing || !hasApiKey}
            className="theme-btn-primary flex flex-1 items-center justify-center gap-1.5 py-2.5 text-xs disabled:opacity-45"
          >
            {testing ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                测试中…
              </>
            ) : (
              '测试连通性'
            )}
          </button>
          {hasApiKey && (
            <button
              type="button"
              onClick={() => {
                setTestResult(null);
                onChangeApiConfig({ apiKey: '' });
              }}
              className="theme-btn-ghost px-3 py-2.5 text-xs text-ink-muted hover:text-danger"
            >
              清除
            </button>
          )}
        </div>

        {testResult && (
          <div
            className={`flex items-start gap-2 rounded-lg p-2.5 text-xs leading-relaxed ${
              testResult.ok ? 'bg-ok/10 text-ok' : 'bg-danger/10 text-danger'
            }`}
          >
            {testResult.ok ? (
              <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            ) : (
              <XCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            )}
            <span className="break-words">
              {testResult.ok ? `连接正常（${testResult.latencyMs}ms）` : testResult.error}
            </span>
          </div>
        )}
      </div>
    </SideDrawer>
  );
}
