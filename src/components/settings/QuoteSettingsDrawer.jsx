import React, { useState } from 'react';
import { Trash2 } from 'lucide-react';
import { SideDrawer } from '@/components/ui/SideDrawer';

export function QuoteSettingsDrawer({ open, onClose, theme, quoteConfig, onChangeQuoteConfig }) {
  const isPrts = theme === 'prts';
  const [newQuoteText, setNewQuoteText] = useState('');
  const [newQuoteFrom, setNewQuoteFrom] = useState('');
  const customQuotes = quoteConfig?.customQuotes || [];

  const handleAddCustomQuote = (e) => {
    e.preventDefault();
    const clean = newQuoteText.trim();
    if (!clean) return;
    const nextList = [
      {
        id: `q_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
        text: clean,
        from: newQuoteFrom.trim(),
      },
      ...customQuotes,
    ];
    onChangeQuoteConfig?.({ customQuotes: nextList });
    setNewQuoteText('');
    setNewQuoteFrom('');
  };

  const handleDeleteCustomQuote = (id) => {
    onChangeQuoteConfig?.({ customQuotes: customQuotes.filter((q) => q.id !== id) });
  };

  return (
    <SideDrawer
      open={open}
      onClose={onClose}
      title="每日一言"
      subtitle={isPrts ? 'QUOTES' : undefined}
    >
      <div className="space-y-4 text-xs">
        <div className="space-y-2">
          <div className="text-[0.6875rem] text-ink-secondary">语录来源</div>
          <div className="grid grid-cols-3 gap-1.5">
            {[
              { id: 'auto', label: '跟随主题' },
              { id: 'online', label: '联网一言' },
              { id: 'local', label: '仅本地库' },
            ].map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => onChangeQuoteConfig?.({ mode: opt.id })}
                className={`rounded-xl py-2 text-[0.6875rem] transition-colors ${
                  (quoteConfig?.mode || 'auto') === opt.id
                    ? 'bg-accent font-medium text-accent-ink'
                    : 'bg-card-elevated text-ink-secondary hover:text-ink'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <form
          onSubmit={handleAddCustomQuote}
          className="space-y-2.5 rounded-2xl bg-card-elevated/60 p-3.5"
        >
          <textarea
            rows={3}
            maxLength={140}
            value={newQuoteText}
            onChange={(e) => setNewQuoteText(e.target.value)}
            placeholder="添加一句自定义语录…"
            className="surface-control w-full resize-none px-3 py-2 text-xs leading-relaxed placeholder:text-ink-muted"
          />
          <input
            type="text"
            maxLength={24}
            value={newQuoteFrom}
            onChange={(e) => setNewQuoteFrom(e.target.value)}
            placeholder="出处（选填）"
            className="surface-control w-full px-3 py-2 text-xs placeholder:text-ink-muted"
          />
          <button
            type="submit"
            disabled={!newQuoteText.trim()}
            className="theme-btn-primary w-full py-2 text-xs"
          >
            添加到本地语录库
          </button>
        </form>

        <div className="space-y-2">
          <div className="text-[0.6875rem] text-ink-muted">已添加（{customQuotes.length}）</div>
          {customQuotes.length === 0 ? (
            <p className="py-3 text-center text-ink-muted">暂无自定义语录</p>
          ) : (
            customQuotes.map((q) => (
              <div
                key={q.id}
                className="flex items-start justify-between gap-2 rounded-xl bg-card-elevated p-3"
              >
                <div className="min-w-0 flex-1 space-y-1">
                  <p className="leading-relaxed text-ink">{q.text}</p>
                  {q.from && <div className="text-[0.625rem] text-ink-muted">· {q.from}</div>}
                </div>
                <button
                  type="button"
                  onClick={() => handleDeleteCustomQuote(q.id)}
                  className="p-1 text-ink-muted hover:text-danger"
                  aria-label="删除语录"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))
          )}
        </div>
      </div>
    </SideDrawer>
  );
}
