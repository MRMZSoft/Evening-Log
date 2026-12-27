import { useCallback, useEffect, useRef, useState } from 'react';

// 统一语音播放 Hook：
// 1) 云端 / IndexedDB 缓存音频 (Blob) -> Web Audio GainNode 实现真正 0.5 秒平滑淡入
// 2) 浏览器原生 Web Speech API (TTS) -> 按句拆分顺序播报（规避 Chrome 长文本 ~15s 静默卡断问题），启动前 0.5 秒缓冲让环境音先压低

function splitSentencesForTts(text, maxLen = 75) {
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
        // Fallback split on commas if a single sentence is unusually long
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

export function useSpeech({ rate = 0.95, voiceURI = '' } = {}) {
  const supported =
    typeof window !== 'undefined' &&
    'speechSynthesis' in window &&
    'SpeechSynthesisUtterance' in window;

  const [voices, setVoices] = useState([]);
  const [status, setStatus] = useState('idle'); // idle | playing | paused
  const [playingSource, setPlayingSource] = useState(null); // null | 'browser' | 'cloud'
  const [charIndex, setCharIndex] = useState(0);

  const utteranceRef = useRef(null);
  const preRollRef = useRef(null);
  const speakSessionRef = useRef(0);

  // Cloud / cached Blob playback via Web Audio for true 0.5s fade-in
  const audioElRef = useRef(null);
  const audioCtxRef = useRef(null);
  const audioSourceRef = useRef(null);
  const audioGainRef = useRef(null);
  const audioUrlRef = useRef(null);
  const fadeTimersRef = useRef([]);

  const clearTimers = () => {
    if (preRollRef.current) {
      clearTimeout(preRollRef.current);
      preRollRef.current = null;
    }
    fadeTimersRef.current.forEach((t) => clearTimeout(t));
    fadeTimersRef.current = [];
  };

  const cleanupAudioEl = useCallback(() => {
    if (audioElRef.current) {
      audioElRef.current.pause();
      audioElRef.current.src = '';
      audioElRef.current.onended = null;
      audioElRef.current.onerror = null;
      audioElRef.current = null;
    }
    if (audioSourceRef.current) {
      try {
        audioSourceRef.current.disconnect();
      } catch {
        // ignore
      }
      audioSourceRef.current = null;
    }
    if (audioGainRef.current) {
      try {
        audioGainRef.current.disconnect();
      } catch {
        // ignore
      }
      audioGainRef.current = null;
    }
    if (audioUrlRef.current) {
      URL.revokeObjectURL(audioUrlRef.current);
      audioUrlRef.current = null;
    }
  }, []);

  const loadVoices = useCallback(() => {
    if (!supported) return;
    const all = window.speechSynthesis.getVoices() || [];
    const zh = all.filter((v) => /^zh/i.test(v.lang) || /chinese|mandarin|中文|普通话/i.test(v.name));
    setVoices(zh.length > 0 ? zh : all.slice(0, 12));
  }, [supported]);

  useEffect(() => {
    if (!supported) return undefined;
    loadVoices();
    const handle = () => loadVoices();
    window.speechSynthesis.addEventListener?.('voiceschanged', handle);
    return () => {
      speakSessionRef.current += 1;
      window.speechSynthesis.removeEventListener?.('voiceschanged', handle);
      clearTimers();
      window.speechSynthesis.cancel();
      cleanupAudioEl();
      if (audioCtxRef.current) {
        audioCtxRef.current.close().catch(() => {});
        audioCtxRef.current = null;
      }
    };
  }, [supported, loadVoices, cleanupAudioEl]);

  const stop = useCallback(() => {
    speakSessionRef.current += 1;
    clearTimers();
    if (supported) {
      window.speechSynthesis.cancel();
    }
    utteranceRef.current = null;
    cleanupAudioEl();
    setPlayingSource(null);
    setStatus('idle');
    setCharIndex(0);
  }, [supported, cleanupAudioEl]);

  // Play cached or freshly synthesized cloud Blob with true 0.5s smooth fade-in
  const playAudioBlob = useCallback(
    (blob, overrideRate, { fadeInMs = 500 } = {}) => {
      if (!blob) return false;
      stop();

      try {
        const url = URL.createObjectURL(blob);
        audioUrlRef.current = url;

        const audio = new Audio(url);
        audio.playbackRate = Math.min(2.0, Math.max(0.5, Number(overrideRate ?? rate) || 1));
        audioElRef.current = audio;

        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (AudioCtx) {
          if (!audioCtxRef.current) {
            audioCtxRef.current = new AudioCtx();
          }
          const ctx = audioCtxRef.current;
          if (ctx.state === 'suspended') {
            ctx.resume().catch(() => {});
          }
          const source = ctx.createMediaElementSource(audio);
          const gain = ctx.createGain();
          gain.gain.setValueAtTime(0.001, ctx.currentTime);
          gain.gain.linearRampToValueAtTime(1.0, ctx.currentTime + fadeInMs / 1000);
          source.connect(gain);
          gain.connect(ctx.destination);
          audioSourceRef.current = source;
          audioGainRef.current = gain;
        } else {
          audio.volume = 0;
          const steps = 10;
          for (let i = 1; i <= steps; i += 1) {
            const t = setTimeout(() => {
              if (audioElRef.current === audio) {
                audio.volume = i / steps;
              }
            }, (fadeInMs / steps) * i);
            fadeTimersRef.current.push(t);
          }
        }

        audio.onended = () => {
          cleanupAudioEl();
          setPlayingSource(null);
          setStatus('idle');
        };
        audio.onerror = () => {
          cleanupAudioEl();
          setPlayingSource(null);
          setStatus('idle');
        };

        setPlayingSource('cloud');
        setStatus('playing');
        audio.play().catch(() => {
          cleanupAudioEl();
          setPlayingSource(null);
          setStatus('idle');
        });
        return true;
      } catch {
        stop();
        return false;
      }
    },
    [rate, stop, cleanupAudioEl]
  );

  // Browser Web Speech API: sentence-chunked queue + 0.5s pre-roll so ambient ducks first
  const speak = useCallback(
    (text, overrideRate, overrideVoiceURI, { preRollMs = 500 } = {}) => {
      if (!supported || !text?.trim()) return;
      stop();

      const sessionId = speakSessionRef.current;
      const chunks = splitSentencesForTts(text);
      if (chunks.length === 0) return;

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
          setPlayingSource(null);
          setStatus('idle');
        };

        utteranceRef.current = utter;
        window.speechSynthesis.speak(utter);
      };

      setPlayingSource('browser');
      setStatus('playing');
      preRollRef.current = setTimeout(speakNextChunk, preRollMs);
    },
    [supported, rate, voiceURI, stop]
  );

  const setPlaybackRate = useCallback((newRate) => {
    if (audioElRef.current) {
      audioElRef.current.playbackRate = Math.min(2.0, Math.max(0.5, Number(newRate) || 1));
    }
  }, []);

  const togglePause = useCallback(
    (fallbackText, fallbackBlob) => {
      if (playingSource === 'cloud' && audioElRef.current) {
        if (status === 'playing') {
          audioElRef.current.pause();
          setStatus('paused');
        } else if (status === 'paused') {
          if (audioCtxRef.current && audioGainRef.current) {
            const now = audioCtxRef.current.currentTime;
            audioGainRef.current.gain.cancelScheduledValues(now);
            audioGainRef.current.gain.setValueAtTime(0.05, now);
            audioGainRef.current.gain.linearRampToValueAtTime(1.0, now + 0.35);
          } else {
            audioElRef.current.volume = 1.0;
          }
          audioElRef.current.play().catch(() => {});
          setStatus('playing');
        }
        return;
      }

      if (supported && playingSource === 'browser') {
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
        playAudioBlob(fallbackBlob);
      } else if (fallbackText?.trim() && supported) {
        speak(fallbackText);
      }
    },
    [playingSource, status, supported, playAudioBlob, speak]
  );

  const fadeOutAndPause = useCallback(
    (fadeMs = 650) => {
      clearTimers();
      if (playingSource === 'cloud' && audioElRef.current) {
        const audio = audioElRef.current;
        if (audioCtxRef.current && audioGainRef.current) {
          const now = audioCtxRef.current.currentTime;
          audioGainRef.current.gain.cancelScheduledValues(now);
          audioGainRef.current.gain.setValueAtTime(
            Math.max(0.001, audioGainRef.current.gain.value),
            now
          );
          audioGainRef.current.gain.linearRampToValueAtTime(0.001, now + fadeMs / 1000);
        } else {
          const startVol = audio.volume;
          const steps = 8;
          for (let i = 1; i <= steps; i += 1) {
            const t = setTimeout(() => {
              if (audioElRef.current === audio) {
                audio.volume = Math.max(0, startVol * (1 - i / steps));
              }
            }, (fadeMs / steps) * i);
            fadeTimersRef.current.push(t);
          }
        }
        const stopT = setTimeout(() => {
          if (audioElRef.current === audio) {
            audio.pause();
            setStatus('paused');
          }
        }, fadeMs + 30);
        fadeTimersRef.current.push(stopT);
        return;
      }

      if (supported && playingSource === 'browser') {
        if (status === 'playing') {
          window.speechSynthesis.pause();
          setStatus('paused');
        }
      }
    },
    [playingSource, status, supported]
  );

  return {
    supported,
    voices,
    status,
    playingSource,
    charIndex,
    speak,
    playAudioBlob,
    setPlaybackRate,
    fadeOutAndPause,
    stop,
    togglePause,
  };
}
