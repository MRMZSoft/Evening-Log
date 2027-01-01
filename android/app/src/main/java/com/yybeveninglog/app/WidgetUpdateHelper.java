package com.yybeveninglog.app;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Color;
import android.text.TextUtils;
import android.view.View;
import android.widget.RemoteViews;

import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;

/**
 * 2×2 理智微件 & 4×2 终端横卡 共用数据存储与 RemoteViews 渲染工具。
 * 仅调用全版本 Android 兼容的标准 RemoteViews 方法，并在未打开 App 时自主推算恢复后的实时理智值。
 */
public final class WidgetUpdateHelper {

    public static final String PREFS_NAME = "NightDiaryWidgetPrefs";
    public static final String EXTRA_WIDGET_ACTION = "widget_action";
    public static final String ACTION_QUICK_NOTE = "quick_note";
    public static final String ACTION_BROADCAST = "broadcast";

    private static final String KEY_SANITY = "sanity";
    private static final String KEY_MAX_SANITY = "maxSanity";
    private static final String KEY_SANITY_UPDATED_AT = "sanityUpdatedAt";
    private static final String KEY_RECOVER_MINUTES = "recoverMinutesPerPoint";
    private static final String KEY_CHECKED_IN_TODAY = "checkedInToday";
    private static final String KEY_CHECKED_IN_DATE = "checkedInDate";
    private static final String KEY_QUOTE = "quote";
    private static final String KEY_THEME = "theme";

    private static final String DEFAULT_QUOTE = "在长夜沉寂之前，把今天的思绪安放妥当。";

    private WidgetUpdateHelper() {}

    private static String todayDateKey() {
        return new SimpleDateFormat("yyyy-MM-dd", Locale.US).format(new Date());
    }

    public static void saveWidgetData(
            Context context,
            int sanity,
            int maxSanity,
            long sanityUpdatedAt,
            int recoverMinutesPerPoint,
            boolean checkedInToday,
            String quote,
            String theme
    ) {
        if (context == null) return;
        int safeMax = maxSanity > 0 ? maxSanity : ("prts".equals(theme) ? 135 : 100);
        int safeSanity = Math.max(0, Math.min(safeMax, sanity));
        int safeRecover = recoverMinutesPerPoint > 0 ? recoverMinutesPerPoint : 6;
        long safeUpdatedAt = sanityUpdatedAt > 0 ? sanityUpdatedAt : System.currentTimeMillis();
        String safeTheme = "minimal".equals(theme) ? "minimal" : "prts";

        SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        SharedPreferences.Editor editor = prefs.edit()
                .putInt(KEY_SANITY, safeSanity)
                .putInt(KEY_MAX_SANITY, safeMax)
                .putLong(KEY_SANITY_UPDATED_AT, safeUpdatedAt)
                .putInt(KEY_RECOVER_MINUTES, safeRecover)
                .putBoolean(KEY_CHECKED_IN_TODAY, checkedInToday)
                .putString(KEY_CHECKED_IN_DATE, checkedInToday ? todayDateKey() : "")
                .putString(KEY_THEME, safeTheme);

        if (!TextUtils.isEmpty(quote)) {
            editor.putString(KEY_QUOTE, quote.trim());
        }
        editor.apply();

        refreshAllWidgets(context);
    }

    public static void clearWidgetData(Context context) {
        if (context == null) return;
        context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE).edit().clear().apply();
        refreshAllWidgets(context);
    }

    public static void refreshAllWidgets(Context context) {
        if (context == null) return;
        try {
            AppWidgetManager manager = AppWidgetManager.getInstance(context);
            if (manager == null) return;

            ComponentName cn2x2 = new ComponentName(context, Widget2x2Provider.class);
            int[] ids2x2 = manager.getAppWidgetIds(cn2x2);
            if (ids2x2 != null && ids2x2.length > 0) {
                Intent broadcast2x2 = new Intent(context, Widget2x2Provider.class);
                broadcast2x2.setAction(AppWidgetManager.ACTION_APPWIDGET_UPDATE);
                broadcast2x2.putExtra(AppWidgetManager.EXTRA_APPWIDGET_IDS, ids2x2);
                context.sendBroadcast(broadcast2x2);
            }

            ComponentName cn4x2 = new ComponentName(context, Widget4x2Provider.class);
            int[] ids4x2 = manager.getAppWidgetIds(cn4x2);
            if (ids4x2 != null && ids4x2.length > 0) {
                Intent broadcast4x2 = new Intent(context, Widget4x2Provider.class);
                broadcast4x2.setAction(AppWidgetManager.ACTION_APPWIDGET_UPDATE);
                broadcast4x2.putExtra(AppWidgetManager.EXTRA_APPWIDGET_IDS, ids4x2);
                context.sendBroadcast(broadcast4x2);
            }
        } catch (Exception ignored) {
        }
    }

    private static WidgetSnapshot readSnapshot(Context context) {
        SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        String theme = prefs.getString(KEY_THEME, "prts");
        boolean isPrts = !"minimal".equals(theme);

        int defaultMax = isPrts ? 135 : 100;
        int maxSanity = prefs.getInt(KEY_MAX_SANITY, defaultMax);
        if (maxSanity <= 0) maxSanity = defaultMax;

        int baseSanity = prefs.getInt(KEY_SANITY, isPrts ? 96 : 70);
        long updatedAt = prefs.getLong(KEY_SANITY_UPDATED_AT, 0L);
        int recoverMin = prefs.getInt(KEY_RECOVER_MINUTES, 6);
        if (recoverMin <= 0) recoverMin = 6;

        // 自主推算实时理智：根据上次记录时间戳与当前系统时间差累加恢复（封顶 maxSanity）
        int computedSanity = Math.max(0, Math.min(maxSanity, baseSanity));
        if (updatedAt > 0L && computedSanity < maxSanity) {
            long now = System.currentTimeMillis();
            if (now > updatedAt) {
                long elapsedMinutes = (now - updatedAt) / 60_000L;
                int recovered = (int) (elapsedMinutes / recoverMin);
                if (recovered > 0) {
                    computedSanity = Math.min(maxSanity, computedSanity + recovered);
                }
            }
        }

        // 跨午夜自动重置今日报到指示点，无需打开 App
        boolean rawChecked = prefs.getBoolean(KEY_CHECKED_IN_TODAY, false);
        String checkedDate = prefs.getString(KEY_CHECKED_IN_DATE, "");
        boolean checkedInToday = rawChecked && (TextUtils.isEmpty(checkedDate) || todayDateKey().equals(checkedDate));

        String quote = prefs.getString(KEY_QUOTE, DEFAULT_QUOTE);
        if (TextUtils.isEmpty(quote)) {
            quote = DEFAULT_QUOTE;
        }

        return new WidgetSnapshot(isPrts, computedSanity, maxSanity, checkedInToday, quote);
    }

    private static PendingIntent buildLaunchPendingIntent(
            Context context,
            int requestCode,
            String action
    ) {
        Intent intent = new Intent(context, MainActivity.class);
        // 使用不同的自定义 Action 确保 Android 绝不合并不同按钮的 PendingIntent，
        // 同时保持 intent.getData() 为空，避免 Capacitor 将其误判为外部 URL 深度链接
        String intentAction = ACTION_QUICK_NOTE.equals(action)
                ? "com.yybeveninglog.app.WIDGET_QUICK_NOTE"
                : ACTION_BROADCAST.equals(action)
                        ? "com.yybeveninglog.app.WIDGET_BROADCAST"
                        : "com.yybeveninglog.app.WIDGET_HOME";
        intent.setAction(intentAction);
        intent.setFlags(
                Intent.FLAG_ACTIVITY_NEW_TASK
                        | Intent.FLAG_ACTIVITY_SINGLE_TOP
                        | Intent.FLAG_ACTIVITY_CLEAR_TOP
        );
        if (!TextUtils.isEmpty(action)) {
            intent.putExtra(EXTRA_WIDGET_ACTION, action);
        }

        int flags = PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE;
        return PendingIntent.getActivity(context, requestCode, intent, flags);
    }

    private static void applyCommonVisuals(RemoteViews views, WidgetSnapshot snap) {
        views.setInt(
                R.id.widget_root,
                "setBackgroundResource",
                snap.isPrts ? R.drawable.widget_bg_prts : R.drawable.widget_bg_minimal
        );
        views.setViewVisibility(R.id.widget_top_bar, snap.isPrts ? View.VISIBLE : View.GONE);

        views.setImageViewResource(
                R.id.widget_checkin_dot,
                snap.checkedInToday ? R.drawable.widget_dot_checked : R.drawable.widget_dot_unchecked
        );

        views.setTextViewText(R.id.widget_sanity_value, String.valueOf(snap.sanity));
        views.setTextViewText(R.id.widget_sanity_max, "/ " + snap.maxSanity);
        views.setTextColor(
                R.id.widget_sanity_value,
                Color.parseColor(snap.isPrts ? "#F1F5F9" : "#E2E4E9")
        );
        views.setTextColor(
                R.id.widget_label,
                Color.parseColor(snap.isPrts ? "#94A3B8" : "#8B929E")
        );

        if (snap.isPrts) {
            views.setViewVisibility(R.id.widget_progress_prts, View.VISIBLE);
            views.setViewVisibility(R.id.widget_progress_minimal, View.GONE);
            views.setProgressBar(R.id.widget_progress_prts, snap.maxSanity, snap.sanity, false);
        } else {
            views.setViewVisibility(R.id.widget_progress_prts, View.GONE);
            views.setViewVisibility(R.id.widget_progress_minimal, View.VISIBLE);
            views.setProgressBar(R.id.widget_progress_minimal, snap.maxSanity, snap.sanity, false);
        }

        views.setInt(
                R.id.widget_btn_quick_note,
                "setBackgroundResource",
                snap.isPrts ? R.drawable.widget_btn_prts : R.drawable.widget_btn_minimal
        );
        views.setTextColor(
                R.id.widget_btn_quick_note,
                Color.parseColor(snap.isPrts ? "#E2E8F0" : "#D1D5DB")
        );
    }

    public static void updateWidget2x2(Context context, AppWidgetManager manager, int appWidgetId) {
        if (context == null || manager == null) return;
        try {
            WidgetSnapshot snap = readSnapshot(context);
            RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.widget_2x2);

            applyCommonVisuals(views, snap);
            views.setTextViewText(R.id.widget_label, snap.isPrts ? "PRTS" : "SANITY");

            views.setOnClickPendingIntent(
                    R.id.widget_root,
                    buildLaunchPendingIntent(context, 2201, null)
            );
            views.setOnClickPendingIntent(
                    R.id.widget_btn_quick_note,
                    buildLaunchPendingIntent(context, 2202, ACTION_QUICK_NOTE)
            );

            manager.updateAppWidget(appWidgetId, views);
        } catch (Exception ignored) {
        }
    }

    public static void updateWidget4x2(Context context, AppWidgetManager manager, int appWidgetId) {
        if (context == null || manager == null) return;
        try {
            WidgetSnapshot snap = readSnapshot(context);
            RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.widget_4x2);

            applyCommonVisuals(views, snap);
            views.setTextViewText(
                    R.id.widget_label,
                    snap.isPrts ? "PRTS // TERMINAL" : "NIGHT LOG"
            );
            views.setTextViewText(R.id.widget_quote, snap.quote);

            views.setInt(
                    R.id.widget_btn_broadcast,
                    "setBackgroundResource",
                    snap.isPrts ? R.drawable.widget_btn_prts : R.drawable.widget_btn_minimal
            );
            views.setTextColor(
                    R.id.widget_btn_broadcast,
                    Color.parseColor(snap.isPrts ? "#38BDF8" : "#D1D5DB")
            );

            views.setOnClickPendingIntent(
                    R.id.widget_root,
                    buildLaunchPendingIntent(context, 4201, null)
            );
            views.setOnClickPendingIntent(
                    R.id.widget_btn_quick_note,
                    buildLaunchPendingIntent(context, 4202, ACTION_QUICK_NOTE)
            );
            views.setOnClickPendingIntent(
                    R.id.widget_btn_broadcast,
                    buildLaunchPendingIntent(context, 4203, ACTION_BROADCAST)
            );

            manager.updateAppWidget(appWidgetId, views);
        } catch (Exception ignored) {
        }
    }

    private static final class WidgetSnapshot {
        final boolean isPrts;
        final int sanity;
        final int maxSanity;
        final boolean checkedInToday;
        final String quote;

        WidgetSnapshot(boolean isPrts, int sanity, int maxSanity, boolean checkedInToday, String quote) {
            this.isPrts = isPrts;
            this.sanity = sanity;
            this.maxSanity = maxSanity;
            this.checkedInToday = checkedInToday;
            this.quote = quote;
        }
    }
}
