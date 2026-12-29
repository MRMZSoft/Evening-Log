package com.yybeveninglog.app;

import android.os.Bundle;
import androidx.activity.EdgeToEdge;
import androidx.activity.OnBackPressedCallback;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.PluginHandle;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(DeviceInsightsPlugin.class);
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);

        // 语音时光胶囊：放行 WebView 内 MediaRecorder / getUserMedia 的麦克风请求
        if (getBridge() != null && getBridge().getWebView() != null) {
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
}
