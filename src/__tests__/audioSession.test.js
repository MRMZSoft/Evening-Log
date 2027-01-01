import { describe, expect, it } from 'vitest';
import {
  createAudioSessionMachine,
  resolveVoiceEngineChain,
} from '@/utils/audioSessionMachine';

describe('audioSessionMachine & voice engine priority', () => {
  it('prioritizes Cloud -> Android Native TTS -> Browser Web Speech accurately', () => {
    const androidNoCloud = resolveVoiceEngineChain({
      isAndroidNative: true,
      nativeTtsStatus: { available: true, zhSupported: true },
      cloudTtsReady: false,
      browserSpeechSupported: true,
      browserVoiceCount: 0,
    });
    expect(androidNoCloud.available).toBe(true);
    expect(androidNoCloud.primary).toBe('native');
    expect(androidNoCloud.chain).toEqual(['native']);

    const androidWithCloud = resolveVoiceEngineChain({
      isAndroidNative: true,
      nativeTtsStatus: { available: true, zhSupported: true },
      cloudTtsReady: true,
      browserSpeechSupported: true,
      browserVoiceCount: 2,
    });
    expect(androidWithCloud.primary).toBe('cloud');
    expect(androidWithCloud.chain).toEqual(['cloud', 'native', 'browser']);

    const androidUnavailable = resolveVoiceEngineChain({
      isAndroidNative: true,
      nativeTtsStatus: { available: true, zhSupported: false, reason: '缺少中文语音包' },
      cloudTtsReady: false,
      browserSpeechSupported: true,
      browserVoiceCount: 0,
    });
    expect(androidUnavailable.available).toBe(false);
    expect(androidUnavailable.primary).toBeNull();
    expect(androidUnavailable.guidance).toContain('中文语音包');

    const webBrowserOnly = resolveVoiceEngineChain({
      isAndroidNative: false,
      cloudTtsReady: false,
      browserSpeechSupported: true,
      browserVoiceCount: 0,
    });
    expect(webBrowserOnly.available).toBe(true);
    expect(webBrowserOnly.primary).toBe('browser');
  });

  it('increments session tokens and aborts superseded AbortControllers', () => {
    const machine = createAudioSessionMachine();
    const s1 = machine.beginSession('broadcast', { withAbort: true });
    expect(s1.token).toBe(1);
    expect(machine.isCurrent(s1.token)).toBe(true);
    expect(s1.signal.aborted).toBe(false);

    // Switching to another broadcast or settings preview invalidates & aborts s1
    const s2 = machine.beginSession('preview', { withAbort: true });
    expect(s2.token).toBe(2);
    expect(s2.previousOwner).toBe('broadcast');
    expect(s1.signal.aborted).toBe(true);
    expect(machine.isCurrent(s1.token)).toBe(false);
    expect(machine.isCurrent(s2.token)).toBe(true);

    // Releasing an old token is a safe no-op
    expect(machine.releaseSession(s1.token)).toBe(false);
    expect(machine.getState().owner).toBe('preview');

    // abortAll cancels current signal and clears owner
    machine.abortAll();
    expect(s2.signal.aborted).toBe(true);
    expect(machine.getState().owner).toBeNull();
    expect(machine.isCurrent(s2.token)).toBe(false);
  });
});
