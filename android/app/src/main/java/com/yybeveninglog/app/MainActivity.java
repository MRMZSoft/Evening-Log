package com.yybeveninglog.app;

import android.content.Intent;
import android.content.pm.PackageInfo;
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
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.PluginHandle;
import com.getcapacitor.WebViewListener;
import java.util.Locale;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

public class MainActivity extends BridgeActivity {

    // Chromium 140+ 原生修复了 Edge-to-Edge 下 env(safe-area-inset-*) 的实时透传（crbug/40699457）
    private static final int WEBVIEW_SAFE_AREA_PASSTHROUGH_MIN = 140;
    private static final Pattern MAJOR_VERSION_PATTERN = Pattern.compile("\\d+");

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

        // 参考 PiliPlus / Material 3 真全面屏配置：
        // 透明状态栏与透明导航/手势条 + 浅色系统图标 + 关闭强制对比度黑底 + 刘海/挖孔屏延展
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

        // 明确保持浅色状态栏/导航栏图标（适配暗色 UI，不受系统日间模式影响）
        View decorView = getWindow().getDecorView();
        decorView.setBackgroundColor(darkBgColor);
        WindowInsetsControllerCompat controller = WindowCompat.getInsetsController(getWindow(), decorView);
        if (controller != null) {
            controller.setAppearanceLightStatusBars(false);
            controller.setAppearanceLightNavigationBars(false);
        }

        // 确保 contentView 不残留额外 padding 或竞争监听
        View contentView = findViewById(android.R.id.content);
        if (contentView != null) {
            contentView.setBackgroundColor(darkBgColor);
            ViewCompat.setOnApplyWindowInsetsListener(contentView, null);
            contentView.setPadding(0, 0, 0, 0);
        }

        final boolean passthroughSafeArea = getWebViewMajorVersion() >= WEBVIEW_SAFE_AREA_PASSTHROUGH_MIN;

        // 在 DecorView 单一接管 WindowInsets（配合 capacitor.config.json 中 SystemBars.insetsHandling="disable"）：
        // 1) 仅在软键盘弹出时垫高 ime.bottom（且仅此一层，杜绝双倍扣减与底部黑边）
        // 2) WebView 140+ 原样透传 systemBars|displayCutout，让 env(safe-area-inset-*) 首帧零竞态生效
        // 3) 同时向前端同步 --native-safe-* 与 data-native-ime，前端用 max(env(...), var(--native-safe-*)) 合并兜底
        // 4) 始终将 Type.ime() 清零后向下传递，防止 WebView 139+ 二次收缩可视视口
        ViewCompat.setOnApplyWindowInsetsListener(decorView, (v, windowInsets) -> {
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

            Insets childBars = passthroughSafeArea
                ? Insets.of(bars.left, bars.top, bars.right, imeVisible ? 0 : bars.bottom)
                : Insets.NONE;

            return new WindowInsetsCompat.Builder(windowInsets)
                .setInsets(
                    WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.displayCutout(),
                    childBars
                )
                .setInsets(WindowInsetsCompat.Type.ime(), Insets.NONE)
                .setVisible(WindowInsetsCompat.Type.ime(), false)
                .build();
        });
        decorView.post(() -> ViewCompat.requestApplyInsets(decorView));

        // 语音时光胶囊：放行 WebView 内 MediaRecorder / getUserMedia 的麦克风请求
        // 同时关闭 WebView 的强制手势播放限制、整屏拉伸 bounce（由前端内容区实现克制阻尼微弹，顶/底栏不变形）
        // 以及原生系统滚动条（由前端 2.5px 悬浮淡隐滚动条替代）
        if (getBridge() != null && getBridge().getWebView() != null) {
            WebView webView = getBridge().getWebView();
            webView.getSettings().setMediaPlaybackRequiresUserGesture(false);
            webView.setOverScrollMode(View.OVER_SCROLL_NEVER);
            webView.setVerticalScrollBarEnabled(false);
            webView.setHorizontalScrollBarEnabled(false);
            webView.setScrollBarStyle(View.SCROLLBARS_INSIDE_OVERLAY);
            webView.setWebChromeClient(new VoiceCapsuleWebChromeClient(getBridge()));

            getBridge().addWebViewListener(new WebViewListener() {
                @Override
                public void onPageCommitVisible(WebView view, String url) {
                    super.onPageCommitVisible(view, url);
                    ViewCompat.requestApplyInsets(decorView);
                    if (hasNativeInsetsSnapshot) {
                        pushNativeInsetsToWebView();
                    }
                }

                @Override
                public void onPageLoaded(WebView view) {
                    super.onPageLoaded(view);
                    ViewCompat.requestApplyInsets(decorView);
                    if (hasNativeInsetsSnapshot) {
                        pushNativeInsetsToWebView();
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
        View decorView = getWindow().getDecorView();
        decorView.post(() -> ViewCompat.requestApplyInsets(decorView));
        if (hasNativeInsetsSnapshot) {
            pushNativeInsetsToWebView();
        }
    }

    private int getWebViewMajorVersion() {
        try {
            PackageInfo info = WebView.getCurrentWebViewPackage();
            if (info == null || TextUtils.isEmpty(info.versionName)) {
                return 0;
            }
            Matcher matcher = MAJOR_VERSION_PATTERN.matcher(info.versionName);
            if (matcher.find()) {
                return Integer.parseInt(matcher.group());
            }
        } catch (Exception ignored) {
        }
        return 0;
    }

    static int toCssPixels(int insetPx, float density) {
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
