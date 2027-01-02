package com.yybeveninglog.app;

import android.content.Intent;
import android.graphics.Color;
import android.os.Build;
import android.os.Bundle;
import android.text.TextUtils;
import android.view.View;
import android.view.WindowManager;
import android.webkit.WebView;
import androidx.activity.EdgeToEdge;
import androidx.activity.OnBackPressedCallback;
import androidx.activity.SystemBarStyle;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowInsetsCompat;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.PluginHandle;
import com.getcapacitor.WebViewListener;
import java.util.Locale;

public class MainActivity extends BridgeActivity {

    private int lastSafeTopCss = 0;
    private int lastSafeRightCss = 0;
    private int lastSafeBottomCss = 0;
    private int lastSafeLeftCss = 0;
    private boolean lastImeVisible = false;
    private int lastImeHeightCss = 0;
    private boolean hasNativeInsetsSnapshot = false;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(DeviceInsightsPlugin.class);
        super.onCreate(savedInstanceState);

        // 冷启动时捕获来自桌面小组件或充电通知的直达动作（避免旋转屏幕重复触发）
        captureLaunchIntentAction(getIntent(), false);

        // 真全面屏 Edge-to-Edge：状态栏与底部导航/手势条全透明 + 浅色系统图标，
        // 关闭系统强制半透明黑底对比层，并允许内容延展到刘海/挖孔屏区域
        int darkBgColor = Color.parseColor("#101113");
        EdgeToEdge.enable(
            this,
            SystemBarStyle.dark(Color.TRANSPARENT),
            SystemBarStyle.dark(Color.TRANSPARENT)
        );
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            getWindow().setNavigationBarContrastEnforced(false);
            getWindow().setStatusBarContrastEnforced(false);
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            WindowManager.LayoutParams lp = getWindow().getAttributes();
            lp.layoutInDisplayCutoutMode =
                Build.VERSION.SDK_INT >= Build.VERSION_CODES.R
                    ? WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_ALWAYS
                    : WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
            getWindow().setAttributes(lp);
        }

        // 兜底清除 DecorView 上任何外层 inset 监听与 padding（配合 capacitor.config.json 中
        // SystemBars.insetsHandling="disable"），彻底避免与 contentView 双重扣减软键盘高度
        View decorView = getWindow().getDecorView();
        decorView.setBackgroundColor(darkBgColor);
        ViewCompat.setOnApplyWindowInsetsListener(decorView, null);
        decorView.setPadding(0, 0, 0, 0);

        // 全面屏安全区与输入法统一编排：
        // - 系统栏与刘海区域由 WebView 全屏延展渲染，精确安全区以 CSS 变量（--native-safe-*）注入前端避让
        // - contentView 仅在软键盘可见时垫高 ime.bottom（且仅此一层），同步 data-native-ime 彻底消除底栏偶发残留
        // - 向 WebView 返回清零后的 insets，避免返回 CONSUMED 导致安全区不刷新，同时防止 WebView 139+ 二次缩放
        View contentView = findViewById(android.R.id.content);
        if (contentView != null) {
            contentView.setBackgroundColor(darkBgColor);
            ViewCompat.setOnApplyWindowInsetsListener(contentView, (v, windowInsets) -> {
                Insets bars = windowInsets.getInsets(
                    WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.displayCutout()
                );
                Insets ime = windowInsets.getInsets(WindowInsetsCompat.Type.ime());
                boolean imeVisible =
                    windowInsets.isVisible(WindowInsetsCompat.Type.ime()) && ime.bottom > 0;

                v.setPadding(0, 0, 0, imeVisible ? ime.bottom : 0);

                float density = getResources().getDisplayMetrics().density;
                if (density <= 0f) {
                    density = 1f;
                }
                int topCss = toCssPixels(bars.top, density);
                int rightCss = toCssPixels(bars.right, density);
                int bottomCss = imeVisible ? 0 : toCssPixels(bars.bottom, density);
                int leftCss = toCssPixels(bars.left, density);
                int imeCss = imeVisible ? toCssPixels(ime.bottom, density) : 0;

                boolean changed =
                    !hasNativeInsetsSnapshot ||
                    topCss != lastSafeTopCss ||
                    rightCss != lastSafeRightCss ||
                    bottomCss != lastSafeBottomCss ||
                    leftCss != lastSafeLeftCss ||
                    imeVisible != lastImeVisible ||
                    imeCss != lastImeHeightCss;

                lastSafeTopCss = topCss;
                lastSafeRightCss = rightCss;
                lastSafeBottomCss = bottomCss;
                lastSafeLeftCss = leftCss;
                lastImeVisible = imeVisible;
                lastImeHeightCss = imeCss;
                hasNativeInsetsSnapshot = true;

                if (changed) {
                    pushNativeInsetsToWebView();
                }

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
        // 同时关闭 WebView 的强制手势播放限制、原生弹性拉伸（overscroll bounce）与原生侧边滚动条
        if (getBridge() != null && getBridge().getWebView() != null) {
            WebView webView = getBridge().getWebView();
            webView.getSettings().setMediaPlaybackRequiresUserGesture(false);
            webView.setOverScrollMode(View.OVER_SCROLL_NEVER);
            webView.setVerticalScrollBarEnabled(false);
            webView.setHorizontalScrollBarEnabled(false);
            webView.setScrollBarStyle(View.SCROLLBARS_INSIDE_OVERLAY);
            webView.setWebChromeClient(new VoiceCapsuleWebChromeClient(getBridge()));

            // 页面首帧提交与加载完成时重注一次原生安全区与 IME 状态，避免冷启动时序丢失
            getBridge().addWebViewListener(new WebViewListener() {
                @Override
                public void onPageCommitVisible(WebView view, String url) {
                    super.onPageCommitVisible(view, url);
                    if (hasNativeInsetsSnapshot) {
                        pushNativeInsetsToWebView();
                    }
                }

                @Override
                public void onPageLoaded(WebView view) {
                    super.onPageLoaded(view);
                    if (hasNativeInsetsSnapshot) {
                        pushNativeInsetsToWebView();
                    } else if (contentView != null) {
                        ViewCompat.requestApplyInsets(contentView);
                    }
                }
            });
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
    public void onResume() {
        super.onResume();
        View contentView = findViewById(android.R.id.content);
        if (contentView != null) {
            ViewCompat.requestApplyInsets(contentView);
        }
        if (hasNativeInsetsSnapshot) {
            pushNativeInsetsToWebView();
        }
    }

    private static int toCssPixels(int insetPx, float density) {
        if (insetPx <= 0) return 0;
        return (int) Math.ceil(insetPx / density);
    }

    private void pushNativeInsetsToWebView() {
        if (getBridge() == null || getBridge().getWebView() == null) return;
        final String script = String.format(
            Locale.US,
            "try{" +
            "var r=document.documentElement;" +
            "if(r){" +
            "r.style.setProperty('--native-safe-top','%dpx');" +
            "r.style.setProperty('--native-safe-right','%dpx');" +
            "r.style.setProperty('--native-safe-bottom','%dpx');" +
            "r.style.setProperty('--native-safe-left','%dpx');" +
            "r.dataset.nativeIme='%s';" +
            "window.dispatchEvent(new CustomEvent('native-ime-change',{detail:{open:%s,height:%d}}));" +
            "}" +
            "}catch(e){}",
            lastSafeTopCss,
            lastSafeRightCss,
            lastSafeBottomCss,
            lastSafeLeftCss,
            lastImeVisible ? "1" : "0",
            lastImeVisible ? "true" : "false",
            lastImeHeightCss
        );
        getBridge().executeOnMainThread(() -> {
            if (getBridge() != null && getBridge().getWebView() != null) {
                getBridge().getWebView().evaluateJavascript(script, null);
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
