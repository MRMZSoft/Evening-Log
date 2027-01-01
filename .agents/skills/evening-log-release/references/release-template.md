# Evening Log Release & README Templates

## GitHub Release Title

Always match:

```text
晚间简报 · Evening Log vX.Y.Z
```

## GitHub Release Body Template

```markdown
> [!IMPORTANT]
> - 仅在存在破坏性变更、签名差异或特殊迁移步骤时保留此区块；无特殊注意事项则删除整个区块。

## 新增

- **模块名**：一句话说明新增能力

## 改进与修复

- **模块名**：一句话说明改动或修复

完整变动见 [CHANGELOG.md](https://github.com/MRMZSoft/Evening-Log/blob/vX.Y.Z/CHANGELOG.md) · 网页端：[log.mrmzsoft.dev](https://log.mrmzsoft.dev/)

## 校验和

| 文件 | 大小 | SHA-256 |
| --- | --- | --- |
| [Evening-Log-vX.Y.Z-android.apk](https://github.com/MRMZSoft/Evening-Log/releases/download/vX.Y.Z/Evening-Log-vX.Y.Z-android.apk) | XX.XX MB | `<64-char-sha256>` |
```

## README Guardrails

- Header: centered `public/icon.svg` + title + 1-line summary + dynamic GitHub shields (`release`, `downloads`, `stars`, `ci.yml`, `license`) + inline link bar (`在线使用 | 下载 Android APK | 使用说明 | 更新日志`).
- Features: short `- [x]` bullets grouped by user area, max ~1 line per bullet.
- Build: commands + strict runtime versions only (`Node.js 24+`, `API 37`, `JDK 25`).
- Credits: list both `yyb82` and `MRMZSoft` + short non-commercial Arknights IP notice.
