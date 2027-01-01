import React, { useState } from 'react';
import { CheckCircle2, Eye, EyeOff, Loader2, XCircle } from 'lucide-react';
import { SideDrawer } from '@/components/ui/SideDrawer';
import { LLM_PROVIDER_PRESETS } from '@/data/presets';
import { testApiConnection } from '@/services/broadcastApi';

const PRESET_LIST = Object.values(LLM_PROVIDER_PRESETS);

function detectProvider(apiConfig) {
  if (apiConfig?.provider && LLM_PROVIDER_PRESETS[apiConfig.provider]) {
    return apiConfig.provider;
  }
  const base = String(apiConfig?.baseUrl || '').toLowerCase();
  if (!base || base.includes('api.deepseek.com')) return 'deepseek';
  if (base.includes('api.openai.com')) return 'openai';
  if (base.includes('siliconflow')) return 'siliconflow';
  if (base.includes('bigmodel.cn')) return 'zhipu';
  return 'custom';
}

export function ApiSettingsDrawer({ open, onClose, theme, apiConfig, onChangeApiConfig }) {
  const isPrts = theme === 'prts';
  const [showKey, setShowKey] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState(null);

  const activeProvider = detectProvider(apiConfig);
  const activePreset = LLM_PROVIDER_PRESETS[activeProvider] || LLM_PROVIDER_PRESETS.custom;
  const hasApiKey = Boolean(apiConfig?.apiKey?.trim());

  const handleSelectProvider = (nextProvider) => {
    if (nextProvider === activeProvider) return;
    setTestResult(null);
    const preset = LLM_PROVIDER_PRESETS[nextProvider] || LLM_PROVIDER_PRESETS.custom;
    const savedKeys = { ...(apiConfig?.keysByProvider || {}) };
    // Save current key under current provider before switching so DeepSeek (or any provider) key is never lost
    if (apiConfig?.apiKey?.trim()) {
      savedKeys[activeProvider] = apiConfig.apiKey;
    }
    const nextKey = savedKeys[nextProvider] ?? '';

    onChangeApiConfig({
      provider: nextProvider,
      baseUrl: preset.baseUrl || apiConfig?.baseUrl || '',
      model: preset.model || apiConfig?.model || '',
      apiKey: nextKey,
      keysByProvider: savedKeys,
    });
  };

  const handleKeyChange = (val) => {
    setTestResult(null);
    const savedKeys = { ...(apiConfig?.keysByProvider || {}), [activeProvider]: val };
    onChangeApiConfig({
      provider: activeProvider,
      apiKey: val,
      keysByProvider: savedKeys,
    });
  };

  const handleTest = async () => {
    setTesting(true);
    setTestResult(null);
    const res = await testApiConnection(apiConfig);
    setTestResult(res);
    setTesting(false);
  };

  const savedDeepSeekKey =
    activeProvider !== 'deepseek' && Boolean(apiConfig?.keysByProvider?.deepseek?.trim());

  return (
    <SideDrawer
      open={open}
      onClose={onClose}
      title="大模型 API"
      subtitle={isPrts ? 'LLM ENDPOINT // OPENAI COMPAT' : '通用 OpenAI 兼容接口'}
    >
      <div className="space-y-3.5 text-xs">
        <div className="space-y-1">
          <label className="text-[0.6875rem] text-ink-secondary">服务商预设</label>
          <select
            value={activeProvider}
            onChange={(e) => handleSelectProvider(e.target.value)}
            className="surface-control w-full px-3 py-2 text-xs"
          >
            {PRESET_LIST.map((p) => (
              <option key={p.id} value={p.id}>
                {p.label}
              </option>
            ))}
          </select>
          <p className="text-[0.6875rem] leading-relaxed text-ink-muted">
            {activePreset.hint}
          </p>
          {savedDeepSeekKey && (
            <p className="text-[0.625rem] text-accent">
              已为你保留原 DeepSeek API Key，切回 DeepSeek 预设即可直接恢复使用。
            </p>
          )}
        </div>

        <div className="space-y-1">
          <label className="text-[0.6875rem] text-ink-secondary">API Base URL</label>
          <input
            type="url"
            value={apiConfig.baseUrl}
            onChange={(e) => onChangeApiConfig({ provider: activeProvider, baseUrl: e.target.value })}
            placeholder={activePreset.baseUrl || 'https://your-host/v1'}
            className="surface-control metric-num w-full px-3 py-2 text-xs placeholder:text-ink-muted"
          />
          <p className="text-[0.625rem] text-ink-muted">
            自动补全为 OpenAI 兼容路径 <code className="metric-num">/chat/completions</code>
          </p>
        </div>

        <div className="space-y-1">
          <label className="text-[0.6875rem] text-ink-secondary">Model Name（模型名称）</label>
          <input
            type="text"
            value={apiConfig.model}
            onChange={(e) => onChangeApiConfig({ provider: activeProvider, model: e.target.value })}
            placeholder={activePreset.model || 'deepseek-flash'}
            className="surface-control metric-num w-full px-3 py-2 text-xs placeholder:text-ink-muted"
          />
        </div>

        <div className="space-y-1">
          <label className="text-[0.6875rem] text-ink-secondary">API Key（仅存本机）</label>
          <div className="relative">
            <input
              type={showKey ? 'text' : 'password'}
              value={apiConfig.apiKey}
              onChange={(e) => handleKeyChange(e.target.value)}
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
              '测试连接'
            )}
          </button>
          {hasApiKey && (
            <button
              type="button"
              onClick={() => handleKeyChange('')}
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
              {testResult.ok
                ? `连接正常（延迟 ${testResult.latencyMs}ms）${testResult.reply ? ` · 回复：${testResult.reply}` : ''}`
                : testResult.error}
            </span>
          </div>
        )}
      </div>
    </SideDrawer>
  );
}
