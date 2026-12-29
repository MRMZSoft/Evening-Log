# Changelog

All notable changes to **Evening Log (晚间简报)** will be documented in this file.

## [1.0.1] - 2026-12-30

### Added
- **统一返回栈**：支持 Android 原生返回键/手势（`OnBackPressedCallback` + 根页双击退出）与 Web/PWA 历史栈同步，逐级关闭抽屉、引导页与子页面。
- **数据安全底线**：全局 `ErrorBoundary` 崩溃抢救导出、`localStorage` 损坏保护、500ms 日记草稿防抖自动暂存与历史单条删除二次确认。
- **多端全宽适配与渐进缩放**：支持手机、折叠屏、平板横屏与桌面大屏无黑边铺满；新增左侧导航栏、双段式主题开关、初始化向导宽屏双区布局及大屏渐进式 `rem` 缩放。
- **平滑动效组件**：新增纯 CSS Grid 折叠容器 `Collapsible` 与侧边抽屉平滑滑出动画。
- **开源规范与工程整理**：新增 `MIT License`、`CHANGELOG.md`、`.editorconfig`、`jsconfig.json` 与 `@/` 路径别名；按 `pages` / `components/{ui,features,settings}` / `constants` / `docs` 重组代码与精简文档，项目交由 **MRMZSoft** 持续维护。

### Changed
- **全站界面减负**：设置页由 11 张展开卡片收编为 4 组列表 + 二级抽屉；记录页聚焦状态与写日记；播报页聚焦文稿与播放器。
- **默认模型更新**：默认模型名称由 `deepseek-chat` 调整为 `deepseek-flash`（未配置 Key 的旧默认缓存自动迁移）。
- **彻底清空数据**：清空本地数据同步清除每日一言缓存、草稿、在播音频、早安通知与 Android 原生听歌/充电偏好。

### Fixed
- 修复日程新建抽屉因 `autoFocus` 引发的首帧横向跳变问题。
- 修复宽屏下展开/收起右侧折叠面板时拉扯左侧日记/播报卡片高度的问题。
- 修复 iPadOS Safari 与微信内置浏览器（WebKit）下 `date` / `time` 输入框向右溢出卡片的问题。
- 修复 `.surface-card` 未分层导致选中态 `border-accent` 与 `bg-accent-soft` 失效的“失焦”问题。
- 修复 `PersonaManager` JSON 导出下载时序与 `ExampleInstrumentedTest` 包名断言错误。

## [1.0.0] - 2026-12-27

- 初始版本发布（原作者 **yyb82**）：双主题（极简暗夜 / PRTS 终端风）、AI 晚间语音播报、助眠环境音、语音时光胶囊、跨时间记忆、天气与日程排期、Android 原生数据感知与推送。
