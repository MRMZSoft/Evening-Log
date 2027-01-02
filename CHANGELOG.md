# Changelog

All notable changes to **Evening Log (晚间简报)** will be documented in this file.

## [1.1.1] - 2027-01-03

### Changed
- **Android 真全面屏适配（Edge-to-Edge）**：`MainActivity` 启用透明状态栏与透明导航/手势条（关闭 Android 10+ 强制对比度黑底并开启刘海/挖孔屏延展），系统安全区通过 `--native-safe-top/right/bottom/left` 注入前端，顶栏、底栏、侧边抽屉、引导页、横屏侧边栏与蚀刻章检视弹窗统一避让。
- **倒扣停止防误触重构**：新增 Android 原生距离 + 重力融合检测器 `FlipToMuteHelper`（仅音频播放时注册监听，零额外权限，已写入 R8 保留规则），结合 `TYPE_PROXIMITY` 贴面遮挡与重力朝下静止稳态区分「躺着举屏玩」与「倒扣放置桌面/床面」；Web / iOS 端升级为「朝上握持上膛 + 严格水平（`|beta|>=166° && |gamma|<=16°`）+ 静止度 + 触屏冷却」状态机。

### Fixed
- 修复顶部 `AchievementToast` 与底部退出提示把 `-translate-x-1/2` 和 `animate-soft-in` 混在同一节点导致入场偏右跳动抽搐，以及连续通知追加时重置当前 3 秒倒计时的问题。
- 修复 Android 呼出软键盘时偶发在键盘上方残留底部导航栏的问题：由 `MainActivity` 同步系统级 `data-native-ime` 属性即时隐藏底栏，并加固纯 Web 端视口基准高度防漂移逻辑。
- 修复 Android WebView 默认 `OVER_SCROLL_ALWAYS` 引起的整屏弹性拉伸滥用（改为 `OVER_SCROLL_NEVER` + `overscroll-behavior: none`），并关闭原生及 CSS 常驻侧边滚动条。

## [1.1.0] - 2027-01-01

### Added
- **Android 原生桌面小组件（2×2「终端·理智」/ 4×2「终端·简报」）**：纯标准 `RemoteViews` 半透明暗色视窗实现，PRTS 主题采用纯粹的黑 / 白 / 天蓝（`#22BBFF`）三色工业排版；全部英文与数字（含 `PRTS // SAN`、`RHODES ISLAND // PRTS` 天蓝双斜杠、理智读数、`SYNCED / STANDBY` 及回满倒计时）由本地 `Bender.otf` 直接渲染为高清透明位图输出，确保全品牌 Android 桌面启动器 100% 稳定呈现 `Bender` 字体无回退（配合左侧天蓝战术导轨、罗德岛官方徽标与暗纹水印、宋体语录引线、半透明战术键及 4×2 左右分舱双栏结构，极简模式下自动退为半透明黑白灰 20dp 圆润卡片）；原生端依据 `sanityUpdatedAt` 与每 6 分钟恢复 1 点自主推算实时理智、剩余回满时间（`FULL · XXH XXM`）并跨日重置报到状态；支持点击主体打开首页、`+ 速记` 冷/热启动直达并自动聚焦碎片速记输入框、`▸ 播报` 直达通讯广播页。
- **通用 OpenAI 兼容接口配置**：新增服务商预设下拉框（DeepSeek / OpenAI / 硅基流动 / 智谱 GLM / 自定义兼容接口），切换时自动填充默认 Base URL 与模型名，并保留已填写的各服务商 API Key（原 DeepSeek Key 不丢失）；测试连接返回延迟与通断状态。
- **碎片速记（时间戳闪念流）**：记录页新增单行快捷输入卡片，自动附带 `HH:mm` 时间戳（PRTS 模式下呈终端电报日志样式 `[14:20] ...`），支持编辑与删除；生成播报与摘要时自动将碎片与正文合并，无正文亦可生成完整播报。
- **日记与晚间简报联动归档**：保存日记自动绑定当日最新播报快照（含正文、时间、人设与模型标识），生成新播报时亦自动补全/更新当日归档；历史列表、记录墙详情抽屉及 Markdown 导出均可一并查看日记、碎片与晚间简报。
- **宿舍区「理智曲线」**：纯 SVG 响应式曲线图，支持切换近 7 天 / 近 30 天视图、平滑渐变面积填充、警戒线与均值虚线，交互节点可查看具体日期、数值及当晚睡眠时长对比。
- **低焦虑签到与 12 枚正六边形蚀刻章体系**：新增无痛自动签到与「今日报到」入口（断签不清零进度）；按 T3 → T2 → T1 三阶权重实现 12 枚纯矢量 SVG 尖顶正六边形蚀刻章（含隐藏章与镀层态）、点击未解锁章查看解锁条件与进度条、点击已解锁章 3D 金属折光检视与私人记忆快照镌刻、顶部 3 秒极简 Toast 提示及历史记录静默补发。
- **解锁声景与原始音质 BGM**：新增《走过漫漫时空》《生命流》蚀刻章解锁声景与本地音频覆盖接口（使用原始未压缩 MP3 音质，无实体文件时无缝回退 Web Audio 合成声景）。
- **独立开发者测试台页面**：在「设置 → 关于本软件」中连续点击版本号（`v1.1.0 · MIT License`）7 次即可进入独立全屏页面（含进度提示与统一返回栈支持），支持外观模式预览（真实存档 / 全部已解锁 / 全部镀层）、3D 金属折光检视、实时成就统计、单枚/批量解锁与镀层、Toast 测试与一键重置。
- **自定义备份导出位置**：Android 端支持通过 SAF 持久化导出目录（未配置时弹出系统保存框），桌面 Chromium 支持 `showDirectoryPicker` 固定文件夹。
- **明日方舟人设增强**：优化凯尔希与阿米娅设定及参考台词，按理智四档动态调整语气，并强化节日/纪念日预告与当晚问候（含周年计算）。

### Changed
- **近日记忆（Local RAG）优化**：记忆关键词与摘要提取同步纳入碎片速记；近 7 天摘要补充相对时间标注（昨天/前天/N天前）与昨日承接；新增连续低睡眠/连续低状态预警、重复体征标签与高频话题检测、断档回归轻提示，并为凯尔希/阿米娅/深夜电台分别定制记忆串联口吻（同步优化本地模拟播报）。
- **12 枚蚀刻章重设计（光荣之路抽象舟味风格）**：统一升级为机加工倒角尖顶正六边形金属底座 + 独立斜切珐琅色块 + 抽象几何徽记；`SP.01 独行之人` 融合凯尔希立绘配色与官方罗德岛医疗部六辐标志，`SP.02 不离不弃` 融合阿米娅外套配色、抽象卡特斯双耳冠冕与十环星轨，`H.01 你的后盾` 直接采用罗德岛官方棋塔标志。
- **内置应用说明书更新**：同步更新 `docs/MANUAL.md` 至 `v1.1.0`，补充碎片速记、日记播报联动、理智曲线、12 枚蚀刻章体系、多服务商 API、自定义导出位置、独立开发者测试台入口、Android 双尺寸桌面小组件及状态栏避让说明。
- **关于界面文案调整**：将「原作者 / 原作者邮箱」调整为「作者 / 作者邮箱」，并补充 `致谢:默然茂芝(MRMZ)` 鸣谢信息。

### Removed
- 移除多余的隐藏声景项《未加密的频道》（`bgm-secret-channel`），保留 `H.01 你的后盾` 隐藏蚀刻章及关于页彩蛋曲《罗德岛伴你前行》，旧缓存选中该项时自动回退至「雨声」。

### Fixed
- 修复在已保存的日记中编辑或删除碎片速记时，若未再次点击「保存」导致历史档案、记录墙及 Markdown 导出未同步更新碎片内容的问题。
- 修复关闭助眠环境音时 React 副作用清理提前同步终止音轨，导致 0.45 秒平滑淡出失效、声音生硬截断的问题。
- 修复宿舍区「理智曲线」在数值大幅跳变（如 0 ↔ 135）时，贝塞尔平滑控制点可能越出图表上下边界的问题。
- 修复新增或删除自定义纪念日后，早安本地推送调度回调闭包未及时读取最新纪念日列表的问题。
- 修复导入旧版 JSON 备份时未自动补全多服务商 `provider` / `keysByProvider` 映射，以及备份预览未检测 `keysByProvider` 中已保存 Key 的问题。
- 修复蚀刻章开发者测试台点击「重置蚀刻章」后未同步重置彩蛋状态与已解锁 BGM 选中项，导致 `H.01 你的后盾` 在下次操作时被重新解锁的问题。
- 修复移动端页面滚动时顶栏与内容区侵入手机状态栏、以及顶部成就 Toast 与状态栏重叠的问题（同步适配 iOS PWA `safe-area-inset-top` 与 Android 15+ Edge-to-Edge `WindowInsets`）。
- 修复华为（EMUI / HarmonyOS）等安卓机型 WebView 下 BGM 与云端/缓存 TTS 播报音频无法播放或无声的问题：改用原生 HTML5 Audio 播放实体 MP3 与音频 Blob（全面绕开 `createMediaElementSource` 硬件路由限制）、优先加载 `.mp3` 避免异步 404 回退丢失手势权限，并在 Android `MainActivity` 中关闭 WebView 强制手势播放拦截。
- 修复统一返回栈缺失 `BACK_PRIORITY.MODAL` 优先级定义，导致蚀刻章 3D 检视弹窗在抽屉上层弹出时返回优先级未高于抽屉的问题。
- 修复设置页「早安天气推送」文案预览与测试通知未传入自定义纪念日列表，导致预览与实际预约通知不一致的问题。
- 修复冷启动点击晚间充电提醒通知时无法直达播报页与漏计触发次数的问题，并补充 Release 混淆（R8/ProGuard）对桌面小组件类的保留规则。
- **阶段 1 质量与边界加固**：
  - 引入 `ESLint`、`Vitest` 单元测试（覆盖日期/农历、Local RAG 记忆、JSON 备份解析、TTS 切句与缓存元数据校验）与 GitHub Actions `CI Check` 工作流（`.github/workflows/ci.yml`）；
  - 云端 TTS 超时覆盖完整响应体读取并校验 `Content-Type` 与错误页正文，音频缓存命中前校验 `provider / voiceId / text` 一致性；
  - `useVoiceRecorder` 与 `CapsuleDrawer` 接入递增 generation token 消除授权/关抽屉异步竞态；
  - Android `AndroidManifest.xml` 将 `allowBackup` 收紧为 `false`，修正 `ChargeInviteHelper` 窗口前已播报仍触发充电提醒的边界，扩展 `DeviceInsightsPlugin` 夜间用屏统计覆盖 `22:00–02:00` 跨午夜时段，并在界面与说明书注明听歌启发式估算与胶囊客户端锁约束。
- **阶段 2 核心语音与统一音频链路（P0）**：
  - 新增 Android 原生 `TextToSpeech` 桥接（`NativeTtsHelper.java` + `DeviceInsightsPlugin` + `TTS_SERVICE` 查询声明），解决 Android WebView 中 `window.speechSynthesis` 缺失或音色为空导致“有稿无声”的问题，并支持引擎可用性探测与「云端 TTS → 原生系统 TTS → 浏览器语音 → 缺失引导」优先级；
  - 新增全局统一音频会话控制器（`AudioProvider` + `audioSessionMachine`），合并播报、设置试听、时光胶囊、关于彩蛋与环境音通道，消除进入设置页打断主播报与多入口竞态；
  - 为播报与云端 TTS 合成引入递增 `sessionToken` 与 `AbortController` 取消机制，并将 `playAudioBlob` 升级为真实异步结果返回（明确提示 iOS Safari 自动播放拦截，并在缓存损坏时自动清理回退），同步补齐音频会话状态机单元测试。
- **阶段 3 提醒续约与 PWA 真离线（P1）**：
  - 早安本地推送补齐应用启动与回到前台自动续约重排（`shouldRenewMorningNotification`），解决首日触发后未重新生成播报即断推的问题；
  - 新增 Android 12+ 精确闹钟权限（`SCHEDULE_EXACT_ALARM`）探测与设置页一键引导（`checkExactAlarmPermission` / `openExactAlarmSettings`），清晰提示休眠延迟状态；
  - 引入 `vite-plugin-pwa` / Workbox 取代手写 `public/sw.js`，首次安装即预缓存所有 Vite 哈希 JS/CSS、本地字体与图标并自动淘汰旧版缓存（仅 Web/PWA 注册，跳过 Capacitor 原生 APK）。
- **阶段 4 存储分层升级、Schema 校验与隐私边界收紧（P1）**：
  - 新增独立 `IndexedDB` 核心数据存储（`src/utils/dataStore.js`，数据库 `evening_diary_data_v1`），将大体积日记正文、播报记录与自定义头像从 `localStorage` 拆出，摆脱 ~5MB 容量上限；`localStorage` 仅留轻量偏好与主题（保持首屏零闪烁）；
  - 新增统一 Schema 校验与跨版本迁移引擎（`src/utils/schema.js`，`v1/v2 → v3`），旧版用户首次启动自动无损迁入 `IndexedDB`（仅在事务确认提交后收缩 `localStorage`，失败时自动保留兼容存储）；
  - 强化保存与备份恢复的显式持久化反馈：写入失败时明确提示原因并保留草稿，不再误显“已保存 / 已归档”；异常抢救导出同时打包 `IndexedDB` 数据快照；备份导入严格清洗异常字段并在恢复后自动清理孤立 TTS 音频缓存、保留旧备份未覆盖的本机胶囊元数据；
  - Android 端补充 `data_extraction_rules.xml` 与 `backup_rules.xml`，在 Android 12+ 下同步禁止云备份与换机直传导出本地日记与 API Key，并新增 `storageAndSchema.test.js` 单元测试；
  - 最终筛查修复：同步更新 `stateRef.current` 消除本地模拟播报同帧写盘竞态（避免空模板覆盖当日正文）；新增 `persistIdbWhenReady` 与水合合并保护，防止冷启动水合窗口（~10ms）内的极速写入丢盘；`sanitizeBroadcast` 保留 `contextKey` 与 `keywords` 字段，修复刷新后丢失播报过期指纹的问题；
  - 回归修复：修复 `sanitizeAnniversary` 误弃空 `date` 的农历纪念日、丢弃 `lunarYear` 与公历 `null` 误转 `0` 的问题；加固充电提醒「通知使用权」前置校验；恢复备份新增本机胶囊显式保留选项并清理孤儿录音与旧 TTS 缓存；`audioCache` 改为单连接复用、`handleResetAll` 等待 IndexedDB 异步清空；清理全项目 11 条 ESLint hooks 警告，并优化 Tag 工作流对已发布 Release 的和平跳过处理；
  - Android 键盘输入布局修复：禁用 Capacitor 9 `SystemBars` 外层 `insetsHandling`，由 `MainActivity` 单一接管 IME 内边距，消除软键盘弹出时双重扣减导致的顶部窄条挤压与大块黑屏，并解除抽屉 `100dvh` 高度冲突。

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
