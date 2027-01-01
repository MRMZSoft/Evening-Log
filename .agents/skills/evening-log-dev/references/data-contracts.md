# Evening Log Data Contracts & Known Pitfalls

## Storage Layout (Locked)

| Layer | Name / Key | Owner File | Contents |
| --- | --- | --- | --- |
| IndexedDB (data) | `evening_diary_data_v1` (`entries`, `broadcasts`, `avatars`, `meta`) | `src/utils/dataStore.js` | Heavy diary entries, broadcasts (max 30 active / 60 sanitized), avatar data URLs, schema meta |
| IndexedDB (media) | `evening_diary_media_v1` (`broadcast_audio`, `time_capsules`) | `src/utils/audioCache.js`, `src/utils/capsuleStore.js` | Cached TTS audio blobs (meta-verified by `provider`/`voiceId`/`text`), voice capsule blobs |
| `localStorage` | `evening_diary_app_v1` | `src/utils/storage.js` | Lightweight prefs (`theme`, `userName`, `apiConfig`, `schedules`, `anniversaries`, `capsules` metadata, `achievements`, `idbMigrated: true`) |
| `localStorage` | `evening_diary_draft_v1` | `src/utils/storage.js` | 500ms debounced unsaved diary draft |
| `localStorage` | `evening_diary_daily_quote_v1` | `src/services/quoteService.js` | Cached daily quote |
| Android SharedPrefs | `NightDiaryWidgetPrefs` | `WidgetUpdateHelper.java` | Widget snapshot (`sanity`, `maxSanity`, `sanityUpdatedAt`, `recoverMinutesPerPoint`, `checkedInToday`, `checkedInDate`, `quote`, `theme`) |
| Android SharedPrefs | `device_insights_charge` | `ChargeInviteHelper.java` | Charge invite config & `lastBroadcastAt` / `lastInviteAt` |

## High-Risk Field Contracts (Do Not Break)

1. **Anniversaries (`schedules` / `anniversaries` in `src/utils/schema.js` & `ScheduleView.jsx`)**
   - Solar anniversary: `calendarType: 'solar'`, `date: 'YYYY-MM-DD'`, `lunarYear: null`, `lunarMonth: null`, `lunarDay: null`.
   - Lunar anniversary: `calendarType: 'lunar'`, **`date: ''` (empty string!)**, `lunarMonth: 1..12`, `lunarDay: 1..30`, `lunarYear: YYYY | null` (required when `repeatYearly === false`).
   - **Pitfall**: Never reject lunar anniversaries for empty `date`; never coerce `null` via `Number(null)` (which yields `0`).
2. **Broadcasts (`sanitizeBroadcast`)**
   - Preserve `contextKey` (stale-broadcast fingerprint) and `keywords` on reload and backup restore.
   - Cached audio lookup (`getCachedAudio`) requires matching `provider`, `voiceId`, and `text`.
3. **API Config (`apiConfig`)**
   - Keep `keysByProvider` map (`deepseek`, `openai`, `siliconflow`, `zhipu`, `custom`).
   - Empty-key legacy `deepseek-chat` migrates to `deepseek-flash` on startup (`forBackup: false`).
   - Default JSON backup export strips all API keys (`apiKey`, `keysByProvider`, `ttsConfig.apiKey`, `qweatherApiKey`) unless user opts in.
4. **Backup Restore Consistency (`handleRestoreBackup` in `src/App.jsx`)**
   - Persist to IndexedDB + `localStorage` BEFORE mutating React state; abort cleanly on write failure.
   - Clear old TTS audio cache (`clearAudioCache()`) on restore.
   - Respect explicit `keepLocalCapsules` flag from `DataManageDrawer.jsx`: merge when `true`; overwrite and call `pruneCapsuleAudio(keptIds)` when `false`.
5. **Reset All (`handleResetAll`)**
   - `await` `clearAllStorage()` (clears `localStorage` + `clearHeavyDataStore()`), `clearAudioCache()`, `clearAllCapsuleAudio()`, `cancelMorningNotification()`, plus `clearNativeDeviceData()`.
