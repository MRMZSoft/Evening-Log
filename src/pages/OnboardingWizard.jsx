import React, { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Moon,
  MoonStar,
  Radio,
  ShieldCheck,
  Terminal,
  XCircle,
} from 'lucide-react';
import { testApiConnection } from '@/services/broadcastApi';
import { DeviceInsightsPanel } from '@/components/features/DeviceInsightsPanel';
import { RhodesMark } from '@/components/ui/RhodesMark';
import { useBackHandler } from '@/hooks/useBackHandler';
import { BACK_PRIORITY } from '@/utils/backNavigation';

const STEPS = [
  { id: 1, label: '01', title: '外观与称呼', desc: '主题风格与称呼偏好' },
  { id: 2, label: '02', title: '作息与声线', desc: '休眠节点与播报风格' },
  { id: 3, label: '03', title: '权限说明', desc: '本机数据感知授权' },
  { id: 4, label: '04', title: '模型接口', desc: '接入 AI 生成播报稿' },
];

export function OnboardingWizard({
  theme,
  userName,
  restTime,
  activePersonaId,
  personas,
  apiConfig,
  deviceInsights,
  onSyncInsights,
  onChangeTheme,
  onChangeUserName,
  onChangeRestTime,
  onChangePersona,
  onChangeApiConfig,
  onComplete,
}) {
  const [step, setStep] = useState(0);
  const [showKey, setShowKey] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState(null);

  const isPrts = theme === 'prts';

  const handleNext = () => {
    if (step < STEPS.length - 1) {
      setStep((s) => s + 1);
    } else {
      onComplete();
    }
  };

  const handleBack = () => {
    if (step > 0) setStep((s) => s - 1);
  };

  useBackHandler(step > 0, handleBack, {
    priority: BACK_PRIORITY.SUBVIEW,
    depth: step,
  });

  const handleTest = async () => {
    setTesting(true);
    setTestResult(null);
    const res = await testApiConnection(apiConfig);
    setTestResult(res);
    setTesting(false);
  };

  return (
    <div className="onboarding-stage flex min-h-[100dvh] w-full items-stretch justify-center md:items-center md:p-6 lg:p-8">
      <div className="app-focused-shell flex flex-col md:flex-row">
        {/* Landscape / Tablet / Desktop Left Step Rail (>=768px) */}
        <aside className="hidden md:flex md:w-[15rem] md:shrink-0 md:flex-col md:justify-between md:border-r md:border-line-subtle md:bg-card/45 md:p-6 lg:w-[17.5rem] lg:p-7">
          <div className="space-y-7">
            {/* Brand Header */}
            {isPrts ? (
              <div className="flex items-center gap-2.5">
                <RhodesMark size={30} />
                <div className="min-w-0 leading-tight">
                  <div className="meta-label text-xs font-bold tracking-widest text-ink">
                    RHODES<span className="mx-1 text-accent">//</span>PRTS
                  </div>
                  <div className="mt-0.5 flex items-center gap-1.5 text-[0.625rem] text-ink-muted">
                    <span className="prts-online" />
                    终端初始化
                  </div>
                </div>
              </div>
            ) : (
              <div className="flex items-center gap-2.5">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-accent-soft text-accent">
                  <Radio className="h-4 w-4" />
                </div>
                <div className="min-w-0 leading-tight">
                  <div className="text-sm font-semibold tracking-wide text-ink">晚间简报</div>
                  <div className="text-[0.625rem] text-ink-muted">Evening Log</div>
                </div>
              </div>
            )}

            {/* Interactive 4-Step Vertical Stepper */}
            <nav className="space-y-1.5" aria-label="初始化步骤">
              {STEPS.map((s, idx) => {
                const active = idx === step;
                const done = idx < step;
                return (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => setStep(idx)}
                    className={`relative flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition-colors ${
                      active
                        ? isPrts
                          ? 'bg-accent-soft text-accent ring-1 ring-inset ring-accent/25'
                          : 'bg-accent-soft text-ink'
                        : 'text-ink-muted hover:bg-card/80 hover:text-ink-secondary'
                    }`}
                  >
                    <span
                      className={`metric-num flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[0.6875rem] font-medium transition-colors ${
                        active
                          ? 'bg-accent text-accent-ink'
                          : done
                            ? 'bg-accent-soft text-accent'
                            : 'bg-card-elevated text-ink-muted'
                      }`}
                    >
                      {done ? <Check className="h-3.5 w-3.5" /> : s.label}
                    </span>
                    <div className="min-w-0">
                      <div
                        className={`truncate text-xs font-medium ${
                          active ? 'text-ink' : done ? 'text-ink-secondary' : ''
                        }`}
                      >
                        {s.title}
                      </div>
                      <div className="truncate text-[0.625rem] text-ink-muted">{s.desc}</div>
                    </div>
                  </button>
                );
              })}
            </nav>
          </div>

          <div className="space-y-2.5 border-t border-line-subtle pt-4">
            <p className="text-[0.6875rem] leading-relaxed text-ink-muted">
              数据默认仅保存在本机浏览器，所有配置后续均可在设置中随时修改。
            </p>
            <button
              type="button"
              onClick={onComplete}
              className="text-xs text-ink-secondary transition-colors hover:text-accent"
            >
              跳过初始化，直接进入 →
            </button>
          </div>
        </aside>

        {/* Right Interactive Column (Full-bleed vertical on <768px, main workspace on >=768px) */}
        <div className="flex min-w-0 flex-1 flex-col px-5 pb-8 pt-6 md:px-7 md:py-7 lg:px-9 lg:py-8">
          {isPrts && <div className="prts-stripe -mx-5 -mt-6 mb-5 md:hidden" />}

          {/* Mobile Top Progress Header (<768px) */}
          <div className="mb-6 md:hidden">
            <div className="mb-4 flex items-center justify-between">
              <div className="flex items-center gap-2">
                {isPrts && <span className="h-2 w-2 bg-accent" />}
                <span className="meta-label text-xs text-ink-secondary">
                  {isPrts
                    ? `INIT // STEP ${STEPS[step].label} OF 04`
                    : `欢迎使用 · ${step + 1} / 4`}
                </span>
              </div>
              <button
                type="button"
                onClick={onComplete}
                className="text-xs text-ink-muted transition-colors hover:text-ink"
              >
                跳过全部
              </button>
            </div>

            {/* 4-segment progress bar */}
            <div className="grid grid-cols-4 gap-1.5">
              {STEPS.map((s, idx) => {
                const active = idx <= step;
                return (
                  <div
                    key={s.id}
                    className={`h-1 rounded-full transition-all duration-300 ${
                      active ? 'bg-accent' : 'bg-card-elevated'
                    }`}
                  />
                );
              })}
            </div>
          </div>

          {/* Wide Top Step Badge (>=768px) */}
          <div className="mb-4 hidden items-center justify-between md:flex">
            <div className="flex items-center gap-2">
              {isPrts && <span className="h-1.5 w-1.5 rounded-full bg-accent" />}
              <span className="meta-label text-[0.6875rem] text-ink-muted">
                {isPrts
                  ? `INIT // STEP ${STEPS[step].label} OF 04`
                  : `步骤 ${step + 1} / 4 · ${STEPS[step].title}`}
              </span>
            </div>
          </div>

          {/* Step Body */}
          <div key={step} className="animate-soft-in flex-1">
            {step === 0 && (
              <div className="space-y-6">
                <div className="space-y-1.5">
                  <h1 className="text-2xl font-semibold tracking-tight text-ink">
                    {isPrts ? '初始化终端偏好' : '选择你喜欢的夜晚'}
                  </h1>
                  <p className="text-sm leading-relaxed text-ink-secondary">
                    {isPrts
                      ? '选定界面视觉协议与操作员称呼，随时可在终端内一键切换。'
                      : '选一种让你感到安心的界面风格，随时都可以一键切换。'}
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-3 md:gap-4">
                  <button
                    type="button"
                    onClick={() => onChangeTheme('minimal')}
                    className={`surface-card flex flex-col items-start gap-3 p-4 text-left transition-all md:p-5 ${
                      !isPrts
                        ? 'ring-2 ring-[#E2E4E9]/70'
                        : 'opacity-70 hover:opacity-100'
                    }`}
                  >
                    <div className="flex w-full items-center justify-between">
                      <div className="flex h-8 w-8 items-center justify-center rounded-full bg-[#101113] text-[#E2E4E9]">
                        <Moon className="h-4 w-4" />
                      </div>
                      {!isPrts && <Check className="h-4 w-4 text-[#E2E4E9]" />}
                    </div>
                    <div>
                      <div className="text-sm font-medium text-ink">极简暗夜风</div>
                      <div className="mt-1 text-[0.6875rem] leading-snug text-ink-muted">
                        深炭黑底色，柔和留白
                      </div>
                    </div>
                    <div className="flex gap-1.5 pt-1">
                      <span className="h-2.5 w-6 rounded-full bg-[#101113] ring-1 ring-white/10" />
                      <span className="h-2.5 w-6 rounded-full bg-[#181A1D] ring-1 ring-white/10" />
                      <span className="h-2.5 w-6 rounded-full bg-[#E2E4E9]" />
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => onChangeTheme('prts')}
                    className={`surface-card flex flex-col items-start gap-3 p-4 text-left transition-all md:p-5 ${
                      isPrts
                        ? 'border-accent bg-card-elevated'
                        : 'opacity-75 hover:opacity-100'
                    }`}
                  >
                    <div className="flex w-full items-center justify-between">
                      <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#141516] text-[#22BBFF] ring-1 ring-[#22BBFF]/40">
                        <Terminal className="h-4 w-4" />
                      </div>
                      {isPrts && <Check className="h-4 w-4 text-[#22BBFF]" />}
                    </div>
                    <div>
                      <div className="text-sm font-medium text-ink">PRTS 终端风</div>
                      <div className="mt-1 text-[0.6875rem] leading-snug text-ink-muted">
                        黑白底色，天蓝点缀
                      </div>
                    </div>
                    <div className="flex gap-1.5 pt-1">
                      <span className="h-2.5 w-6 rounded-full bg-[#141516] ring-1 ring-slate-500/40" />
                      <span className="h-2.5 w-6 rounded-full bg-[#1C1E20] ring-1 ring-slate-500/40" />
                      <span className="h-2.5 w-6 rounded-full bg-[#22BBFF]" />
                    </div>
                  </button>
                </div>

                <div className="surface-card space-y-2.5 p-4 md:p-5">
                  <label className="meta-label block text-xs text-ink-secondary">
                    {isPrts ? 'OPERATOR ALIAS / 称呼' : '怎么称呼你'}
                  </label>
                  <input
                    type="text"
                    value={userName}
                    onChange={(e) => onChangeUserName(e.target.value)}
                    placeholder={isPrts ? '博士' : '例如：阿明 / 留空则默认称呼你'}
                    maxLength={20}
                    className="surface-control w-full px-3.5 py-2.5 text-sm placeholder:text-ink-muted"
                  />
                  <p className="text-[0.6875rem] text-ink-muted">
                    {isPrts
                      ? '未填写时，终端与播报默认使用「博士」作为称呼。'
                      : '将在问候语和晚间播报中使用。'}
                  </p>
                </div>
              </div>
            )}

            {step === 1 && (
              <div className="space-y-5">
                <div className="space-y-1.5">
                  <h1 className="text-2xl font-semibold tracking-tight text-ink">
                    {isPrts ? '设定休眠节点与播报声线' : '休息时间与晚间声音'}
                  </h1>
                  <p className="text-sm leading-relaxed text-ink-secondary">
                    播报会在结尾提醒你按时收尾。内置多套风格，之后也可以在设置里导入自定义 JSON 或台词。
                  </p>
                </div>

                <div className="surface-card flex flex-col gap-2.5 p-4 md:flex-row md:items-center md:justify-between md:gap-4 md:px-5 md:py-4">
                  <div className="min-w-0 space-y-0.5">
                    <label
                      htmlFor="onboarding-rest-time"
                      className="meta-label flex items-center gap-2 text-xs text-ink-secondary"
                    >
                      <MoonStar className="h-3.5 w-3.5 shrink-0 text-accent" />
                      <span>{isPrts ? 'TARGET REST TIME / 晚间休息时间' : '晚间休息时间'}</span>
                    </label>
                    <p className="hidden text-[0.6875rem] text-ink-muted md:block">
                      用于晚间收尾提醒与次日晨间作息参考
                    </p>
                  </div>
                  <div className="flex min-w-0 md:w-[9.5rem] md:shrink-0">
                    <input
                      id="onboarding-rest-time"
                      type="time"
                      value={restTime}
                      onChange={(e) => onChangeRestTime(e.target.value)}
                      className="surface-control metric-num min-w-0 flex-1 px-3.5 py-2.5 text-base"
                    />
                  </div>
                </div>

                <div className="space-y-2.5">
                  <div className="meta-label flex items-center gap-2 px-1 text-xs text-ink-secondary">
                    <Radio className="h-3.5 w-3.5 text-accent" />
                    {isPrts ? 'BROADCAST PERSONA / 默认播报人设' : '选择默认播报人设'}
                  </div>
                  <div
                    className={`grid grid-cols-1 gap-2.5 md:gap-3 ${
                      personas.length >= 3 ? 'md:grid-cols-2 lg:grid-cols-3' : 'md:grid-cols-2'
                    }`}
                  >
                    {personas.map((p) => {
                      const selected = p.id === activePersonaId;
                      return (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => onChangePersona(p.id)}
                          className={`surface-card flex h-full w-full flex-col gap-2.5 p-4 text-left transition-all ${
                            selected
                              ? isPrts
                                ? 'border-accent bg-accent-soft'
                                : 'ring-1 ring-[#E2E4E9]/50 bg-card-elevated'
                              : 'hover:border-line-strong'
                          }`}
                        >
                          <div className="flex w-full items-center justify-between gap-2">
                            {isPrts && p.code ? (
                              <span className="meta-label bg-accent-soft px-1.5 py-0.5 text-[0.625rem] text-accent">
                                {p.code}
                              </span>
                            ) : (
                              <span className="text-[0.625rem] text-ink-muted">
                                {p.builtin ? '内置风格' : '自定义'}
                              </span>
                            )}
                            <div
                              className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border ${
                                selected
                                  ? 'border-accent bg-accent text-accent-ink'
                                  : 'border-line-strong'
                              }`}
                            >
                              {selected && <Check className="h-3 w-3" />}
                            </div>
                          </div>
                          <div className="min-w-0 space-y-1.5">
                            <div className="text-sm font-medium leading-snug text-ink">
                              {p.name}
                            </div>
                            <p className="text-xs leading-relaxed text-ink-secondary md:line-clamp-4">
                              {p.description}
                            </p>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}

            {step === 2 && (
              <div className="space-y-5">
                <div className="space-y-1.5">
                  <h1 className="text-2xl font-semibold tracking-tight text-ink">
                    手机数据感知授权
                  </h1>
                  <p className="text-sm leading-relaxed text-ink-secondary">
                    授权后可自动读取今日屏幕时长、夜间刷屏负荷与听歌记录（全部仅存本机）。可现在开启，也可跳过稍后在设置里配置。
                  </p>
                </div>

                <div className="surface-card space-y-3 p-4 md:p-5">
                  <DeviceInsightsPanel
                    theme={theme}
                    usageStats={deviceInsights?.usageStats}
                    songsData={deviceInsights?.songsData}
                    onSyncInsights={onSyncInsights}
                    compact
                  />
                </div>

                <div className="surface-card flex items-start gap-3 p-3.5 text-xs text-ink-muted md:p-4">
                  <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-accent" />
                  <p className="leading-relaxed">
                    所有日记、使用统计与曲目记录均保存在本机设备中；不会读取聊天内容或通知正文。
                  </p>
                </div>
              </div>
            )}

            {step === 3 && (
              <div className="space-y-5">
                <div className="space-y-1.5">
                  <h1 className="text-2xl font-semibold tracking-tight text-ink">
                    {isPrts ? '连接大语言模型接口' : '配置大模型 API'}
                  </h1>
                  <p className="text-sm leading-relaxed text-ink-secondary">
                    用于把今日日记与体征生成为 150–250 字的口语化播报稿。Key 仅保存在本机浏览器，也可以先跳过使用本地模拟体验语音。
                  </p>
                </div>

                <div className="surface-card space-y-4 p-4 md:p-5">
                  <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2">
                    <div className="space-y-1.5">
                      <label className="meta-label block text-[0.6875rem] text-ink-secondary">
                        Base URL
                      </label>
                      <input
                        type="url"
                        value={apiConfig.baseUrl}
                        onChange={(e) => onChangeApiConfig({ baseUrl: e.target.value })}
                        placeholder="https://api.deepseek.com"
                        className="surface-control metric-num w-full px-3 py-2.5 text-sm placeholder:text-ink-muted"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <label className="meta-label block text-[0.6875rem] text-ink-secondary">
                        Model / 模型名称
                      </label>
                      <input
                        type="text"
                        value={apiConfig.model}
                        onChange={(e) => onChangeApiConfig({ model: e.target.value })}
                        placeholder="deepseek-flash"
                        className="surface-control metric-num w-full px-3 py-2.5 text-sm placeholder:text-ink-muted"
                      />
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label className="meta-label flex items-center gap-1.5 text-[0.6875rem] text-ink-secondary">
                      <KeyRound className="h-3 w-3 text-accent" />
                      API Key
                    </label>
                    <div className="relative">
                      <input
                        type={showKey ? 'text' : 'password'}
                        value={apiConfig.apiKey}
                        onChange={(e) => {
                          setTestResult(null);
                          onChangeApiConfig({ apiKey: e.target.value });
                        }}
                        placeholder="sk-..."
                        className="surface-control metric-num w-full py-2.5 pl-3 pr-10 text-sm placeholder:text-ink-muted"
                      />
                      <button
                        type="button"
                        onClick={() => setShowKey((v) => !v)}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-ink-muted hover:text-ink"
                        aria-label={showKey ? '隐藏密钥' : '显示密钥'}
                      >
                        {showKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={handleTest}
                      disabled={testing || !apiConfig.apiKey.trim()}
                      className="theme-btn-ghost flex flex-1 items-center justify-center gap-2 px-3 py-2.5 text-xs font-medium disabled:opacity-45 md:flex-none md:px-5"
                    >
                      {testing ? (
                        <>
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          <span>测试中…</span>
                        </>
                      ) : (
                        <span>测试连通性</span>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onChangeApiConfig({ apiKey: '' });
                        onComplete();
                      }}
                      className="px-3 py-2.5 text-xs text-ink-muted transition-colors hover:text-ink"
                    >
                      暂不配置
                    </button>
                  </div>

                  {testResult && (
                    <div
                      className={`flex items-start gap-2 rounded-xl p-3 text-xs leading-relaxed ${
                        testResult.ok
                          ? 'bg-ok/10 text-ok'
                          : 'bg-danger/10 text-danger'
                      }`}
                    >
                      {testResult.ok ? (
                        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                      ) : (
                        <XCircle className="mt-0.5 h-4 w-4 shrink-0" />
                      )}
                      <div className="min-w-0">
                        {testResult.ok ? (
                          <span>
                            连接成功
                            {testResult.latencyMs ? `（${testResult.latencyMs}ms）` : ''}
                            ，模型响应：{testResult.reply}
                          </span>
                        ) : (
                          <span className="break-words">{testResult.error}</span>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Bottom Wizard Actions */}
          <div className="mt-8 flex items-center gap-3 pt-2 md:mt-6 md:justify-between md:border-t md:border-line-subtle md:pt-5">
            {step > 0 ? (
              <button
                type="button"
                onClick={handleBack}
                className="theme-btn-ghost flex h-12 w-12 shrink-0 items-center justify-center gap-1.5 md:h-11 md:w-auto md:px-4 md:text-xs"
                aria-label="上一步"
              >
                <ArrowLeft className="h-4 w-4" />
                <span className="hidden md:inline">上一步</span>
              </button>
            ) : (
              <div className="hidden md:block" />
            )}

            <div className="flex flex-1 items-center gap-3 md:flex-none">
              {step < STEPS.length - 1 && (
                <button
                  type="button"
                  onClick={handleNext}
                  className="order-2 px-2 text-xs text-ink-muted transition-colors hover:text-ink md:order-1 md:px-3"
                >
                  跳过
                </button>
              )}

              <button
                type="button"
                onClick={handleNext}
                className="theme-btn-primary order-1 flex h-12 flex-1 items-center justify-center gap-2 text-sm md:order-2 md:h-11 md:min-w-[10.5rem] md:flex-none md:px-6"
              >
                <span>{step === STEPS.length - 1 ? '进入晚间简报' : '下一步'}</span>
                {step < STEPS.length - 1 && <ArrowRight className="h-4 w-4" />}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
