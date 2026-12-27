package com.yybeveninglog.app;

import android.os.Bundle;
import androidx.activity.EdgeToEdge;
import com.getcapacitor.BridgeActivity;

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
    }
}
