---
name: evening-log-dev
description: >-
  Development and regression guardrails for MRMZSoft/Evening-Log. Use when adding
  or modifying persisted data fields (entries, fragments, anniversaries, schedules,
  broadcasts, capsules, achievements, personas), editing IndexedDB/localStorage
  persistence or JSON backup/restore, touching audio/TTS playback, or changing
  Android Capacitor plugins, widgets, manifest permissions, or R8 rules.
---

# Evening Log Development & Regression SOP

## 1. Sync Before Editing

1. Fetch remote state (`git fetch origin --prune`) and check `git log -n 5 origin/main` plus open Issues/PRs to avoid duplicating work already pushed by the other maintainer.
2. Read only the reference file matching the area you touch:
   - Persisted state, schema, backup/restore, or widget prefs: read [data-contracts.md](./references/data-contracts.md).
   - Android Java plugins, widgets, TTS, notifications, or manifest/R8: read [android-native.md](./references/android-native.md).

## 2. Data Model & Storage Rules

- Keep `src/utils/schema.js` (`CURRENT_SCHEMA_VERSION = 3`) in sync with every producer component (e.g. `ScheduleView.jsx`, `RecordView.jsx`, `BroadcastView.jsx`, `CapsuleDrawer.jsx`).
- Validate both live reload (`loadInitialState` -> `migrateAndValidateState`) and JSON restore (`parseBackupJson`) for every field you add or change.
- Never flash "已保存 / 已归档" until persistence actually resolves `{ ok: true }`.
- Never open raw uncached IndexedDB connections; reuse the singleton helpers in `src/utils/dataStore.js` and `src/utils/audioCache.js`.
- Keep `stateRef.current` synchronized before dispatching async IndexedDB writes via `persistIdbWhenReady` so same-frame actions never overwrite newer entries.

## 3. Audio & Playback Rules

- Acquire playback ownership via `beginSession(owner, { withAbort, pauseAmbient, stopSpeech })` from `useAudioSession()`.
- Check `isSessionCurrent(token)` after every `await` (IndexedDB read, cloud TTS synthesis, `audio.play()`).
- Keep HTML5 `Audio` playback for entity MP3s and cloud TTS blobs; do not wrap them in `AudioContext.createMediaElementSource` (breaks audio on Huawei EMUI / HarmonyOS WebView).
- Never allow visiting or leaving `SettingsView` to cancel an active `broadcast` session.

## 4. Verification Checklist

1. Add or update unit tests under `src/__tests__/` for every schema, migration, restore, memory, calendar, or audio state-machine change.
2. Run:
   ```bash
   npm run lint
   npm test
   npm run build
   ```
   Confirm `0 errors, 0 warnings` in ESLint and 100% passing tests.
3. For UI or persistence behavior changes, start `vite preview` and verify in a real browser that:
   - Newly created data survives `page.reload()`.
   - Backup import/restore handles the changed field without false validation warnings.
   - Console errors = `0`.
4. If Android Java/XML/Gradle files changed, verify via `Build Android Release APK` workflow (`publish_draft_release=false`) or local `./gradlew assembleDebug` + check `proguard-rules.pro`.
