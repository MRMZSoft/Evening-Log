import { useCallback, useEffect, useRef, useState } from 'react';
import rhodesBgmUrl from '../assets/audio/rhodes-easter-egg.mp3';

// 纯 Web Audio API 本地合成 3 种助眠环境音，无需外部音频文件
// 支持人声避让 (Audio Ducking)：播报时平滑压低至 17%，结束 2 秒后平滑回升；支持定时渐弱关闭。

function createNoiseBuffer(ctx, mode = 'pink', duration = 4) {
  const sampleRate = ctx.sampleRate;
  const length = sampleRate * duration;
  const buffer = ctx.createBuffer(1, length, sampleRate);
  const data = buffer.getChannelData(0);

  if (mode === 'pink') {
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
    for (let i = 0; i < length; i += 1) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.969 * b2 + white * 0.153852;
      b3 = 0.8665 * b3 + white * 0.3104856;
      b4 = 0.55 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.016898;
      data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.04;
      b6 = white * 0.115926;
    }
  } else {
    // Warm brown noise
    let last = 0;
    for (let i = 0; i < length; i += 1) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.02 * white) / 1.02;
      data[i] = last * 1.4;
    }
  }

  return buffer;
}

function buildAmbientGraph(ctx, type, outputGain) {
  const stoppers = [];

  if (type === 'rhodes-bgm') {
    // 彩蛋音乐：罗德岛伴你前行（走同一条 Web Audio GainNode，无缝支持人声避让与定时渐弱）
    const audio = new Audio(rhodesBgmUrl);
    audio.loop = true;
    audio.preload = 'auto';

    const source = ctx.createMediaElementSource(audio);
    const trackGain = ctx.createGain();
    trackGain.gain.value = 0.85;
    source.connect(trackGain);
    trackGain.connect(outputGain);

    audio.play().catch(() => {});

    stoppers.push(() => {
      try {
        audio.pause();
        audio.currentTime = 0;
        audio.src = '';
        source.disconnect();
        trackGain.disconnect();
      } catch {}
    });
    return () => stoppers.forEach((fn) => fn());
  }

  if (type === 'rain') {
    // 隔窗远雨：用深暖粉棕混合噪 + 双阶低通，去掉刺耳高频嘶声
    const src = ctx.createBufferSource();
    src.buffer = createNoiseBuffer(ctx, 'brown', 6);
    src.loop = true;

    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 95;

    const lp1 = ctx.createBiquadFilter();
    lp1.type = 'lowpass';
    lp1.frequency.value = 680;
    lp1.Q.value = 0.45;

    const lp2 = ctx.createBiquadFilter();
    lp2.type = 'lowpass';
    lp2.frequency.value = 920;
    lp2.Q.value = 0.35;

    const gain = ctx.createGain();
    gain.gain.value = 0.42;

    // 极缓慢的微风起伏
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.065;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 110;
    lfo.connect(lfoGain);
    lfoGain.connect(lp1.frequency);

    src.connect(hp);
    hp.connect(lp1);
    lp1.connect(lp2);
    lp2.connect(gain);
    gain.connect(outputGain);

    src.start();
    lfo.start();
    stoppers.push(() => {
      try { src.stop(); } catch {}
      try { lfo.stop(); } catch {}
    });
  } else if (type === 'bridge') {
    // 罗德岛舰桥低频引擎嗡鸣：温暖低频谐波 + 极轻柔舱内通风底噪
    const masterDrone = ctx.createGain();
    masterDrone.gain.value = 0.36;
    masterDrone.connect(outputGain);

    const freqs = [
      { f: 48, type: 'sine', g: 0.55 },
      { f: 72, type: 'triangle', g: 0.14 },
      { f: 96, type: 'sine', g: 0.06 },
    ];
    const lpDrone = ctx.createBiquadFilter();
    lpDrone.type = 'lowpass';
    lpDrone.frequency.value = 155;
    lpDrone.connect(masterDrone);

    freqs.forEach(({ f, type: wave, g }) => {
      const osc = ctx.createOscillator();
      osc.type = wave;
      osc.frequency.value = f;
      const og = ctx.createGain();
      og.gain.value = g;
      osc.connect(og);
      og.connect(lpDrone);
      osc.start();
      stoppers.push(() => {
        try { osc.stop(); } catch {}
      });
    });

    // Subtle slow cabin breathing LFO
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.055;
    const lfoG = ctx.createGain();
    lfoG.gain.value = 0.055;
    lfo.connect(lfoG);
    lfoG.connect(masterDrone.gain);
    lfo.start();
    stoppers.push(() => {
      try { lfo.stop(); } catch {}
    });

    // Ultra-soft ventilation brown noise
    const air = ctx.createBufferSource();
    air.buffer = createNoiseBuffer(ctx, 'brown', 5);
    air.loop = true;
    const airLp = ctx.createBiquadFilter();
    airLp.type = 'lowpass';
    airLp.frequency.value = 210;
    const airG = ctx.createGain();
    airG.gain.value = 0.12;
    air.connect(airLp);
    airLp.connect(airG);
    airG.connect(outputGain);
    air.start();
    stoppers.push(() => {
      try { air.stop(); } catch {}
    });
  } else {
    // 深夜微弱电台底噪：低音量暖棕噪 + 柔和低通，避开人耳敏感的 1k-2k 频段
    const src = ctx.createBufferSource();
    src.buffer = createNoiseBuffer(ctx, 'brown', 5);
    src.loop = true;

    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 110;

    const lp1 = ctx.createBiquadFilter();
    lp1.type = 'lowpass';
    lp1.frequency.value = 460;
    lp1.Q.value = 0.5;

    const lp2 = ctx.createBiquadFilter();
    lp2.type = 'lowpass';
    lp2.frequency.value = 620;

    const g = ctx.createGain();
    g.gain.value = 0.22;

    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.14;
    const lfoG = ctx.createGain();
    lfoG.gain.value = 55;
    lfo.connect(lfoG);
    lfoG.connect(lp1.frequency);

    src.connect(hp);
    hp.connect(lp1);
    lp1.connect(lp2);
    lp2.connect(g);
    g.connect(outputGain);

    src.start();
    lfo.start();
    stoppers.push(() => {
      try { src.stop(); } catch {}
      try { lfo.stop(); } catch {}
    });
  }

  return () => stoppers.forEach((fn) => fn());
}

export function useAmbientAudio({
  enabled,
  type = 'rain',
  volume = 0.35,
  timerMinutes = 0,
  isVoiceActive = false,
  onTimerEnd,
}) {
  const ctxRef = useRef(null);
  const gainRef = useRef(null);
  const stopGraphRef = useRef(null);
  const pendingFadeStopTimerRef = useRef(null);
  const pendingFadeStopperRef = useRef(null);
  const unduckTimerRef = useRef(null);
  const prevVoiceActiveRef = useRef(false);
  const [remainingSec, setRemainingSec] = useState(0);
  const [isDucking, setIsDucking] = useState(false);

  const flushPendingFadeStop = useCallback(() => {
    if (pendingFadeStopTimerRef.current) {
      clearTimeout(pendingFadeStopTimerRef.current);
      pendingFadeStopTimerRef.current = null;
    }
    if (pendingFadeStopperRef.current) {
      const fn = pendingFadeStopperRef.current;
      pendingFadeStopperRef.current = null;
      fn();
    }
  }, []);

  const ensureContext = useCallback(() => {
    if (typeof window === 'undefined') return null;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;
    if (!ctxRef.current) {
      ctxRef.current = new AudioCtx();
    }
    if (ctxRef.current.state === 'suspended') {
      ctxRef.current.resume().catch(() => {});
    }
    return ctxRef.current;
  }, []);

  const stopAmbientImmediate = useCallback((fadeSec = 0.6) => {
    if (unduckTimerRef.current) {
      clearTimeout(unduckTimerRef.current);
      unduckTimerRef.current = null;
    }
    flushPendingFadeStop();

    const ctx = ctxRef.current;
    const g = gainRef.current;
    const stopper = stopGraphRef.current;
    stopGraphRef.current = null;
    gainRef.current = null;

    if (ctx && g && stopper) {
      const now = ctx.currentTime;
      g.gain.cancelScheduledValues(now);
      g.gain.setValueAtTime(g.gain.value, now);
      g.gain.linearRampToValueAtTime(0, now + fadeSec);
      pendingFadeStopperRef.current = stopper;
      pendingFadeStopTimerRef.current = setTimeout(() => {
        pendingFadeStopTimerRef.current = null;
        if (pendingFadeStopperRef.current === stopper) {
          pendingFadeStopperRef.current = null;
          stopper();
        }
      }, Math.round(fadeSec * 1000) + 60);
    } else if (stopper) {
      stopper();
    }
    setIsDucking(false);
  }, [flushPendingFadeStop]);

  // Start / switch ambient sound when enabled or type changes
  useEffect(() => {
    if (!enabled) {
      stopAmbientImmediate(0.45);
      return undefined;
    }

    const ctx = ensureContext();
    if (!ctx) return undefined;

    // Immediately clean up any previously fading or active graph so zero overlap can happen
    flushPendingFadeStop();
    if (stopGraphRef.current) {
      stopGraphRef.current();
      stopGraphRef.current = null;
    }

    const masterGain = ctx.createGain();
    const targetVol = isVoiceActive ? volume * 0.17 : volume;
    masterGain.gain.setValueAtTime(0.0001, ctx.currentTime);
    masterGain.gain.linearRampToValueAtTime(Math.max(0.0001, targetVol), ctx.currentTime + 0.9);
    masterGain.connect(ctx.destination);
    gainRef.current = masterGain;

    stopGraphRef.current = buildAmbientGraph(ctx, type, masterGain);
    setIsDucking(isVoiceActive);

    return () => {
      if (stopGraphRef.current) {
        stopGraphRef.current();
        stopGraphRef.current = null;
      }
    };
  }, [enabled, type, ensureContext, stopAmbientImmediate]); // eslint-disable-line react-hooks/exhaustive-deps

  // Audio Ducking & volume tracking
  useEffect(() => {
    if (!enabled || !ctxRef.current || !gainRef.current) return undefined;
    const ctx = ctxRef.current;
    const g = gainRef.current;

    if (unduckTimerRef.current) {
      clearTimeout(unduckTimerRef.current);
      unduckTimerRef.current = null;
    }

    if (isVoiceActive) {
      // Smoothly duck to 17% when voice speaks
      const now = ctx.currentTime;
      g.gain.cancelScheduledValues(now);
      g.gain.setValueAtTime(g.gain.value, now);
      g.gain.linearRampToValueAtTime(Math.max(0.0001, volume * 0.17), now + 0.45);
      setIsDucking(true);
    } else if (prevVoiceActiveRef.current) {
      // Voice just finished: hold ducked for 2 seconds, then smoothly ramp back up
      unduckTimerRef.current = setTimeout(() => {
        if (!ctxRef.current || !gainRef.current) return;
        const t = ctxRef.current.currentTime;
        gainRef.current.gain.cancelScheduledValues(t);
        gainRef.current.gain.setValueAtTime(gainRef.current.gain.value, t);
        gainRef.current.gain.linearRampToValueAtTime(Math.max(0.0001, volume), t + 1.4);
        setIsDucking(false);
      }, 2000);
    } else {
      // Normal volume adjustment while voice is idle -> respond immediately & smoothly
      const now = ctx.currentTime;
      g.gain.cancelScheduledValues(now);
      g.gain.setTargetAtTime(Math.max(0.0001, volume), now, 0.06);
      setIsDucking(false);
    }

    prevVoiceActiveRef.current = isVoiceActive;

    return () => {
      if (unduckTimerRef.current) {
        clearTimeout(unduckTimerRef.current);
        unduckTimerRef.current = null;
      }
    };
  }, [enabled, isVoiceActive, volume]);

  // Sleep timer with final 10s smooth fade-out
  useEffect(() => {
    if (!enabled || !timerMinutes || timerMinutes <= 0) {
      setRemainingSec(0);
      return undefined;
    }

    let left = Math.round(timerMinutes * 60);
    setRemainingSec(left);

    const interval = setInterval(() => {
      left -= 1;
      setRemainingSec(Math.max(0, left));

      if (left === 10 && ctxRef.current && gainRef.current) {
        const now = ctxRef.current.currentTime;
        gainRef.current.gain.cancelScheduledValues(now);
        gainRef.current.gain.setValueAtTime(gainRef.current.gain.value, now);
        gainRef.current.gain.linearRampToValueAtTime(0.0001, now + 10);
      }

      if (left <= 0) {
        clearInterval(interval);
        stopAmbientImmediate(0.4);
        onTimerEnd?.();
      }
    }, 1000);

    return () => clearInterval(interval);
  }, [enabled, timerMinutes, stopAmbientImmediate, onTimerEnd]);

  // Cleanup AudioContext on unmount
  useEffect(() => {
    return () => {
      if (unduckTimerRef.current) clearTimeout(unduckTimerRef.current);
      flushPendingFadeStop();
      if (stopGraphRef.current) stopGraphRef.current();
      if (ctxRef.current) {
        ctxRef.current.close().catch(() => {});
        ctxRef.current = null;
      }
    };
  }, [flushPendingFadeStop]);

  return {
    remainingSec,
    isDucking,
    ensureContext,
  };
}
