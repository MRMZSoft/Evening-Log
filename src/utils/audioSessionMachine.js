// 纯函数音频会话状态机与语音引擎优先级探测（便于单测与 AudioProvider 复用）

/**
 * 计算当前环境可用的语音朗读引擎优先级链路：
 * - 若开启且配置了云端 TTS：优先 'cloud'
 * - Android 原生端：优先 'native'（系统 TextToSpeech），其次浏览器 Web Speech（仅在音色列表非空时）
 * - Web / iOS 端：使用 'browser'（Web Speech API）
 * - 若全部不可用：返回清晰的引导文案
 */
export function resolveVoiceEngineChain({
  isAndroidNative = false,
  nativeTtsStatus = null,
  cloudTtsReady = false,
  browserSpeechSupported = false,
  browserVoiceCount = 0,
} = {}) {
  const chain = [];

  if (cloudTtsReady) {
    chain.push('cloud');
  }

  const nativeReady = Boolean(
    isAndroidNative && nativeTtsStatus?.available && nativeTtsStatus?.zhSupported
  );
  if (nativeReady) {
    chain.push('native');
  }

  // Android WebView 常见 speechSynthesis 存在但 getVoices() 为空（实际无声），
  // 只有在非 Android 环境或确实检测到可用音色时才把 browser 列为有效兜底
  const browserReady = Boolean(
    browserSpeechSupported && (!isAndroidNative || browserVoiceCount > 0)
  );
  if (browserReady) {
    chain.push('browser');
  }

  const primary = chain[0] || null;
  let guidance = '';
  if (chain.length === 0) {
    if (isAndroidNative) {
      guidance =
        nativeTtsStatus?.reason ||
        '未检测到可用的中文系统语音引擎，请在手机系统「文字转语音」设置中启用中文语音，或在终端设定中配置云端 TTS。';
    } else {
      guidance = '当前浏览器不支持本地朗读，可在设置中接入云端 TTS 语音引擎。';
    }
  }

  const labelMap = {
    cloud: '云端 TTS',
    native: '系统原生语音',
    browser: '浏览器语音',
  };

  return {
    available: chain.length > 0,
    primary,
    primaryLabel: primary ? labelMap[primary] : '未就绪',
    chain,
    nativeReady,
    browserReady,
    guidance,
  };
}

/**
 * 统一音频会话状态机：
 * 维护单调递增 sessionToken、当前活跃音频拥有者（broadcast / preview / capsule / about）
 * 以及未完成的 AbortController，确保切换播报或切入胶囊/试听时立即取消旧异步任务并消除竞态。
 */
export function createAudioSessionMachine() {
  let token = 0;
  let owner = null;
  let abortController = null;

  const abortCurrentController = () => {
    if (abortController) {
      try {
        abortController.abort();
      } catch {
        // ignore
      }
      abortController = null;
    }
  };

  return {
    getState() {
      return {
        token,
        owner,
        hasAbortController: Boolean(abortController),
      };
    },

    beginSession(nextOwner, { withAbort = false } = {}) {
      const previousOwner = owner;
      abortCurrentController();
      token += 1;
      owner = nextOwner || null;
      if (withAbort && typeof AbortController !== 'undefined') {
        abortController = new AbortController();
      }
      return {
        token,
        owner,
        previousOwner,
        signal: abortController ? abortController.signal : undefined,
      };
    },

    isCurrent(checkToken) {
      return Number(checkToken) === token;
    },

    releaseSession(checkToken) {
      if (Number(checkToken) !== token) return false;
      abortCurrentController();
      owner = null;
      return true;
    },

    abortAll() {
      const previousOwner = owner;
      abortCurrentController();
      token += 1;
      owner = null;
      return { token, previousOwner };
    },
  };
}
