# Evening Log Workspace Rules

Repository: `MRMZSoft/Evening-Log` (co-maintained by `yyb82` and `MRMZ` using Antigravity).
Web production URL: `https://log.mrmzsoft.dev/` (`my-vps:/var/www/evening-diary-broadcast`).

## Collaboration & Anti-Collision

- Run `git fetch origin --prune` and check recent commits + open Issues/PRs before starting any non-trivial change.
- Create a feature branch for multi-file or parallel work; never force-push `main` or overwrite a teammate's in-progress module without confirming.
- Never commit signing keys, passwords, or `.keystore` / `keystore.properties` files.

## Architecture Invariants (Do Not Break)

- **Storage keys are locked**:
  - Core heavy data (`entries`, `broadcasts`, `avatars`, `meta`) lives in IndexedDB `evening_diary_data_v1` (`src/utils/dataStore.js`).
  - Media/audio cache & capsules live in IndexedDB `evening_diary_media_v1` (`src/utils/audioCache.js`, `src/utils/capsuleStore.js`).
  - Lightweight prefs & boot theme live in `localStorage` key `evening_diary_app_v1` (`src/utils/storage.js`).
  - Never invent a competing DB name or top-level storage key; never remove legacy migration before IndexedDB commit succeeds.
- **Schema contract**: Any new or modified persisted field MUST be preserved in `src/utils/schema.js` and covered by `src/__tests__/storageAndSchema.test.js`.
- **Single audio owner**: Route all playback (broadcast, settings preview, time capsules, about easter egg, ambient ducking) through `AudioProvider` (`src/contexts/AudioContext.jsx`). Do NOT instantiate standalone `useSpeech` hooks inside pages or drawers.
- **Android privacy & build**: Keep `android:allowBackup="false"`, `backup_rules.xml`, and `data_extraction_rules.xml`. Register every new Android native class used via reflection/Capacitor/AppWidget in `android/app/proguard-rules.pro`.
- **Runtime toolchain**: Node.js `24+` (required by `@capacitor/cli@9`), Android API `37`, JDK `25`.

## Output & Documentation Style

- Write concise, direct Chinese for `README.md`, `CHANGELOG.md`, PRs, and GitHub Releases; skip empty openers and obvious GitHub/Android basics.
- Keep README feature lists as short scannable bullets and use dynamic GitHub badges instead of hardcoded version badges.
- Keep Arknights / PRTS assets strictly non-commercial with attribution to Hypergryph.

## Verification Bar (Required Before Pushing)

Run and pass all three with **0 errors and 0 warnings**:

```bash
npm run lint
npm test
npm run build
```

For release/deploy/doc work, activate the `evening-log-release` skill. For schema, audio, backup/restore, or Android native changes, activate the `evening-log-dev` skill.
