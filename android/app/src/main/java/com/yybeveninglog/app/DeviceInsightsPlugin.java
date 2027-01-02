package com.yybeveninglog.app;

import android.app.Activity;
import android.app.AlarmManager;
import android.app.AppOpsManager;
import android.app.usage.UsageEvents;
import android.app.usage.UsageStats;
import android.app.usage.UsageStatsManager;
import android.content.ComponentName;
import android.content.ContentResolver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.UriPermission;
import android.content.pm.ApplicationInfo;
import android.content.pm.PackageManager;
import android.content.pm.ResolveInfo;
import android.database.Cursor;
import android.net.Uri;
import android.os.Build;
import android.os.Process;
import android.provider.DocumentsContract;
import android.provider.OpenableColumns;
import android.provider.Settings;
import android.text.TextUtils;
import android.view.View;
import androidx.activity.result.ActivityResult;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowInsetsCompat;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import org.json.JSONArray;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Calendar;
import java.util.Collections;
import java.util.Comparator;
import java.util.Date;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;

@CapacitorPlugin(name = "DeviceInsights")
public class DeviceInsightsPlugin extends Plugin {

    private boolean hasUsageStatsPermission(Context ctx) {
        AppOpsManager appOps = (AppOpsManager) ctx.getSystemService(Context.APP_OPS_SERVICE);
        if (appOps == null) return false;
        int mode;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            mode = appOps.unsafeCheckOpNoThrow(
                    AppOpsManager.OPSTR_GET_USAGE_STATS,
                    Process.myUid(),
                    ctx.getPackageName()
            );
        } else {
            mode = appOps.checkOpNoThrow(
                    AppOpsManager.OPSTR_GET_USAGE_STATS,
                    Process.myUid(),
                    ctx.getPackageName()
            );
        }
        return mode == AppOpsManager.MODE_ALLOWED;
    }

    private boolean hasMediaListenerPermission(Context ctx) {
        String flat = Settings.Secure.getString(
                ctx.getContentResolver(),
                "enabled_notification_listeners"
        );
        if (TextUtils.isEmpty(flat)) return false;
        String[] names = flat.split(":");
        String pkg = ctx.getPackageName();
        String fullTarget = new ComponentName(ctx, MediaTrackListenerService.class).flattenToString();
        for (String name : names) {
            if (name == null) continue;
            if (name.equalsIgnoreCase(fullTarget)) return true;
            ComponentName cn = ComponentName.unflattenFromString(name);
            if (cn != null
                    && pkg.equals(cn.getPackageName())
                    && cn.getClassName().endsWith("MediaTrackListenerService")) {
                return true;
            }
        }
        return false;
    }

    @PluginMethod
    public void checkUsagePermission(PluginCall call) {
        JSObject ret = new JSObject();
        ret.put("granted", hasUsageStatsPermission(getContext()));
        call.resolve(ret);
    }

    @PluginMethod
    public void openUsageSettings(PluginCall call) {
        Context ctx = getContext();
        try {
            Intent intent = new Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS);
            intent.setData(Uri.parse("package:" + ctx.getPackageName()));
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            ctx.startActivity(intent);
        } catch (Exception e) {
            try {
                Intent fallback = new Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS);
                fallback.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                ctx.startActivity(fallback);
            } catch (Exception ignored) {
                call.reject("无法打开使用情况访问权限设置页");
                return;
            }
        }
        JSObject ret = new JSObject();
        ret.put("opened", true);
        call.resolve(ret);
    }

    @PluginMethod
    public void checkMediaPermission(PluginCall call) {
        JSObject ret = new JSObject();
        ret.put("granted", hasMediaListenerPermission(getContext()));
        call.resolve(ret);
    }

    @PluginMethod
    public void checkExactAlarmPermission(PluginCall call) {
        JSObject ret = new JSObject();
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S) {
            ret.put("granted", true);
            ret.put("required", false);
            call.resolve(ret);
            return;
        }
        AlarmManager am = (AlarmManager) getContext().getSystemService(Context.ALARM_SERVICE);
        boolean canSchedule = am != null && am.canScheduleExactAlarms();
        ret.put("granted", canSchedule);
        ret.put("required", true);
        call.resolve(ret);
    }

    @PluginMethod
    public void openExactAlarmSettings(PluginCall call) {
        Context ctx = getContext();
        try {
            Intent intent;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                intent = new Intent(Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM);
                intent.setData(Uri.parse("package:" + ctx.getPackageName()));
            } else {
                intent = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS);
                intent.setData(Uri.parse("package:" + ctx.getPackageName()));
            }
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            ctx.startActivity(intent);
        } catch (Exception e) {
            try {
                Intent fallback = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS);
                fallback.setData(Uri.parse("package:" + ctx.getPackageName()));
                fallback.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                ctx.startActivity(fallback);
            } catch (Exception ignored) {
                call.reject("无法打开精确闹钟权限设置页");
                return;
            }
        }
        JSObject ret = new JSObject();
        ret.put("opened", true);
        call.resolve(ret);
    }

    @PluginMethod
    public void openMediaSettings(PluginCall call) {
        Context ctx = getContext();
        try {
            Intent intent = new Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS);
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            ctx.startActivity(intent);
        } catch (Exception e) {
            call.reject("无法打开通知使用权设置页");
            return;
        }
        JSObject ret = new JSObject();
        ret.put("opened", true);
        call.resolve(ret);
    }

    private Set<String> getIgnoredPackages(Context ctx) {
        Set<String> ignored = new HashSet<>();
        ignored.add(ctx.getPackageName());
        ignored.add("android");
        ignored.add("com.android.systemui");
        ignored.add("com.android.settings");
        ignored.add("com.android.permissioncontroller");
        ignored.add("com.google.android.permissioncontroller");
        ignored.add("com.google.android.packageinstaller");
        ignored.add("com.android.packageinstaller");
        ignored.add("com.android.vending");
        ignored.add("com.android.phone");
        ignored.add("com.android.incallui");
        ignored.add("com.miui.home");
        ignored.add("com.miui.securitycenter");
        ignored.add("com.huawei.android.launcher");
        ignored.add("com.hihonor.android.launcher");
        ignored.add("com.oppo.launcher");
        ignored.add("com.coloros.safecenter");
        ignored.add("com.bbk.launcher2");
        ignored.add("com.sec.android.app.launcher");
        ignored.add("com.google.android.apps.nexuslauncher");

        // Dynamically ignore all home launcher apps
        try {
            Intent homeIntent = new Intent(Intent.ACTION_MAIN);
            homeIntent.addCategory(Intent.CATEGORY_HOME);
            List<ResolveInfo> homes = ctx.getPackageManager().queryIntentActivities(homeIntent, 0);
            for (ResolveInfo ri : homes) {
                if (ri != null && ri.activityInfo != null && ri.activityInfo.packageName != null) {
                    ignored.add(ri.activityInfo.packageName);
                }
            }
        } catch (Exception ignoredEx) {
        }
        return ignored;
    }

    private boolean isNoisePackage(String pkg, Set<String> ignored) {
        if (TextUtils.isEmpty(pkg)) return true;
        if (ignored.contains(pkg)) return true;
        String lower = pkg.toLowerCase(Locale.US);
        return lower.contains("launcher")
                || lower.contains("inputmethod")
                || lower.contains(".ime")
                || lower.contains("systemui");
    }

    private String getAppLabel(PackageManager pm, String pkg) {
        try {
            ApplicationInfo info = pm.getApplicationInfo(pkg, 0);
            CharSequence label = pm.getApplicationLabel(info);
            if (!TextUtils.isEmpty(label)) return label.toString();
        } catch (Exception ignored) {
        }
        return pkg;
    }

    private long overlapMs(long start, long end, long winStart, long winEnd) {
        long s = Math.max(start, winStart);
        long e = Math.min(end, winEnd);
        return e > s ? (e - s) : 0L;
    }

    @PluginMethod
    public void getTodayUsageStats(PluginCall call) {
        Context ctx = getContext();
        if (!hasUsageStatsPermission(ctx)) {
            JSObject ret = new JSObject();
            ret.put("granted", false);
            ret.put("totalMinutes", 0);
            ret.put("nightMinutes", 0);
            ret.put("topApps", new JSArray());
            call.resolve(ret);
            return;
        }

        UsageStatsManager usm = (UsageStatsManager) ctx.getSystemService(Context.USAGE_STATS_SERVICE);
        if (usm == null) {
            call.reject("当前设备不支持 UsageStatsManager");
            return;
        }

        long now = System.currentTimeMillis();
        Calendar startCal = Calendar.getInstance();
        startCal.set(Calendar.HOUR_OF_DAY, 0);
        startCal.set(Calendar.MINUTE, 0);
        startCal.set(Calendar.SECOND, 0);
        startCal.set(Calendar.MILLISECOND, 0);
        long startOfDay = startCal.getTimeInMillis();

        Calendar nightCal = Calendar.getInstance();
        nightCal.set(Calendar.HOUR_OF_DAY, 22);
        nightCal.set(Calendar.MINUTE, 0);
        nightCal.set(Calendar.SECOND, 0);
        nightCal.set(Calendar.MILLISECOND, 0);
        long nightStart = nightCal.getTimeInMillis();
        // 跨午夜熬夜时段：今日 00:00–02:00 与 22:00–24:00 均计入夜间用屏负荷
        long earlyMorningEnd = startOfDay + 2L * 60L * 60L * 1000L;
        long endOfDay = startOfDay + 24L * 60L * 60L * 1000L;

        Set<String> ignored = getIgnoredPackages(ctx);
        PackageManager pm = ctx.getPackageManager();

        Map<String, Long> durationMap = new HashMap<>();
        Map<String, Long> activeStartMap = new HashMap<>();
        long totalMs = 0L;
        long nightMs = 0L;

        // Primary: exact foreground session intervals from UsageEvents
        try {
            UsageEvents events = usm.queryEvents(startOfDay, now);
            UsageEvents.Event ev = new UsageEvents.Event();
            int resumeType = Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q
                    ? UsageEvents.Event.ACTIVITY_RESUMED
                    : UsageEvents.Event.MOVE_TO_FOREGROUND;
            int pauseType = Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q
                    ? UsageEvents.Event.ACTIVITY_PAUSED
                    : UsageEvents.Event.MOVE_TO_BACKGROUND;

            while (events != null && events.hasNextEvent()) {
                events.getNextEvent(ev);
                int type = ev.getEventType();
                long ts = ev.getTimeStamp();

                // 息屏或锁屏时立即结算所有前台会话，避免息屏时长被误计入亮屏时间
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P
                        && (type == UsageEvents.Event.SCREEN_NON_INTERACTIVE
                        || type == UsageEvents.Event.KEYGUARD_SHOWN)) {
                    for (Map.Entry<String, Long> active : activeStartMap.entrySet()) {
                        long startTs = Math.max(startOfDay, active.getValue());
                        if (ts > startTs) {
                            long dur = ts - startTs;
                            if (dur <= 6 * 60 * 60 * 1000L) {
                                durationMap.put(active.getKey(), durationMap.getOrDefault(active.getKey(), 0L) + dur);
                                totalMs += dur;
                                nightMs += overlapMs(startTs, ts, startOfDay, earlyMorningEnd)
                                        + overlapMs(startTs, ts, nightStart, endOfDay);
                            }
                        }
                    }
                    activeStartMap.clear();
                    continue;
                }

                String pkg = ev.getPackageName();
                if (isNoisePackage(pkg, ignored)) continue;

                if (type == resumeType || type == UsageEvents.Event.MOVE_TO_FOREGROUND) {
                    activeStartMap.put(pkg, ts);
                } else if (type == pauseType
                        || type == UsageEvents.Event.MOVE_TO_BACKGROUND
                        || (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q
                        && type == UsageEvents.Event.ACTIVITY_STOPPED)) {
                    Long rawStartTs = activeStartMap.remove(pkg);
                    if (rawStartTs != null) {
                        long startTs = Math.max(startOfDay, rawStartTs);
                        if (ts > startTs) {
                            long dur = ts - startTs;
                            // Ignore improbable stuck sessions (> 6 hours single segment)
                            if (dur <= 6 * 60 * 60 * 1000L) {
                                durationMap.put(pkg, durationMap.getOrDefault(pkg, 0L) + dur);
                                totalMs += dur;
                                nightMs += overlapMs(startTs, ts, startOfDay, earlyMorningEnd)
                                        + overlapMs(startTs, ts, nightStart, endOfDay);
                            }
                        }
                    }
                }
            }

            // Close any app currently open in foreground
            for (Map.Entry<String, Long> entry : activeStartMap.entrySet()) {
                long startTs = Math.max(startOfDay, entry.getValue());
                long dur = now - startTs;
                if (dur > 0 && dur <= 3 * 60 * 60 * 1000L) {
                    durationMap.put(entry.getKey(), durationMap.getOrDefault(entry.getKey(), 0L) + dur);
                    totalMs += dur;
                    nightMs += overlapMs(startTs, now, startOfDay, earlyMorningEnd)
                            + overlapMs(startTs, now, nightStart, endOfDay);
                }
            }
        } catch (Exception ignoredEx) {
        }

        // Fallback if UsageEvents returned nothing on some vendor ROMs
        if (totalMs < 60_000L) {
            try {
                List<UsageStats> statsList = usm.queryUsageStats(
                        UsageStatsManager.INTERVAL_DAILY,
                        startOfDay,
                        now
                );
                if (statsList != null && !statsList.isEmpty()) {
                    Map<String, Long> fallbackMap = new HashMap<>();
                    long fallbackTotal = 0L;
                    for (UsageStats us : statsList) {
                        if (us.getLastTimeUsed() < startOfDay) continue;
                        String pkg = us.getPackageName();
                        if (isNoisePackage(pkg, ignored)) continue;
                        long fg = us.getTotalTimeInForeground();
                        if (fg > 0) {
                            fallbackMap.put(pkg, fallbackMap.getOrDefault(pkg, 0L) + fg);
                            fallbackTotal += fg;
                        }
                    }
                    if (fallbackTotal > totalMs) {
                        durationMap = fallbackMap;
                        totalMs = fallbackTotal;
                    }
                }
            } catch (Exception ignoredEx) {
            }
        }

        List<Map.Entry<String, Long>> sorted = new ArrayList<>(durationMap.entrySet());
        Collections.sort(sorted, new Comparator<Map.Entry<String, Long>>() {
            @Override
            public int compare(Map.Entry<String, Long> a, Map.Entry<String, Long> b) {
                return Long.compare(b.getValue(), a.getValue());
            }
        });

        JSArray topApps = new JSArray();
        int count = 0;
        for (Map.Entry<String, Long> item : sorted) {
            long mins = Math.round(item.getValue() / 60_000.0);
            if (mins < 1) continue;
            JSObject obj = new JSObject();
            obj.put("packageName", item.getKey());
            obj.put("appName", getAppLabel(pm, item.getKey()));
            obj.put("minutes", mins);
            topApps.put(obj);
            count += 1;
            if (count >= 5) break;
        }

        JSObject ret = new JSObject();
        ret.put("granted", true);
        ret.put("totalMinutes", Math.round(totalMs / 60_000.0));
        ret.put("nightMinutes", Math.round(nightMs / 60_000.0));
        ret.put("topApps", topApps);
        ret.put("queriedAt", new SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss", Locale.US).format(new Date(now)));
        call.resolve(ret);
    }

    // ===== 晚间充电邀请：前端同步配置 / 标记今晚已生成播报 =====

    @PluginMethod
    public void syncChargeInviteConfig(PluginCall call) {
        boolean enabled = Boolean.TRUE.equals(call.getBoolean("enabled", false));
        Integer restMinutes = call.getInt("restMinutes", 23 * 60);
        String theme = call.getString("theme", "minimal");
        String userName = call.getString("userName", "");
        ChargeInviteHelper.saveConfig(
                getContext(),
                enabled,
                restMinutes == null ? 23 * 60 : restMinutes,
                theme,
                userName
        );
        call.resolve();
    }

    @PluginMethod
    public void markBroadcastGenerated(PluginCall call) {
        long at = call.getData().optLong("at", System.currentTimeMillis());
        ChargeInviteHelper.markBroadcastGenerated(getContext(), at);
        call.resolve();
    }

    private static final String BACKUP_PREFS_NAME = "backup_export_prefs";
    private static final String KEY_BACKUP_TREE_URI = "treeUri";
    private static final String KEY_BACKUP_DISPLAY_NAME = "displayName";

    private String pendingSaveContent;
    private String pendingSaveFilename;
    private NativeTtsHelper nativeTts;
    private FlipToMuteHelper flipToMuteHelper;

    private static volatile String sPendingWidgetAction = null;

    private synchronized NativeTtsHelper getNativeTts() {
        if (nativeTts == null) {
            nativeTts = new NativeTtsHelper(getContext(), new NativeTtsHelper.EventListener() {
                @Override
                public void onStart(String utteranceId) {
                    JSObject ev = new JSObject();
                    ev.put("type", "start");
                    ev.put("utteranceId", utteranceId);
                    notifyListeners("nativeTtsEvent", ev, false);
                }

                @Override
                public void onDone(String utteranceId) {
                    JSObject ev = new JSObject();
                    ev.put("type", "done");
                    ev.put("utteranceId", utteranceId);
                    notifyListeners("nativeTtsEvent", ev, false);
                }

                @Override
                public void onError(String utteranceId, String message) {
                    JSObject ev = new JSObject();
                    ev.put("type", "error");
                    ev.put("utteranceId", utteranceId);
                    ev.put("message", message);
                    notifyListeners("nativeTtsEvent", ev, false);
                }
            });
        }
        return nativeTts;
    }

    private synchronized FlipToMuteHelper getFlipToMuteHelper() {
        if (flipToMuteHelper == null) {
            flipToMuteHelper = new FlipToMuteHelper(getContext(), mode -> {
                JSObject ev = new JSObject();
                ev.put("mode", mode);
                notifyListeners("flipToMute", ev, false);
            });
        }
        return flipToMuteHelper;
    }

    @PluginMethod
    public void startFlipToMute(PluginCall call) {
        int holdMs = call.getInt("holdMs", 850);
        FlipToMuteHelper helper = getFlipToMuteHelper();
        boolean active = helper.start(holdMs);
        JSObject ret = new JSObject();
        ret.put("active", active);
        ret.put("supported", helper.isSupported());
        ret.put("hasProximity", helper.hasProximitySensor());
        call.resolve(ret);
    }

    @PluginMethod
    public void stopFlipToMute(PluginCall call) {
        if (flipToMuteHelper != null) {
            flipToMuteHelper.stop();
        }
        JSObject ret = new JSObject();
        ret.put("stopped", true);
        call.resolve(ret);
    }

    @Override
    protected void handleOnDestroy() {
        if (flipToMuteHelper != null) {
            flipToMuteHelper.stop();
            flipToMuteHelper = null;
        }
        if (nativeTts != null) {
            nativeTts.shutdown();
            nativeTts = null;
        }
        super.handleOnDestroy();
    }

    @PluginMethod
    public void checkNativeTtsStatus(PluginCall call) {
        getNativeTts().checkStatus(status -> {
            JSObject ret = new JSObject();
            ret.put("available", status.available);
            ret.put("zhSupported", status.zhSupported);
            ret.put("voiceCount", status.voiceCount);
            ret.put("engine", status.engine);
            ret.put("reason", status.reason);
            call.resolve(ret);
        });
    }

    @PluginMethod
    public void speakNativeTts(PluginCall call) {
        String text = call.getString("text", "");
        Float rate = call.getFloat("rate", 0.95f);
        Float pitch = call.getFloat("pitch", 1.0f);
        String utteranceId = call.getString("utteranceId", "utt_" + System.currentTimeMillis());

        getNativeTts().speak(
                text,
                rate == null ? 0.95f : rate,
                pitch == null ? 1.0f : pitch,
                utteranceId,
                status -> {
                    JSObject ret = new JSObject();
                    ret.put("started", status.available && status.zhSupported && TextUtils.isEmpty(status.reason));
                    ret.put("utteranceId", utteranceId);
                    ret.put("reason", status.reason);
                    call.resolve(ret);
                }
        );
    }

    @PluginMethod
    public void stopNativeTts(PluginCall call) {
        if (nativeTts != null) {
            nativeTts.stop();
        }
        JSObject ret = new JSObject();
        ret.put("stopped", true);
        call.resolve(ret);
    }

    public static void setPendingWidgetAction(String action) {
        if (!TextUtils.isEmpty(action)) {
            sPendingWidgetAction = action;
        }
    }

    public void dispatchWidgetAction(String action) {
        if (TextUtils.isEmpty(action)) return;
        if (hasListeners("widgetAction")) {
            sPendingWidgetAction = null;
            JSObject data = new JSObject();
            data.put("action", action);
            notifyListeners("widgetAction", data, false);
        } else {
            sPendingWidgetAction = action;
        }
    }

    @PluginMethod
    public void updateWidgetData(PluginCall call) {
        int sanity = call.getInt("sanity", 96);
        int maxSanity = call.getInt("maxSanity", 135);
        long sanityUpdatedAt = call.getData().optLong("sanityUpdatedAt", System.currentTimeMillis());
        int recoverMinutesPerPoint = call.getInt("recoverMinutesPerPoint", 6);
        boolean checkedInToday = Boolean.TRUE.equals(call.getBoolean("checkedInToday", false));
        String quote = call.getString("quote", "");
        String theme = call.getString("theme", "prts");

        WidgetUpdateHelper.saveWidgetData(
                getContext(),
                sanity,
                maxSanity,
                sanityUpdatedAt,
                recoverMinutesPerPoint,
                checkedInToday,
                quote,
                theme
        );
        JSObject ret = new JSObject();
        ret.put("ok", true);
        call.resolve(ret);
    }

    @PluginMethod
    public void consumePendingWidgetAction(PluginCall call) {
        String action = sPendingWidgetAction;
        sPendingWidgetAction = null;
        JSObject ret = new JSObject();
        ret.put("action", action != null ? action : JSObject.NULL);
        call.resolve(ret);
    }

    @PluginMethod
    public void clearNativeData(PluginCall call) {
        Context ctx = getContext();
        MediaTrackListenerService.clearAll(ctx);
        ChargeInviteHelper.clearAll(ctx);
        clearBackupDirectoryInternal(ctx);
        WidgetUpdateHelper.clearWidgetData(ctx);
        call.resolve();
    }

    // ===== 自定义备份导出位置（Android SAF） =====

    private boolean hasPersistedWritePermission(Context ctx, Uri uri) {
        if (uri == null) return false;
        try {
            List<UriPermission> perms = ctx.getContentResolver().getPersistedUriPermissions();
            for (UriPermission p : perms) {
                if (uri.equals(p.getUri()) && p.isWritePermission()) {
                    return true;
                }
            }
        } catch (Exception ignored) {
        }
        return false;
    }

    private void releasePersistablePermissionQuietly(Context ctx, Uri uri) {
        if (uri == null) return;
        try {
            int flags = Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_WRITE_URI_PERMISSION;
            ctx.getContentResolver().releasePersistableUriPermission(uri, flags);
        } catch (Exception ignored) {
        }
    }

    private void clearBackupDirectoryInternal(Context ctx) {
        SharedPreferences prefs = ctx.getSharedPreferences(BACKUP_PREFS_NAME, Context.MODE_PRIVATE);
        String oldUriStr = prefs.getString(KEY_BACKUP_TREE_URI, null);
        if (!TextUtils.isEmpty(oldUriStr)) {
            try {
                releasePersistablePermissionQuietly(ctx, Uri.parse(oldUriStr));
            } catch (Exception ignored) {
            }
        }
        prefs.edit().clear().apply();
    }

    private String resolveTreeDisplayName(Context ctx, Uri treeUri) {
        if (treeUri == null) return "";
        try {
            String docId = DocumentsContract.getTreeDocumentId(treeUri);
            Uri docUri = DocumentsContract.buildDocumentUriUsingTree(treeUri, docId);
            Cursor cursor = ctx.getContentResolver().query(
                    docUri,
                    new String[]{DocumentsContract.Document.COLUMN_DISPLAY_NAME},
                    null,
                    null,
                    null
            );
            if (cursor != null) {
                try {
                    if (cursor.moveToFirst() && !cursor.isNull(0)) {
                        String name = cursor.getString(0);
                        if (!TextUtils.isEmpty(name)) {
                            // 尝试保留上级路径信息（如 primary:Documents/Backup -> Documents/Backup）
                            if (!TextUtils.isEmpty(docId) && docId.contains(":")) {
                                String afterColon = docId.substring(docId.indexOf(':') + 1);
                                if (!TextUtils.isEmpty(afterColon)) {
                                    return afterColon;
                                }
                            }
                            return name;
                        }
                    }
                } finally {
                    cursor.close();
                }
            }
            if (!TextUtils.isEmpty(docId) && docId.contains(":")) {
                String afterColon = docId.substring(docId.indexOf(':') + 1);
                if (!TextUtils.isEmpty(afterColon)) return afterColon;
            }
        } catch (Exception ignored) {
        }
        return "已选文件夹";
    }

    private String resolveSingleFileDisplayName(Context ctx, Uri fileUri, String fallback) {
        if (fileUri == null) return fallback;
        try {
            Cursor cursor = ctx.getContentResolver().query(
                    fileUri,
                    new String[]{OpenableColumns.DISPLAY_NAME},
                    null,
                    null,
                    null
            );
            if (cursor != null) {
                try {
                    if (cursor.moveToFirst() && !cursor.isNull(0)) {
                        String name = cursor.getString(0);
                        if (!TextUtils.isEmpty(name)) return name;
                    }
                } finally {
                    cursor.close();
                }
            }
        } catch (Exception ignored) {
        }
        return fallback;
    }

    private boolean writeUtf8ToUri(ContentResolver resolver, Uri targetUri, String content) {
        if (targetUri == null) return false;
        try (OutputStream out = resolver.openOutputStream(targetUri, "wt")) {
            if (out == null) return false;
            out.write((content == null ? "" : content).getBytes(StandardCharsets.UTF_8));
            out.flush();
            return true;
        } catch (Exception e) {
            return false;
        }
    }

    @PluginMethod
    public void getBackupDirectory(PluginCall call) {
        Context ctx = getContext();
        SharedPreferences prefs = ctx.getSharedPreferences(BACKUP_PREFS_NAME, Context.MODE_PRIVATE);
        String uriStr = prefs.getString(KEY_BACKUP_TREE_URI, null);
        String displayName = prefs.getString(KEY_BACKUP_DISPLAY_NAME, null);

        JSObject ret = new JSObject();
        if (!TextUtils.isEmpty(uriStr)) {
            Uri uri = Uri.parse(uriStr);
            if (hasPersistedWritePermission(ctx, uri)) {
                ret.put("uri", uriStr);
                ret.put("displayName", TextUtils.isEmpty(displayName) ? resolveTreeDisplayName(ctx, uri) : displayName);
                call.resolve(ret);
                return;
            }
            // 权限已被系统撤销，清理失效记录
            prefs.edit().clear().apply();
        }
        ret.put("uri", JSObject.NULL);
        ret.put("displayName", JSObject.NULL);
        call.resolve(ret);
    }

    @PluginMethod
    public void pickBackupDirectory(PluginCall call) {
        try {
            Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT_TREE);
            intent.addFlags(
                    Intent.FLAG_GRANT_READ_URI_PERMISSION
                            | Intent.FLAG_GRANT_WRITE_URI_PERMISSION
                            | Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION
                            | Intent.FLAG_GRANT_PREFIX_URI_PERMISSION
            );
            startActivityForResult(call, intent, "onPickBackupDirectoryResult");
        } catch (Exception e) {
            call.reject("无法打开文件夹选择器：" + e.getMessage());
        }
    }

    @ActivityCallback
    private void onPickBackupDirectoryResult(PluginCall call, ActivityResult result) {
        if (call == null) return;
        JSObject ret = new JSObject();
        if (result == null || result.getResultCode() != Activity.RESULT_OK || result.getData() == null) {
            ret.put("cancelled", true);
            call.resolve(ret);
            return;
        }
        Uri treeUri = result.getData().getData();
        if (treeUri == null) {
            ret.put("cancelled", true);
            call.resolve(ret);
            return;
        }

        Context ctx = getContext();
        try {
            int takeFlags = Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_WRITE_URI_PERMISSION;
            ctx.getContentResolver().takePersistableUriPermission(treeUri, takeFlags);
        } catch (SecurityException e) {
            call.reject("无法获取该文件夹的永久写入权限，请选择其他目录。");
            return;
        }

        SharedPreferences prefs = ctx.getSharedPreferences(BACKUP_PREFS_NAME, Context.MODE_PRIVATE);
        String oldUriStr = prefs.getString(KEY_BACKUP_TREE_URI, null);
        if (!TextUtils.isEmpty(oldUriStr) && !oldUriStr.equals(treeUri.toString())) {
            try {
                releasePersistablePermissionQuietly(ctx, Uri.parse(oldUriStr));
            } catch (Exception ignored) {
            }
        }

        String displayName = resolveTreeDisplayName(ctx, treeUri);
        prefs.edit()
                .putString(KEY_BACKUP_TREE_URI, treeUri.toString())
                .putString(KEY_BACKUP_DISPLAY_NAME, displayName)
                .apply();

        ret.put("cancelled", false);
        ret.put("uri", treeUri.toString());
        ret.put("displayName", displayName);
        call.resolve(ret);
    }

    @PluginMethod
    public void clearBackupDirectory(PluginCall call) {
        clearBackupDirectoryInternal(getContext());
        JSObject ret = new JSObject();
        ret.put("cleared", true);
        call.resolve(ret);
    }

    @PluginMethod
    public void saveBackupFile(PluginCall call) {
        String filename = call.getString("filename", "evening-diary-backup.json");
        String content = call.getString("content", "");
        String mimeType = call.getString("mimeType", "application/json");
        boolean useCreateDialog = Boolean.TRUE.equals(call.getBoolean("useCreateDialog", false));

        if (!TextUtils.isEmpty(mimeType) && mimeType.contains(";")) {
            mimeType = mimeType.substring(0, mimeType.indexOf(';')).trim();
        }
        if (TextUtils.isEmpty(mimeType)) {
            mimeType = "application/octet-stream";
        }

        Context ctx = getContext();
        if (!useCreateDialog) {
            SharedPreferences prefs = ctx.getSharedPreferences(BACKUP_PREFS_NAME, Context.MODE_PRIVATE);
            String uriStr = prefs.getString(KEY_BACKUP_TREE_URI, null);
            String displayName = prefs.getString(KEY_BACKUP_DISPLAY_NAME, null);
            if (!TextUtils.isEmpty(uriStr)) {
                Uri treeUri = Uri.parse(uriStr);
                if (hasPersistedWritePermission(ctx, treeUri)) {
                    try {
                        String treeDocId = DocumentsContract.getTreeDocumentId(treeUri);
                        Uri parentDocUri = DocumentsContract.buildDocumentUriUsingTree(treeUri, treeDocId);
                        Uri createdUri = DocumentsContract.createDocument(
                                ctx.getContentResolver(),
                                parentDocUri,
                                mimeType,
                                filename
                        );
                        if (createdUri != null && writeUtf8ToUri(ctx.getContentResolver(), createdUri, content)) {
                            String actualName = resolveSingleFileDisplayName(ctx, createdUri, filename);
                            JSObject ret = new JSObject();
                            ret.put("saved", true);
                            ret.put("method", "android-saf");
                            ret.put("uri", createdUri.toString());
                            ret.put("filename", actualName);
                            ret.put("locationLabel", TextUtils.isEmpty(displayName) ? resolveTreeDisplayName(ctx, treeUri) : displayName);
                            call.resolve(ret);
                            return;
                        }
                    } catch (Exception ignored) {
                        // 目录被删除或写入受限，降级到系统“另存为”选择器
                    }
                } else {
                    prefs.edit().clear().apply();
                }
            }
        }

        // 未配置自定义目录，或目录不可写时：弹出系统保存文件对话框
        pendingSaveContent = content;
        pendingSaveFilename = filename;
        try {
            Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT);
            intent.addCategory(Intent.CATEGORY_OPENABLE);
            intent.setType(mimeType);
            intent.putExtra(Intent.EXTRA_TITLE, filename);
            startActivityForResult(call, intent, "onSaveBackupFileResult");
        } catch (Exception e) {
            pendingSaveContent = null;
            pendingSaveFilename = null;
            call.reject("无法打开系统保存对话框：" + e.getMessage());
        }
    }

    @ActivityCallback
    private void onSaveBackupFileResult(PluginCall call, ActivityResult result) {
        String content = pendingSaveContent;
        String fallbackName = pendingSaveFilename != null ? pendingSaveFilename : "evening-diary-backup.json";
        pendingSaveContent = null;
        pendingSaveFilename = null;

        if (call == null) return;
        JSObject ret = new JSObject();
        if (result == null || result.getResultCode() != Activity.RESULT_OK || result.getData() == null) {
            ret.put("saved", false);
            ret.put("cancelled", true);
            call.resolve(ret);
            return;
        }
        Uri targetUri = result.getData().getData();
        if (targetUri == null) {
            ret.put("saved", false);
            ret.put("cancelled", true);
            call.resolve(ret);
            return;
        }
        Context ctx = getContext();
        if (writeUtf8ToUri(ctx.getContentResolver(), targetUri, content)) {
            ret.put("saved", true);
            ret.put("method", "android-picker");
            ret.put("uri", targetUri.toString());
            ret.put("filename", resolveSingleFileDisplayName(ctx, targetUri, fallbackName));
            ret.put("locationLabel", "所选位置");
            call.resolve(ret);
        } else {
            call.reject("写入文件失败，请重试或更换保存位置。");
        }
    }

    /** 由 MainActivity 的 OnBackPressedCallback 调用，把系统返回键派发给前端返回栈。 */
    public boolean dispatchBackButton() {
        if (!hasListeners("backButton")) {
            return false;
        }
        notifyListeners("backButton", new JSObject(), false);
        return true;
    }

    @PluginMethod
    public void getWindowInsets(PluginCall call) {
        JSObject ret = new JSObject();
        Activity activity = getActivity();
        if (activity == null || activity.getWindow() == null) {
            ret.put("top", 0);
            ret.put("right", 0);
            ret.put("bottom", 0);
            ret.put("left", 0);
            ret.put("imeVisible", false);
            call.resolve(ret);
            return;
        }
        activity.runOnUiThread(() -> {
            View decor = activity.getWindow().getDecorView();
            WindowInsetsCompat rootInsets = ViewCompat.getRootWindowInsets(decor);
            float density = activity.getResources().getDisplayMetrics().density;
            if (density <= 0f) density = 1f;

            int top = 0;
            int right = 0;
            int bottom = 0;
            int left = 0;
            boolean imeVisible = false;

            if (rootInsets != null) {
                Insets bars = rootInsets.getInsets(
                    WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.displayCutout()
                );
                Insets ime = rootInsets.getInsets(WindowInsetsCompat.Type.ime());
                imeVisible = rootInsets.isVisible(WindowInsetsCompat.Type.ime()) && ime.bottom > 0;
                top = MainActivity.toCssPixels(bars.top, density);
                right = MainActivity.toCssPixels(bars.right, density);
                bottom = imeVisible ? 0 : MainActivity.toCssPixels(bars.bottom, density);
                left = MainActivity.toCssPixels(bars.left, density);
            } else {
                // 极早冷启动兜底：回退读取系统 status_bar_height 资源
                int resId = activity.getResources().getIdentifier("status_bar_height", "dimen", "android");
                if (resId > 0) {
                    top = MainActivity.toCssPixels(activity.getResources().getDimensionPixelSize(resId), density);
                }
            }

            ret.put("top", top);
            ret.put("right", right);
            ret.put("bottom", bottom);
            ret.put("left", left);
            ret.put("imeVisible", imeVisible);
            call.resolve(ret);
        });
    }

    @PluginMethod
    public void exitApp(PluginCall call) {
        call.resolve();
        if (getActivity() != null) {
            getActivity().runOnUiThread(() -> getActivity().finish());
        }
    }

    /** 点击充电邀请通知或桌面小组件按钮时：把目标页面/动作通知给前端（兼容冷启动与热启动）。 */
    @Override
    protected void handleOnNewIntent(Intent intent) {
        super.handleOnNewIntent(intent);
        if (intent == null) return;
        String tab = intent.getStringExtra(ChargeInviteHelper.EXTRA_OPEN_TAB);
        if (tab != null && !tab.isEmpty()) {
            intent.removeExtra(ChargeInviteHelper.EXTRA_OPEN_TAB);
            JSObject data = new JSObject();
            data.put("openTab", tab);
            notifyListeners("openTab", data, true);
        }
        String widgetAction = intent.getStringExtra(WidgetUpdateHelper.EXTRA_WIDGET_ACTION);
        if (widgetAction != null && !widgetAction.isEmpty()) {
            intent.removeExtra(WidgetUpdateHelper.EXTRA_WIDGET_ACTION);
            dispatchWidgetAction(widgetAction);
        }
    }

    @PluginMethod
    public void getTodaySongs(PluginCall call) {
        Context ctx = getContext();
        boolean granted = hasMediaListenerPermission(ctx);
        JSONArray songsJson = MediaTrackListenerService.getTodaySongsArray(ctx);
        JSArray songs = new JSArray();
        try {
            for (int i = 0; i < songsJson.length(); i++) {
                songs.put(songsJson.getJSONObject(i));
            }
        } catch (Exception ignored) {
        }

        JSObject ret = new JSObject();
        ret.put("granted", granted);
        ret.put("songs", songs);
        if (songsJson.length() > 0) {
            try {
                ret.put("topSong", JSObject.fromJSONObject(songsJson.getJSONObject(0)));
            } catch (Exception ignored) {
                ret.put("topSong", JSObject.NULL);
            }
        } else {
            ret.put("topSong", JSObject.NULL);
        }
        call.resolve(ret);
    }
}
