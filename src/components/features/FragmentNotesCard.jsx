import React, { useEffect, useRef, useState } from 'react';
import { Check, Pencil, Send, Trash2, X, Zap } from 'lucide-react';
import { hapticTap } from '@/utils/haptics';

function formatNowHHMM() {
  const now = new Date();
  return `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
}

export function FragmentNotesCard({
  theme,
  fragments = [],
  onChangeFragments,
  focusSignal = 0,
  onConsumedFocus,
}) {
  const isPrts = theme === 'prts';
  const [input, setInput] = useState('');
  const [editingId, setEditingId] = useState(null);
  const [editingText, setEditingText] = useState('');
  const sectionRef = useRef(null);
  const inputRef = useRef(null);

  useEffect(() => {
    if (!focusSignal) return undefined;
    const timer = setTimeout(() => {
      sectionRef.current?.scrollIntoView?.({ behavior: 'smooth', block: 'center' });
      inputRef.current?.focus?.();
      onConsumedFocus?.();
    }, 150);
    return () => clearTimeout(timer);
  }, [focusSignal, onConsumedFocus]);

  const list = Array.isArray(fragments) ? fragments : [];

  const handleAdd = (e) => {
    e?.preventDefault?.();
    const clean = input.trim();
    if (!clean) return;
    hapticTap();
    const next = [
      ...list,
      {
        id: `frag_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
        time: formatNowHHMM(),
        text: clean,
        createdAt: new Date().toISOString(),
      },
    ];
    onChangeFragments(next);
    setInput('');
  };

  const handleStartEdit = (frag) => {
    setEditingId(frag.id);
    setEditingText(frag.text || '');
  };

  const handleSaveEdit = () => {
    const clean = editingText.trim();
    if (!clean) {
      setEditingId(null);
      return;
    }
    const next = list.map((f) => (f.id === editingId ? { ...f, text: clean } : f));
    onChangeFragments(next);
    setEditingId(null);
    setEditingText('');
  };

  const handleDelete = (id) => {
    onChangeFragments(list.filter((f) => f.id !== id));
    if (editingId === id) {
      setEditingId(null);
      setEditingText('');
    }
  };

  return (
    <section ref={sectionRef} className="surface-card space-y-3 p-4 md:col-start-2 md:row-start-4">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-xs font-medium text-ink">
          <Zap className="h-3.5 w-3.5 text-accent" />
          <span className="meta-label">
            {isPrts ? 'FLASH LOG // 碎片速记' : '碎片速记'}
          </span>
        </div>
        <span className="metric-num text-[0.625rem] text-ink-muted">
          {list.length > 0 ? `${list.length} 条` : '自动附带时间戳'}
        </span>
      </div>

      {/* Quick single-line input */}
      <form onSubmit={handleAdd} className="flex items-center gap-2">
        <input
          ref={inputRef}
          type="text"
          value={input}
          maxLength={200}
          onChange={(e) => setInput(e.target.value)}
          placeholder={
            isPrts
              ? '输入一条电报式闪念，回车记录…'
              : '随手记下一句念头，回车发送…'
          }
          className="surface-control min-w-0 flex-1 px-3 py-2 text-xs placeholder:text-ink-muted"
        />
        <button
          type="submit"
          disabled={!input.trim()}
          className="theme-btn-primary inline-flex h-[2.125rem] w-[2.125rem] shrink-0 items-center justify-center disabled:opacity-40"
          aria-label="发送速记"
          title="发送速记"
        >
          <Send className="h-3.5 w-3.5" />
        </button>
      </form>

      {/* Fragment stream */}
      {list.length > 0 && (
        <div
          className={`max-h-52 space-y-1.5 overflow-y-auto pr-0.5 ${
            isPrts ? 'rounded-xl bg-bg/55 p-2.5' : ''
          }`}
        >
          {list.map((frag) => {
            const isEditing = editingId === frag.id;
            return (
              <div
                key={frag.id}
                className={`group flex items-start gap-2 text-xs ${
                  isPrts
                    ? 'border-b border-white/[0.05] pb-1.5 last:border-b-0 last:pb-0'
                    : 'rounded-xl bg-card-elevated/60 px-2.5 py-2'
                }`}
              >
                <span
                  className={`metric-num shrink-0 pt-0.5 text-[0.6875rem] ${
                    isPrts ? 'text-[#38BDF8]' : 'text-accent'
                  }`}
                >
                  [{frag.time || '--:--'}]
                </span>

                {isEditing ? (
                  <div className="flex min-w-0 flex-1 items-center gap-1.5">
                    <input
                      type="text"
                      autoFocus
                      value={editingText}
                      maxLength={200}
                      onChange={(e) => setEditingText(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') handleSaveEdit();
                        if (e.key === 'Escape') {
                          setEditingId(null);
                          setEditingText('');
                        }
                      }}
                      className="surface-control min-w-0 flex-1 px-2 py-1 text-xs"
                    />
                    <button
                      type="button"
                      onClick={handleSaveEdit}
                      className="rounded-lg bg-accent p-1 text-accent-ink"
                      aria-label="保存修改"
                    >
                      <Check className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingId(null);
                        setEditingText('');
                      }}
                      className="p-1 text-ink-muted hover:text-ink"
                      aria-label="取消编辑"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </div>
                ) : (
                  <>
                    <span
                      className={`min-w-0 flex-1 break-words leading-relaxed ${
                        isPrts ? 'font-mono text-[0.6875rem] text-ink' : 'text-ink'
                      }`}
                    >
                      {frag.text}
                    </span>
                    <div className="flex shrink-0 items-center gap-1 pt-0.5 opacity-75 transition-opacity sm:opacity-50 sm:group-hover:opacity-100">
                      <button
                        type="button"
                        onClick={() => handleStartEdit(frag)}
                        className="p-0.5 text-ink-muted hover:text-accent"
                        aria-label="编辑速记"
                        title="编辑"
                      >
                        <Pencil className="h-3 w-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(frag.id)}
                        className="p-0.5 text-ink-muted hover:text-danger"
                        aria-label="删除速记"
                        title="删除"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                  </>
                )}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
