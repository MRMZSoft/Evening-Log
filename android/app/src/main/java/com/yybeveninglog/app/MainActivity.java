package com.yybeveninglog.app;

import android.content.Intent;
import android.graphics.Color;
import android.os.Bundle;
import android.text.TextUtils;
import android.view.View;
import androidx.activity.EdgeToEdge;
import androidx.activity.OnBackPressedCallback;
import androidx.activity.SystemBarStyle;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowInsetsCompat;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.PluginHandle;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(DeviceInsightsPlugin.class);
        super.onCreate(savedInstanceState);

        // 冷启动时捕获来自桌面小组件或充电通知的直达动作（避免旋转屏幕重复触发）
        captureLaunchIntentAction(getIntent(), false);

        int darkBarColor = Color.parseColor("#101113");
        EdgeToEdge.enable(
            this,
            SystemBarStyle.dark(darkBarColor),
            SystemBarStyle.dark(darkBarColor)
        );

        // 兜底清除 DecorView 上任何外层 inset 监听与 padding（配合 capacitor.config.json 中
        // SystemBars.insetsHandling="disable"），彻底避免与 contentView 双重扣减软键盘高度
        View decorView = getWindow().getDecorView();
        decorView.setBackgroundColor(darkBarColor);
        ViewCompat.setOnApplyWindowInsetsListener(decorView, null);
        decorView.setPadding(0, 0, 0, 0);

        // 由 contentView 统一且仅一次应用状态栏/刘海/导航栏/输入法安全区内边距，
        // 并向 WebView 返回清零后的 insets（避免返回 CONSUMED 影响 Chromium 安全区刷新，
        // 同时将 IME 置为不可见与 0，防止 WebView 139+ 再次收缩可视视口）
        View contentView = findViewById(android.R.id.content);
        if (contentView != null) {
            contentView.setBackgroundColor(darkBarColor);
            ViewCompat.setOnApplyWindowInsetsListener(contentView, (v, windowInsets) -> {
                Insets bars = windowInsets.getInsets(
                    WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.displayCutout()
                );
                Insets ime = windowInsets.getInsets(WindowInsetsCompat.Type.ime());
                boolean imeVisible = windowInsets.isVisible(WindowInsetsCompat.Type.ime());
                int bottomInset = imeVisible ? Math.max(bars.bottom, ime.bottom) : bars.bottom;
                v.setPadding(
                    bars.left,
                    bars.top,
                    bars.right,
                    bottomInset
                );
                return new WindowInsetsCompat.Builder(windowInsets)
                    .setInsets(
                        WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.displayCutout(),
                        Insets.NONE
                    )
                    .setInsets(WindowInsetsCompat.Type.ime(), Insets.NONE)
                    .setVisible(WindowInsetsCompat.Type.ime(), false)
                    .build();
            });
            ViewCompat.requestApplyInsets(contentView);
        }

        // 语音时光胶囊：放行 WebView 内 MediaRecorder / getUserMedia 的麦克风请求
        // 同时关闭 WebView 的强制手势播放限制，修复华为/EMUI/HarmonyOS 等机型异步切歌或回调触发 BGM 时无声的问题
        if (getBridge() != null && getBridge().getWebView() != null) {
            getBridge().getWebView().getSettings().setMediaPlaybackRequiresUserGesture(false);
            getBridge().getWebView().setWebChromeClient(new VoiceCapsuleWebChromeClient(getBridge()));
        }

        // 拦截 Android 系统返回键/返回手势，交由前端统一返回栈处理（二级菜单 -> 子页 -> 上一 Tab -> 双击退出）
        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                if (getBridge() != null) {
                    PluginHandle handle = getBridge().getPlugin("DeviceInsights");
                    if (handle != null && handle.getInstance() instanceof DeviceInsightsPlugin) {
                        DeviceInsightsPlugin plugin = (DeviceInsightsPlugin) handle.getInstance();
                        if (plugin.dispatchBackButton()) {
                            return;
                        }
                    }
                }
                setEnabled(false);
                getOnBackPressedDispatcher().onBackPressed();
            }
        });
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        // BridgeActivity.onNewIntent 已会触发 DeviceInsightsPlugin.handleOnNewIntent；
        // 这里额外兜底确保热启动时即便插件未注册完成也不会丢失 widget_action
        captureLaunchIntentAction(intent, true);
    }

    private void captureLaunchIntentAction(Intent intent, boolean dispatchImmediately) {
        if (intent == null) return;
        String widgetAction = intent.getStringExtra(WidgetUpdateHelper.EXTRA_WIDGET_ACTION);
        if (TextUtils.isEmpty(widgetAction)) {
            String openTab = intent.getStringExtra(ChargeInviteHelper.EXTRA_OPEN_TAB);
            if ("broadcast".equals(openTab)) {
                intent.removeExtra(ChargeInviteHelper.EXTRA_OPEN_TAB);
                widgetAction = "charge_broadcast";
            }
        } else {
            intent.removeExtra(WidgetUpdateHelper.EXTRA_WIDGET_ACTION);
        }
        if (!TextUtils.isEmpty(widgetAction)) {
            if (dispatchImmediately && getBridge() != null) {
                PluginHandle handle = getBridge().getPlugin("DeviceInsights");
                if (handle != null && handle.getInstance() instanceof DeviceInsightsPlugin) {
                    ((DeviceInsightsPlugin) handle.getInstance()).dispatchWidgetAction(widgetAction);
                    return;
                }
            }
            DeviceInsightsPlugin.setPendingWidgetAction(widgetAction);
        }
    }
}
