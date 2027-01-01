import { useCallback, useEffect, useRef, useState } from 'react';

// 按住录音 Hook（MediaRecorder）：松手即结束，最长 maxSeconds 自动停止，< minSeconds 视为误触丢弃。
// 兼容 Android WebView（webm/opus）与 iOS Safari（mp4/aac）。
// 引入递增 generationRef 防止授权弹窗期间关闭抽屉再重开导致旧麦克风流泄漏或错触发回调。

function pickMimeType() {
  if (typeof MediaRecorder === 'undefined' || !MediaRecorder.isTypeSupported) return '';
  const candidates = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/mp4',
    'audio/ogg;codecs=opus',
  ];
  return candidates.find((t) => MediaRecorder.isTypeSupported(t)) || '';
}

export function isRecordingSupported() {
  return (
    typeof navigator !== 'undefined' &&
    Boolean(navigator.mediaDevices?.getUserMedia) &&
    typeof MediaRecorder !== 'undefined'
  );
}

export function useVoiceRecorder({ maxSeconds = 120, minSeconds = 1, onFinish } = {}) {
  const [status, setStatus] = useState('idle'); // idle | starting | recording
  const [elapsed, setElapsed] = useState(0);
  const [error, setError] = useState('');

  const recorderRef = useRef(null);
  const streamRef = useRef(null);
  const chunksRef = useRef([]);
  const timerRef = useRef(null);
  const startAtRef = useRef(0);
  const busyRef = useRef(false);
  const wantStopRef = useRef(false);
  const discardRef = useRef(false);
  const generationRef = useRef(0);
  const onFinishRef = useRef(onFinish);

  useEffect(() => {
    onFinishRef.current = onFinish;
  }, [onFinish]);

  const releaseStream = useCallback((targetStream = null) => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    const s = targetStream || streamRef.current;
    if (s) {
      s.getTracks().forEach((t) => {
        try {
          t.stop();
        } catch {
          // ignore
        }
      });
      if (!targetStream || targetStream === streamRef.current) {
        streamRef.current = null;
      }
    }
  }, []);

  const start = useCallback(async () => {
    if (busyRef.current) return false;
    if (!isRecordingSupported()) {
      setError('当前环境不支持录音。');
      return false;
    }
    const gen = generationRef.current + 1;
    generationRef.current = gen;
    busyRef.current = true;
    wantStopRef.current = false;
    discardRef.current = false;
    setError('');
    setElapsed(0);
    setStatus('starting');

    const requestedAt = Date.now();
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true },
      });

      // 授权中途已被 cancel / unmount / 新一轮 start 覆盖：立刻释放刚拿到的流，绝不残留麦克风占用
      if (gen !== generationRef.current || discardRef.current) {
        releaseStream(stream);
        if (gen === generationRef.current) {
          busyRef.current = false;
          setStatus('idle');
        }
        return false;
      }

      streamRef.current = stream;

      // 授权弹窗期间或极短误触导致在启动前已松手：直接释放，不开始录音
      if (wantStopRef.current) {
        releaseStream();
        busyRef.current = false;
        setStatus('idle');
        setError(
          Date.now() - requestedAt > 600
            ? '已获得麦克风权限，请再次按住按钮开始录音。'
            : '请按住按钮说话，不要松手太快。'
        );
        return false;
      }

      const mime = pickMimeType();
      const rec = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined);
      recorderRef.current = rec;
      chunksRef.current = [];

      rec.ondataavailable = (e) => {
        if (gen !== generationRef.current) return;
        if (e.data && e.data.size > 0) chunksRef.current.push(e.data);
      };
      rec.onerror = () => {
        releaseStream(stream);
        if (gen !== generationRef.current) return;
        chunksRef.current = [];
        recorderRef.current = null;
        busyRef.current = false;
        setStatus('idle');
        if (!discardRef.current) {
          setError('录音意外中断（可能被来电或其他应用占用），请重试。');
        }
      };
      rec.onstop = () => {
        const durationSec = (Date.now() - startAtRef.current) / 1000;
        const type = rec.mimeType || mime || 'audio/webm';
        const blob = new Blob(chunksRef.current, { type });
        releaseStream(stream);
        if (gen !== generationRef.current) return;
        chunksRef.current = [];
        recorderRef.current = null;
        busyRef.current = false;
        setStatus('idle');
        if (discardRef.current) return;
        if (blob.size > 0 && durationSec >= minSeconds) {
          onFinishRef.current?.({ blob, mimeType: type, durationSec });
        } else {
          setError('录音时间太短，请按住按钮说话。');
          onFinishRef.current?.(null);
        }
      };

      startAtRef.current = Date.now();
      // 不传 timeslice，兼容 iOS Safari audio/mp4 与 Android WebView webm 封装
      rec.start();
      setStatus('recording');
      timerRef.current = setInterval(() => {
        if (gen !== generationRef.current) return;
        const sec = (Date.now() - startAtRef.current) / 1000;
        setElapsed(sec);
        if (sec >= maxSeconds && recorderRef.current?.state === 'recording') {
          recorderRef.current.stop();
        }
      }, 200);
      return true;
    } catch (err) {
      releaseStream();
      if (gen !== generationRef.current) return false;
      busyRef.current = false;
      setStatus('idle');
      if (!discardRef.current) {
        setError(
          err?.name === 'NotAllowedError' || err?.name === 'SecurityError'
            ? '未获得麦克风权限，请在系统设置中允许本应用使用麦克风。'
            : err?.name === 'NotFoundError'
              ? '未检测到可用的麦克风。'
              : `无法开始录音：${err?.message || '未知错误'}`
        );
      }
      return false;
    }
  }, [maxSeconds, minSeconds, releaseStream]);

  const stop = useCallback(() => {
    wantStopRef.current = true;
    const rec = recorderRef.current;
    if (rec && rec.state === 'recording') {
      rec.stop();
    }
  }, []);

  const cancel = useCallback(() => {
    generationRef.current += 1;
    wantStopRef.current = true;
    discardRef.current = true;
    const rec = recorderRef.current;
    recorderRef.current = null;
    chunksRef.current = [];
    if (rec && rec.state === 'recording') {
      try {
        rec.stop();
      } catch {
        // ignore
      }
    }
    releaseStream();
    busyRef.current = false;
    setStatus('idle');
    setElapsed(0);
  }, [releaseStream]);

  // 卸载时彻底释放麦克风
  useEffect(
    () => () => {
      generationRef.current += 1;
      wantStopRef.current = true;
      discardRef.current = true;
      onFinishRef.current = null;
      const rec = recorderRef.current;
      recorderRef.current = null;
      if (rec && rec.state === 'recording') {
        try {
          rec.stop();
        } catch {
          // ignore
        }
      }
      releaseStream();
    },
    [releaseStream]
  );

  return { status, elapsed, error, setError, start, stop, cancel };
}
