import React, { useRef, useState } from 'react';
import {
  Check,
  ChevronDown,
  Download,
  FileJson,
  FileText,
  Plus,
  Trash2,
  Upload,
} from 'lucide-react';
import { PERSONA_JSON_TEMPLATE } from '@/data/presets';
import { Avatar } from '@/components/ui/Avatar';
import { Collapsible } from '@/components/ui/Collapsible';
import { SideDrawer } from '@/components/ui/SideDrawer';
import { fileToAvatarDataUrl } from '@/utils/image';

function normalizeImportedPersona(obj, index = 0) {
  if (!obj || typeof obj !== 'object') {
    throw new Error('JSON 格式不正确：应为风格对象或对象数组。');
  }
  const name = String(obj.name || obj.title || '').trim();
  if (!name) {
    throw new Error(`第 ${index + 1} 项缺少名称字段 "name"。`);
  }

  const rawLines = obj.sampleLines ?? obj.samples ?? obj.lines ?? obj.examples ?? [];
  const sampleLines = Array.isArray(rawLines)
    ? rawLines.map((s) => String(s).trim()).filter(Boolean)
    : typeof rawLines === 'string'
      ? rawLines
          .split(/\r?\n/)
          .map((s) => s.trim())
          .filter(Boolean)
      : [];

  const rawRules = obj.rules ?? [];
  const rules = Array.isArray(rawRules)
    ? rawRules.map((s) => String(s).trim()).filter(Boolean)
    : typeof rawRules === 'string'
      ? rawRules
          .split(/\r?\n/)
          .map((s) => s.trim())
          .filter(Boolean)
      : [];

  return {
    id: `custom_${Date.now()}_${index}_${Math.random().toString(36).slice(2, 6)}`,
    name,
    shortName: String(obj.shortName || name).slice(0, 8),
    code: `CU-${String(index + 1).padStart(2, '0')}`,
    builtin: false,
    description: String(obj.description || obj.style || obj.systemPrompt || '自定义播报语言风格。').trim(),
    rules: rules.length > 0 ? rules : ['保持自然口语化表达', '不要输出 markdown 或括号动作描写'],
    sampleLines,
  };
}

export function PersonaManager({
  theme,
  personas,
  activePersonaId,
  onSelectPersona,
  onAddPersonas,
  onDeletePersona,
  avatars = {},
  onSetAvatar,
}) {
  const isPrts = theme === 'prts';
  const avatarFileRef = useRef(null);
  const [avatarTargetId, setAvatarTargetId] = useState(null);
  const avatarPersona = personas.find((p) => p.id === avatarTargetId) || null;

  const handleAvatarFile = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !avatarPersona) return;
    try {
      onSetAvatar(avatarPersona.id, await fileToAvatarDataUrl(file));
    } catch (err) {
      setFeedback({ type: 'err', msg: err.message });
    }
  };
  const fileInputRef = useRef(null);

  const [expandedId, setExpandedId] = useState(null);
  const [importMode, setImportMode] = useState(null); // null | 'json' | 'text'
  const [feedback, setFeedback] = useState(null); // { type: 'ok' | 'err', msg: string }

  // Paste text form state
  const [formName, setFormName] = useState('');
  const [formDesc, setFormDesc] = useState('');
  const [formRules, setFormRules] = useState('');
  const [formSamples, setFormSamples] = useState('');

  const triggerJsonDownload = (data, filename) => {
    const blob = new Blob([JSON.stringify(data, null, 2)], {
      type: 'application/json;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handleDownloadTemplate = () => {
    triggerJsonDownload(PERSONA_JSON_TEMPLATE, 'persona-template.json');
  };

  const handleExportPersona = (persona) => {
    const clean = {
      name: persona.name,
      description: persona.description,
      rules: persona.rules || [],
      sampleLines: persona.sampleLines || [],
    };
    triggerJsonDownload(clean, `persona-${persona.shortName || 'style'}.json`);
  };

  const handleFileChange = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setFeedback(null);
    try {
      const content = await file.text();
      const parsed = JSON.parse(content);
      const list = Array.isArray(parsed) ? parsed : [parsed];
      const normalized = list.map((item, idx) => normalizeImportedPersona(item, idx));
      onAddPersonas(normalized);
      onSelectPersona(normalized[0].id);
      setFeedback({
        type: 'ok',
        msg: `已导入 ${normalized.length} 个风格，并切换为「${normalized[0].name}」。`,
      });
      setImportMode(null);
    } catch (err) {
      setFeedback({
        type: 'err',
        msg: `导入失败：${err?.message || '无法解析 JSON 文件'}`,
      });
    }
  };

  const handleSaveTextPersona = () => {
    setFeedback(null);
    const name = formName.trim();
    const samples = formSamples
      .split(/\r?\n/)
      .map((s) => s.trim())
      .filter(Boolean);
    const rules = formRules
      .split(/\r?\n/)
      .map((s) => s.trim())
      .filter(Boolean);

    if (!name) {
      setFeedback({ type: 'err', msg: '请填写风格名称。' });
      return;
    }
    if (!formDesc.trim() && samples.length === 0) {
      setFeedback({ type: 'err', msg: '请至少填写风格描述或一段参考台词。' });
      return;
    }

    const newPersona = normalizeImportedPersona({
      name,
      description: formDesc.trim() || '参照提供的台词语气进行口语化晚间播报。',
      rules,
      sampleLines: samples,
    });

    onAddPersonas([newPersona]);
    onSelectPersona(newPersona.id);
    setFormName('');
    setFormDesc('');
    setFormRules('');
    setFormSamples('');
    setImportMode(null);
    setFeedback({
      type: 'ok',
      msg: `已保存并切换为「${newPersona.name}」。`,
    });
  };

  return (
    <div className="space-y-3">
      {/* Persona List */}
      <div className="space-y-2">
        {personas.map((p) => {
          const selected = p.id === activePersonaId;
          const expanded = expandedId === p.id;
          return (
            <div
              key={p.id}
              className={`border transition-colors ${
                isPrts ? 'rounded-2xl' : 'rounded-2xl'
              } ${
                selected
                  ? isPrts
                    ? 'border-accent bg-accent-soft'
                    : 'border-accent/40 bg-card-elevated'
                  : 'border-line-subtle bg-bg/40'
              }`}
            >
              <div className="flex items-start gap-3 p-3.5">
                <button
                  type="button"
                  onClick={() => onSelectPersona(p.id)}
                  className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border transition-colors ${
                    selected
                      ? 'border-accent bg-accent text-accent-ink'
                      : 'border-line-strong'
                  }`}
                  aria-label={`选择 ${p.name}`}
                >
                  {selected && <Check className="h-3 w-3" />}
                </button>

                <Avatar src={avatars[p.id]} name={p.name} theme={theme} size={36} />
                <button
                  type="button"
                  onClick={() => onSelectPersona(p.id)}
                  className="min-w-0 flex-1 text-left"
                >
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-sm font-medium text-ink">{p.name}</span>
                    <span className="meta-label bg-card-elevated px-1.5 py-0.5 text-[0.5625rem] text-ink-muted">
                      {p.builtin ? '内置' : '自定义'}
                    </span>
                  </div>
                  <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-ink-secondary">
                    {p.description}
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => setExpandedId(expanded ? null : p.id)}
                  className="p-1 text-ink-muted hover:text-ink"
                  aria-label="展开详情"
                >
                  <ChevronDown
                    className={`h-4 w-4 transition-transform duration-200 ${
                      expanded ? 'rotate-180' : ''
                    }`}
                  />
                </button>
              </div>

              <Collapsible open={expanded}>
                <div className="space-y-2.5 border-t border-line-subtle px-3.5 pb-3.5 pt-3 text-xs">
                  {p.rules?.length > 0 && (
                    <div className="space-y-1">
                      <div className="meta-label text-[0.625rem] text-ink-muted">表达规则</div>
                      <ul className="list-inside list-disc space-y-0.5 text-ink-secondary">
                        {p.rules.map((r, i) => (
                          <li key={i}>{r}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                  {p.sampleLines?.length > 0 && (
                    <div className="space-y-1">
                      <div className="meta-label text-[0.625rem] text-ink-muted">
                        参考台词（{p.sampleLines.length}）
                      </div>
                      <div className="space-y-1">
                        {p.sampleLines.map((line, i) => (
                          <div
                            key={i}
                            className="bg-bg/60 px-2.5 py-1.5 leading-relaxed text-ink-secondary"
                          >
                            「{line}」
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                  <div className="flex items-center justify-end gap-3 pt-1">
                    <button
                      type="button"
                      onClick={() => setAvatarTargetId(p.id)}
                      className="inline-flex items-center gap-1 text-[0.6875rem] text-accent hover:opacity-80"
                    >
                      自定义头像
                    </button>
                    <button
                      type="button"
                      onClick={() => handleExportPersona(p)}
                      className="inline-flex items-center gap-1 text-[0.6875rem] text-ink-muted hover:text-ink"
                    >
                      <Download className="h-3 w-3" />
                      导出 JSON
                    </button>
                    {!p.builtin && (
                      <button
                        type="button"
                        onClick={() => onDeletePersona(p.id)}
                        className="inline-flex items-center gap-1 text-[0.6875rem] text-danger/80 hover:text-danger"
                      >
                        <Trash2 className="h-3 w-3" />
                        删除风格
                      </button>
                    )}
                  </div>
                </div>
              </Collapsible>
            </div>
          );
        })}
      </div>

      {/* Import action buttons */}
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => {
            setFeedback(null);
            setImportMode(importMode === 'json' ? null : 'json');
          }}
          className={`theme-btn-ghost flex items-center justify-center gap-1.5 px-2 py-2.5 text-xs ${
            importMode === 'json' ? 'border-accent text-accent' : ''
          }`}
        >
          <FileJson className="h-3.5 w-3.5 shrink-0" />
          <span>导入 JSON</span>
        </button>
        <button
          type="button"
          onClick={() => {
            setFeedback(null);
            setImportMode(importMode === 'text' ? null : 'text');
          }}
          className={`theme-btn-ghost flex items-center justify-center gap-1.5 px-2 py-2.5 text-xs ${
            importMode === 'text' ? 'border-accent text-accent' : ''
          }`}
        >
          <FileText className="h-3.5 w-3.5 shrink-0" />
          <span>粘贴新建</span>
        </button>
      </div>

      {/* Feedback */}
      {feedback && !importMode && !avatarPersona && (
        <div
          className={`px-3 py-2 text-xs ${
            feedback.type === 'ok'
              ? 'bg-ok/10 text-ok'
              : 'bg-danger/10 text-danger'
          }`}
        >
          {feedback.msg}
        </div>
      )}

      {/* JSON Import Panel */}
      <SideDrawer
        open={importMode === 'json'}
        onClose={() => setImportMode(null)}
        title="导入 JSON 风格"
        subtitle={isPrts ? 'IMPORT // 风格档案' : '导入'}
      >
        <div className="space-y-3 text-xs">
          {feedback?.type === 'err' && (
            <div className="bg-danger/10 px-3 py-2 text-danger">{feedback.msg}</div>
          )}
          <p className="leading-relaxed text-ink-secondary">
            支持导入单个风格 JSON 对象或风格数组。推荐字段：<code className="metric-num text-ink">name</code>、
            <code className="metric-num text-ink">description</code>、
            <code className="metric-num text-ink">rules</code>、
            <code className="metric-num text-ink">sampleLines</code>。
          </p>
          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
            onChange={handleFileChange}
            className="hidden"
          />
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="theme-btn-primary flex flex-1 items-center justify-center gap-1.5 py-2.5 text-xs"
            >
              <Upload className="h-3.5 w-3.5" />
              选择 JSON 文件
            </button>
            <button
              type="button"
              onClick={handleDownloadTemplate}
              className="theme-btn-ghost inline-flex items-center gap-1.5 px-3 py-2.5 text-xs"
            >
              <Download className="h-3.5 w-3.5" />
              下载模板
            </button>
          </div>
        </div>
      </SideDrawer>

      {/* Text / Sample Lines Import Panel */}
      <SideDrawer
        open={importMode === 'text'}
        onClose={() => setImportMode(null)}
        title="粘贴台词新建风格"
        subtitle={isPrts ? 'NEW PERSONA // 新建干员' : '新建'}
      >
        <div className="space-y-3 text-xs">
          {feedback?.type === 'err' && (
            <div className="bg-danger/10 px-3 py-2 text-danger">{feedback.msg}</div>
          )}
          <div className="space-y-1">
            <label className="text-[0.6875rem] text-ink-secondary">风格名称 *</label>
            <input
              type="text"
              value={formName}
              onChange={(e) => setFormName(e.target.value)}
              placeholder="例如：阿米娅 / 温和朋友 / 书店老板"
              className="surface-control w-full px-3 py-2 text-xs placeholder:text-ink-muted"
            />
          </div>
          <div className="space-y-1">
            <label className="text-[0.6875rem] text-ink-secondary">风格定位 / 语气说明</label>
            <textarea
              rows={2}
              value={formDesc}
              onChange={(e) => setFormDesc(e.target.value)}
              placeholder="描述说话节奏、温度、禁忌词等……"
              className="surface-control w-full resize-none px-3 py-2 text-xs placeholder:text-ink-muted"
            />
          </div>
          <div className="space-y-1">
            <label className="text-[0.6875rem] text-ink-secondary">参考台词（每行一句）</label>
            <textarea
              rows={4}
              value={formSamples}
              onChange={(e) => setFormSamples(e.target.value)}
              placeholder={'把参考台词粘贴到这里，每行一句。\n模型会学习它的用词、句式和克制感。'}
              className="surface-control w-full resize-none px-3 py-2 text-xs leading-relaxed placeholder:text-ink-muted"
            />
          </div>
          <div className="space-y-1">
            <label className="text-[0.6875rem] text-ink-secondary">附加规则（选填，每行一条）</label>
            <textarea
              rows={2}
              value={formRules}
              onChange={(e) => setFormRules(e.target.value)}
              placeholder="例如：不要使用感叹号 / 每次称呼对方为船长"
              className="surface-control w-full resize-none px-3 py-2 text-xs placeholder:text-ink-muted"
            />
          </div>
          <button
            type="button"
            onClick={handleSaveTextPersona}
            className="theme-btn-primary flex w-full items-center justify-center gap-1.5 py-2.5 text-xs"
          >
            <Plus className="h-3.5 w-3.5" />
            保存并启用该风格
          </button>
        </div>
      </SideDrawer>

      <SideDrawer
        open={!!avatarPersona}
        onClose={() => setAvatarTargetId(null)}
        title="自定义播报者头像"
        subtitle={isPrts ? 'OPERATOR PORTRAIT // 干员立绘' : '头像'}
      >
        {avatarPersona && (
          <div className="space-y-5 text-xs">
            <div className="flex flex-col items-center gap-3 py-4">
              <Avatar
                src={avatars[avatarPersona.id]}
                name={avatarPersona.name}
                theme={theme}
                size={112}
              />
              <div className="text-sm font-medium text-ink">{avatarPersona.name}</div>
            </div>
            {feedback?.type === 'err' && (
              <div className="bg-danger/10 px-3 py-2 text-danger">{feedback.msg}</div>
            )}
            <input
              ref={avatarFileRef}
              type="file"
              accept="image/*"
              onChange={handleAvatarFile}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => avatarFileRef.current?.click()}
              className="theme-btn-primary flex w-full items-center justify-center gap-1.5 py-2.5 text-xs"
            >
              <Upload className="h-3.5 w-3.5" />
              选择图片
            </button>
            {avatars[avatarPersona.id] && (
              <button
                type="button"
                onClick={() => onSetAvatar(avatarPersona.id, null)}
                className="theme-btn-ghost w-full py-2.5 text-xs"
              >
                恢复默认头像
              </button>
            )}
            <p className="leading-relaxed text-ink-muted">
              图片会居中裁剪为正方形并压缩，仅保存在本机浏览器中。
            </p>
          </div>
        )}
      </SideDrawer>
    </div>
  );
}
