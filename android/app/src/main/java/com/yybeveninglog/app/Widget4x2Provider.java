package com.yybeveninglog.app;

import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;

/**
 * 4×2 极简终端横卡（终端·简报）
 */
public class Widget4x2Provider extends AppWidgetProvider {

    @Override
    public void onUpdate(Context context, AppWidgetManager appWidgetManager, int[] appWidgetIds) {
        if (appWidgetIds == null) return;
        for (int appWidgetId : appWidgetIds) {
            WidgetUpdateHelper.updateWidget4x2(context, appWidgetManager, appWidgetId);
        }
    }
}
