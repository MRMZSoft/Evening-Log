package com.yybeveninglog.app;

import android.Manifest;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.webkit.PermissionRequest;
import androidx.core.content.ContextCompat;
import com.getcapacitor.Bridge;
import com.getcapacitor.BridgeWebChromeClient;

/**
 * 在 Capacitor 默认 WebChromeClient 基础上，放行本应用页面的麦克风请求（getUserMedia / MediaRecorder）：
 * - 仅音频采集、且系统 RECORD_AUDIO 权限已授予、且请求来源与当前页面同源 -> 直接放行（无需重复弹窗）
 * - 其余情况（首次需要运行时授权、视频采集、第三方来源等）全部交给 Capacitor 原有逻辑处理
 *   （原有逻辑会校验可信来源并弹出系统录音权限框）。
 */
public class VoiceCapsuleWebChromeClient extends BridgeWebChromeClient {

    private static final String RES_AUDIO = "android.webkit.resource.AUDIO_CAPTURE";

    private final Bridge capBridge;

    public VoiceCapsuleWebChromeClient(Bridge bridge) {
        super(bridge);
        this.capBridge = bridge;
    }

    @Override
    public void onPermissionRequest(final PermissionRequest request) {
        try {
            String[] resources = request.getResources();
            boolean audioOnly = resources != null && resources.length == 1 && RES_AUDIO.equals(resources[0]);
            if (audioOnly
                    && ContextCompat.checkSelfPermission(capBridge.getActivity(), Manifest.permission.RECORD_AUDIO)
                    == PackageManager.PERMISSION_GRANTED
                    && isSameOriginAsPage(request.getOrigin())) {
                request.grant(resources);
                return;
            }
        } catch (Exception ignored) {
            // 回退到默认处理
        }
        super.onPermissionRequest(request);
    }

    private boolean isSameOriginAsPage(Uri origin) {
        try {
            if (origin == null || capBridge.getWebView() == null) return false;
            String pageUrl = capBridge.getWebView().getUrl();
            if (pageUrl == null) return false;
            Uri page = Uri.parse(pageUrl);
            return origin.getHost() != null
                    && origin.getHost().equalsIgnoreCase(page.getHost())
                    && origin.getScheme() != null
                    && origin.getScheme().equalsIgnoreCase(page.getScheme());
        } catch (Exception e) {
            return false;
        }
    }
}
