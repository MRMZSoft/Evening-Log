package com.yybeveninglog.app;

import android.content.Context;
import android.hardware.Sensor;
import android.hardware.SensorEvent;
import android.hardware.SensorEventListener;
import android.hardware.SensorManager;
import android.os.SystemClock;

/**
 * 原生「倒扣停止」检测器：结合距离传感器（TYPE_PROXIMITY）与重力/加速度传感器，
 * 准确区分「躺着举屏观看（距离远）」与「屏幕倒扣放置桌面/床面（距离近 + 朝下 + 静止）」。
 * 仅在音频播放期间注册监听，停止或销毁时立即注销，避免常驻耗电。
 */
public class FlipToMuteHelper implements SensorEventListener {

    public interface Listener {
        void onFlipToMute(String mode);
    }

    private static final float GRAVITY_FACE_DOWN_WITH_PROX = -8.4f;
    private static final float GRAVITY_FACE_DOWN_NO_PROX = -9.15f;
    private static final float GRAVITY_FLAT_LATERAL_MAX = 3.5f;
    private static final float GRAVITY_UPRIGHT_ARM = 2.0f;
    private static final float GRAVITY_UPRIGHT_NO_PROX = 2.5f;
    private static final float ACCEL_DELTA_MAX_WITH_PROX = 1.4f;
    private static final float STILL_SPAN_MAX_NO_PROX = 0.45f;
    private static final long DEFAULT_HOLD_MS = 850L;
    private static final long NO_PROX_MIN_HOLD_MS = 1200L;

    private final SensorManager sensorManager;
    private final Sensor gravitySensor;
    private final Sensor accelSensor;
    private final Sensor proximitySensor;
    private final Listener listener;

    private boolean running = false;
    private long holdMs = DEFAULT_HOLD_MS;

    // 传感器状态
    private boolean hasProximityEvent = false;
    private boolean proximityNear = false;
    private float proxNearThreshold = 3.0f;

    private boolean hasGravity = false;
    private float gx = 0f;
    private float gy = 0f;
    private float gz = 0f;
    private float lastDelta = 0f;

    // 状态机
    private boolean armed = false;
    private boolean triggered = false;
    private long faceDownSinceMs = 0L;

    // 无距离传感器时的严格静止窗口
    private float winMinX = 0f, winMaxX = 0f;
    private float winMinY = 0f, winMaxY = 0f;
    private float winMinZ = 0f, winMaxZ = 0f;

    public FlipToMuteHelper(Context context, Listener listener) {
        this.sensorManager = (SensorManager) context.getApplicationContext().getSystemService(Context.SENSOR_SERVICE);
        this.gravitySensor = sensorManager != null ? sensorManager.getDefaultSensor(Sensor.TYPE_GRAVITY) : null;
        this.accelSensor = sensorManager != null ? sensorManager.getDefaultSensor(Sensor.TYPE_ACCELEROMETER) : null;
        this.proximitySensor = sensorManager != null ? sensorManager.getDefaultSensor(Sensor.TYPE_PROXIMITY) : null;
        if (this.proximitySensor != null) {
            float maxRange = this.proximitySensor.getMaximumRange();
            this.proxNearThreshold = maxRange > 0f ? Math.min(maxRange, 5.0f) : 3.0f;
        }
        this.listener = listener;
    }

    public boolean isSupported() {
        return sensorManager != null && (gravitySensor != null || accelSensor != null);
    }

    public boolean hasProximitySensor() {
        return proximitySensor != null;
    }

    public synchronized boolean start(long requestedHoldMs) {
        if (!isSupported()) return false;
        this.holdMs = Math.max(500L, Math.min(3000L, requestedHoldMs > 0 ? requestedHoldMs : DEFAULT_HOLD_MS));
        if (running) {
            return true;
        }

        resetState();
        Sensor motionSensor = gravitySensor != null ? gravitySensor : accelSensor;
        boolean ok = sensorManager.registerListener(this, motionSensor, SensorManager.SENSOR_DELAY_UI);
        if (!ok) {
            return false;
        }
        if (proximitySensor != null) {
            sensorManager.registerListener(this, proximitySensor, SensorManager.SENSOR_DELAY_NORMAL);
        }
        running = true;
        return true;
    }

    public synchronized void stop() {
        if (sensorManager != null && running) {
            try {
                sensorManager.unregisterListener(this);
            } catch (Exception ignored) {
            }
        }
        running = false;
        resetState();
    }

    private void resetState() {
        hasProximityEvent = false;
        proximityNear = false;
        hasGravity = false;
        gx = 0f;
        gy = 0f;
        gz = 0f;
        lastDelta = 0f;
        armed = false;
        triggered = false;
        faceDownSinceMs = 0L;
    }

    @Override
    public synchronized void onSensorChanged(SensorEvent event) {
        if (!running || event == null || event.sensor == null || event.values == null) return;
        int type = event.sensor.getType();
        if (type == Sensor.TYPE_PROXIMITY && event.values.length >= 1) {
            float dist = event.values[0];
            hasProximityEvent = true;
            proximityNear = dist < proxNearThreshold;
            evaluate(SystemClock.elapsedRealtime());
            return;
        }

        if ((type == Sensor.TYPE_GRAVITY || type == Sensor.TYPE_ACCELEROMETER) && event.values.length >= 3) {
            float rx = event.values[0];
            float ry = event.values[1];
            float rz = event.values[2];
            if (!hasGravity) {
                gx = rx;
                gy = ry;
                gz = rz;
                lastDelta = 0f;
                hasGravity = true;
            } else if (type == Sensor.TYPE_GRAVITY) {
                lastDelta = (float) Math.sqrt(
                    (rx - gx) * (rx - gx) +
                    (ry - gy) * (ry - gy) +
                    (rz - gz) * (rz - gz)
                );
                gx = rx;
                gy = ry;
                gz = rz;
            } else {
                // 仅使用加速度计时做一阶低通分离重力，并保留瞬时抖动幅度
                float alpha = 0.8f;
                float nextX = alpha * gx + (1f - alpha) * rx;
                float nextY = alpha * gy + (1f - alpha) * ry;
                float nextZ = alpha * gz + (1f - alpha) * rz;
                lastDelta = (float) Math.sqrt(
                    (rx - nextX) * (rx - nextX) +
                    (ry - nextY) * (ry - nextY) +
                    (rz - nextZ) * (rz - nextZ)
                );
                gx = nextX;
                gy = nextY;
                gz = nextZ;
            }
            evaluate(SystemClock.elapsedRealtime());
        }
    }

    private void evaluate(long nowMs) {
        if (!hasGravity) return;

        if (proximitySensor != null && hasProximityEvent) {
            // 模式 A（有距离传感器）：
            // 只要屏幕未被遮挡（躺着举着玩、正常握持），立即上膛并清零倒扣计时，绝不误触发
            if (!proximityNear || gz >= GRAVITY_UPRIGHT_ARM) {
                armed = true;
                triggered = false;
                faceDownSinceMs = 0L;
                return;
            }

            // 必须同时满足：已上膛 + 距离近（贴桌面/床面）+ 屏幕朝下 + 基本静止
            boolean faceDown = gz <= GRAVITY_FACE_DOWN_WITH_PROX;
            boolean steady = lastDelta <= ACCEL_DELTA_MAX_WITH_PROX;
            if (!armed || triggered || !faceDown || !steady) {
                if (!faceDown || !steady) {
                    faceDownSinceMs = 0L;
                }
                return;
            }

            if (faceDownSinceMs == 0L) {
                faceDownSinceMs = nowMs;
                return;
            }

            if (nowMs - faceDownSinceMs >= holdMs) {
                triggered = true;
                faceDownSinceMs = 0L;
                if (listener != null) {
                    listener.onFlipToMute("proximity+gravity");
                }
            }
            return;
        }

        // 模式 B（无距离传感器平板兜底）：必须先正面/竖持上膛，再完全水平倒扣且严格静止
        if (gz >= GRAVITY_UPRIGHT_NO_PROX) {
            armed = true;
            triggered = false;
            faceDownSinceMs = 0L;
            return;
        }

        float lateral = (float) Math.hypot(gx, gy);
        boolean flatFaceDown = gz <= GRAVITY_FACE_DOWN_NO_PROX && lateral <= GRAVITY_FLAT_LATERAL_MAX;
        if (!armed || triggered || !flatFaceDown) {
            if (!flatFaceDown) {
                faceDownSinceMs = 0L;
            }
            return;
        }

        if (faceDownSinceMs == 0L) {
            faceDownSinceMs = nowMs;
            winMinX = winMaxX = gx;
            winMinY = winMaxY = gy;
            winMinZ = winMaxZ = gz;
            return;
        }

        winMinX = Math.min(winMinX, gx);
        winMaxX = Math.max(winMaxX, gx);
        winMinY = Math.min(winMinY, gy);
        winMaxY = Math.max(winMaxY, gy);
        winMinZ = Math.min(winMinZ, gz);
        winMaxZ = Math.max(winMaxZ, gz);

        boolean still =
            (winMaxX - winMinX) <= STILL_SPAN_MAX_NO_PROX &&
            (winMaxY - winMinY) <= STILL_SPAN_MAX_NO_PROX &&
            (winMaxZ - winMinZ) <= STILL_SPAN_MAX_NO_PROX &&
            lastDelta <= 0.6f;

        if (!still) {
            faceDownSinceMs = nowMs;
            winMinX = winMaxX = gx;
            winMinY = winMaxY = gy;
            winMinZ = winMaxZ = gz;
            return;
        }

        long requiredHold = Math.max(holdMs, NO_PROX_MIN_HOLD_MS);
        if (nowMs - faceDownSinceMs >= requiredHold) {
            triggered = true;
            faceDownSinceMs = 0L;
            if (listener != null) {
                listener.onFlipToMute("gravity-still");
            }
        }
    }

    @Override
    public void onAccuracyChanged(Sensor sensor, int accuracy) {
        // no-op
    }
}
