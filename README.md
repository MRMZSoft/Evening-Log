<div align="center">

<img src="public/icon.svg" width="84" height="84" alt="Evening Log" />

# 晚间简报 · Evening Log

本地优先的晚间日记与 AI 语音播报应用，支持 Web、PWA 与 Android。

[![Release](https://img.shields.io/github/v/release/MRMZSoft/Evening-Log?style=flat-square&color=22bbff&label=Release)](https://github.com/MRMZSoft/Evening-Log/releases/latest)
[![Downloads](https://img.shields.io/github/downloads/MRMZSoft/Evening-Log/total?style=flat-square&label=Downloads)](https://github.com/MRMZSoft/Evening-Log/releases)
[![Stars](https://img.shields.io/github/stars/MRMZSoft/Evening-Log?style=flat-square)](https://github.com/MRMZSoft/Evening-Log/stargazers)
[![CI](https://img.shields.io/github/actions/workflow/status/MRMZSoft/Evening-Log/ci.yml?branch=main&style=flat-square&label=CI)](https://github.com/MRMZSoft/Evening-Log/actions/workflows/ci.yml)
[![License](https://img.shields.io/github/license/MRMZSoft/Evening-Log?style=flat-square)](./LICENSE)

#### [在线使用](https://log.mrmzsoft.dev/) | [下载 Android APK](https://github.com/MRMZSoft/Evening-Log/releases/latest) | [使用说明](./docs/MANUAL.md) | [更新日志](./CHANGELOG.md)

</div>

## 平台

- [x] Web / PWA（Workbox 离线缓存）
- [x] Android（Capacitor 9，Android 8.0+）
- [x] 移动端 / 折叠屏 / 平板 / 桌面端自适应

## 功能

### 记录与回看

- [x] 极简暗夜风 / 明日方舟 PRTS 终端风双主题
- [x] 状态与理智滑块、步数、睡眠、体征标签、每日一言
- [x] 带时间戳的碎片速记，与日记、播报自动关联归档
- [x] 零输入自动汇总当日数据生成晚间简报
- [x] 宿舍区 7 / 30 天理智曲线（含睡眠对比）
- [x] 低焦虑签到与 12 枚蚀刻章（支持 3D 金属折光检视与解锁原音 BGM）
- [x] 语音时光胶囊（本地封存，到期拆封）

### AI 播报与助眠

- [x] 兼容 DeepSeek / OpenAI / 硅基流动 / 智谱 GLM 及自定义 OpenAI 接口
- [x] 内置「深夜电台主播」「凯尔希」「阿米娅」人设，支持导入自定义风格与头像
- [x] 结合天气、近 7 天记忆、公历/农历纪念日、日程与听歌统计生成播报
- [x] 云端 TTS（OpenAI 兼容 / 火山引擎 / 阿里云百炼）→ Android 原生 TTS → 浏览器语音自动回退
- [x] Web Audio 助眠环境音（雨声 / 舰桥引擎 / 电台底噪），支持人声避让、定时渐弱与翻转静音

### Android 原生

- [x] 2×2 / 4×2 半透明桌面小组件（内嵌 `Bender` 字体，自动推算理智回满时间，直达速记与播报）
- [x] 屏幕使用时长与听歌记录感知
- [x] 次日早安天气推送（自动续约 + 精确闹钟引导）与睡前充电触发提醒
- [x] Android SAF 自定义导出目录、系统级逐级返回与云备份隔离规则

### 本地优先

- [x] 无账号、无后端，日记/播报/头像分片存于本机 IndexedDB
- [x] 草稿自动暂存、崩溃抢救导出、Markdown 与 JSON 完整备份恢复（默认脱敏 Key）

## 构建

需要 Node.js 24+；构建 Android 另需 Android SDK（API 37）与 JDK 25。

```bash
# Web / PWA
npm install
npm run dev
npm run lint && npm test && npm run build

# Android
npm run cap:sync
cd android && ./gradlew assembleDebug
```

本地打正式签名包需配置 `android/keystore.properties`（已被 `.gitignore` 忽略），仓库也内置了 [Build Android Release APK](.github/workflows/android-release.yml) 用于云端自动签名。

## 致谢与声明

- 作者：[yyb82](https://github.com/yyb82) · 维护：[MRMZSoft](https://github.com/MRMZSoft)
- 代码以 [MIT License](./LICENSE) 开源；非商用个人作品，明日方舟 / PRTS 相关视觉、字体与彩蛋音频版权归鹰角网络所有。
