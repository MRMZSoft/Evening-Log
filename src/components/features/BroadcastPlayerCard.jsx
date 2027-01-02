import React from 'react';
import {
  AlertCircle,
  Check,
  Copy,
  Database,
  Loader2,
  Pause,
  Play,
  Radio,
  RefreshCw,
  Settings,
  Sparkles,
  Square,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { formatTimeShort } from '@/utils/date';

const SPEED_PRESETS = [0.75, 0.9, 1.0, 1.15, 1.35];

export function BroadcastPlayerCard({
  theme,
  todayKey,
  entryDate,
  activeBroadcast,
  activeIsCached,
  isOutdatedBroadcast,
  hasApiKey,
  loading,
  ttsLoading,
  error,
  ttsNotice,
  copied,
  speech,
  cloudTtsReady,
  isBroadcastPlaying,
  isBroadcastPaused,
  ttsRate,
  ttsVoiceURI,
  onGenerate,
  onPlayToggle,
  onStop,
  onCopy,
  onSpeedChange,
  onVoiceChange,
  onGoSettings,
}) {
  const isPrts = theme === 'prts';

  return (
    <div className="space-y-4 md:col-start-1 md:row-start-1 md:row-span-4 md:self-start">
      {/* Compact No API Key strip */}
      {!hasApiKey && (
        <div className="flex items-center justify-between gap-2 rounded-2xl bg-card px-4 py-2.5 text-xs">
          <span className="text-ink-secondary">未配置模型 API，当前使用本地模拟</span>
          <button
            type="button"
            onClick={onGoSettings}
            className="inline-flex shrink-0 items-center gap-1 text-accent hover:underline"
          >
            <Settings className="h-3.5 w-3.5" />
            <span>去配置</span>
          </button>
        </div>
      )}

      {/* Error banner */}
      {error && (
        <div className="surface-card space-y-2.5 border-danger/40 p-4 text-xs">
          <div className="flex items-start gap-2 text-danger">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span className="leading-relaxed">{error}</span>
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => onGenerate(true)}
              className="theme-btn-ghost px-3 py-1.5 text-[0.6875rem]"
            >
              本地模拟测试
            </button>
            <button
              type="button"
              onClick={onGoSettings}
              className="px-2 py-1.5 text-[0.6875rem] text-ink-muted hover:text-ink"
            >
              检查设置
            </button>
          </div>
        </div>
      )}

      {/* Primary Centerpiece: Broadcast Script & TTS Player */}
      {activeBroadcast ? (
        <section className="surface-card space-y-4 p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span
                className={`meta-label rounded-md px-1.5 py-0.5 text-[0.625rem] ${
                  activeBroadcast.source === 'api'
                    ? 'bg-accent-soft text-accent'
                    : 'bg-card-elevated text-ink-secondary'
                }`}
              >
                {activeBroadcast.source === 'api' ? 'AI' : '模拟'}
              </span>
              {activeIsCached && (
                <span className="inline-flex items-center gap-1 rounded-md bg-ok/15 px-1.5 py-0.5 text-[0.625rem] text-ok">
                  <Database className="h-2.5 w-2.5" />
                  已缓存
                </span>
              )}
              <span className="text-xs text-ink-secondary">{activeBroadcast.personaName}</span>
            </div>
            <span className="metric-num text-[0.6875rem] text-ink-muted">
              {activeBroadcast.date === todayKey ? '今天' : activeBroadcast.date.slice(5)}{' '}
              {formatTimeShort(activeBroadcast.createdAt)} · {activeBroadcast.text.length}字
            </span>
          </div>

          {isOutdatedBroadcast && (
            <div className="flex items-center justify-between gap-2 rounded-xl bg-accent-soft px-3 py-2 text-[0.6875rem] text-accent">
              <span>{activeBroadcast.date !== entryDate ? '往日播报' : '记录有更新'}</span>
              <button
                type="button"
                onClick={() => onGenerate(!hasApiKey)}
                disabled={loading || ttsLoading}
                className="shrink-0 font-medium underline underline-offset-2 disabled:opacity-45"
              >
                立即更新
              </button>
            </div>
          )}

          <p className="prts-serif whitespace-pre-wrap text-[0.9375rem] leading-[1.9] text-ink">
            {activeBroadcast.text}
          </p>

          {ttsNotice && (
            <div className="rounded-lg bg-card-elevated px-3 py-1.5 text-[0.6875rem] text-ink-secondary">
              {ttsNotice}
            </div>
          )}

          {/* TTS Player Controls */}
          <div className="space-y-3 rounded-xl bg-card-elevated p-3.5">
            {!speech.supported && !activeIsCached && !cloudTtsReady ? (
              <div className="flex items-start justify-between gap-2 text-xs text-ink-muted">
                <div className="flex items-start gap-2">
                  <VolumeX className="mt-0.5 h-4 w-4 shrink-0" />
                  <span className="leading-relaxed">
                    {speech.engineInfo.guidance || '当前环境不支持朗读，可在设置中接入云端 TTS。'}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={onGoSettings}
                  className="shrink-0 text-accent hover:underline"
                >
                  去设置
                </button>
              </div>
            ) : (
              <>
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={onPlayToggle}
                      disabled={ttsLoading}
                      className="theme-btn-primary flex h-10 w-10 items-center justify-center"
                      aria-label={isBroadcastPlaying ? '暂停朗读' : '播放朗读'}
                    >
                      {ttsLoading ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : isBroadcastPlaying ? (
                        <Pause className="h-4 w-4" />
                      ) : (
                        <Play className="h-4 w-4 translate-x-[1px]" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={onStop}
                      disabled={!isBroadcastPlaying && !isBroadcastPaused && !ttsLoading}
                      className="theme-btn-ghost flex h-10 w-10 items-center justify-center disabled:opacity-35"
                      aria-label="停止朗读"
                    >
                      <Square className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  {/* Subtle animated equalizer bars */}
                  <div className="flex h-6 flex-1 items-end justify-center gap-1 px-2">
                    {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => (
                      <span
                        key={i}
                        className={`w-1 rounded-full transition-colors ${
                          !isBroadcastPlaying && !isBroadcastPaused
                            ? 'h-1.5 bg-ink-muted/35'
                            : 'eq-bar h-5 bg-accent'
                        } ${isBroadcastPaused ? 'paused' : ''}`}
                        style={{ animationDelay: `${i * 0.11}s` }}
                      />
                    ))}
                  </div>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={onCopy}
                      className="rounded-lg p-1.5 text-ink-muted hover:text-ink"
                      aria-label="复制文稿"
                      title="复制文稿"
                    >
                      {copied ? (
                        <Check className="h-3.5 w-3.5 text-ok" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => onGenerate(!hasApiKey)}
                      disabled={loading || ttsLoading}
                      className="rounded-lg p-1.5 text-ink-muted hover:text-ink disabled:opacity-40"
                      aria-label="重新生成"
                      title="重新生成"
                    >
                      <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
                    </button>
                  </div>
                </div>

                {/* Speed presets */}
                <div className="flex items-center justify-between gap-1.5 pt-0.5">
                  <span className="inline-flex items-center gap-1 text-[0.625rem] text-ink-muted">
                    <Volume2 className="h-3 w-3 text-accent" />
                    语速
                  </span>
                  <div className="flex gap-1">
                    {SPEED_PRESETS.map((r) => {
                      const active = Math.abs(ttsRate - r) < 0.03;
                      return (
                        <button
                          key={r}
                          type="button"
                          onClick={() => onSpeedChange(r)}
                          className={`metric-num rounded-lg px-2 py-1 text-[0.625rem] transition-colors ${
                            active
                              ? 'bg-accent font-medium text-accent-ink'
                              : 'bg-card text-ink-secondary hover:text-ink'
                          }`}
                        >
                          {r.toFixed(r === 1 ? 1 : 2)}x
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Browser Voice selector */}
                {speech.voices.length > 0 && speech.playingSource !== 'cloud' && (
                  <div className="flex items-center gap-2 pt-0.5">
                    <span className="shrink-0 text-[0.625rem] text-ink-muted">音色</span>
                    <select
                      value={ttsVoiceURI}
                      onChange={(e) => onVoiceChange(e.target.value)}
                      className="surface-control min-w-0 flex-1 px-2.5 py-1.5 text-[0.6875rem]"
                    >
                      <option value="">自动选择中文音色</option>
                      {speech.voices.map((v) => (
                        <option key={v.voiceURI} value={v.voiceURI}>
                          {v.name} ({v.lang})
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </>
            )}
          </div>
        </section>
      ) : (
        <section className="surface-card flex flex-col items-center justify-center gap-3 px-6 py-10 text-center">
          <Radio className="h-7 w-7 text-accent/80" />
          <div className="text-sm font-medium text-ink">
            {isPrts ? '等待生成今晚简报' : '还没有今晚的播报'}
          </div>
          <button
            type="button"
            onClick={() => onGenerate(!hasApiKey)}
            disabled={loading || ttsLoading}
            className="theme-btn-primary mt-1 inline-flex items-center gap-1.5 px-4 py-2 text-xs"
          >
            {loading ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Sparkles className="h-3.5 w-3.5" />
            )}
            <span>{hasApiKey ? '生成今晚播报' : '试听本地模拟播报'}</span>
          </button>
        </section>
      )}
    </div>
  );
}
