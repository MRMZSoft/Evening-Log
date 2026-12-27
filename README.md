# 晚间简报 · Evening Log

一款移动端优先的**晚间日记与语音播报**应用（支持 Web / PWA / Capacitor Android APK），所有日记、日程、音频与配置均保存于本机，无需账号与自建后端。

> 完整功能介绍、权限说明与常见问题请查看：[应用说明书.md](./应用说明书.md)（应用内「设置 → 应用说明书」亦可离线查阅）。

---

## 核心特性

- **双主题一键切换**
  - **极简暗夜风**：深炭黑低干扰界面，0–100 状态滑块。
  - **PRTS 终端风**：明日方舟罗德岛蓝黑白配色与字体，官方标志、等宽数字与「理智 0–135」恢复预估。
- **晚间记录与零输入简报**
  - 状态/理智滑块、步数、睡眠时长、自定义身体状态标签、每日一言与日记记录。
  - **零输入·自动生成今日简报**：太累不想写时，自动汇总当日屏幕使用时长、Top 应用、每日一歌、天气与日程完成情况生成今日回顾并播报。
- **个性化 AI 语音播报与人设系统**
  - 内置「深夜电台主播」「凯尔希」「阿米娅」三套人设，支持导入 JSON / 粘贴台词新建风格与自定义头像。
  - 融合实时天气（Open-Meteo 免 Key / 和风天气）、近 7 天跨时间记忆、节日/节气/纪念日、明日日程预告、屏幕使用与听歌统计。
  - 支持浏览器自带 TTS 与云端高拟人 TTS（OpenAI 兼容 / 火山引擎 / 阿里云百炼），音频缓存至 IndexedDB。
- **助眠环境音与移动端交互**
  - Web Audio 本地合成雨声、舰桥引擎、电台底噪（及隐藏彩蛋曲目），支持人声避让（Audio Ducking）与定时渐弱关闭。
  - 支持微震动反馈、翻转静音（兼容 iOS Safari 方向权限申请）与锁屏媒体控制。
- **语音时光胶囊**
  - 按住录制给未来的语音，本地 IndexedDB 封存，到期前不可播放，到期日首页与晚间播报自动提醒拆封。
- **Android 原生感知与本地推送（Capacitor 9）**
  - 本地插件 `DeviceInsights`：自动统计今日屏幕使用时长与夜间刷屏负荷（`UsageStatsManager`）、自动监听音乐通知生成「每日一歌」（`NotificationListenerService`）。
  - 晚间充电触发播报邀请（动态监听 `ACTION_POWER_CONNECTED`）与次日早安天气/日程本地推送。
- **本地数据备份**
  - 一键导出日记为 Markdown（`.md`），以及完整 JSON 备份与恢复（默认脱敏 API Key）。

---

## 技术栈

- **前端**：React 18 + Vite 6 + Tailwind CSS 3 + `lucide-react` + `lunar-javascript`
- **移动端封装**：Capacitor 9（`@capacitor/android`、`@capacitor/local-notifications`）+ 原生 Java 插件
- **本地存储**：`localStorage` + `IndexedDB` + PWA Service Worker

---

## 快速开始

### 1. 本地开发 / Web 部署

```bash
npm install
npm run dev      # 启动本地预览 http://localhost:5173
npm run build    # 构建生产产物到 dist/
```

可将 `dist/` 直接部署到 Cloudflare Pages、Vercel 或任意静态托管；iPhone Safari 点击「分享 → 添加到主屏幕」即可作为全屏 PWA 使用。

### 2. 打包 Android APK

环境要求：Node.js LTS、Android Studio、**JDK 21**（Capacitor 9 Gradle 工具链要求）。

```bash
npm run build
npx cap sync android
```

随后在 Android Studio 中打开 `android/` 目录，选择 `Build → Build APK(s)` 或 `Generate Signed Bundle / APK` 即可。

---

## 说明文档与预设文件

- [应用说明书.md](./应用说明书.md)：完整使用手册、权限说明与常见问题
- [kaltsit-persona.json](./kaltsit-persona.json)：凯尔希人设 JSON 示例
- [amiya-persona.json](./amiya-persona.json)：阿米娅人设 JSON 示例

---

## 作者与致谢

- 作者：**yyb82**（在 Antigravity 协助下制作）
- 邮箱：`sde123dtgf@gmail.com` · QQ：`2767929408` · 明日方舟 UID：`511253794`
- 非商用个人作品，罗德岛相关视觉与世界观元素版权归鹰角网络所有。
