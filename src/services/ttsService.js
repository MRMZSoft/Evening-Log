// 云端高拟人 TTS 合成服务（兼容 OpenAI / 火山引擎 / 阿里云百炼）

async function fetchTtsWithTimeout(url, options, timeoutMs = 25000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } catch (err) {
    if (err?.name === 'AbortError') {
      throw new Error('云端 TTS 请求超时，请检查网络或接口地址');
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

function base64ToBlob(base64, mimeType = 'audio/mpeg') {
  const binary = atob(base64);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mimeType });
}

export async function synthesizeCloudTts({ text, ttsConfig, rate = 0.95 }) {
  const cleanText = String(text || '').trim();
  if (!cleanText) throw new Error('播报内容为空');

  const apiKey = String(ttsConfig?.apiKey || '').trim();
  if (!apiKey) throw new Error('尚未填写云端 TTS API Key');

  const provider = ttsConfig?.provider || 'openai-compat';
  const endpoint = String(ttsConfig?.endpoint || '').trim();
  if (!endpoint) throw new Error('请填写云端 TTS 接口地址');

  const voiceId = String(ttsConfig?.voiceId || '').trim() || 'nova';
  const model = String(ttsConfig?.model || '').trim() || 'tts-1';
  const speed = Math.min(2.0, Math.max(0.5, Number(rate) || 0.95));

  if (provider === 'volcengine') {
    const appId = String(ttsConfig?.appId || '').trim();
    if (!appId) throw new Error('火山引擎 TTS 需要填写 AppID');

    const res = await fetchTtsWithTimeout(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer;${apiKey}`,
      },
      body: JSON.stringify({
        app: {
          appid: appId,
          token: apiKey,
          cluster: 'volcano_tts',
        },
        user: { uid: 'evening-diary-user' },
        audio: {
          voice_type: voiceId,
          encoding: 'mp3',
          speed_ratio: speed,
          volume_ratio: 1.0,
          pitch_ratio: 1.0,
        },
        request: {
          reqid: `req_${Date.now()}`,
          text: cleanText,
          operation: 'query',
        },
      }),
    });

    if (!res.ok) {
      throw new Error(`火山引擎 TTS 请求失败 (${res.status})`);
    }
    const json = await res.json();
    if (json.code !== 3000 || !json.data) {
      throw new Error(`火山引擎返回错误：${json.message || json.code}`);
    }
    const blob = base64ToBlob(json.data, 'audio/mpeg');
    return { blob, mimeType: 'audio/mpeg' };
  }

  if (provider === 'bailian') {
    const res = await fetchTtsWithTimeout(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        input: {
          text: cleanText,
          voice: voiceId,
        },
      }),
    });

    if (!res.ok) {
      const msg = await res.text().catch(() => '');
      throw new Error(`百炼 TTS 请求失败 (${res.status})${msg ? `：${msg.slice(0, 80)}` : ''}`);
    }

    const contentType = res.headers.get('content-type') || '';
    if (contentType.includes('audio/')) {
      const blob = await res.blob();
      return { blob, mimeType: blob.type || 'audio/mpeg' };
    }

    const json = await res.json();
    const audioUrl = json?.output?.audio?.url;
    const audioB64 = json?.output?.audio?.data;
    if (audioB64) {
      return { blob: base64ToBlob(audioB64, 'audio/wav'), mimeType: 'audio/wav' };
    }
    if (audioUrl) {
      const audioRes = await fetchTtsWithTimeout(audioUrl, { method: 'GET' }, 20000);
      if (!audioRes.ok) throw new Error('下载百炼生成音频失败');
      const blob = await audioRes.blob();
      return { blob, mimeType: blob.type || 'audio/wav' };
    }
    throw new Error('未在百炼响应中找到音频数据');
  }

  // Default: OpenAI-compatible /v1/audio/speech
  const res = await fetchTtsWithTimeout(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model,
      input: cleanText,
      voice: voiceId,
      speed,
      response_format: 'mp3',
    }),
  });

  if (!res.ok) {
    let detail = '';
    try {
      const errJson = await res.json();
      detail = errJson?.error?.message || '';
    } catch {
      detail = await res.text().catch(() => '');
    }
    throw new Error(`云端 TTS 请求失败 (${res.status})${detail ? `：${detail.slice(0, 90)}` : ''}`);
  }

  const blob = await res.blob();
  if (!blob || blob.size === 0) {
    throw new Error('云端 TTS 返回音频为空');
  }
  return { blob, mimeType: blob.type || 'audio/mpeg' };
}
