import React, { createContext, useCallback, useContext, useMemo, useRef, useState } from 'react';
import { useSpeech } from '@/hooks/useSpeech';
import { useAmbientAudio } from '@/hooks/useAmbientAudio';
import { createAudioSessionMachine } from '@/utils/audioSessionMachine';

// 全局统一音频会话控制器（AudioProvider）：
// 合并 BroadcastView、SettingsView 试听、AboutDrawer 彩蛋与 CapsuleDrawer 胶囊的所有音频通道，
// 通过单调递增 sessionToken + AbortController + 互斥回调消除多入口竞态与切页误打断。

const AudioSessionContext = createContext(null);

export function AudioProvider({
  ttsRate = 0.95,
  ttsVoiceURI = '',
  cloudTtsReady = false,
  ambientConfig,
  onDisableAmbient,
  onBroadcastListened,
  children,
}) {
  const machineRef = useRef(null);
  if (!machineRef.current) {
    machineRef.current = createAudioSessionMachine();
  }
  const externalStoppersRef = useRef(new Map()); // owner -> () => void
  const [activeOwner, setActiveOwner] = useState(null);

  const handleSpeechComplete = useCallback(() => {
    const current = machineRef.current.getState();
    if (current.owner === 'broadcast') {
      onBroadcastListened?.();
    }
    machineRef.current.releaseSession(current.token);
    setActiveOwner(null);
  }, [onBroadcastListened]);

  const speech = useSpeech({
    rate: ttsRate,
    voiceURI: ttsVoiceURI,
    cloudTtsReady,
    onComplete: handleSpeechComplete,
  });

  const ambient = useAmbientAudio({
    enabled: Boolean(ambientConfig?.enabled),
    type: ambientConfig?.type || 'rain',
    volume: ambientConfig?.volume ?? 0.2,
    timerMinutes: ambientConfig?.timerMinutes ?? 0,
    isVoiceActive: speech.status === 'playing',
    onTimerEnd: onDisableAmbient,
  });

  const registerExternalStopper = useCallback((owner, stopFn) => {
    if (!owner || typeof stopFn !== 'function') return () => {};
    externalStoppersRef.current.set(owner, stopFn);
    return () => {
      if (externalStoppersRef.current.get(owner) === stopFn) {
        externalStoppersRef.current.delete(owner);
      }
    };
  }, []);

  const stopOtherExternalPlayers = useCallback((exceptOwner = null) => {
    for (const [owner, stopFn] of externalStoppersRef.current.entries()) {
      if (owner !== exceptOwner) {
        try {
          stopFn();
        } catch {
          // ignore
        }
      }
    }
  }, []);

  // 发起新的音频会话（自动中止上一个未完成的异步合成，并优雅停止其他互斥通道）
  const beginSession = useCallback(
    (owner, { withAbort = false, pauseAmbient = false, stopSpeech = true } = {}) => {
      stopOtherExternalPlayers(owner);
      if (stopSpeech) {
        speech.stop();
      }
      if (pauseAmbient) {
        onDisableAmbient?.();
      }
      const res = machineRef.current.beginSession(owner, { withAbort });
      setActiveOwner(owner);
      return res;
    },
    [speech, stopOtherExternalPlayers, onDisableAmbient]
  );

  const isSessionCurrent = useCallback((token) => {
    return machineRef.current.isCurrent(token);
  }, []);

  const releaseSession = useCallback((token) => {
    if (machineRef.current.releaseSession(token)) {
      setActiveOwner(null);
    }
  }, []);

  const stopAllAudio = useCallback(
    ({ keepAmbient = false } = {}) => {
      machineRef.current.abortAll();
      setActiveOwner(null);
      stopOtherExternalPlayers(null);
      speech.stop();
      if (!keepAmbient) {
        onDisableAmbient?.();
      }
    },
    [speech, stopOtherExternalPlayers, onDisableAmbient]
  );

  const value = useMemo(
    () => ({
      speech,
      ambient,
      activeOwner,
      beginSession,
      isSessionCurrent,
      releaseSession,
      stopAllAudio,
      registerExternalStopper,
    }),
    [
      speech,
      ambient,
      activeOwner,
      beginSession,
      isSessionCurrent,
      releaseSession,
      stopAllAudio,
      registerExternalStopper,
    ]
  );

  return (
    <AudioSessionContext.Provider value={value}>
      {children}
    </AudioSessionContext.Provider>
  );
}

export function useAudioSession() {
  const ctx = useContext(AudioSessionContext);
  if (!ctx) {
    throw new Error('useAudioSession must be used within AudioProvider');
  }
  return ctx;
}
