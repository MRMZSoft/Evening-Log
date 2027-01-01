# 晚间简报 · Evening Log

[![Version](https://img.shields.io/badge/version-v1.1.0-22bbff)](https://github.com/MRMZSoft/Evening-Log/releases/tag/v1.1.0)
[![Web App](https://img.shields.io/badge/web-log.mrmzsoft.dev-1f6feb)](https://log.mrmzsoft.dev/)
[![License: MIT](https://img.shields.io/badge/license-MIT-4fd8a0)](./LICENSE)
[![Platform](https://img.shields.io/badge/platform-Web%20%7C%20PWA%20%7C%20Android-1c1e20)](https://github.com/MRMZSoft/Evening-Log)

一款本地优先的**晚间日记与 AI 语音播报**应用，支持 Web、PWA 与 Capacitor Android APK。全部日记、碎片速记、日程、音频与配置仅存储于本机，无需账号与自建后端。

- **在线体验（Web / PWA）**：https://log.mrmzsoft.dev/
- **Android 正式签名 APK**：[GitHub Releases (`v1.1.0`)](https://github.com/MRMZSoft/Evening-Log/releases/latest)
- **说明文档与更新日志**：[docs/MANUAL.md](./docs/MANUAL.md)（应用内「设置 → 应用说明书」支持离线查阅与导出） · [CHANGELOG.md](./CHANGELOG.md)

---

## 核心特性

- **双主题与全端响应**：支持「极简暗夜风」与「PRTS 终端风」一键切换；全面适配手机竖屏、折叠屏、平板横屏、桌面大屏以及 iOS / Android 15+ 状态栏安全区，大屏自动渐进缩放。
- **轻负担记录、碎片速记与零输入简报**：状态 / 理智滑块、步数、睡眠、身体标签、每日一言、带时间戳的「碎片速记」闪念流与日记正文；保存日记与生成播报自动双向联动归档，太累不想写时可一键汇总当日数据生成简报。
- **多服务商 AI 播报与统一音频链路**：支持 DeepSeek / OpenAI / 硅基流动 / 智谱 GLM 及自定义 OpenAI 兼容接口（独立保留各家 Key 并支持测速）；内置「深夜电台主播」「凯尔希」「阿米娅」三套人设（支持 JSON / 台词自定义、头像裁剪与按理智四档动态语气），融合天气、近 7 天 Local RAG 记忆、公历/农历纪念日与明日日程；语音链路按「云端 TTS → Android 原生系统 TTS → 浏览器语音」自动择优，全局 `AudioProvider` 统一管理播报、试听、胶囊与环境音，音频缓存在本地 IndexedDB。
- **理智曲线、蚀刻章与助眠声景**：宿舍区内置 7/30 天 SVG「理智曲线」（含睡眠对比）、低焦虑报到与 **12 枚纯矢量正六边形蚀刻章**（支持未解锁进度查看、3D 金属折光检视与解锁原版音质 BGM）；助眠环境音支持 Web Audio 本地合成雨声/舰桥引擎/电台底噪、人声避让（Ducking）、定时渐弱、翻转静音与锁屏媒体控制。
- **语音时光胶囊**：录制给未来的语音并本地封存，到期前不可播放，到期自动提醒拆封。
- **Android 原生增强与桌面小组件（Capacitor 9）**：
  - 内置 2×2「终端·理智」与 4×2「终端·简报」半透明暗色桌面小组件（PRTS 模式下使用本地 `Bender` 字体高清位图渲染、实时自主推算理智与回满倒计时，支持 `+ 速记` / `▸ 播报` 直达）；
  - 支持原生系统 `TextToSpeech`、屏幕使用时长与跨午夜负荷统计、音乐通知监听（每日一歌）、自动续约次日早安推送与 Android 12+ 精确闹钟权限引导、睡前充电触发提醒、系统级逐级返回与云备份/换机提取隔离规则。
- **分级本地存储与 PWA 真离线**：日记正文、播报记录与头像自动分层存入独立 `IndexedDB`（`localStorage` 仅留轻量偏好实现首屏零闪烁，老版本自动无损迁移），具备 Schema 校验、显式写入失败拦截、崩溃抢救导出、自定义导出目录（Android SAF / 桌面目录）、Markdown 与 JSON 备份恢复（默认脱敏 Key）以及 Workbox 预缓存真离线启动。

---

## 快速开始

### Web / PWA 开发与构建

环境要求：Node.js 24+。

```bash
npm install
npm run dev      # 本地预览 http://localhost:5173
npm run lint     # ESLint 代码检查
npm test         # Vitest 单元测试
npm run build    # 构建生产产物与 Workbox PWA 到 dist/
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
├── .github/workflows/         # CI 检查（lint / test / build）与 Android 自动签名打包工作流
├── docs/
│   ├── MANUAL.md              # 应用说明书（应用内离线同步加载）
│   └── personas/              # 示例人设 JSON（凯尔希 / 阿米娅）
├── public/
│   ├── audio/                 # 解锁声景原始音质 BGM
│   └── manifest.json          # PWA 清单与多尺寸图标（Workbox SW 由构建自动生成）
├── android/                   # Capacitor 9 Android 工程、原生插件（TTS / 感知 / 桌面小组件）与隐私规则
└── src/
    ├── App.jsx                # 顶层状态、IndexedDB 水合迁移、响应式导航壳与跨页编排
    ├── pages/                 # 5 大主页面、首次引导向导与隐藏开发者测试台（DevLabView）
    ├── components/
    │   ├── ui/                # 通用 UI 原语（SideDrawer、Collapsible、AchievementToast、ErrorBoundary 等）
    │   ├── features/          # 业务组件（碎片速记、胶囊、记录墙、理智曲线、蚀刻章、人设管理、说明书等）
    │   └── settings/          # 设置页独立子抽屉（多服务商 API、数据管理、语录、关于）
    ├── contexts/              # 全局统一音频会话控制器（AudioContext）
    ├── constants/             # 版本号与项目元数据（appInfo.js）
    ├── data/                  # 内置人设预设、蚀刻章定义与本地语录库
    ├── hooks/                 # 语音、环境音、录音、翻转静音与返回栈 Hooks
    ├── services/              # LLM、TTS、天气、一言、早安续约推送与原生能力桥接
    ├── utils/                 # IndexedDB 存储（dataStore）、Schema 校验迁移、记忆提取、成就、缓存与导出
    └── __tests__/             # Vitest 单元测试（存储迁移、Schema、音频会话、TTS/缓存、记忆与日历）
```

---

## 致谢

- 作者：**yyb82**（邮箱：`sde123dtgf@gmail.com` · QQ：`2767929408` · 明日方舟 UID：`511253794`）
- 维护与开发组织：**[MRMZSoft](https://github.com/MRMZSoft)**（在 Antigravity 协助下持续演进）
- 感谢开源社区提供的 React、Vite、Tailwind CSS、Capacitor、Workbox、Lucide 与 `lunar-javascript`。

---

## 许可证与声明

- 本项目源代码基于 [MIT License](./LICENSE) 开源。
- 本项目为非商用个人与开源社区作品；PRTS 主题中的罗德岛视觉标识、字体及彩蛋音频相关权益归鹰角网络（Hypergryph）所有，请勿用于商业用途。
