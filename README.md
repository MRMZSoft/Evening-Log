# 晚间简报 · Evening Log

[![Version](https://img.shields.io/badge/version-v1.0.1-22bbff)](https://github.com/MRMZSoft/Evening-Log/releases)
[![License: MIT](https://img.shields.io/badge/license-MIT-4fd8a0)](./LICENSE)
[![Platform](https://img.shields.io/badge/platform-Web%20%7C%20PWA%20%7C%20Android-1c1e20)](https://github.com/MRMZSoft/Evening-Log)

一款本地优先的**晚间日记与 AI 语音播报**应用，支持 Web、PWA 与 Capacitor Android APK。全部日记、日程、音频与配置仅存储于本机，无需账号与自建后端。

> 完整使用说明与常见问题请见 [docs/MANUAL.md](./docs/MANUAL.md)（应用内「设置 → 应用说明书」支持离线查阅与导出），版本变动记录见 [CHANGELOG.md](./CHANGELOG.md)。

---

## 核心特性

- **双主题与全端响应**：支持「极简暗夜风」与「PRTS 终端风」一键切换；全面适配手机竖屏、折叠屏、平板横屏与桌面大屏，大屏自动渐进缩放。
- **轻负担记录与零输入简报**：状态 / 理智滑块、步数、睡眠、身体标签、每日一言与日记正文；太累不想写时可一键汇总当日数据生成简报。
- **个性化 AI 语音播报**：内置「深夜电台主播」「凯尔希」「阿米娅」三套人设（支持 JSON / 台词自定义与头像裁剪），融合天气、近 7 天记忆、节日/纪念日、明日日程与听歌/屏幕统计；支持浏览器 TTS 与云端 TTS（OpenAI 兼容 / 火山引擎 / 阿里云百炼），音频缓存在本地 IndexedDB。
- **助眠环境音与交互细节**：Web Audio 本地合成雨声、舰桥引擎与电台底噪，支持人声避让（Ducking）、定时渐弱、翻转静音与锁屏媒体控制。
- **语音时光胶囊**：录制给未来的语音并本地封存，到期前不可播放，到期自动提醒拆封。
- **Android 原生增强（Capacitor 9）**：支持屏幕使用时长统计、音乐通知监听（每日一歌）、次日早安天气推送、睡前充电触发提醒与系统级逐级返回。
- **数据安全底线**：草稿防抖自动暂存、异常崩溃抢救备份导出、单条删除二次确认、Markdown 导出与完整 JSON 备份恢复（默认脱敏 Key）。

---

## 快速开始

### Web / PWA 开发与构建

环境要求：Node.js 24+。

```bash
npm install
npm run dev      # 本地预览 http://localhost:5173
npm run build    # 构建生产产物到 dist/
```

将 `dist/` 部署至任意静态托管即可使用；iOS / iPadOS Safari 可通过「分享 → 添加到主屏幕」以全屏 PWA 运行。

### Android APK 构建

环境要求：Android SDK（API 37）与 JDK 25（Android Studio 内置 JBR 即可）。

```bash
npm run cap:sync              # 构建 dist/ 并同步至 android/
cd android
./gradlew assembleDebug       # 调试包
./gradlew assembleRelease     # 发布包（配置 android/keystore.properties 后自动签名）
```

> 若需在本地构建正式签名 Release 包，在 `android/keystore.properties`（已被 `.gitignore` 忽略）中填写 `storeFile`、`storePassword`、`keyAlias`、`keyPassword` 即可。仓库同时内置了 GitHub Actions 工作流（`Build Android Release APK`），维护者推送 `v*` 标签或在 **Actions** 页面手动点击 **Run workflow** 即可自动云端构建并完成正式签名。

---

## 项目结构

```text
├── docs/
│   ├── MANUAL.md              # 应用说明书（应用内离线同步加载）
│   └── personas/              # 示例人设 JSON（凯尔希 / 阿米娅）
├── public/                    # PWA manifest、Service Worker 与图标
├── android/                   # Capacitor 9 Android 工程与原生插件
└── src/
    ├── App.jsx                # 顶层状态、响应式导航壳与跨页音频编排
    ├── pages/                 # 5 大主页面与首次引导向导
    ├── components/
    │   ├── ui/                # 通用 UI 原语（SideDrawer、Collapsible、ErrorBoundary 等）
    │   ├── features/          # 业务组件（胶囊、记录墙、人设管理、说明书等）
    │   └── settings/          # 设置页独立子抽屉（API、数据管理、语录、关于）
    ├── constants/             # 版本号与项目元数据（appInfo.js）
    ├── data/                  # 内置人设预设与本地语录库
    ├── hooks/                 # 语音、环境音、录音、翻转静音与返回栈 Hooks
    ├── services/              # LLM、TTS、天气、一言、本地推送与设备感知桥接
    └── utils/                 # 存储持久化、记忆提取、日历节气、缓存与导出
```

---

## 致谢

- 作者：**yyb82**（邮箱：`sde123dtgf@gmail.com` · QQ：`2767929408` · 明日方舟 UID：`511253794`）
- 维护与开发组织：**[MRMZSoft](https://github.com/MRMZSoft)**（在 Antigravity 协助下持续演进）
- 感谢开源社区提供的 React、Vite、Tailwind CSS、Capacitor、Lucide 与 `lunar-javascript`。

---

## 许可证与声明

- 本项目源代码基于 [MIT License](./LICENSE) 开源。
- 本项目为非商用个人与开源社区作品；PRTS 主题中的罗德岛视觉标识、字体及彩蛋音频相关权益归鹰角网络（Hypergryph）所有，请勿用于商业用途。
