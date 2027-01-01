// 云端高拟人 TTS 合成服务（兼容 OpenAI / 火山引擎 / 阿里云百炼）
// 加固要点：
// 1) 超时覆盖完整请求与响应体读取（含 res.blob() / res.json()），并支持外部 AbortSignal
// 2) 严格校验 Content-Type 与响应体内容，防止网关错误页/JSON 被误判为音频写入本地缓存

async function runWithTimeoutAndSignal(taskFn, { timeoutMs = 25000, signal } = {}) {
  const controller = new AbortController();
  let timedOut = false;

  const onExternalAbort = () => controller.abort();
  if (signal) {
    if (signal.aborted) {
      const abortErr = new Error('语音合成已取消');
      abortErr.name = 'AbortError';
      throw abortErr;
    }
    signal.addEventListener('abort', onExternalAbort, { once: true });
  }

  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  try {
    return await taskFn(controller.signal);
  } catch (err) {
    if (err?.name === 'AbortError' || controller.signal.aborted) {
      if (timedOut) {
        throw new Error('云端 TTS 请求或音频下载超时，请检查网络或接口地址', { cause: err });
      }
      const cancelErr = new Error('语音合成已取消', { cause: err });
      cancelErr.name = 'AbortError';
      throw cancelErr;
    }
    throw err;
  } finally {
    clearTimeout(timer);
    if (signal) {
      signal.removeEventListener('abort', onExternalAbort);
    }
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

const INVALID_AUDIO_MIME_RE = /\b(text\/html|text\/plain|application\/json|application\/xml|text\/xml)\b/i;

export async function validateAudioResponseBlob(blob, contentType = '') {
  const ct = String(contentType || blob?.type || '').toLowerCase();
  if (!blob || blob.size === 0) {
    throw new Error('云端 TTS 返回音频为空');
  }
  if (INVALID_AUDIO_MIME_RE.test(ct)) {
    throw new Error(`云端 TTS 返回了非音频响应（${ct.split(';')[0]}），请检查接口地址与密钥`);
  }
  // 额外抽检前 64 字节，防止网关在 200 OK + octet-stream 下返回 HTML/JSON 错误体
  if (blob.size < 4096 && typeof blob.slice === 'function') {
    try {
      const headText = (await blob.slice(0, 64).text()).trim();
      if (
        /^<!doctype\s+html/i.test(headText) ||
        /^<html\b/i.test(headText) ||
        /^<\?xml\b/i.test(headText) ||
        (/^\{\s*"(error|message|code|detail)"/i.test(headText))
      ) {
        throw new Error('云端 TTS 响应内容为错误页面或异常文本，已拦截缓存');
      }
    } catch (err) {
      if (err?.message?.includes('云端 TTS')) throw err;
    }
  }
  if (blob.size < 128) {
    throw new Error('云端 TTS 返回音频数据过短，可能合成失败');
  }
  return blob;
}

export async function synthesizeCloudTts({ text, ttsConfig, rate = 0.95, signal }) {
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

    return await runWithTimeoutAndSignal(
      async (reqSignal) => {
        const res = await fetch(endpoint, {
          method: 'POST',
          signal: reqSignal,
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
        const blob = await validateAudioResponseBlob(
          base64ToBlob(json.data, 'audio/mpeg'),
          'audio/mpeg'
        );
        return { blob, mimeType: 'audio/mpeg' };
      },
      { timeoutMs: 25000, signal }
    );
  }

  if (provider === 'bailian') {
    return await runWithTimeoutAndSignal(
      async (reqSignal) => {
        const res = await fetch(endpoint, {
          method: 'POST',
          signal: reqSignal,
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
          const blob = await validateAudioResponseBlob(await res.blob(), contentType);
          return { blob, mimeType: blob.type || 'audio/mpeg' };
        }

        const json = await res.json();
        const audioUrl = json?.output?.audio?.url;
        const audioB64 = json?.output?.audio?.data;
        if (audioB64) {
          const blob = await validateAudioResponseBlob(
            base64ToBlob(audioB64, 'audio/wav'),
            'audio/wav'
          );
          return { blob, mimeType: 'audio/wav' };
        }
        if (audioUrl) {
          const audioRes = await fetch(audioUrl, { method: 'GET', signal: reqSignal });
          if (!audioRes.ok) throw new Error('下载百炼生成音频失败');
          const audioCt = audioRes.headers.get('content-type') || 'audio/wav';
          const blob = await validateAudioResponseBlob(await audioRes.blob(), audioCt);
          return { blob, mimeType: blob.type || 'audio/wav' };
        }
        throw new Error('未在百炼响应中找到音频数据');
      },
      { timeoutMs: 30000, signal }
    );
  }

  // Default: OpenAI-compatible /v1/audio/speech
  return await runWithTimeoutAndSignal(
    async (reqSignal) => {
      const res = await fetch(endpoint, {
        method: 'POST',
        signal: reqSignal,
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
        let detail;
        try {
          const errJson = await res.json();
          detail = errJson?.error?.message || '';
        } catch {
          detail = await res.text().catch(() => '');
        }
        throw new Error(`云端 TTS 请求失败 (${res.status})${detail ? `：${detail.slice(0, 90)}` : ''}`);
      }

      const contentType = res.headers.get('content-type') || '';
      const blob = await validateAudioResponseBlob(await res.blob(), contentType);
      return { blob, mimeType: blob.type || contentType.split(';')[0] || 'audio/mpeg' };
    },
    { timeoutMs: 25000, signal }
  );
}
