package com.yybeveninglog.app;

import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Build;
import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;
import java.util.Calendar;

/**
 * 晚间充电邀请：插上充电线 + 处于晚间休息时段 + 今晚尚未生成播报 -> 弹一条克制的本地通知。
 * 配置与状态全部存放在 SharedPreferences，由前端通过 DeviceInsightsPlugin 同步。
 *
 * 时段定义：休息时间前 90 分钟 ~ 次日 02:00（例如休息时间 23:00 -> 21:30–02:00）。
 * 每个“夜晚时段”最多邀请一次，避免反复插拔造成打扰。
 */
public final class ChargeInviteHelper {

    static final String PREFS_NAME = "device_insights_charge";
    static final String CHANNEL_ID = "charge_invite_channel";
    static final String EXTRA_OPEN_TAB = "openTab";
    static final String ACTION_OPEN_BROADCAST = "com.yybeveninglog.app.OPEN_BROADCAST";
    private static final int NOTIFICATION_ID = 41001;
    private static final int LEAD_MINUTES = 90;
    private static final int END_MINUTES = 120; // 02:00

    private ChargeInviteHelper() {
    }

    static void saveConfig(Context ctx, boolean enabled, int restMinutes, String theme, String userName) {
        SharedPreferences.Editor ed = ctx.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE).edit();
        ed.putBoolean("enabled", enabled);
        ed.putInt("restMinutes", Math.max(0, Math.min(1439, restMinutes)));
        ed.putString("theme", theme == null ? "minimal" : theme);
        ed.putString("userName", userName == null ? "" : userName);
        ed.apply();
    }

    static void markBroadcastGenerated(Context ctx, long atMs) {
        SharedPreferences prefs = ctx.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        long old = prefs.getLong("lastBroadcastAt", 0L);
        if (atMs > old) {
            prefs.edit().putLong("lastBroadcastAt", atMs).apply();
        }
    }

    static void clearAll(Context ctx) {
        ctx.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE).edit().clear().apply();
    }

    /**
     * 计算晚间充电邀请时段（从休息时间前 90 分钟开始）：
     * - 常规晚间作息（startMin 到 02:00 间隔 3–8 小时，对应休息时间约 19:30–00:30）：保持 [startMin, 02:00]
     * - 其余熬夜或极早睡作息：采用稳定 3 小时窗口 [restMin - 90m, restMin + 90m]，避免窗口为空或全天误触发
     */
    private static int windowDurationMinutes(int startMin) {
        int distToTwoAm = ((END_MINUTES - startMin) % 1440 + 1440) % 1440;
        if (distToTwoAm >= 180 && distToTwoAm <= 480) {
            return distToTwoAm;
        }
        return 180;
    }

    private static boolean inWindow(Calendar now, int startMin, int durationMin) {
        int cur = now.get(Calendar.HOUR_OF_DAY) * 60 + now.get(Calendar.MINUTE);
        int elapsed = ((cur - startMin) % 1440 + 1440) % 1440;
        return elapsed < durationMin;
    }

    /** 最近一次时段开始的时刻（用于判断“今晚”是否已生成播报 / 已邀请）。 */
    private static long sessionStartMillis(Calendar now, int startMin) {
        Calendar c = (Calendar) now.clone();
        c.set(Calendar.HOUR_OF_DAY, startMin / 60);
        c.set(Calendar.MINUTE, startMin % 60);
        c.set(Calendar.SECOND, 0);
        c.set(Calendar.MILLISECOND, 0);
        if (c.after(now)) {
            c.add(Calendar.DAY_OF_YEAR, -1);
        }
        return c.getTimeInMillis();
    }

    static void maybeInvite(Context ctx) {
        try {
            SharedPreferences prefs = ctx.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
            if (!prefs.getBoolean("enabled", false)) return;

            Calendar now = Calendar.getInstance();
            int restMin = prefs.getInt("restMinutes", 23 * 60);
            int startMin = ((restMin - LEAD_MINUTES) % 1440 + 1440) % 1440;
            int durationMin = windowDurationMinutes(startMin);
            if (!inWindow(now, startMin, durationMin)) return;

            long sessionStart = sessionStartMillis(now, startMin);
            // 兼容用户在晚间提醒窗口前（如 20:00–21:30）已提前生成今晚播报：窗口前 4 小时起算为“今晚”
            long eveningBroadcastCutoff = sessionStart - 4L * 60L * 60L * 1000L;
            if (prefs.getLong("lastBroadcastAt", 0L) >= eveningBroadcastCutoff) return; // 今晚已生成播报
            if (prefs.getLong("lastInviteAt", 0L) >= sessionStart) return; // 今晚已邀请过

            if (!NotificationManagerCompat.from(ctx).areNotificationsEnabled()) return;

            ensureChannel(ctx);

            boolean prts = "prts".equals(prefs.getString("theme", "minimal"));
            String userName = prefs.getString("userName", "");
            String call = (userName == null || userName.trim().isEmpty()) ? "博士" : userName.trim();
            String title = prts ? "[终端接入外部供电]" : "晚间简报";
            String body = prts
                    ? call + "，是否立即启动今日夜间简报？"
                    : "已接通电源，要听今晚的总结吗？";

            Intent launch = new Intent(ctx, MainActivity.class);
            launch.setAction(ACTION_OPEN_BROADCAST);
            launch.putExtra(EXTRA_OPEN_TAB, "broadcast");
            launch.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK
                    | Intent.FLAG_ACTIVITY_CLEAR_TOP
                    | Intent.FLAG_ACTIVITY_SINGLE_TOP);
            PendingIntent pi = PendingIntent.getActivity(
                    ctx,
                    4101,
                    launch,
                    PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
            );

            NotificationCompat.Builder builder = new NotificationCompat.Builder(ctx, CHANNEL_ID)
                    .setSmallIcon(R.drawable.ic_stat_evening_log)
                    .setColor(0xFF22BBFF)
                    .setContentTitle(title)
                    .setContentText(body)
                    .setStyle(new NotificationCompat.BigTextStyle().bigText(body))
                    .setCategory(NotificationCompat.CATEGORY_REMINDER)
                    .setPriority(NotificationCompat.PRIORITY_DEFAULT)
                    .setAutoCancel(true)
                    .setContentIntent(pi);

            NotificationManagerCompat.from(ctx).notify(NOTIFICATION_ID, builder.build());
            prefs.edit().putLong("lastInviteAt", now.getTimeInMillis()).apply();
        } catch (SecurityException ignored) {
            // POST_NOTIFICATIONS 被撤销时静默放弃
        } catch (Exception ignored) {
        }
    }

    private static void ensureChannel(Context ctx) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;
        NotificationManager nm = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null || nm.getNotificationChannel(CHANNEL_ID) != null) return;
        NotificationChannel channel = new NotificationChannel(
                CHANNEL_ID,
                "晚间充电播报邀请",
                NotificationManager.IMPORTANCE_DEFAULT
        );
        channel.setDescription("夜间插上充电线时，邀请你收听今晚的总结");
        nm.createNotificationChannel(channel);
    }
}
