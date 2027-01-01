---
name: evening-log-release
description: >-
  Release, documentation, APK publishing, and web deployment SOP for
  MRMZSoft/Evening-Log. Use when preparing a new version, updating README.md or
  CHANGELOG.md, writing GitHub Release notes, tagging and building a signed
  Android APK via GitHub Actions, or deploying the web build to
  log.mrmzsoft.dev on my-vps.
---

# Evening Log Release, Docs & Deployment SOP

## 1. Pre-Release Alignment

1. Keep these 4 locations aligned for any version `X.Y.Z`:
   - `package.json` → `"version": "X.Y.Z"`
   - `android/app/build.gradle` → `versionName "X.Y.Z"` and strictly incremented `versionCode` (except same-version hotfix republish explicitly requested by user)
   - `CHANGELOG.md` → `## [X.Y.Z] - YYYY-MM-DD`
   - GitHub Release title → `晚间简报 · Evening Log vX.Y.Z`
2. Run the deterministic release gate script before committing or tagging:
   ```bash
   node .agents/skills/evening-log-release/scripts/check_release_ready.mjs
   ```
   Fix every reported error before proceeding. (Pass `--quick` to skip `lint`/`test`/`build` during intermediate metadata checks.)

## 2. Writing Style (Anti-AI-Fluff Rules)

Read [release-template.md](./references/release-template.md) when drafting GitHub Release notes or major README changes. Enforce these hard constraints:

| Do NOT write | Write instead |
| --- | --- |
| Empty executive openers ("本次更新聚焦……全面加固") | Start directly with `> [!IMPORTANT]` (if needed) or `## 新增` |
| Patronizing basics ("下载 APK 后在手机安装即可", "将 dist/ 部署至静态托管") | Delete; only state breaking caveats (e.g. `v1.0.0` signature change) |
| 100-char bullets packed with nested parentheses | Short atomic items (1 sentence / `- [x]` checklist) |
| Hardcoded static version badges in `README.md` | Dynamic `shields.io/github/...` badges |
| Large directory trees duplicating GitHub's file browser | Omit; keep README focused on features & build commands |
| Inconsistent Release titles (`v1.1.0（Android）`) | Always `晚间简报 · Evening Log vX.Y.Z` |

## 3. Signed Android APK & GitHub Release

1. Push verified commits to `origin main`, then tag and push `vX.Y.Z` (or trigger `.github/workflows/android-release.yml` via `workflow_dispatch`).
2. Watch both `CI Check` and `Build Android Release APK` until green.
3. For a new tag, Actions creates a **Draft Release** with `Evening-Log-vX.Y.Z-android.apk` and `.sha256` attached:
   - Edit title to `晚间简报 · Evening Log vX.Y.Z`, fill concise notes + SHA-256 table from [release-template.md](./references/release-template.md), and publish.
4. For an explicit same-version republish where the Release is already published (Actions skips upload by design):
   - Download the signed artifact with `gh run download <run-id> -R MRMZSoft/Evening-Log -n "Evening-Log-vX.Y.Z-android.apk-artifact" -D <tmpDir>`.
   - Verify SHA-256 locally, then upload with `gh release upload vX.Y.Z <apk> <sha256> -R MRMZSoft/Evening-Log --clobber` and update notes/title with `gh release edit`.

## 4. Web Deployment (`https://log.mrmzsoft.dev/`)

- Canonical web URL is `https://log.mrmzsoft.dev/` (legacy `sslip.io` is retired; never reintroduce it).
- Host: `my-vps`, Caddy config: `/etc/caddy/evening-diary-broadcast.caddy`, web root: `/var/www/evening-diary-broadcast`.
- Deploy steps:
  1. Ensure fresh `npm run build` has generated `dist/`.
  2. Pack `dist/` with `tar -czf`, `scp` to `my-vps:/tmp/`, extract to a clean temp dir, and sync with `rsync -a --delete /tmp/evening-log-stage/ /var/www/evening-diary-broadcast/` (then remove temp files).
  3. Verify `HTTP/2 200` on `/`, `/sw.js`, the new hashed `/assets/index-*.js`, and `/audio/bgm_lifeflow.mp3` via `curl -skI --resolve log.mrmzsoft.dev:443:127.0.0.1`.
  4. Verify GitHub repository Website (`homepageUrl`) stays `https://log.mrmzsoft.dev/`.
