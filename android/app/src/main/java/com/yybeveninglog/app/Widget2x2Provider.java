package com.yybeveninglog.app;

import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;

/**
 * 2×2 极简理智微件（终端·理智）
 */
public class Widget2x2Provider extends AppWidgetProvider {

    @Override
    public void onUpdate(Context context, AppWidgetManager appWidgetManager, int[] appWidgetIds) {
        if (appWidgetIds == null) return;
        for (int appWidgetId : appWidgetIds) {
            WidgetUpdateHelper.updateWidget2x2(context, appWidgetManager, appWidgetId);
        }
    }
}
