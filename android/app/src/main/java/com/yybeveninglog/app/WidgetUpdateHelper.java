package com.yybeveninglog.app;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Paint;
import android.graphics.Typeface;
import android.text.TextUtils;
import android.view.View;
import android.widget.RemoteViews;

import androidx.core.content.res.ResourcesCompat;

import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;

/**
 * 2×2 理智微件 & 4×2 终端横卡 共用数据存储与 RemoteViews 渲染工具。
 * 英文与数字通过本地 Bender.otf 渲染为高清透明位图，确保所有 Android 桌面启动器（包括 EMUI /
 * HyperOS / ColorOS / Pixel Launcher 等）100% 稳定显示内嵌 Bender 字体，无回退失效问题。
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

    private static final String DEFAULT_QUOTE = "今夜舰体平稳，愿你在安静的引擎声里睡个好觉。";

    private static volatile Typeface cachedBenderTypeface = null;

    private WidgetUpdateHelper() {}

    private static Typeface getBenderTypeface(Context context) {
        if (cachedBenderTypeface != null) return cachedBenderTypeface;
        try {
            Typeface tf = ResourcesCompat.getFont(context, R.font.bender_raw);
            if (tf != null) {
                cachedBenderTypeface = tf;
                return tf;
            }
        } catch (Exception ignored) {
        }
        return Typeface.MONOSPACE;
    }

    private static final class TextRun {
        final String text;
        final float sizeSp;
        final int color;
        final float letterSpacing;
        final boolean fakeBold;

        TextRun(String text, float sizeSp, int color, float letterSpacing, boolean fakeBold) {
            this.text = text;
            this.sizeSp = sizeSp;
            this.color = color;
            this.letterSpacing = letterSpacing;
            this.fakeBold = fakeBold;
        }
    }

    /**
     * 使用内嵌 Bender 字体将单行或多段英文/数字渲染为紧致高清透明位图（限制最大 3x 缩放，控制 Binder 体积）
     */
    private static Bitmap renderBenderRuns(Context context, TextRun... runs) {
        Typeface tf = getBenderTypeface(context);
        float rawDensity = context.getResources().getDisplayMetrics().density;
        float scale = Math.min(3.0f, Math.max(1.5f, rawDensity));

        Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG | Paint.SUBPIXEL_TEXT_FLAG);
        paint.setTypeface(tf);
        paint.setShadowLayer(1.8f * scale, 0f, 0.8f * scale, Color.parseColor("#73000000"));

        float totalWidth = 0f;
        float maxAscent = 0f;
        float maxDescent = 0f;

        for (TextRun run : runs) {
            if (TextUtils.isEmpty(run.text)) continue;
            paint.setTextSize(run.sizeSp * scale);
            paint.setFakeBoldText(run.fakeBold);
            paint.setLetterSpacing(run.letterSpacing);
            totalWidth += paint.measureText(run.text);
            Paint.FontMetrics fm = paint.getFontMetrics();
            if (-fm.ascent > maxAscent) maxAscent = -fm.ascent;
            if (fm.descent > maxDescent) maxDescent = fm.descent;
        }

        int padX = Math.max(2, Math.round(1.5f * scale));
        int padY = Math.max(2, Math.round(1.5f * scale));
        int bmpW = Math.max(4, (int) Math.ceil(totalWidth) + padX * 2);
        int bmpH = Math.max(4, (int) Math.ceil(maxAscent + maxDescent) + padY * 2);

        Bitmap bmp = Bitmap.createBitmap(bmpW, bmpH, Bitmap.Config.ARGB_8888);
        Canvas canvas = new Canvas(bmp);
        float x = padX;
        float baseline = padY + maxAscent;

        for (TextRun run : runs) {
            if (TextUtils.isEmpty(run.text)) continue;
            paint.setTextSize(run.sizeSp * scale);
            paint.setColor(run.color);
            paint.setFakeBoldText(run.fakeBold);
            paint.setLetterSpacing(run.letterSpacing);
            canvas.drawText(run.text, x, baseline, paint);
            x += paint.measureText(run.text);
        }

        return bmp;
    }

    private static Bitmap renderBenderText(
            Context context,
            String text,
            float sizeSp,
            int color,
            float letterSpacing,
            boolean fakeBold
    ) {
        return renderBenderRuns(context, new TextRun(text, sizeSp, color, letterSpacing, fakeBold));
    }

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

        int computedSanity = Math.max(0, Math.min(maxSanity, baseSanity));
        int remainingMinutes = (maxSanity - computedSanity) * recoverMin;
        if (updatedAt > 0L && computedSanity < maxSanity) {
            long now = System.currentTimeMillis();
            if (now > updatedAt) {
                long elapsedMinutes = (now - updatedAt) / 60_000L;
                int recovered = (int) (elapsedMinutes / recoverMin);
                if (recovered > 0) {
                    computedSanity = Math.min(maxSanity, computedSanity + recovered);
                }
                if (computedSanity >= maxSanity) {
                    remainingMinutes = 0;
                } else {
                    long totalNeededMinutes = (long) (maxSanity - baseSanity) * recoverMin;
                    remainingMinutes = (int) Math.max(1L, totalNeededMinutes - elapsedMinutes);
                }
            }
        } else if (computedSanity >= maxSanity) {
            remainingMinutes = 0;
        }

        boolean rawChecked = prefs.getBoolean(KEY_CHECKED_IN_TODAY, false);
        String checkedDate = prefs.getString(KEY_CHECKED_IN_DATE, "");
        boolean checkedInToday = rawChecked && (TextUtils.isEmpty(checkedDate) || todayDateKey().equals(checkedDate));

        String quote = prefs.getString(KEY_QUOTE, DEFAULT_QUOTE);
        if (TextUtils.isEmpty(quote)) {
            quote = DEFAULT_QUOTE;
        }

        return new WidgetSnapshot(isPrts, computedSanity, maxSanity, remainingMinutes, checkedInToday, quote);
    }

    private static String formatRecoveryLabel(WidgetSnapshot snap) {
        if (snap.remainingMinutes <= 0 || snap.sanity >= snap.maxSanity) {
            return snap.isPrts ? "SANITY // MAX" : "状态已回满";
        }
        int hours = snap.remainingMinutes / 60;
        int mins = snap.remainingMinutes % 60;
        if (snap.isPrts) {
            if (hours > 0) {
                return String.format(Locale.US, "FULL · %02dH %02dM", hours, mins);
            }
            return String.format(Locale.US, "FULL · %02dM", mins);
        }
        if (hours > 0) {
            return "回满 · " + hours + "h" + mins + "m";
        }
        return "回满 · " + mins + "m";
    }

    private static PendingIntent buildLaunchPendingIntent(
            Context context,
            int requestCode,
            String action
    ) {
        Intent intent = new Intent(context, MainActivity.class);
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

    private static void applyCommonVisuals(
            Context context,
            RemoteViews views,
            WidgetSnapshot snap,
            boolean compactStatus
    ) {
        views.setInt(
                R.id.widget_root,
                "setBackgroundResource",
                snap.isPrts ? R.drawable.widget_bg_prts : R.drawable.widget_bg_minimal
        );

        int prtsVisibility = snap.isPrts ? View.VISIBLE : View.GONE;
        views.setViewVisibility(R.id.widget_watermark, prtsVisibility);
        views.setViewVisibility(R.id.widget_accent_rail, prtsVisibility);
        views.setViewVisibility(R.id.widget_header_logo, prtsVisibility);

        int dotRes = snap.checkedInToday
                ? (snap.isPrts ? R.drawable.widget_dot_checked : R.drawable.widget_dot_checked_minimal)
                : R.drawable.widget_dot_unchecked;
        views.setImageViewResource(R.id.widget_checkin_dot, dotRes);

        // 报到状态（PRTS 英文用 Bender 位图直出，极简中文用 TextView）
        if (snap.isPrts) {
            String statusText = snap.checkedInToday
                    ? (compactStatus ? "SYNC" : "SYNCED")
                    : (compactStatus ? "STBY" : "STANDBY");
            int statusColor = Color.parseColor(snap.checkedInToday ? "#22BBFF" : "#9AA2AE");
            views.setImageViewBitmap(
                    R.id.widget_checkin_img,
                    renderBenderText(context, statusText, compactStatus ? 8.5f : 9f, statusColor, 0.06f, false)
            );
            views.setViewVisibility(R.id.widget_checkin_img, View.VISIBLE);
            views.setViewVisibility(R.id.widget_checkin_text, View.GONE);
        } else {
            views.setViewVisibility(R.id.widget_checkin_img, View.GONE);
            views.setViewVisibility(R.id.widget_checkin_text, View.VISIBLE);
            views.setTextViewText(R.id.widget_checkin_text, snap.checkedInToday ? "已报到" : "待报到");
            views.setTextColor(
                    R.id.widget_checkin_text,
                    Color.parseColor(snap.checkedInToday ? "#E2E4E9" : "#8A909A")
            );
        }

        // 理智读数（两主题统一使用 Bender 字体位图直出，确保数字观感锐利一致）
        int valColor = Color.parseColor(snap.isPrts ? "#FFFFFF" : "#F0F2F6");
        int maxColor = Color.parseColor(snap.isPrts ? "#9AA2AE" : "#8A909A");
        float valSize = compactStatus ? 26f : 25f;
        views.setImageViewBitmap(
                R.id.widget_sanity_img,
                renderBenderRuns(
                        context,
                        new TextRun(String.valueOf(snap.sanity), valSize, valColor, 0.02f, true),
                        new TextRun(" / " + snap.maxSanity, 11f, maxColor, 0.04f, false)
                )
        );

        // 回满时间（PRTS 英文与数字用 Bender 位图直出）
        boolean isFull = snap.remainingMinutes <= 0 || snap.sanity >= snap.maxSanity;
        if (snap.isPrts) {
            int recColor = Color.parseColor(isFull ? "#9AA2AE" : "#22BBFF");
            views.setImageViewBitmap(
                    R.id.widget_recovery_img,
                    renderBenderText(context, formatRecoveryLabel(snap), 8.5f, recColor, 0.06f, false)
            );
            views.setViewVisibility(R.id.widget_recovery_img, View.VISIBLE);
            views.setViewVisibility(R.id.widget_recovery_text, View.GONE);
        } else {
            views.setViewVisibility(R.id.widget_recovery_img, View.GONE);
            views.setViewVisibility(R.id.widget_recovery_text, View.VISIBLE);
            views.setTextViewText(R.id.widget_recovery_text, formatRecoveryLabel(snap));
            views.setTextColor(
                    R.id.widget_recovery_text,
                    Color.parseColor(isFull ? "#8A909A" : "#B0B6C0")
            );
        }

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
                Color.parseColor(snap.isPrts ? "#F2F5F9" : "#E6E8ED")
        );
    }

    public static void updateWidget2x2(Context context, AppWidgetManager manager, int appWidgetId) {
        if (context == null || manager == null) return;
        try {
            WidgetSnapshot snap = readSnapshot(context);
            RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.widget_2x2);

            applyCommonVisuals(context, views, snap, true);
            if (snap.isPrts) {
                views.setImageViewBitmap(
                        R.id.widget_label_img,
                        renderBenderRuns(
                                context,
                                new TextRun("PRTS ", 9.5f, Color.parseColor("#EEF2F6"), 0.07f, true),
                                new TextRun("//", 9.5f, Color.parseColor("#22BBFF"), 0.07f, true),
                                new TextRun(" SAN", 9.5f, Color.parseColor("#EEF2F6"), 0.07f, true)
                        )
                );
                views.setViewVisibility(R.id.widget_label_img, View.VISIBLE);
                views.setViewVisibility(R.id.widget_label, View.GONE);
            } else {
                views.setViewVisibility(R.id.widget_label_img, View.GONE);
                views.setViewVisibility(R.id.widget_label, View.VISIBLE);
                views.setTextViewText(R.id.widget_label, "今日状态");
            }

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

            applyCommonVisuals(context, views, snap, false);
            if (snap.isPrts) {
                views.setImageViewBitmap(
                        R.id.widget_label_img,
                        renderBenderRuns(
                                context,
                                new TextRun("RHODES ISLAND ", 10f, Color.parseColor("#EEF2F6"), 0.07f, true),
                                new TextRun("//", 10f, Color.parseColor("#22BBFF"), 0.07f, true),
                                new TextRun(" PRTS", 10f, Color.parseColor("#EEF2F6"), 0.07f, true)
                        )
                );
                views.setViewVisibility(R.id.widget_label_img, View.VISIBLE);
                views.setViewVisibility(R.id.widget_label, View.GONE);

                views.setImageViewBitmap(
                        R.id.widget_sanity_caption_img,
                        renderBenderText(context, "SANITY", 8.5f, Color.parseColor("#949CA8"), 0.09f, false)
                );
                views.setViewVisibility(R.id.widget_sanity_caption_img, View.VISIBLE);
                views.setViewVisibility(R.id.widget_sanity_caption, View.GONE);
            } else {
                views.setViewVisibility(R.id.widget_label_img, View.GONE);
                views.setViewVisibility(R.id.widget_label, View.VISIBLE);
                views.setTextViewText(R.id.widget_label, "晚间简报");

                views.setViewVisibility(R.id.widget_sanity_caption_img, View.GONE);
                views.setViewVisibility(R.id.widget_sanity_caption, View.VISIBLE);
                views.setTextViewText(R.id.widget_sanity_caption, "今日状态");
            }

            views.setViewVisibility(
                    R.id.widget_quote_bar,
                    snap.isPrts ? View.VISIBLE : View.GONE
            );
            views.setTextViewText(R.id.widget_quote, snap.quote);

            views.setInt(
                    R.id.widget_btn_broadcast,
                    "setBackgroundResource",
                    snap.isPrts ? R.drawable.widget_btn_prts_primary : R.drawable.widget_btn_minimal
            );
            views.setTextViewText(
                    R.id.widget_btn_broadcast,
                    snap.isPrts ? "▸ 播报" : "播报"
            );
            views.setTextColor(
                    R.id.widget_btn_broadcast,
                    Color.parseColor(snap.isPrts ? "#22BBFF" : "#E6E8ED")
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
        final int remainingMinutes;
        final boolean checkedInToday;
        final String quote;

        WidgetSnapshot(
                boolean isPrts,
                int sanity,
                int maxSanity,
                int remainingMinutes,
                boolean checkedInToday,
                String quote
        ) {
            this.isPrts = isPrts;
            this.sanity = sanity;
            this.maxSanity = maxSanity;
            this.remainingMinutes = remainingMinutes;
            this.checkedInToday = checkedInToday;
            this.quote = quote;
        }
    }
}
