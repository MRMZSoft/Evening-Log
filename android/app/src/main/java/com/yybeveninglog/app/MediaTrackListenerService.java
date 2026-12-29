package com.yybeveninglog.app;

import android.app.Notification;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.SharedPreferences;
import androidx.core.content.ContextCompat;
import android.os.Bundle;
import android.service.notification.NotificationListenerService;
import android.service.notification.StatusBarNotification;
import android.text.TextUtils;
import org.json.JSONArray;
import org.json.JSONObject;
import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Calendar;
import java.util.Collections;
import java.util.Comparator;
import java.util.HashSet;
import java.util.Iterator;
import java.util.List;
import java.util.Locale;
import java.util.Set;

/**
 * 监听系统通知栏音乐播放通知，按日统计播放次数并存入 SharedPreferences。
 * 含防抖去重逻辑：同一首歌 90 秒内的进度条/歌词/暂停刷新不会重复计数；
 * 真正单曲循环重播（>90秒）时正常累加。
 */
public class MediaTrackListenerService extends NotificationListenerService {

    private static final String PREFS_NAME = "device_insights_music";
    private static final long SAME_SONG_DEBOUNCE_MS = 90_000L;
    private static final int KEEP_DAYS = 7;

    private static final Set<String> MUSIC_PACKAGES = new HashSet<>(Arrays.asList(
            "com.netease.cloudmusic",
            "com.netease.cloudmusic.lite",
            "com.tencent.qqmusic",
            "com.tencent.qqmusicpad",
            "com.tencent.qqmusic.lite",
            "com.kugou.android",
            "com.kugou.android.lite",
            "cn.kuwo.player",
            "com.luna.music",
            "cmccwm.mobilemusic",
            "com.apple.android.music",
            "com.spotify.music",
            "com.google.android.apps.youtube.music",
            "tv.danmaku.bili",
            "com.bilibili.app.in",
            "com.ximalaya.ting.android"
    ));

    private BroadcastReceiver powerReceiver;

    // ===== 晚间充电邀请：动态注册 ACTION_POWER_CONNECTED（Android 8+ 静态注册对隐式广播无效） =====
    @Override
    public void onCreate() {
        super.onCreate();
        powerReceiver = new BroadcastReceiver() {
            @Override
            public void onReceive(Context context, Intent intent) {
                if (intent != null && Intent.ACTION_POWER_CONNECTED.equals(intent.getAction())) {
                    ChargeInviteHelper.maybeInvite(context.getApplicationContext());
                }
            }
        };
        try {
            ContextCompat.registerReceiver(
                    this,
                    powerReceiver,
                    new IntentFilter(Intent.ACTION_POWER_CONNECTED),
                    ContextCompat.RECEIVER_NOT_EXPORTED
            );
        } catch (Exception e) {
            powerReceiver = null;
        }
    }

    @Override
    public void onDestroy() {
        if (powerReceiver != null) {
            try {
                unregisterReceiver(powerReceiver);
            } catch (Exception ignored) {
            }
            powerReceiver = null;
        }
        super.onDestroy();
    }

    @Override
    public void onNotificationPosted(StatusBarNotification sbn) {
        if (sbn == null) return;
        Notification notification = sbn.getNotification();
        if (notification == null || notification.extras == null) return;

        String pkg = sbn.getPackageName();
        if (pkg == null || pkg.equals(getPackageName())) return;

        Bundle extras = notification.extras;
        boolean isMediaStyle = false;
        String template = extras.getString(Notification.EXTRA_TEMPLATE);
        if (template != null && template.contains("MediaStyle")) {
            isMediaStyle = true;
        }
        if (extras.containsKey(Notification.EXTRA_MEDIA_SESSION)) {
            isMediaStyle = true;
        }
        if (!isMediaStyle && !MUSIC_PACKAGES.contains(pkg)) {
            return;
        }

        // For Bilibili etc., ignore non-media notifications (comments/push messages)
        if ("tv.danmaku.bili".equals(pkg) || "com.bilibili.app.in".equals(pkg)) {
            if (!isMediaStyle) return;
        }

        CharSequence titleCs = extras.getCharSequence(Notification.EXTRA_TITLE);
        CharSequence textCs = extras.getCharSequence(Notification.EXTRA_TEXT);
        if (TextUtils.isEmpty(textCs)) {
            textCs = extras.getCharSequence(Notification.EXTRA_SUB_TEXT);
        }

        String title = titleCs == null ? "" : titleCs.toString().trim();
        String artist = textCs == null ? "" : textCs.toString().trim();

        if (title.isEmpty() || isNoiseTitle(title)) {
            return;
        }

        recordTrack(getApplicationContext(), title, artist, pkg);
    }

    private static boolean isNoiseTitle(String title) {
        return "正在播放".equals(title)
                || "未播放".equals(title)
                || "点击打开".equals(title)
                || "网易云音乐".equals(title)
                || "QQ音乐".equals(title)
                || "酷狗音乐".equals(title)
                || "Spotify".equals(title)
                || "Apple Music".equals(title);
    }

    private static String todayKey() {
        return new SimpleDateFormat("yyyy-MM-dd", Locale.US).format(Calendar.getInstance().getTime());
    }

    private static synchronized void recordTrack(Context ctx, String title, String artist, String pkg) {
        try {
            SharedPreferences prefs = ctx.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
            String dateKey = todayKey();
            long now = System.currentTimeMillis();

            JSONObject root = new JSONObject(prefs.getString("data", "{}"));
            JSONObject dayObj = root.optJSONObject(dateKey);
            if (dayObj == null) {
                dayObj = new JSONObject();
            }

            String trackKey = title + "|||" + artist;
            JSONObject existing = dayObj.optJSONObject(trackKey);
            if (existing != null) {
                long lastUpdated = existing.optLong("lastUpdated", 0L);
                // Same song notification refreshed within 90s (progress bar / pause / lyrics) -> skip
                if (now - lastUpdated < SAME_SONG_DEBOUNCE_MS) {
                    return;
                }
                existing.put("count", existing.optInt("count", 1) + 1);
                existing.put("lastUpdated", now);
                existing.put("packageName", pkg);
            } else {
                JSONObject item = new JSONObject();
                item.put("title", title);
                item.put("artist", artist);
                item.put("packageName", pkg);
                item.put("count", 1);
                item.put("lastUpdated", now);
                dayObj.put(trackKey, item);
            }

            root.put(dateKey, dayObj);

            // Prune days older than KEEP_DAYS
            pruneOldDays(root);

            prefs.edit().putString("data", root.toString()).apply();
        } catch (Exception ignored) {
            // Keep listener resilient against malformed notification extras
        }
    }

    private static void pruneOldDays(JSONObject root) {
        try {
            Calendar cal = Calendar.getInstance();
            cal.add(Calendar.DAY_OF_YEAR, -KEEP_DAYS);
            String cutoff = new SimpleDateFormat("yyyy-MM-dd", Locale.US).format(cal.getTime());

            List<String> toRemove = new ArrayList<>();
            Iterator<String> keys = root.keys();
            while (keys.hasNext()) {
                String k = keys.next();
                if (k.compareTo(cutoff) < 0) {
                    toRemove.add(k);
                }
            }
            for (String k : toRemove) {
                root.remove(k);
            }
        } catch (Exception ignored) {
        }
    }

    public static JSONArray getTodaySongsArray(Context ctx) {
        JSONArray result = new JSONArray();
        try {
            SharedPreferences prefs = ctx.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
            JSONObject root = new JSONObject(prefs.getString("data", "{}"));
            JSONObject dayObj = root.optJSONObject(todayKey());
            if (dayObj == null) return result;

            List<JSONObject> list = new ArrayList<>();
            Iterator<String> keys = dayObj.keys();
            while (keys.hasNext()) {
                JSONObject item = dayObj.optJSONObject(keys.next());
                if (item != null) {
                    list.add(item);
                }
            }

            Collections.sort(list, new Comparator<JSONObject>() {
                @Override
                public int compare(JSONObject a, JSONObject b) {
                    int diffCount = b.optInt("count", 0) - a.optInt("count", 0);
                    if (diffCount != 0) return diffCount;
                    return Long.compare(b.optLong("lastUpdated", 0L), a.optLong("lastUpdated", 0L));
                }
            });

            for (JSONObject item : list) {
                JSONObject clean = new JSONObject();
                clean.put("title", item.optString("title", ""));
                clean.put("artist", item.optString("artist", ""));
                clean.put("packageName", item.optString("packageName", ""));
                clean.put("count", item.optInt("count", 1));
                result.put(clean);
            }
        } catch (Exception ignored) {
        }
        return result;
    }

    public static synchronized void clearAll(Context ctx) {
        try {
            ctx.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE).edit().clear().apply();
        } catch (Exception ignored) {
        }
    }
}
