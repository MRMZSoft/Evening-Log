import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  checkNativeTtsStatus,
  isDeviceInsightsAvailable,
  onNativeTtsEvent,
  speakNativeTts,
  stopNativeTts,
} from '@/services/deviceInsights';
import { resolveVoiceEngineChain } from '@/utils/audioSessionMachine';

// 统一语音播放 Hook：
// 1) 云端 / IndexedDB 缓存音频 (Blob) -> 原生 HTML5 Audio + 平滑音量淡入，返回真实异步 Promise 结果
// 2) Android 原生系统 TextToSpeech 桥接 -> 彻底解决 Android WebView speechSynthesis 无声问题
// 3) 浏览器原生 Web Speech API (TTS) -> 按句拆分顺序播报（规避 Chrome 长文本 ~15s 静默卡断）

export function splitSentencesForTts(text, maxLen = 75) {
  const clean = String(text || '').replace(/\s+/g, ' ').trim();
  if (!clean) return [];
  const rawParts = clean.match(/[^。！？；\n]+[。！？；\n]?/g) || [clean];
  const chunks = [];
  let buf = '';

  for (const part of rawParts) {
    const p = part.trim();
    if (!p) continue;
    if ((buf + p).length <= maxLen) {
      buf += p;
    } else {
      if (buf) chunks.push(buf);
      if (p.length <= maxLen) {
        buf = p;
      } else {
        const subParts = p.match(/[^，、,]+[，、,]?/g) || [p];
        let sub = '';
        for (const sp of subParts) {
          if ((sub + sp).length <= maxLen) {
            sub += sp;
          } else {
            if (sub) chunks.push(sub);
            sub = sp;
          }
        }
        buf = sub;
      }
    }
  }
  if (buf) chunks.push(buf);
  return chunks;
}

export function useSpeech({ rate = 0.95, voiceURI = '', cloudTtsReady = false, onComplete } = {}) {
  const isAndroidNative = isDeviceInsightsAvailable();
  const browserSupported =
    typeof window !== 'undefined' &&
    'speechSynthesis' in window &&
    'SpeechSynthesisUtterance' in window;

  const [voices, setVoices] = useState([]);
  const [nativeTtsStatus, setNativeTtsStatus] = useState({
    available: false,
    zhSupported: false,
    voiceCount: 0,
    engine: '',
    reason: '',
    checked: !isAndroidNative,
  });
  const [status, setStatus] = useState('idle'); // idle | playing | paused
  const [playingSource, setPlayingSource] = useState(null); // null | 'cloud' | 'native' | 'browser'
  const [charIndex, setCharIndex] = useState(0);

  const utteranceRef = useRef(null);
  const preRollRef = useRef(null);
  const speakSessionRef = useRef(0);
  const activeNativeUtteranceRef = useRef(null);
  const activeOnCompleteRef = useRef(null);
  const defaultOnCompleteRef = useRef(onComplete);
  useEffect(() => {
    defaultOnCompleteRef.current = onComplete;
  }, [onComplete]);

  // Native HTML5 Audio for Cloud / cached Blob (bypasses Huawei createMediaElementSource silence bug)
  const audioElRef = useRef(null);
  const audioUrlRef = useRef(null);
  const fadeTimersRef = useRef([]);

  const clearTimers = () => {
    if (preRollRef.current) {
      clearTimeout(preRollRef.current);
      preRollRef.current = null;
    }
    fadeTimersRef.current.forEach((t) => {
      clearTimeout(t);
      clearInterval(t);
    });
    fadeTimersRef.current = [];
  };

  const cleanupAudioEl = useCallback(() => {
    if (audioElRef.current) {
      audioElRef.current.pause();
      audioElRef.current.removeAttribute('src');
      audioElRef.current.onended = null;
      audioElRef.current.onerror = null;
      audioElRef.current = null;
    }
    if (audioUrlRef.current) {
      URL.revokeObjectURL(audioUrlRef.current);
      audioUrlRef.current = null;
    }
  }, []);

  const loadVoices = useCallback(() => {
    if (!browserSupported) return;
    const all = window.speechSynthesis.getVoices() || [];
    const zh = all.filter((v) => /^zh/i.test(v.lang) || /chinese|mandarin|中文|普通话/i.test(v.name));
    setVoices(zh.length > 0 ? zh : all.slice(0, 12));
  }, [browserSupported]);

  // Probe Android native TTS availability on mount & when returning to foreground
  const probeNativeTts = useCallback(async () => {
    if (!isAndroidNative) return;
    const res = await checkNativeTtsStatus();
    setNativeTtsStatus({ ...res, checked: true });
  }, [isAndroidNative]);

  useEffect(() => {
    if (!isAndroidNative) return undefined;
    probeNativeTts();
    const onVisible = () => {
      if (document.visibilityState === 'visible') probeNativeTts();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [isAndroidNative, probeNativeTts]);

  // Subscribe to Android native TTS lifecycle events
  useEffect(() => {
    if (!isAndroidNative) return undefined;
    return onNativeTtsEvent((ev) => {
      if (!ev?.utteranceId || ev.utteranceId !== activeNativeUtteranceRef.current) return;
      if (ev.type === 'start') {
        setStatus('playing');
      } else if (ev.type === 'done') {
        activeNativeUtteranceRef.current = null;
        setPlayingSource(null);
        setStatus('idle');
        const cb = activeOnCompleteRef.current ?? defaultOnCompleteRef.current;
        activeOnCompleteRef.current = null;
        cb?.();
      } else if (ev.type === 'error') {
        activeNativeUtteranceRef.current = null;
        activeOnCompleteRef.current = null;
        setPlayingSource(null);
        setStatus('idle');
      }
    });
  }, [isAndroidNative]);

  useEffect(() => {
    if (!browserSupported) return undefined;
    loadVoices();
    const handle = () => loadVoices();
    window.speechSynthesis.addEventListener?.('voiceschanged', handle);
    return () => {
      speakSessionRef.current += 1;
      window.speechSynthesis.removeEventListener?.('voiceschanged', handle);
      clearTimers();
      window.speechSynthesis.cancel();
      if (isAndroidNative) stopNativeTts();
      cleanupAudioEl();
    };
  }, [browserSupported, isAndroidNative, loadVoices, cleanupAudioEl]);

  const stop = useCallback(() => {
    speakSessionRef.current += 1;
    clearTimers();
    if (browserSupported) {
      window.speechSynthesis.cancel();
    }
    if (isAndroidNative && activeNativeUtteranceRef.current) {
      activeNativeUtteranceRef.current = null;
      stopNativeTts();
    }
    utteranceRef.current = null;
    activeOnCompleteRef.current = null;
    cleanupAudioEl();
    setPlayingSource(null);
    setStatus('idle');
    setCharIndex(0);
  }, [browserSupported, isAndroidNative, cleanupAudioEl]);

  // Play cached or freshly synthesized cloud Blob with real async result (handles autoplay block & corrupt audio)
  const playAudioBlob = useCallback(
    async (blob, overrideRate, { fadeInMs = 500, onComplete: callOnComplete } = {}) => {
      if (!blob || blob.size === 0) {
        return { ok: false, reason: 'corrupted', message: '音频缓存为空或已损坏' };
      }
      stop();
      const sessionId = speakSessionRef.current;
      activeOnCompleteRef.current = callOnComplete !== undefined ? callOnComplete : defaultOnCompleteRef.current;

      try {
        const url = URL.createObjectURL(blob);
        audioUrlRef.current = url;

        const audio = new Audio();
        audio.playsInline = true;
        audio.setAttribute('playsinline', '');
        audio.setAttribute('webkit-playsinline', '');
        audio.playbackRate = Math.min(2.0, Math.max(0.5, Number(overrideRate ?? rate) || 1));
        audio.volume = 0.01;
        audio.src = url;
        audioElRef.current = audio;

        audio.onended = () => {
          if (speakSessionRef.current !== sessionId) return;
          cleanupAudioEl();
          setPlayingSource(null);
          setStatus('idle');
          const cb = activeOnCompleteRef.current;
          activeOnCompleteRef.current = null;
          cb?.();
        };
        audio.onerror = () => {
          if (speakSessionRef.current !== sessionId) return;
          cleanupAudioEl();
          activeOnCompleteRef.current = null;
          setPlayingSource(null);
          setStatus('idle');
        };

        await audio.play();
        if (speakSessionRef.current !== sessionId || audioElRef.current !== audio) {
          audio.pause();
          return { ok: false, reason: 'cancelled', message: '播放已取消' };
        }

        setPlayingSource('cloud');
        setStatus('playing');

        const steps = Math.max(1, Math.round(fadeInMs / 35));
        let step = 0;
        const ramp = setInterval(() => {
          if (audioElRef.current !== audio) {
            clearInterval(ramp);
            return;
          }
          step += 1;
          audio.volume = Math.min(1, step / steps);
          if (step >= steps) clearInterval(ramp);
        }, 35);
        fadeTimersRef.current.push(ramp);

        return { ok: true };
      } catch (err) {
        if (speakSessionRef.current === sessionId) {
          cleanupAudioEl();
          activeOnCompleteRef.current = null;
          setPlayingSource(null);
          setStatus('idle');
        }
        const isAutoplay = err?.name === 'NotAllowedError';
        const isCorrupt = err?.name === 'NotSupportedError';
        return {
          ok: false,
          reason: isAutoplay ? 'autoplay-blocked' : isCorrupt ? 'corrupted' : 'play-error',
          message: isAutoplay
            ? '浏览器拦截了自动播放，请手动点击播放按钮收听'
            : isCorrupt
              ? '音频格式不受支持或缓存已损坏'
              : err?.message || '音频播放失败',
        };
      }
    },
    [rate, stop, cleanupAudioEl]
  );

  // Android native TextToSpeech playback (with preRoll so ambient audio ducks first)
  const speakNative = useCallback(
    async (text, overrideRate, { preRollMs = 420, onComplete: callOnComplete } = {}) => {
      if (!isAndroidNative || !text?.trim()) {
        return { ok: false, reason: 'unsupported', message: '非 Android 原生环境' };
      }
      stop();
      const sessionId = speakSessionRef.current;
      const resolvedRate = Math.min(2.0, Math.max(0.5, Number(overrideRate ?? rate) || 0.95));
      const uttId = `utt_${sessionId}_${Date.now()}`;
      activeNativeUtteranceRef.current = uttId;
      activeOnCompleteRef.current = callOnComplete !== undefined ? callOnComplete : defaultOnCompleteRef.current;

      setPlayingSource('native');
      setStatus('playing');

      if (preRollMs > 0) {
        await new Promise((resolve) => {
          preRollRef.current = setTimeout(resolve, preRollMs);
        });
      }
      if (speakSessionRef.current !== sessionId) {
        return { ok: false, reason: 'cancelled', message: '已取消' };
      }

      const res = await speakNativeTts({
        text,
        rate: resolvedRate,
        pitch: 1.0,
        utteranceId: uttId,
      });

      if (speakSessionRef.current !== sessionId) {
        stopNativeTts();
        return { ok: false, reason: 'cancelled', message: '已取消' };
      }

      if (!res?.started) {
        activeNativeUtteranceRef.current = null;
        activeOnCompleteRef.current = null;
        setPlayingSource(null);
        setStatus('idle');
        return {
          ok: false,
          reason: 'native-tts-failed',
          message: res?.reason || '系统原生语音引擎启动失败',
        };
      }

      return { ok: true, engine: 'native' };
    },
    [isAndroidNative, rate, stop]
  );

  // Browser Web Speech API: sentence-chunked queue + pre-roll
  const speakBrowser = useCallback(
    (text, overrideRate, overrideVoiceURI, { preRollMs = 500, onComplete: callOnComplete } = {}) => {
      if (!browserSupported || !text?.trim()) {
        return { ok: false, reason: 'unsupported', message: '当前浏览器不支持系统朗读' };
      }
      stop();

      const sessionId = speakSessionRef.current;
      const chunks = splitSentencesForTts(text);
      if (chunks.length === 0) return { ok: false, reason: 'empty', message: '播报文本为空' };

      activeOnCompleteRef.current = callOnComplete !== undefined ? callOnComplete : defaultOnCompleteRef.current;
      const resolvedRate = Math.min(2, Math.max(0.5, Number(overrideRate ?? rate) || 0.95));
      const allVoices = window.speechSynthesis.getVoices() || [];
      const targetURI = overrideVoiceURI ?? voiceURI;
      const chosen =
        allVoices.find((v) => v.voiceURI === targetURI) ||
        allVoices.find((v) => /^zh[-_]CN/i.test(v.lang)) ||
        allVoices.find((v) => /^zh/i.test(v.lang));

      let idx = 0;
      let offsetChars = 0;

      const speakNextChunk = () => {
        if (speakSessionRef.current !== sessionId) return;
        if (idx >= chunks.length) {
          utteranceRef.current = null;
          setPlayingSource(null);
          setStatus('idle');
          setCharIndex(0);
          const cb = activeOnCompleteRef.current;
          activeOnCompleteRef.current = null;
          cb?.();
          return;
        }

        const chunk = chunks[idx];
        const utter = new SpeechSynthesisUtterance(chunk);
        utter.lang = 'zh-CN';
        utter.rate = resolvedRate;
        utter.pitch = 1;
        utter.volume = 0.94;
        if (chosen) utter.voice = chosen;

        utter.onstart = () => {
          if (speakSessionRef.current === sessionId) setStatus('playing');
        };
        utter.onpause = () => {
          if (speakSessionRef.current === sessionId) setStatus('paused');
        };
        utter.onresume = () => {
          if (speakSessionRef.current === sessionId) setStatus('playing');
        };
        utter.onboundary = (e) => {
          if (speakSessionRef.current === sessionId && typeof e.charIndex === 'number') {
            setCharIndex(offsetChars + e.charIndex);
          }
        };
        utter.onend = () => {
          if (speakSessionRef.current !== sessionId) return;
          offsetChars += chunk.length;
          idx += 1;
          speakNextChunk();
        };
        utter.onerror = () => {
          if (speakSessionRef.current !== sessionId) return;
          utteranceRef.current = null;
          activeOnCompleteRef.current = null;
          setPlayingSource(null);
          setStatus('idle');
        };

        utteranceRef.current = utter;
        window.speechSynthesis.speak(utter);
      };

      setPlayingSource('browser');
      setStatus('playing');
      preRollRef.current = setTimeout(speakNextChunk, preRollMs);
      return { ok: true, engine: 'browser' };
    },
    [browserSupported, rate, voiceURI, stop]
  );

  // Unified local speech entry: prefers Android native TTS on Android, else browser Web Speech
  const speak = useCallback(
    async (text, overrideRate, overrideVoiceURI, options = {}) => {
      if (isAndroidNative && nativeTtsStatus.available && nativeTtsStatus.zhSupported) {
        const res = await speakNative(text, overrideRate, options);
        if (res.ok || res.reason === 'cancelled') return res;
      }
      if (browserSupported && (!isAndroidNative || voices.length > 0)) {
        return speakBrowser(text, overrideRate, overrideVoiceURI, options);
      }
      if (isAndroidNative) {
        // Attempt native TTS directly once in case status probe had not finished yet
        const res = await speakNative(text, overrideRate, options);
        if (res.ok || res.reason === 'cancelled') return res;
        return res;
      }
      return {
        ok: false,
        reason: 'no-engine',
        message: '当前设备暂无可用语音引擎，请在设置中接入云端 TTS。',
      };
    },
    [isAndroidNative, nativeTtsStatus, browserSupported, voices.length, speakNative, speakBrowser]
  );

  const setPlaybackRate = useCallback((newRate) => {
    if (audioElRef.current) {
      audioElRef.current.playbackRate = Math.min(2.0, Math.max(0.5, Number(newRate) || 1));
    }
  }, []);

  const togglePause = useCallback(
    async (fallbackText, fallbackBlob) => {
      if (playingSource === 'cloud' && audioElRef.current) {
        if (status === 'playing') {
          audioElRef.current.pause();
          setStatus('paused');
        } else if (status === 'paused') {
          const audio = audioElRef.current;
          audio.volume = 0.05;
          let step = 0;
          const ramp = setInterval(() => {
            if (audioElRef.current !== audio) {
              clearInterval(ramp);
              return;
            }
            step += 1;
            audio.volume = Math.min(1, 0.05 + 0.95 * (step / 10));
            if (step >= 10) clearInterval(ramp);
          }, 35);
          fadeTimersRef.current.push(ramp);
          try {
            await audio.play();
            setStatus('playing');
          } catch {
            setStatus('paused');
          }
        }
        return;
      }

      if (playingSource === 'native') {
        // Android TextToSpeech does not support native pause/resume -> stop cleanly
        stop();
        return;
      }

      if (browserSupported && playingSource === 'browser') {
        if (status === 'playing') {
          window.speechSynthesis.pause();
          setStatus('paused');
        } else if (status === 'paused') {
          window.speechSynthesis.resume();
          setStatus('playing');
        }
        return;
      }

      if (fallbackBlob) {
        await playAudioBlob(fallbackBlob);
      } else if (fallbackText?.trim()) {
        await speak(fallbackText);
      }
    },
    [playingSource, status, browserSupported, stop, playAudioBlob, speak]
  );

  const fadeOutAndPause = useCallback(
    (fadeMs = 650) => {
      clearTimers();
      if (playingSource === 'cloud' && audioElRef.current) {
        const audio = audioElRef.current;
        const startVol = audio.volume;
        const steps = 10;
        let step = 0;
        const ramp = setInterval(() => {
          if (audioElRef.current !== audio) {
            clearInterval(ramp);
            return;
          }
          step += 1;
          audio.volume = Math.max(0, startVol * (1 - step / steps));
          if (step >= steps) {
            clearInterval(ramp);
            audio.pause();
            setStatus('paused');
          }
        }, Math.max(25, Math.round(fadeMs / steps)));
        fadeTimersRef.current.push(ramp);
        return;
      }

      if (playingSource === 'native') {
        stop();
        return;
      }

      if (browserSupported && playingSource === 'browser') {
        if (status === 'playing') {
          window.speechSynthesis.pause();
          setStatus('paused');
        }
      }
    },
    [playingSource, status, browserSupported, stop]
  );

  const engineInfo = useMemo(
    () =>
      resolveVoiceEngineChain({
        isAndroidNative,
        nativeTtsStatus,
        cloudTtsReady,
        browserSpeechSupported: browserSupported,
        browserVoiceCount: voices.length,
      }),
    [isAndroidNative, nativeTtsStatus, cloudTtsReady, browserSupported, voices.length]
  );

  return {
    supported: engineInfo.available,
    browserSupported,
    nativeTtsStatus,
    engineInfo,
    voices,
    status,
    playingSource,
    charIndex,
    speak,
    speakNative,
    speakBrowser,
    playAudioBlob,
    setPlaybackRate,
    fadeOutAndPause,
    stop,
    togglePause,
    probeNativeTts,
  };
}
