import React, { useEffect, useState } from 'react';
import { Database, Eye, EyeOff, Loader2 } from 'lucide-react';
import { SideDrawer } from '@/components/ui/SideDrawer';
import { TTS_PROVIDER_PRESETS } from '@/data/presets';
import { synthesizeCloudTts } from '@/services/ttsService';
import { clearAudioCache, formatBytes, getAudioCacheStats } from '@/utils/audioCache';
import { useAudioSession } from '@/contexts/AudioContext';
import {
  isIosOrientationPermissionRequired,
  isOrientationSupported,
  requestOrientationPermission,
} from '@/hooks/useFlipToMute';

export function TtsSettingsDrawer({
  open,
  onClose,
  theme,
  ttsConfig,
  ttsRate,
  ttsVoiceURI,
  flipToMuteEnabled,
  nativeAvailable,
  broadcastsCount,
  onChangeTtsConfig,
  onChangeTtsRate,
  onChangeFlipToMute,
}) {
  const isPrts = theme === 'prts';
  const { speech, beginSession, isSessionCurrent } = useAudioSession();

  const [showTtsKey, setShowTtsKey] = useState(false);
  const [orientationMsg, setOrientationMsg] = useState('');
  const [iosNeedsPerm] = useState(() => isIosOrientationPermissionRequired());
  const [orientationSupported] = useState(() => isOrientationSupported());

  const [ttsTesting, setTtsTesting] = useState(false);
  const [ttsResult, setTtsResult] = useState(null);
  const [localTtsNotice, setLocalTtsNotice] = useState('');
  const [cacheStats, setCacheStats] = useState({ count: 0, totalBytes: 0 });

  useEffect(() => {
    if (!open) return;
    getAudioCacheStats().then(setCacheStats);
  }, [broadcastsCount, open]);

  const handleToggleFlipToMute = async () => {
    const next = !(flipToMuteEnabled !== false);
    setOrientationMsg('');

    if (next && iosNeedsPerm) {
      const perm = await requestOrientationPermission();
      if (perm !== 'granted') {
        setOrientationMsg('未获得 iOS 运动与方向权限，请在 Safari 设置中允许后重试。');
        onChangeFlipToMute?.(false);
        return;
      }
      setOrientationMsg('已获得方向感应权限，扣放手机 1 秒自动静音。');
    }

    onChangeFlipToMute?.(next);
  };

  const handleSelectTtsProvider = (providerId) => {
    const preset = TTS_PROVIDER_PRESETS[providerId];
    onChangeTtsConfig({
      provider: providerId,
      endpoint: preset.endpoint,
      model: preset.model,
      voiceId: preset.voiceId,
    });
    setTtsResult(null);
  };

  const handleTestLocalTts = async () => {
    setLocalTtsNotice('');
    beginSession('preview', { pauseAmbient: true, stopSpeech: true });
    const res = await speech.speak(
      isPrts ? '博士，系统本地语音链路测试正常。' : '晚上好，这是本地语音测试。',
      ttsRate,
      ttsVoiceURI,
      { preRollMs: 120, onComplete: null }
    );
    if (!res?.ok && res?.reason !== 'cancelled') {
      setLocalTtsNotice(res?.message || speech.engineInfo.guidance || '本地语音不可用');
    } else if (res?.ok) {
      setLocalTtsNotice(
        res.engine === 'native' ? '正在通过 Android 原生系统 TTS 试听' : '正在通过浏览器语音试听'
      );
    }
  };

  const handleTestCloudTts = async () => {
    setTtsTesting(true);
    setTtsResult(null);
    const { token, signal } = beginSession('preview', {
      withAbort: true,
      pauseAmbient: true,
      stopSpeech: true,
    });
    try {
      const { blob } = await synthesizeCloudTts({
        text: isPrts ? '博士，晚间语音链路测试正常。' : '晚上好，这是云端语音测试。',
        ttsConfig,
        rate: ttsRate,
        signal,
      });
      if (!isSessionCurrent(token)) return;
      const playRes = await speech.playAudioBlob(blob, ttsRate, {
        fadeInMs: 400,
        onComplete: null,
      });
      if (!isSessionCurrent(token)) return;
      if (playRes.ok) {
        setTtsResult({ ok: true, msg: '试听播放中，连接正常' });
      } else {
        setTtsResult({ ok: false, msg: playRes.message || '音频合成成功但无法播放' });
      }
    } catch (err) {
      if (err?.name === 'AbortError' || !isSessionCurrent(token)) return;
      setTtsResult({ ok: false, msg: err?.message || '试听失败，请检查配置' });
    } finally {
      if (isSessionCurrent(token)) {
        setTtsTesting(false);
      }
    }
  };

  const handleClearAudioCache = async () => {
    await clearAudioCache();
    setCacheStats({ count: 0, totalBytes: 0 });
  };

  const activeTtsPreset = TTS_PROVIDER_PRESETS[ttsConfig?.provider || 'openai-compat'];

  return (
    <SideDrawer
      open={open}
      onClose={onClose}
      title="语音引擎与静音"
      subtitle={isPrts ? 'VOICE ENGINE' : undefined}
    >
      <div className="space-y-4 text-xs">
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => onChangeTtsConfig({ engine: 'browser' })}
            className={`rounded-xl py-2 text-[0.6875rem] transition-colors ${
              ttsConfig?.engine !== 'cloud'
                ? 'bg-accent font-medium text-accent-ink'
                : 'bg-card-elevated text-ink-secondary hover:text-ink'
            }`}
          >
            浏览器语音
          </button>
          <button
            type="button"
            onClick={() => onChangeTtsConfig({ engine: 'cloud' })}
            className={`rounded-xl py-2 text-[0.6875rem] transition-colors ${
              ttsConfig?.engine === 'cloud'
                ? 'bg-accent font-medium text-accent-ink'
                : 'bg-card-elevated text-ink-secondary hover:text-ink'
            }`}
          >
            云端 TTS
          </button>
        </div>

        <div className="flex items-center gap-3">
          <span className="text-[0.6875rem] text-ink-secondary">语速</span>
          <input
            type="range"
            min={0.65}
            max={1.45}
            step={0.05}
            value={ttsRate}
            style={{ '--progress': `${((ttsRate - 0.65) / 0.8) * 100}%` }}
            onChange={(e) => onChangeTtsRate(Number(e.target.value))}
            className="app-slider flex-1"
            aria-label="全局语速调节"
          />
          <span className="metric-num w-10 text-right text-[0.6875rem] text-ink-secondary">
            {ttsRate.toFixed(2)}x
          </span>
        </div>

        {/* Local / Native TTS engine detection & preview */}
        <div className="space-y-2 rounded-xl bg-bg/50 p-3">
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="text-[0.6875rem] font-medium text-ink">
                当前可用引擎：{speech.engineInfo.primaryLabel}
              </div>
              <div className="mt-0.5 text-[0.625rem] text-ink-muted">
                {nativeAvailable
                  ? speech.nativeTtsStatus.available && speech.nativeTtsStatus.zhSupported
                    ? `Android 原生 TTS 已就绪${speech.nativeTtsStatus.engine ? `（${speech.nativeTtsStatus.engine.split('.').pop()}）` : ''}`
                    : speech.nativeTtsStatus.reason || '未检测到中文系统 TTS，建议配置云端 TTS'
                  : speech.browserSupported
                    ? `浏览器本地语音已就绪（${speech.voices.length} 个音色）`
                    : '当前浏览器不支持本地朗读'}
              </div>
            </div>
            <button
              type="button"
              onClick={handleTestLocalTts}
              className="theme-btn-ghost shrink-0 px-2.5 py-1.5 text-[0.6875rem]"
            >
              试听本地
            </button>
          </div>
          {localTtsNotice && (
            <div className="rounded-lg bg-card-elevated px-2.5 py-1.5 text-[0.6875rem] text-ink-secondary">
              {localTtsNotice}
            </div>
          )}
        </div>

        {ttsConfig?.engine === 'cloud' && (
          <div className="space-y-2.5 border-t border-line-subtle pt-3">
            <div className="grid grid-cols-3 gap-1.5">
              {Object.entries(TTS_PROVIDER_PRESETS).map(([id, preset]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => handleSelectTtsProvider(id)}
                  className={`rounded-lg px-2 py-1.5 text-[0.625rem] transition-colors ${
                    (ttsConfig?.provider || 'openai-compat') === id
                      ? 'bg-accent-soft font-medium text-accent ring-1 ring-accent/40'
                      : 'bg-card-elevated text-ink-muted hover:text-ink'
                  }`}
                >
                  {preset.label.split(' ')[0]}
                </button>
              ))}
            </div>

            <p className="text-[0.6875rem] text-ink-muted">{activeTtsPreset?.hint}</p>

            <input
              type="url"
              value={ttsConfig?.endpoint || ''}
              onChange={(e) => onChangeTtsConfig({ endpoint: e.target.value })}
              placeholder="TTS 接口地址"
              className="surface-control metric-num w-full px-3 py-2 text-xs placeholder:text-ink-muted"
            />

            {ttsConfig?.provider === 'volcengine' && (
              <input
                type="text"
                value={ttsConfig?.appId || ''}
                onChange={(e) => onChangeTtsConfig({ appId: e.target.value })}
                placeholder="火山引擎 AppID"
                className="surface-control metric-num w-full px-3 py-2 text-xs placeholder:text-ink-muted"
              />
            )}

            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                value={ttsConfig?.model || ''}
                onChange={(e) => onChangeTtsConfig({ model: e.target.value })}
                placeholder="Model"
                className="surface-control metric-num w-full px-3 py-2 text-xs placeholder:text-ink-muted"
              />
              <input
                type="text"
                value={ttsConfig?.voiceId || ''}
                onChange={(e) => onChangeTtsConfig({ voiceId: e.target.value })}
                placeholder="音色 ID"
                className="surface-control metric-num w-full px-3 py-2 text-xs placeholder:text-ink-muted"
              />
            </div>

            <div className="relative">
              <input
                type={showTtsKey ? 'text' : 'password'}
                value={ttsConfig?.apiKey || ''}
                onChange={(e) => {
                  setTtsResult(null);
                  onChangeTtsConfig({ apiKey: e.target.value });
                }}
                placeholder="API Key / Token"
                className="surface-control metric-num w-full py-2 pl-3 pr-9 text-xs placeholder:text-ink-muted"
              />
              <button
                type="button"
                onClick={() => setShowTtsKey((v) => !v)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-ink-muted hover:text-ink"
                aria-label="显示/隐藏"
              >
                {showTtsKey ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
              </button>
            </div>

            <button
              type="button"
              onClick={handleTestCloudTts}
              disabled={ttsTesting || !ttsConfig?.apiKey?.trim()}
              className="theme-btn-ghost flex w-full items-center justify-center gap-1.5 py-2 text-xs disabled:opacity-45"
            >
              {ttsTesting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              <span>{ttsTesting ? '合成中…' : '试听云端语音'}</span>
            </button>

            {ttsResult && (
              <div
                className={`rounded-lg p-2.5 text-xs ${
                  ttsResult.ok ? 'bg-ok/10 text-ok' : 'bg-danger/10 text-danger'
                }`}
              >
                {ttsResult.msg}
              </div>
            )}
          </div>
        )}

        {/* Audio cache */}
        <div className="flex items-center justify-between border-t border-line-subtle pt-3">
          <span className="inline-flex items-center gap-1.5 text-ink-secondary">
            <Database className="h-3.5 w-3.5 text-accent" />
            缓存：{cacheStats.count} 条（{formatBytes(cacheStats.totalBytes)}）
          </span>
          {cacheStats.count > 0 && (
            <button
              type="button"
              onClick={handleClearAudioCache}
              className="text-[0.6875rem] text-ink-muted hover:text-danger"
            >
              清理
            </button>
          )}
        </div>

        {/* Flip-to-mute */}
        <div className="space-y-2 border-t border-line-subtle pt-3">
          <div className="flex items-center justify-between gap-3">
            <div>
              <div className="font-medium text-ink">翻转静音</div>
              <div className="text-[0.6875rem] text-ink-muted">
                {orientationSupported ? '倒扣放在桌面或床面约 1 秒自动暂停' : '当前设备不支持'}
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={flipToMuteEnabled !== false}
              onClick={handleToggleFlipToMute}
              className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border transition-colors ${
                flipToMuteEnabled !== false
                  ? 'border-accent bg-accent'
                  : 'border-line-strong bg-card-elevated'
              }`}
              aria-label="翻转静音"
            >
              <span
                className={`pointer-events-none block h-4 w-4 rounded-full shadow-sm transition-transform duration-200 ${
                  flipToMuteEnabled !== false
                    ? 'translate-x-[1.4375rem] bg-accent-ink'
                    : 'translate-x-[0.1875rem] bg-ink-secondary'
                }`}
              />
            </button>
          </div>
          {iosNeedsPerm && (
            <p className="text-[0.625rem] text-ink-muted">
              iPhone 需点击开关授权「动作与方向」。
            </p>
          )}
          {orientationMsg && (
            <div className="rounded-lg bg-card-elevated px-2.5 py-1.5 text-[0.6875rem] text-ink-secondary">
              {orientationMsg}
            </div>
          )}
        </div>
      </div>
    </SideDrawer>
  );
}
