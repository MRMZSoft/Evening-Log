import React, { useEffect, useRef, useState } from 'react';
import { Heart, Music, Pause, Play, Sparkles } from 'lucide-react';
import { SideDrawer } from '@/components/ui/SideDrawer';
import { RhodesMark } from '@/components/ui/RhodesMark';
import { useAudioSession } from '@/contexts/AudioContext';
import {
  APP_AUTHOR_NAME,
  APP_DISPLAY_NAME,
  APP_ORG_NAME,
  APP_REPO_URL,
  APP_VERSION,
} from '@/constants/appInfo';
import { hapticTap } from '@/utils/haptics';
import rhodesBgmUrl from '@/assets/audio/rhodes-easter-egg.mp3';

export function AboutDrawer({
  open,
  onClose,
  theme,
  easterEggUnlocked,
  onUnlockEasterEgg,
  onPauseAmbientForAbout,
  onOpenMedalDevLab,
}) {
  const { beginSession, registerExternalStopper } = useAudioSession();
  const isPrts = theme === 'prts';
  const [aboutPlaying, setAboutPlaying] = useState(false);
  const [unlockToast, setUnlockToast] = useState(false);
  const [devTapRemain, setDevTapRemain] = useState(0);
  const aboutAudioRef = useRef(null);
  const devTapRef = useRef({ count: 0, lastAt: 0 });

  const handleVersionSecretTap = () => {
    const now = Date.now();
    const nextCount = now - devTapRef.current.lastAt > 2500 ? 1 : devTapRef.current.count + 1;
    devTapRef.current = { count: nextCount, lastAt: now };

    if (nextCount >= 7) {
      devTapRef.current = { count: 0, lastAt: 0 };
      setDevTapRemain(0);
      hapticTap();
      stopAboutAudio();
      onOpenMedalDevLab?.();
      return;
    }

    if (nextCount >= 3) {
      setDevTapRemain(7 - nextCount);
    } else {
      setDevTapRemain(0);
    }
  };

  const stopAboutAudio = React.useCallback(() => {
    if (aboutAudioRef.current) {
      aboutAudioRef.current.pause();
      aboutAudioRef.current.currentTime = 0;
    }
    setAboutPlaying(false);
  }, []);

  useEffect(() => registerExternalStopper('about', stopAboutAudio), [registerExternalStopper, stopAboutAudio]);

  useEffect(() => {
    if (!open) {
      stopAboutAudio();
      setUnlockToast(false);
      setDevTapRemain(0);
      devTapRef.current = { count: 0, lastAt: 0 };
    }
  }, [open, stopAboutAudio]);

  useEffect(() => {
    return () => {
      if (aboutAudioRef.current) {
        aboutAudioRef.current.pause();
        aboutAudioRef.current.src = '';
        aboutAudioRef.current = null;
      }
    };
  }, []);

  const handleClose = () => {
    stopAboutAudio();
    onClose();
  };

  const handleToggleAboutAudio = () => {
    if (!aboutAudioRef.current) {
      const audio = new Audio(rhodesBgmUrl);
      audio.loop = true;
      audio.volume = 0.65;
      audio.onended = () => setAboutPlaying(false);
      aboutAudioRef.current = audio;
    }

    if (aboutPlaying) {
      aboutAudioRef.current.pause();
      setAboutPlaying(false);
      return;
    }

    beginSession('about', { pauseAmbient: true, stopSpeech: true });
    onPauseAmbientForAbout?.();
    aboutAudioRef.current.play().catch(() => {});
    setAboutPlaying(true);

    if (!easterEggUnlocked) {
      onUnlockEasterEgg?.();
    }
    setUnlockToast(true);
  };

  return (
    <SideDrawer
      open={open}
      onClose={handleClose}
      title="关于本软件"
      subtitle={isPrts ? `ABOUT · v${APP_VERSION}` : `v${APP_VERSION}`}
    >
      <div className="space-y-5 text-xs">
        <div className="flex flex-col items-center gap-2.5 rounded-2xl bg-card-elevated/60 px-4 py-5 text-center">
          {isPrts ? (
            <RhodesMark size={40} />
          ) : (
            <div className="flex h-11 w-11 items-center justify-center rounded-full bg-accent-soft text-accent">
              <Music className="h-5 w-5" />
            </div>
          )}
          <div className="text-sm font-semibold text-ink">{APP_DISPLAY_NAME}</div>
          <button
            type="button"
            onClick={handleVersionSecretTap}
            className="metric-num cursor-default select-none text-[0.6875rem] text-accent"
          >
            v{APP_VERSION} · MIT License
          </button>
          {devTapRemain > 0 && (
            <div className="metric-num text-[0.625rem] text-ink-muted">
              再连续点击 {devTapRemain} 次进入开发者测试台
            </div>
          )}
          <p className="leading-relaxed text-ink-secondary">
            作者 {APP_AUTHOR_NAME} · 现由 {APP_ORG_NAME} 持续维护
          </p>
        </div>

        <div className="space-y-2 rounded-2xl bg-card-elevated/45 p-4 text-xs leading-relaxed">
          <div className="flex items-center justify-between gap-2">
            <span className="text-ink-muted">维护组织</span>
            <a
              href={APP_REPO_URL}
              target="_blank"
              rel="noreferrer"
              className="metric-num text-accent hover:underline"
            >
              {APP_ORG_NAME} / Evening-Log
            </a>
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="text-ink-muted">作者邮箱</span>
            <span className="metric-num select-all text-ink">sde123dtgf@gmail.com</span>
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="text-ink-muted">QQ</span>
            <span className="metric-num select-all text-ink">2767929408</span>
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="text-ink-muted">明日方舟 UID</span>
            <span className="metric-num select-all text-accent">511253794</span>
          </div>
        </div>

        <div className="space-y-1.5 text-center leading-relaxed text-ink-secondary">
          <p>致谢:默然茂芝(MRMZ)</p>
          <p>制作不易，喜欢的话可以点个 Star 支持哦！</p>
          <p className="inline-flex items-center justify-center gap-1 text-accent">
            <Heart className="h-3.5 w-3.5 fill-current" />
            <span>凯尔希我喜欢你。</span>
          </p>
        </div>

        <div className="space-y-3 border-t border-line-subtle pt-4">
          <button
            type="button"
            onClick={handleToggleAboutAudio}
            className="theme-btn-primary flex w-full items-center justify-center gap-2 py-3 text-xs"
          >
            {aboutPlaying ? (
              <>
                <Pause className="h-4 w-4" />
                <span>暂停播放</span>
              </>
            ) : (
              <>
                <Play className="h-4 w-4 translate-x-[1px]" />
                <span>{easterEggUnlocked ? '播放：罗德岛伴你前行' : '播放一段旋律'}</span>
              </>
            )}
          </button>

          {unlockToast && (
            <div className="animate-soft-in flex items-start gap-2 rounded-xl bg-accent-soft px-3.5 py-3 text-xs leading-relaxed text-accent">
              <Sparkles className="mt-0.5 h-4 w-4 shrink-0" />
              <div>
                <div className="font-medium">解锁了新的音乐：罗德岛伴你前行</div>
                <div className="mt-0.5 text-[0.6875rem] text-ink-secondary">
                  已收录至播报页助眠环境音。
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </SideDrawer>
  );
}
