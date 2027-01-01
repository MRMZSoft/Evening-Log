import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Check,
  Hourglass,
  Loader2,
  Lock,
  LockOpen,
  Mic,
  Pause,
  Play,
  Square,
  Trash2,
} from 'lucide-react';
import { SideDrawer } from '@/components/ui/SideDrawer';
import { useAudioSession } from '@/contexts/AudioContext';
import { isRecordingSupported, useVoiceRecorder } from '@/hooks/useVoiceRecorder';
import {
  addMonthsToKey,
  daysUntilUnlock,
  deleteCapsuleAudio,
  formatCapsuleDuration,
  getCapsuleAudio,
  saveCapsuleAudio,
} from '@/utils/capsuleStore';
import { addDaysToDate, formatDateKeyFromDate } from '@/utils/calendarEvents';
import { getTodayKey } from '@/utils/date';
import { hapticTap, vibrateSafe } from '@/utils/haptics';

const UNLOCK_PRESETS = [
  { label: '1 个月后', months: 1 },
  { label: '3 个月后', months: 3 },
  { label: '半年后', months: 6 },
  { label: '1 年后', months: 12 },
];

export function CapsuleDrawer({
  open,
  onClose,
  theme,
  todayKey: propTodayKey,
  capsules = [],
  onAddCapsule,
  onMarkOpened,
  onDeleteCapsule,
  onPauseAmbient,
}) {
  const { beginSession, registerExternalStopper } = useAudioSession();
  const isPrts = theme === 'prts';
  const todayKey = propTodayKey || getTodayKey();
  const [ty, tm, td] = todayKey.split('-').map(Number);
  const tomorrowKey = formatDateKeyFromDate(addDaysToDate(new Date(ty, tm - 1, td), 1));

  const [title, setTitle] = useState('');
  const [unlockDate, setUnlockDate] = useState(() => addMonthsToKey(todayKey, 1));
  const [recorded, setRecorded] = useState(null); // { blob, mimeType, durationSec }
  const [previewUrl, setPreviewUrl] = useState('');
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState(null); // { type, text }
  const [playingId, setPlayingId] = useState(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);
  const audioRef = useRef(null);
  const previewAudioRef = useRef(null);
  const playUrlRef = useRef('');
  const playGenRef = useRef(0);

  // 跨午夜时如果默认解封日已不再晚于今天，自动顺延
  useEffect(() => {
    if (unlockDate && unlockDate < tomorrowKey) {
      setUnlockDate(addMonthsToKey(todayKey, 1));
    }
  }, [todayKey, tomorrowKey]); // eslint-disable-line react-hooks/exhaustive-deps

  const supported = isRecordingSupported();

  const handleFinish = useCallback((result) => {
    if (result) {
      setRecorded(result);
      setMessage(null);
    }
  }, []);

  const recorder = useVoiceRecorder({ maxSeconds: 120, minSeconds: 1, onFinish: handleFinish });

  // 录音预览 URL 生命周期
  useEffect(() => {
    if (!recorded?.blob) {
      setPreviewUrl('');
      return undefined;
    }
    const url = URL.createObjectURL(recorded.blob);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [recorded]);

  const stopPlayback = useCallback(() => {
    playGenRef.current += 1;
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.removeAttribute('src');
      audioRef.current = null;
    }
    if (previewAudioRef.current) {
      previewAudioRef.current.pause();
    }
    if (playUrlRef.current) {
      URL.revokeObjectURL(playUrlRef.current);
      playUrlRef.current = '';
    }
    setPlayingId(null);
  }, []);

  // 向统一音频会话注册停止回调，使播报/试听/彩蛋起播时自动停止胶囊播放
  useEffect(() => registerExternalStopper('capsule', stopPlayback), [registerExternalStopper, stopPlayback]);

  const cancelRecorder = recorder.cancel;

  // 关闭抽屉时停止播放、取消正在进行的录音、重置删除二次确认
  useEffect(() => {
    if (!open) {
      stopPlayback();
      cancelRecorder();
      setConfirmDeleteId(null);
    }
  }, [open, stopPlayback, cancelRecorder]);
  useEffect(() => stopPlayback, [stopPlayback]);

  const handlePressStart = (e) => {
    e.preventDefault();
    try {
      e.currentTarget.setPointerCapture?.(e.pointerId);
    } catch {
      // ignore
    }
    stopPlayback();
    beginSession('capsule', { pauseAmbient: true, stopSpeech: true });
    onPauseAmbient?.();
    setMessage(null);
    recorder.start().then((ok) => {
      if (ok) vibrateSafe(14);
    });
  };

  const handlePressEnd = (e) => {
    e?.preventDefault?.();
    recorder.stop();
  };

  const resetDraft = () => {
    setRecorded(null);
    setTitle('');
    setUnlockDate(addMonthsToKey(todayKey, 1));
    recorder.setError('');
  };

  const handleSeal = async () => {
    if (!recorded?.blob || saving) return;
    if (!unlockDate || unlockDate < tomorrowKey) {
      setMessage({ type: 'err', text: '解封日期必须晚于今天。' });
      return;
    }
    setSaving(true);
    setMessage(null);
    try {
      const id = `cap_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      await saveCapsuleAudio(id, recorded.blob, recorded.mimeType);
      onAddCapsule({
        id,
        title: title.trim() || '给未来的一段话',
        recordedAt: new Date().toISOString(),
        recordedDate: todayKey,
        unlockDate,
        durationSec: Math.round(recorded.durationSec || 0),
        mimeType: recorded.mimeType,
        size: recorded.blob.size,
        openedAt: null,
      });
      hapticTap();
      resetDraft();
      setMessage({ type: 'ok', text: `已封存，将于 ${unlockDate} 解封。` });
    } catch (err) {
      setMessage({ type: 'err', text: `封存失败：${err?.message || '本地存储不可用'}` });
    } finally {
      setSaving(false);
    }
  };

  const handleTogglePlay = async (capsule) => {
    if (playingId === capsule.id) {
      stopPlayback();
      return;
    }
    stopPlayback();
    // 严格校验：未到解封日期绝不读取音频
    if (daysUntilUnlock(capsule, getTodayKey()) > 0) return;

    beginSession('capsule', { pauseAmbient: true, stopSpeech: true });
    onPauseAmbient?.();
    const myGen = playGenRef.current;
    const rec = await getCapsuleAudio(capsule.id);
    if (myGen !== playGenRef.current) return;
    if (!rec?.blob) {
      setMessage({ type: 'err', text: '这段录音不在本机（可能来自备份恢复），无法播放。' });
      return;
    }
    const url = URL.createObjectURL(rec.blob);
    playUrlRef.current = url;
    const audio = new Audio();
    audio.playsInline = true;
    audio.setAttribute('playsinline', '');
    audio.setAttribute('webkit-playsinline', '');
    audio.src = url;
    audioRef.current = audio;
    audio.onended = () => {
      if (myGen === playGenRef.current) stopPlayback();
    };
    audio.onerror = () => {
      if (myGen !== playGenRef.current) return;
      setMessage({ type: 'err', text: '音频播放失败。' });
      stopPlayback();
    };
    try {
      await audio.play();
      if (myGen !== playGenRef.current) {
        audio.pause();
        return;
      }
      setPlayingId(capsule.id);
      if (!capsule.openedAt) onMarkOpened(capsule.id);
    } catch {
      if (myGen !== playGenRef.current) return;
      stopPlayback();
      setMessage({ type: 'err', text: '无法开始播放，请再点一次。' });
    }
  };

  const handleDelete = async (capsule) => {
    if (confirmDeleteId !== capsule.id) {
      setConfirmDeleteId(capsule.id);
      return;
    }
    if (playingId === capsule.id) stopPlayback();
    await deleteCapsuleAudio(capsule.id);
    onDeleteCapsule(capsule.id);
    setConfirmDeleteId(null);
  };

  const sorted = [...capsules].sort((a, b) =>
    String(a.unlockDate).localeCompare(String(b.unlockDate))
  );
  const isRecording = recorder.status === 'recording';
  const isStarting = recorder.status === 'starting';

  return (
    <SideDrawer
      open={open}
      onClose={onClose}
      title="语音时光胶囊"
      subtitle={isPrts ? 'TIME CAPSULE // 时间封存' : '时光胶囊'}
    >
      <div className="space-y-5 text-xs">
        {/* 录制新胶囊 */}
        <div className="space-y-3 rounded-2xl bg-card-elevated/60 p-3.5">
          <input
            type="text"
            value={title}
            maxLength={24}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="胶囊标题（如：写给半年后的自己）"
            className="surface-control w-full px-3 py-2 text-xs placeholder:text-ink-muted"
          />

          {!supported ? (
            <p className="rounded-lg bg-danger/10 px-3 py-2 text-danger">
              当前环境不支持录音（需要麦克风与 MediaRecorder）。
            </p>
          ) : (
            <>
              <button
                type="button"
                onPointerDown={handlePressStart}
                onPointerUp={handlePressEnd}
                onPointerCancel={handlePressEnd}
                onContextMenu={(e) => e.preventDefault()}
                style={{ touchAction: 'none', WebkitUserSelect: 'none', userSelect: 'none' }}
                className={`flex w-full flex-col items-center justify-center gap-1 rounded-2xl py-5 transition-colors ${
                  isRecording
                    ? 'bg-danger/20 text-danger ring-1 ring-danger/50'
                    : 'theme-btn-primary'
                }`}
                aria-label="按住录音"
              >
                {isStarting ? (
                  <Loader2 className="h-6 w-6 animate-spin" />
                ) : isRecording ? (
                  <Square className="h-6 w-6 fill-current" />
                ) : (
                  <Mic className="h-6 w-6" />
                )}
                <span className="text-xs font-medium">
                  {isRecording
                    ? `录音中 ${formatCapsuleDuration(recorder.elapsed)} / 2:00 · 松开结束`
                    : isStarting
                      ? '正在启动麦克风…'
                      : recorded
                        ? '按住重新录制'
                        : '按住说话'}
                </span>
              </button>
              <p className="text-center text-[0.625rem] text-ink-muted">
                首次使用请先在系统弹窗中允许麦克风，然后再次按住录音。最长 2 分钟。
              </p>
            </>
          )}

          {recorder.error && (
            <p className="rounded-lg bg-danger/10 px-3 py-2 text-danger">{recorder.error}</p>
          )}

          {recorded && previewUrl && (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-[0.6875rem] text-ink-secondary">
                <span>试听（{formatCapsuleDuration(recorded.durationSec)}）</span>
                <button
                  type="button"
                  onClick={() => setRecorded(null)}
                  className="text-ink-muted hover:text-danger"
                >
                  丢弃
                </button>
              </div>
              <audio
                ref={previewAudioRef}
                controls
                src={previewUrl}
                onPlay={() => {
                  if (audioRef.current) {
                    audioRef.current.pause();
                    setPlayingId(null);
                  }
                  onPauseAmbient?.();
                }}
                className="h-9 w-full"
              />
            </div>
          )}

          <div className="space-y-1.5">
            <div className="meta-label flex items-center gap-1 text-[0.625rem] text-ink-muted">
              <Hourglass className="h-3 w-3 text-accent" />
              解封日期
            </div>
            <div className="grid grid-cols-4 gap-1.5">
              {UNLOCK_PRESETS.map((p) => {
                const val = addMonthsToKey(todayKey, p.months);
                return (
                  <button
                    key={p.label}
                    type="button"
                    onClick={() => setUnlockDate(val)}
                    className={`rounded-lg py-1.5 text-[0.625rem] transition-colors ${
                      unlockDate === val
                        ? 'bg-accent font-medium text-accent-ink'
                        : 'bg-card text-ink-secondary hover:text-ink'
                    }`}
                  >
                    {p.label}
                  </button>
                );
              })}
            </div>
            <div className="flex min-w-0">
              <input
                type="date"
                min={tomorrowKey}
                value={unlockDate}
                onChange={(e) => setUnlockDate(e.target.value)}
                className="surface-control metric-num min-w-0 flex-1 px-3 py-2 text-xs"
              />
            </div>
          </div>

          <button
            type="button"
            onClick={handleSeal}
            disabled={!recorded || saving}
            className="theme-btn-primary flex w-full items-center justify-center gap-1.5 py-2.5 text-xs disabled:opacity-45"
          >
            {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Lock className="h-3.5 w-3.5" />}
            <span>{saving ? '封存中…' : '封存胶囊'}</span>
          </button>

          {message && (
            <p
              className={`rounded-lg px-3 py-2 ${
                message.type === 'ok' ? 'bg-ok/10 text-ok' : 'bg-danger/10 text-danger'
              }`}
            >
              {message.text}
            </p>
          )}
        </div>

        {/* 胶囊列表 */}
        <div className="space-y-2">
          <div className="meta-label text-[0.625rem] text-ink-muted">
            已封存的胶囊（{capsules.length}）
          </div>
          {sorted.length === 0 ? (
            <p className="py-4 text-center text-ink-muted">还没有胶囊。对未来的自己说点什么吧。</p>
          ) : (
            sorted.map((c) => {
              const days = daysUntilUnlock(c, todayKey);
              const locked = days > 0;
              return (
                <div key={c.id} className="space-y-2 rounded-xl bg-card-elevated p-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        {locked ? (
                          <Lock className="h-3.5 w-3.5 shrink-0 text-ink-muted" />
                        ) : (
                          <LockOpen className="h-3.5 w-3.5 shrink-0 text-accent" />
                        )}
                        <span className="truncate text-xs font-medium text-ink">{c.title}</span>
                      </div>
                      <div className="metric-num mt-0.5 text-[0.625rem] text-ink-muted">
                        录制于 {c.recordedDate} · {formatCapsuleDuration(c.durationSec)}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDelete(c)}
                      className={`shrink-0 p-1 text-[0.625rem] transition-colors ${
                        confirmDeleteId === c.id ? 'text-danger' : 'text-ink-muted hover:text-danger'
                      }`}
                      aria-label="删除胶囊"
                    >
                      {confirmDeleteId === c.id ? '再点确认' : <Trash2 className="h-3.5 w-3.5" />}
                    </button>
                  </div>

                  {locked ? (
                    <div className="flex items-center justify-between rounded-lg bg-bg/50 px-2.5 py-1.5 text-[0.6875rem] text-ink-secondary">
                      <span>已封存 · 暂时无法播放</span>
                      <span className="metric-num text-accent">
                        {days} 天后（{c.unlockDate}）
                      </span>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => handleTogglePlay(c)}
                      className="theme-btn-primary flex w-full items-center justify-center gap-1.5 py-2 text-[0.6875rem]"
                    >
                      {playingId === c.id ? (
                        <Pause className="h-3.5 w-3.5" />
                      ) : (
                        <Play className="h-3.5 w-3.5 translate-x-[1px]" />
                      )}
                      <span>
                        {playingId === c.id ? '暂停' : c.openedAt ? '再听一次' : '拆封并收听'}
                      </span>
                      {c.openedAt && <Check className="h-3 w-3 opacity-70" />}
                    </button>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>
    </SideDrawer>
  );
}
