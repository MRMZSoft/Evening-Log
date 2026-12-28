package com.yybeveninglog.app;

import android.app.AppOpsManager;
import android.app.usage.UsageEvents;
import android.app.usage.UsageStats;
import android.app.usage.UsageStatsManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ApplicationInfo;
import android.content.pm.PackageManager;
import android.content.pm.ResolveInfo;
import android.net.Uri;
import android.os.Build;
import android.os.Process;
import android.provider.Settings;
import android.text.TextUtils;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import org.json.JSONArray;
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
                        long startTs = active.getValue();
                        if (ts > startTs) {
                            long dur = ts - startTs;
                            if (dur <= 6 * 60 * 60 * 1000L) {
                                durationMap.put(active.getKey(), durationMap.getOrDefault(active.getKey(), 0L) + dur);
                                totalMs += dur;
                                if (now >= nightStart) {
                                    nightMs += overlapMs(startTs, ts, nightStart, now);
                                }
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
                    Long startTs = activeStartMap.remove(pkg);
                    if (startTs != null && ts > startTs) {
                        long dur = ts - startTs;
                        // Ignore improbable stuck sessions (> 6 hours single segment)
                        if (dur <= 6 * 60 * 60 * 1000L) {
                            durationMap.put(pkg, durationMap.getOrDefault(pkg, 0L) + dur);
                            totalMs += dur;
                            if (now >= nightStart) {
                                nightMs += overlapMs(startTs, ts, nightStart, now);
                            }
                        }
                    }
                }
            }

            // Close any app currently open in foreground
            for (Map.Entry<String, Long> entry : activeStartMap.entrySet()) {
                long startTs = entry.getValue();
                long dur = now - startTs;
                if (dur > 0 && dur <= 3 * 60 * 60 * 1000L) {
                    durationMap.put(entry.getKey(), durationMap.getOrDefault(entry.getKey(), 0L) + dur);
                    totalMs += dur;
                    if (now >= nightStart) {
                        nightMs += overlapMs(startTs, now, nightStart, now);
                    }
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

    @PluginMethod
    public void clearNativeData(PluginCall call) {
        Context ctx = getContext();
        MediaTrackListenerService.clearAll(ctx);
        ChargeInviteHelper.clearAll(ctx);
        call.resolve();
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
    public void exitApp(PluginCall call) {
        call.resolve();
        if (getActivity() != null) {
            getActivity().runOnUiThread(() -> getActivity().finish());
        }
    }

    /** 点击充电邀请通知时：把目标页面通知给前端。冷启动时事件会被保留，直到前端注册监听。 */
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
