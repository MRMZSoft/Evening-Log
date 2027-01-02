import { useCallback, useEffect, useRef, useState } from 'react';
import { RHODES_EASTER_EGG_AUDIO_URL } from '@/data/presets';
import { UNLOCKABLE_BGMS } from '@/data/medals';

// 纯 Web Audio API 本地合成环境音 + 原生 HTML5 Audio 播放实体 BGM（绕开华为/EMUI/HarmonyOS WebView
// 下 createMediaElementSource 静音及硬件解码路由限制，无实体文件时无缝回退 Web Audio 合成声景）。
// 统一支持人声避让 (Audio Ducking)：播报时平滑压低至 17%，结束 2 秒后平滑回升；支持定时渐弱关闭。

const UNLOCKABLE_BGM_MAP = Object.fromEntries(UNLOCKABLE_BGMS.map((b) => [b.id, b]));
const BGM_VOLUME_SCALE = 0.85;

function clamp01(v) {
  return Math.max(0, Math.min(1, Number(v) || 0));
}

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
    let last = 0;
    for (let i = 0; i < length; i += 1) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.02 * white) / 1.02;
      data[i] = last * 1.4;
    }
  }

  return buffer;
}

function buildSynthBgmFallback(ctx, bgmId, outputGain) {
  const stoppers = [];
  const profiles = {
    'bgm-lone-walker': { freqs: [146.83, 220.0, 293.66, 329.63], lfoHz: 0.045, cutoff: 420 },
    'bgm-lifeflow': { freqs: [174.61, 220.0, 261.63, 329.63], lfoHz: 0.06, cutoff: 520 },
  };
  const cfg = profiles[bgmId] || profiles['bgm-lone-walker'];

  const padGain = ctx.createGain();
  padGain.gain.value = 0.24;

  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.value = cfg.cutoff;
  lp.Q.value = 0.7;
  lp.connect(padGain);
  padGain.connect(outputGain);

  cfg.freqs.forEach((f, idx) => {
    const osc = ctx.createOscillator();
    osc.type = idx % 2 === 0 ? 'sine' : 'triangle';
    osc.frequency.value = f;
    osc.detune.value = (idx - 1.5) * 4;
    const og = ctx.createGain();
    og.gain.value = idx === 0 ? 0.34 : 0.16;
    osc.connect(og);
    og.connect(lp);
    osc.start();
    stoppers.push(() => {
      try { osc.stop(); } catch {}
    });
  });

  const lfo = ctx.createOscillator();
  lfo.frequency.value = cfg.lfoHz;
  const lfoG = ctx.createGain();
  lfoG.gain.value = 95;
  lfo.connect(lfoG);
  lfoG.connect(lp.frequency);
  lfo.start();
  stoppers.push(() => {
    try { lfo.stop(); } catch {}
  });

  const noise = ctx.createBufferSource();
  noise.buffer = createNoiseBuffer(ctx, 'brown', 5);
  noise.loop = true;
  const nLp = ctx.createBiquadFilter();
  nLp.type = 'lowpass';
  nLp.frequency.value = 380;
  const nG = ctx.createGain();
  nG.gain.value = 0.08;
  noise.connect(nLp);
  nLp.connect(nG);
  nG.connect(outputGain);
  noise.start();
  stoppers.push(() => {
    try { noise.stop(); } catch {}
  });

  return () => {
    stoppers.forEach((fn) => fn());
    try {
      lp.disconnect();
      padGain.disconnect();
    } catch {}
  };
}

function buildSynthAmbientGraph(ctx, type, outputGain) {
  const stoppers = [];

  if (type === 'rain') {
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

// 原生 HTML5 Audio 控制器：不经过 createMediaElementSource，彻底兼容华为 EMUI / HarmonyOS 等机型 WebView
function createNativeBgmController({ bgmId, urls, initialVol, ensureContext }) {
  let disposed = false;
  let currentAudio = null;
  let currentTargetVol = clamp01(initialVol);
  let rampTimer = null;
  let fallbackStop = null;
  let fallbackGain = null;
  let fallbackCtx = null;
  let retryListener = null;

  const clearRamp = () => {
    if (rampTimer) {
      clearInterval(rampTimer);
      rampTimer = null;
    }
  };

  const clearRetryListener = () => {
    if (retryListener && typeof window !== 'undefined') {
      window.removeEventListener('pointerdown', retryListener);
      window.removeEventListener('touchstart', retryListener);
      retryListener = null;
    }
  };

  const rampAudioVolume = (target, durationSec = 0.45, onDone) => {
    currentTargetVol = clamp01(target);
    clearRamp();

    if (fallbackGain && fallbackCtx) {
      const now = fallbackCtx.currentTime;
      fallbackGain.gain.cancelScheduledValues(now);
      fallbackGain.gain.setValueAtTime(fallbackGain.gain.value, now);
      fallbackGain.gain.linearRampToValueAtTime(
        Math.max(0.0001, currentTargetVol),
        now + Math.max(0.05, durationSec)
      );
      if (onDone) {
        rampTimer = setTimeout(() => {
          rampTimer = null;
          onDone();
        }, Math.round(durationSec * 1000) + 40);
      }
      return;
    }

    const audio = currentAudio;
    if (!audio) {
      onDone?.();
      return;
    }

    const endVol = clamp01(currentTargetVol * BGM_VOLUME_SCALE);
    const startVol = clamp01(audio.volume);
    const steps = Math.max(1, Math.round((durationSec * 1000) / 40));
    let step = 0;

    if (durationSec <= 0.04 || Math.abs(endVol - startVol) < 0.002) {
      audio.volume = endVol;
      onDone?.();
      return;
    }

    rampTimer = setInterval(() => {
      if (disposed || currentAudio !== audio) {
        clearRamp();
        return;
      }
      step += 1;
      const ratio = Math.min(1, step / steps);
      audio.volume = clamp01(startVol + (endVol - startVol) * ratio);
      if (ratio >= 1) {
        clearRamp();
        onDone?.();
      }
    }, 40);
  };

  const startSynthFallback = () => {
    if (disposed) return;
    const ctx = ensureContext?.();
    if (!ctx) return;
    fallbackCtx = ctx;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, ctx.currentTime);
    g.gain.linearRampToValueAtTime(Math.max(0.0001, currentTargetVol), ctx.currentTime + 0.8);
    g.connect(ctx.destination);
    fallbackGain = g;
    fallbackStop = buildSynthBgmFallback(ctx, bgmId, g);
  };

  const probe = typeof Audio !== 'undefined' ? new Audio() : null;
  const candidates = (urls || []).filter((p) => {
    if (!probe || !p) return Boolean(p);
    if (p.endsWith('.ogg')) {
      return Boolean(
        probe.canPlayType('audio/ogg; codecs="vorbis"') ||
          probe.canPlayType('audio/ogg; codecs="opus"')
      );
    }
    return true;
  });

  const cleanupCurrentAudio = () => {
    clearRetryListener();
    if (!currentAudio) return;
    const a = currentAudio;
    currentAudio = null;
    a.onerror = null;
    a.oncanplay = null;
    try {
      a.pause();
      a.currentTime = 0;
      a.removeAttribute('src');
      a.load();
    } catch {}
  };

  const tryNext = (index) => {
    if (disposed) return;
    if (index >= candidates.length) {
      startSynthFallback();
      return;
    }

    const url = candidates[index];
    const audio = new Audio();
    audio.loop = true;
    audio.preload = 'auto';
    audio.playsInline = true;
    audio.setAttribute('playsinline', '');
    audio.setAttribute('webkit-playsinline', '');
    audio.volume = 0.01;
    audio.src = url;
    currentAudio = audio;

    let settled = false;

    const failAndNext = () => {
      if (settled || disposed || currentAudio !== audio) return;
      settled = true;
      cleanupCurrentAudio();
      tryNext(index + 1);
    };

    audio.onerror = failAndNext;

    const playPromise = audio.play();
    if (playPromise && typeof playPromise.then === 'function') {
      playPromise
        .then(() => {
          if (disposed || currentAudio !== audio) return;
          rampAudioVolume(currentTargetVol, 0.85);
        })
        .catch((err) => {
          if (disposed || currentAudio !== audio) return;
          // 文件缺失或不支持解码：切换下一候选或合成声景
          if (err?.name === 'NotSupportedError' || audio.error) {
            failAndNext();
            return;
          }
          // 浏览器自动播放策略拦截：在用户下次触屏时自动恢复播放
          if (err?.name === 'NotAllowedError' && typeof window !== 'undefined') {
            clearRetryListener();
            retryListener = () => {
              clearRetryListener();
              if (!disposed && currentAudio === audio) {
                audio
                  .play()
                  .then(() => rampAudioVolume(currentTargetVol, 0.6))
                  .catch(() => {});
              }
            };
            window.addEventListener('pointerdown', retryListener, { once: true });
            window.addEventListener('touchstart', retryListener, { once: true });
          }
        });
    } else {
      rampAudioVolume(currentTargetVol, 0.85);
    }
  };

  tryNext(0);

  return {
    setVolume(target, durationSec = 0.3) {
      if (disposed) return;
      rampAudioVolume(target, durationSec);
    },
    stop(fadeSec = 0.45) {
      if (disposed) return;
      if (fadeSec > 0.05 && (currentAudio || fallbackGain)) {
        rampAudioVolume(0, fadeSec, () => {
          disposed = true;
          clearRamp();
          cleanupCurrentAudio();
          if (fallbackStop) {
            fallbackStop();
            fallbackStop = null;
          }
          try { fallbackGain?.disconnect(); } catch {}
          fallbackGain = null;
        });
      } else {
        disposed = true;
        clearRamp();
        cleanupCurrentAudio();
        if (fallbackStop) {
          fallbackStop();
          fallbackStop = null;
        }
        try { fallbackGain?.disconnect(); } catch {}
        fallbackGain = null;
      }
    },
    destroyImmediate() {
      disposed = true;
      clearRamp();
      cleanupCurrentAudio();
      if (fallbackStop) {
        fallbackStop();
        fallbackStop = null;
      }
      try { fallbackGain?.disconnect(); } catch {}
      fallbackGain = null;
    },
  };
}

// Web Audio 合成声景统一控制器
function createSynthController({ ctx, type, initialVol }) {
  const masterGain = ctx.createGain();
  masterGain.gain.setValueAtTime(0.0001, ctx.currentTime);
  masterGain.gain.linearRampToValueAtTime(Math.max(0.0001, initialVol), ctx.currentTime + 0.9);
  masterGain.connect(ctx.destination);

  let stopGraph = buildSynthAmbientGraph(ctx, type, masterGain);
  let fadeTimer = null;
  let disposed = false;

  const destroyImmediate = () => {
    disposed = true;
    if (fadeTimer) {
      clearTimeout(fadeTimer);
      fadeTimer = null;
    }
    if (stopGraph) {
      stopGraph();
      stopGraph = null;
    }
    try { masterGain.disconnect(); } catch {}
  };

  return {
    setVolume(target, durationSec = 0.2) {
      if (disposed) return;
      const now = ctx.currentTime;
      masterGain.gain.cancelScheduledValues(now);
      masterGain.gain.setValueAtTime(masterGain.gain.value, now);
      if (durationSec <= 0.1) {
        masterGain.gain.setTargetAtTime(Math.max(0.0001, target), now, 0.06);
      } else {
        masterGain.gain.linearRampToValueAtTime(Math.max(0.0001, target), now + durationSec);
      }
    },
    stop(fadeSec = 0.45) {
      if (disposed) return;
      if (fadeTimer) {
        clearTimeout(fadeTimer);
        fadeTimer = null;
      }
      if (fadeSec > 0.05) {
        const now = ctx.currentTime;
        masterGain.gain.cancelScheduledValues(now);
        masterGain.gain.setValueAtTime(masterGain.gain.value, now);
        masterGain.gain.linearRampToValueAtTime(0.0001, now + fadeSec);
        fadeTimer = setTimeout(destroyImmediate, Math.round(fadeSec * 1000) + 60);
      } else {
        destroyImmediate();
      }
    },
    destroyImmediate,
  };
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
  const controllerRef = useRef(null);
  const fadingControllerRef = useRef(null);
  const unduckTimerRef = useRef(null);
  const prevVoiceActiveRef = useRef(false);
  const [remainingSec, setRemainingSec] = useState(0);
  const [isDucking, setIsDucking] = useState(false);

  const flushFadingController = useCallback(() => {
    if (fadingControllerRef.current) {
      fadingControllerRef.current.destroyImmediate();
      fadingControllerRef.current = null;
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

  const stopAmbientSmooth = useCallback(
    (fadeSec = 0.45) => {
      if (unduckTimerRef.current) {
        clearTimeout(unduckTimerRef.current);
        unduckTimerRef.current = null;
      }
      flushFadingController();

      const active = controllerRef.current;
      controllerRef.current = null;
      if (active) {
        fadingControllerRef.current = active;
        active.stop(fadeSec);
      }
      setIsDucking(false);
    },
    [flushFadingController]
  );

  // Start / switch ambient sound or BGM when enabled or type changes
  useEffect(() => {
    if (!enabled) {
      stopAmbientSmooth(0.45);
      return undefined;
    }

    flushFadingController();
    if (controllerRef.current) {
      controllerRef.current.destroyImmediate();
      controllerRef.current = null;
    }

    const targetVol = isVoiceActive ? volume * 0.17 : volume;

    if (type === 'rhodes-bgm' || UNLOCKABLE_BGM_MAP[type]) {
      const urls =
        type === 'rhodes-bgm' ? [RHODES_EASTER_EGG_AUDIO_URL] : UNLOCKABLE_BGM_MAP[type].audioPaths;
      controllerRef.current = createNativeBgmController({
        bgmId: type,
        urls,
        initialVol: targetVol,
        ensureContext,
      });
    } else {
      const ctx = ensureContext();
      if (!ctx) return undefined;
      controllerRef.current = createSynthController({
        ctx,
        type,
        initialVol: targetVol,
      });
    }

    setIsDucking(isVoiceActive);
    return undefined;
  }, [enabled, type, ensureContext, stopAmbientSmooth, flushFadingController]); // eslint-disable-line react-hooks/exhaustive-deps

  // Audio Ducking & volume tracking
  useEffect(() => {
    if (!enabled || !controllerRef.current) return undefined;

    if (unduckTimerRef.current) {
      clearTimeout(unduckTimerRef.current);
      unduckTimerRef.current = null;
    }

    if (isVoiceActive) {
      controllerRef.current.setVolume(volume * 0.17, 0.45);
      setIsDucking(true);
    } else if (prevVoiceActiveRef.current) {
      unduckTimerRef.current = setTimeout(() => {
        controllerRef.current?.setVolume(volume, 1.4);
        setIsDucking(false);
      }, 2000);
    } else {
      controllerRef.current.setVolume(volume, 0.08);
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

      if (left === 10 && controllerRef.current) {
        controllerRef.current.setVolume(0, 10);
      }

      if (left <= 0) {
        clearInterval(interval);
        stopAmbientSmooth(0.3);
        onTimerEnd?.();
      }
    }, 1000);

    return () => clearInterval(interval);
  }, [enabled, timerMinutes, stopAmbientSmooth, onTimerEnd]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (unduckTimerRef.current) clearTimeout(unduckTimerRef.current);
      flushFadingController();
      if (controllerRef.current) {
        controllerRef.current.destroyImmediate();
        controllerRef.current = null;
      }
      if (ctxRef.current) {
        ctxRef.current.close().catch(() => {});
        ctxRef.current = null;
      }
    };
  }, [flushFadingController]);

  return {
    remainingSec,
    isDucking,
    ensureContext,
  };
}
