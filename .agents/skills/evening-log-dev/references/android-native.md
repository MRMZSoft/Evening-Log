# Evening Log Android Native Reference

## Package & Toolchain

- `applicationId` / `namespace`: `com.yybeveninglog.app`
- Capacitor 9 (`@capacitor/android@9`, `@capacitor/cli@9`, `@capacitor/local-notifications@9`)
- AGP `9.4.1`, Gradle `9.8.2`, `minSdkVersion = 26`, `compileSdk = 37`, `targetSdk = 37`, JDK `25`

## Native Classes & R8/ProGuard Keep List

Every class below MUST remain `-keep` in `android/app/proguard-rules.pro` (release builds run `minifyEnabled true`):

- `DeviceInsightsPlugin`: Capacitor bridge (`registerPlugin('DeviceInsights')`) for usage stats (`22:00–02:00` cross-midnight window + screen-off settlement), media track listener, charge invite sync, exact alarm check/settings, widget sync, SAF export location, and native TTS calls.
- `NativeTtsHelper`: Thread-safe Android `TextToSpeech` wrapper (280-char chunking, early-callback race guard, foreground re-probe). Requires `<action android:name="android.intent.action.TTS_SERVICE" />` in `<queries>`.
- `FlipToMuteHelper`: Proximity + gravity/accelerometer flip-face-down detector registered only while audio plays (prevents bed-viewing false triggers; falls back to strict flat+stillness on devices without proximity).
- `SafBackupHelper`: Android SAF custom backup directory permission manager and UTF-8 document writer delegated by `DeviceInsightsPlugin`.
- `MediaTrackListenerService`: `NotificationListenerService` for daily song detection + dynamic `ACTION_POWER_CONNECTED` charge invite receiver.
- `ChargeInviteHelper`: Night charge invite window (`restTime - 90m` to `02:00`, skips if broadcast generated within 4h before window start).
- `VoiceCapsuleWebChromeClient`: Same-origin microphone permission grant in WebView.
- `Widget2x2Provider` / `Widget4x2Provider` / `WidgetUpdateHelper`: Translucent 2×2 & 4×2 `RemoteViews` widgets. Renders English/numbers with local `res/font/bender_raw.otf` into capped `<= 3x` bitmaps for cross-launcher consistency; computes live sanity recovery (`1 pt / 6 min`) offline.

## Security, Privacy & WebView Constraints

- Keep `android:allowBackup="false"`, `android:fullBackupContent="@xml/backup_rules"`, and `android:dataExtractionRules="@xml/data_extraction_rules"` in `AndroidManifest.xml`.
- Keep `"SystemBars": { "insetsHandling": "disable", "style": "DARK" }` in `capacitor.config.json` + `android:windowSoftInputMode="adjustResize"` in `AndroidManifest.xml`: `MainActivity` attaches the single `OnApplyWindowInsetsListener` on `DecorView` (applying ONLY `ime.bottom`), passes `systemBars | displayCutout` natively to WebView 140+ so `env(safe-area-inset-*)` works on Frame 0, pairs with `DeviceInsights.getWindowInsets()` pull + `--native-safe-*` push (`max(env(...), var(--native-safe-*))`), and zeroes `Type.ime()` before returning to WebView. Keep `webView.setOverScrollMode(OVER_SCROLL_NEVER)` + native scrollbars disabled (content-level damped overscroll and 2.5px overlay scrollbar are handled by `useElasticOverscroll` and `SubtleScrollIndicator`).
- Charge invite toggle in `SettingsView.jsx` MUST require `NotificationListenerService` permission (`checkMediaPermission().granted`) before enabling.
- `MainActivity` disables WebView media gesture lockout; frontend plays MP3/Blob audio via native `HTML5 Audio` (never `createMediaElementSource`) to prevent silence on Huawei EMUI / HarmonyOS.
- Workbox PWA Service Worker registration (`src/main.jsx`) MUST stay skipped on Capacitor native APK.

## Signing & CI Builds

- Local debug build (`./gradlew assembleDebug`) needs no release keystore.
- Official signed Release APK uses the same MRMZSoft keystore stored in GitHub Actions Secrets (`ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD`) via `.github/workflows/android-release.yml`.
- Never change the signing keystore for `com.yybeveninglog.app` — changing keys breaks overwrite upgrades and causes local diary loss on uninstall.
