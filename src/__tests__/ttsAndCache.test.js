import { describe, expect, it } from 'vitest';
import { splitSentencesForTts } from '@/hooks/useSpeech';
import { validateAudioResponseBlob } from '@/services/ttsService';
import { isCachedAudioMetaValid } from '@/utils/audioCache';

describe('TTS chunking, validation & cache metadata matching', () => {
  it('splits Chinese broadcast text cleanly at sentence and comma boundaries', () => {
    const text =
      '博士，晚间例行复核已完成。当前理智值处于可维持区间，昨夜睡眠时间尚可。至于白天遇到的那些琐碎事务、反复修改的方案、以及尚未敲定的排期，今晚都不会得出更优解，现在应当关闭终端进入休息状态。';
    const chunks = splitSentencesForTts(text, 55);
    expect(chunks.length).toBeGreaterThanOrEqual(2);
    chunks.forEach((c) => {
      expect(c.length).toBeLessThanOrEqual(55);
    });
    expect(chunks.join('')).toBe(text);
  });

  it('returns empty array for blank input', () => {
    expect(splitSentencesForTts('   \n  ')).toEqual([]);
  });

  it('rejects HTML/JSON error pages disguised as 200 OK audio blobs', async () => {
    const htmlBlob = new Blob(['<!DOCTYPE html><html><body>502 Bad Gateway</body></html>'], {
      type: 'application/octet-stream',
    });
    await expect(validateAudioResponseBlob(htmlBlob, 'application/octet-stream')).rejects.toThrow(
      /错误页面|非音频/
    );

    const jsonBlob = new Blob(['{"error":"invalid_api_key","message":"bad key"}'], {
      type: 'application/json',
    });
    await expect(validateAudioResponseBlob(jsonBlob, 'application/json')).rejects.toThrow(/非音频/);

    const tinyBlob = new Blob([new Uint8Array(16)], { type: 'audio/mpeg' });
    await expect(validateAudioResponseBlob(tinyBlob, 'audio/mpeg')).rejects.toThrow(/过短/);

    const validBlob = new Blob([new Uint8Array(512).fill(0xff)], { type: 'audio/mpeg' });
    await expect(validateAudioResponseBlob(validBlob, 'audio/mpeg')).resolves.toBe(validBlob);
  });

  it('validates cached audio metadata against provider, voiceId, and text', () => {
    const validBlob = new Blob([new Uint8Array(256)], { type: 'audio/mpeg' });
    const record = {
      id: 'bc_1',
      blob: validBlob,
      provider: 'openai-compat',
      voiceId: 'nova',
      text: '晚安，博士。',
    };

    expect(
      isCachedAudioMetaValid(record, {
        provider: 'openai-compat',
        voiceId: 'nova',
        text: '晚安，博士。',
      })
    ).toBe(true);

    // Switching voiceId must invalidate cache hit
    expect(
      isCachedAudioMetaValid(record, {
        provider: 'openai-compat',
        voiceId: 'alloy',
        text: '晚安，博士。',
      })
    ).toBe(false);

    // Switching provider must invalidate cache hit
    expect(
      isCachedAudioMetaValid(record, {
        provider: 'volcengine',
        voiceId: 'nova',
        text: '晚安，博士。',
      })
    ).toBe(false);

    // Text mismatch must invalidate cache hit
    expect(
      isCachedAudioMetaValid(record, {
        text: '另一段文本',
      })
    ).toBe(false);
  });
});
