package com.yybeveninglog.app;

import android.content.Context;
import android.os.Bundle;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import android.speech.tts.Voice;
import android.text.TextUtils;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Set;

/**
 * Android 原生系统 TextToSpeech 桥接辅助类：
 * 解决 Android WebView 中 window.speechSynthesis 缺失或音色列表为空导致“有稿无声”的问题。
 * 线程安全、无构造回调竞态、支持失败后重试初始化、长文本分段排队与精确 Utterance 生命周期回调。
 */
public final class NativeTtsHelper {

    public interface EventListener {
        void onStart(String utteranceId);
        void onDone(String utteranceId);
        void onError(String utteranceId, String message);
    }

    public interface StatusCallback {
        void onResult(StatusInfo status);
    }

    public static final class StatusInfo {
        public final boolean available;
        public final boolean zhSupported;
        public final int voiceCount;
        public final String engine;
        public final String reason;

        StatusInfo(boolean available, boolean zhSupported, int voiceCount, String engine, String reason) {
            this.available = available;
            this.zhSupported = zhSupported;
            this.voiceCount = voiceCount;
            this.engine = engine;
            this.reason = reason;
        }
    }

    private final Context appContext;
    private final EventListener listener;
    private final Object lock = new Object();

    private TextToSpeech tts;
    private boolean initializing = false;
    private boolean initialized = false;
    private boolean initFailed = false;
    private final List<Runnable> readyQueue = new ArrayList<>();

    private volatile String activeUtteranceId = null;
    private volatile String finalChunkTag = null;

    public NativeTtsHelper(Context context, EventListener listener) {
        this.appContext = context.getApplicationContext();
        this.listener = listener;
    }

    private List<Runnable> finishInitLocked(int status) {
        initializing = false;
        if (status == TextToSpeech.SUCCESS && tts != null) {
            initialized = true;
            initFailed = false;
            configureListenerLocked();
        } else {
            initialized = false;
            initFailed = true;
            if (tts != null) {
                try {
                    tts.shutdown();
                } catch (Exception ignored) {
                }
                tts = null;
            }
        }
        List<Runnable> pending = new ArrayList<>(readyQueue);
        readyQueue.clear();
        return pending;
    }

    private static void runPending(List<Runnable> pending) {
        if (pending == null) return;
        for (Runnable r : pending) {
            try {
                r.run();
            } catch (Exception ignored) {
            }
        }
    }

    private void ensureInitialized(boolean retryIfFailed, Runnable whenReady) {
        boolean needCreate = false;
        synchronized (lock) {
            if (initialized && tts != null) {
                if (whenReady != null) whenReady.run();
                return;
            }
            if (initFailed && !retryIfFailed) {
                if (whenReady != null) whenReady.run();
                return;
            }
            if (initFailed && retryIfFailed) {
                initFailed = false;
            }
            if (whenReady != null) {
                readyQueue.add(whenReady);
            }
            if (!initializing) {
                initializing = true;
                needCreate = true;
            }
        }

        if (needCreate) {
            final TextToSpeech[] created = new TextToSpeech[1];
            final boolean[] callbackRanEarly = new boolean[1];
            final int[] earlyStatus = new int[1];

            try {
                TextToSpeech instance = new TextToSpeech(appContext, status -> {
                    List<Runnable> pending;
                    synchronized (lock) {
                        if (created[0] == null) {
                            // 同步或极速回调发生在构造函数返回之前：先记录状态，由构造返回后立即完成收尾
                            callbackRanEarly[0] = true;
                            earlyStatus[0] = status;
                            return;
                        }
                        tts = created[0];
                        pending = finishInitLocked(status);
                    }
                    runPending(pending);
                });

                List<Runnable> pending = null;
                synchronized (lock) {
                    created[0] = instance;
                    tts = instance;
                    if (callbackRanEarly[0]) {
                        pending = finishInitLocked(earlyStatus[0]);
                    }
                }
                runPending(pending);
            } catch (Exception e) {
                List<Runnable> pending;
                synchronized (lock) {
                    pending = finishInitLocked(TextToSpeech.ERROR);
                }
                runPending(pending);
            }
        }
    }

    private void configureListenerLocked() {
        if (tts == null) return;
        tts.setOnUtteranceProgressListener(new UtteranceProgressListener() {
            @Override
            public void onStart(String tag) {
                String uid = activeUtteranceId;
                if (uid != null && tag != null && tag.equals(uid + "#0")) {
                    if (listener != null) listener.onStart(uid);
                }
            }

            @Override
            public void onDone(String tag) {
                String uid = activeUtteranceId;
                String lastTag = finalChunkTag;
                if (uid != null && lastTag != null && lastTag.equals(tag)) {
                    activeUtteranceId = null;
                    finalChunkTag = null;
                    if (listener != null) listener.onDone(uid);
                }
            }

            @Override
            public void onError(String tag) {
                notifyFailure(tag, "系统语音播报出错");
            }

            @Override
            public void onError(String tag, int errorCode) {
                notifyFailure(tag, "系统语音播报出错 (code=" + errorCode + ")");
            }
        });
    }

    private void notifyFailure(String tag, String msg) {
        String uid = activeUtteranceId;
        if (uid != null && tag != null && tag.startsWith(uid + "#")) {
            activeUtteranceId = null;
            finalChunkTag = null;
            if (listener != null) listener.onError(uid, msg);
        }
    }

    public void checkStatus(StatusCallback cb) {
        // 允许在系统设置启用语音引擎返回前台后重新探测初始化
        ensureInitialized(true, () -> {
            StatusInfo info;
            synchronized (lock) {
                if (!initialized || tts == null) {
                    info = new StatusInfo(false, false, 0, "", "系统未安装或未启用文字转语音引擎");
                } else {
                    int langRes = tts.isLanguageAvailable(Locale.SIMPLIFIED_CHINESE);
                    if (langRes < TextToSpeech.LANG_AVAILABLE) {
                        langRes = tts.isLanguageAvailable(Locale.CHINESE);
                    }
                    boolean zhOk = langRes >= TextToSpeech.LANG_AVAILABLE;
                    int voiceCount = 0;
                    try {
                        Set<Voice> voices = tts.getVoices();
                        if (voices != null) voiceCount = voices.size();
                    } catch (Exception ignored) {
                    }
                    String engine = "";
                    try {
                        engine = tts.getDefaultEngine();
                        if (engine == null) engine = "";
                    } catch (Exception ignored) {
                    }
                    String reason = zhOk ? "" : "当前系统 TTS 引擎缺少中文语音包";
                    info = new StatusInfo(true, zhOk, voiceCount, engine, reason);
                }
            }
            if (cb != null) cb.onResult(info);
        });
    }

    public void speak(String text, float rate, float pitch, String utteranceId, StatusCallback onStartedOrError) {
        if (TextUtils.isEmpty(text)) {
            if (onStartedOrError != null) {
                onStartedOrError.onResult(new StatusInfo(false, false, 0, "", "播报文本为空"));
            }
            return;
        }

        ensureInitialized(true, () -> {
            synchronized (lock) {
                if (!initialized || tts == null) {
                    if (onStartedOrError != null) {
                        onStartedOrError.onResult(new StatusInfo(false, false, 0, "", "系统未安装或未启用文字转语音引擎"));
                    }
                    return;
                }

                int res = tts.setLanguage(Locale.SIMPLIFIED_CHINESE);
                if (res == TextToSpeech.LANG_MISSING_DATA || res == TextToSpeech.LANG_NOT_SUPPORTED) {
                    res = tts.setLanguage(Locale.CHINESE);
                }
                if (res == TextToSpeech.LANG_MISSING_DATA || res == TextToSpeech.LANG_NOT_SUPPORTED) {
                    if (onStartedOrError != null) {
                        onStartedOrError.onResult(new StatusInfo(true, false, 0, "", "系统文字转语音缺少中文语音包，请在系统设置下载中文语音或配置云端 TTS"));
                    }
                    return;
                }

                float safeRate = Math.max(0.5f, Math.min(2.0f, rate));
                float safePitch = Math.max(0.5f, Math.min(2.0f, pitch));
                tts.setSpeechRate(safeRate);
                tts.setPitch(safePitch);

                List<String> chunks = splitForNativeTts(text);
                if (chunks.isEmpty()) {
                    if (onStartedOrError != null) {
                        onStartedOrError.onResult(new StatusInfo(false, false, 0, "", "播报文本为空"));
                    }
                    return;
                }

                String uid = TextUtils.isEmpty(utteranceId) ? ("utt_" + System.currentTimeMillis()) : utteranceId;
                activeUtteranceId = uid;
                finalChunkTag = uid + "#" + (chunks.size() - 1);

                boolean ok = true;
                for (int i = 0; i < chunks.size(); i++) {
                    String tag = uid + "#" + i;
                    Bundle params = new Bundle();
                    params.putString(TextToSpeech.Engine.KEY_PARAM_UTTERANCE_ID, tag);
                    int mode = (i == 0) ? TextToSpeech.QUEUE_FLUSH : TextToSpeech.QUEUE_ADD;
                    int code = tts.speak(chunks.get(i), mode, params, tag);
                    if (code != TextToSpeech.SUCCESS) {
                        ok = false;
                        break;
                    }
                }

                if (!ok) {
                    activeUtteranceId = null;
                    finalChunkTag = null;
                    if (onStartedOrError != null) {
                        onStartedOrError.onResult(new StatusInfo(true, true, 0, "", "系统 TTS 启动朗读失败"));
                    }
                    return;
                }

                if (onStartedOrError != null) {
                    onStartedOrError.onResult(new StatusInfo(true, true, 1, "", ""));
                }
            }
        });
    }

    public void stop() {
        synchronized (lock) {
            activeUtteranceId = null;
            finalChunkTag = null;
            if (initialized && tts != null) {
                try {
                    tts.stop();
                } catch (Exception ignored) {
                }
            }
        }
    }

    public void shutdown() {
        synchronized (lock) {
            activeUtteranceId = null;
            finalChunkTag = null;
            readyQueue.clear();
            if (tts != null) {
                try {
                    tts.stop();
                    tts.shutdown();
                } catch (Exception ignored) {
                }
                tts = null;
            }
            initialized = false;
            initializing = false;
            initFailed = false;
        }
    }

    private static List<String> splitForNativeTts(String text) {
        List<String> out = new ArrayList<>();
        String clean = text.replaceAll("\\s+", " ").trim();
        if (clean.isEmpty()) return out;
        int maxLen = 280;
        if (clean.length() <= maxLen) {
            out.add(clean);
            return out;
        }
        String[] parts = clean.split("(?<=[。！？；!?\\n])");
        StringBuilder buf = new StringBuilder();
        for (String p : parts) {
            String trimmed = p.trim();
            if (trimmed.isEmpty()) continue;
            if (buf.length() + trimmed.length() <= maxLen) {
                buf.append(trimmed);
            } else {
                if (buf.length() > 0) {
                    out.add(buf.toString());
                    buf.setLength(0);
                }
                int idx = 0;
                while (idx < trimmed.length()) {
                    int end = Math.min(trimmed.length(), idx + maxLen);
                    out.add(trimmed.substring(idx, end));
                    idx = end;
                }
            }
        }
        if (buf.length() > 0) {
            out.add(buf.toString());
        }
        return out;
    }
}
