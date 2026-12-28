import React, { useState } from 'react';
import { BookOpen, Footprints, Grid, List, MoonStar, Trash2 } from 'lucide-react';
import { RecordWall } from './RecordWall';
import { SideDrawer } from './SideDrawer';
import { formatDateDisplay, formatTimeShort } from '../utils/date';

export function HistoryView({ theme, entries, onSelectEntry, onDeleteEntry }) {
  const isPrts = theme === 'prts';
  const [mode, setMode] = useState('wall'); // 'wall' | 'list'
  const [pendingDeleteItem, setPendingDeleteItem] = useState(null);
  const sorted = Object.values(entries || {}).sort((a, b) =>
    String(b.date || '').localeCompare(String(a.date || ''))
  );

  return (
    <div className="animate-soft-in view-safe-pb space-y-5 px-5 pt-2">
      <section className="flex items-end justify-between gap-3 pt-1">
        <div className="space-y-1">
          <div className="meta-label text-xs text-ink-muted">
            {isPrts ? 'ARCHIVE // 档案库' : '过往记录'}
          </div>
          <h1 className="text-[22px] font-semibold tracking-tight text-ink">
            共 <span className="metric-num text-accent">{sorted.length}</span> 篇晚间记录
          </h1>
        </div>

        {/* Record Wall / List toggle */}
        <div className="flex shrink-0 rounded-xl bg-card p-1">
          <button
            type="button"
            onClick={() => setMode('wall')}
            className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] transition-colors ${
              mode === 'wall'
                ? 'bg-accent font-medium text-accent-ink'
                : 'text-ink-muted hover:text-ink'
            }`}
          >
            <Grid className="h-3 w-3" />
            <span>{isPrts ? '宿舍' : '记录墙'}</span>
          </button>
          <button
            type="button"
            onClick={() => setMode('list')}
            className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] transition-colors ${
              mode === 'list'
                ? 'bg-accent font-medium text-accent-ink'
                : 'text-ink-muted hover:text-ink'
            }`}
          >
            <List className="h-3 w-3" />
            <span>列表</span>
          </button>
        </div>
      </section>

      {mode === 'wall' ? (
        <RecordWall theme={theme} entries={entries} onSelectEntry={onSelectEntry} />
      ) : sorted.length === 0 ? (
        <div className="surface-card flex flex-col items-center justify-center gap-3 px-6 py-12 text-center">
          <BookOpen className="h-8 w-8 text-ink-muted" />
          <div className="space-y-1">
            <div className="text-sm font-medium text-ink">还没有保存过记录</div>
            <p className="text-xs text-ink-muted">
              回到「记录」页写下今晚的状态和一句话，保存后会出现在这里。
            </p>
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          {sorted.map((item) => {
            const max = item.statusMax || 100;
            return (
              <article key={item.date} className="surface-card space-y-3 p-4">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="meta-label text-xs font-medium text-accent">
                      {formatDateDisplay(item.date, theme)}
                    </div>
                    {item.updatedAt && (
                      <div className="metric-num mt-0.5 text-[10px] text-ink-muted">
                        更新于 {formatTimeShort(item.updatedAt)}
                      </div>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="metric-num rounded-lg bg-card-elevated px-2 py-0.5 text-xs font-medium text-ink">
                      {item.statusValue}/{max}
                    </span>
                    <button
                      type="button"
                      onClick={() => setPendingDeleteItem(item)}
                      className="p-1 text-ink-muted transition-colors hover:text-danger"
                      aria-label="删除此条记录"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                {item.summary && (
                  <div className="text-xs text-ink-secondary">
                    <span className="text-ink-muted">摘要：</span>
                    {item.summary}
                  </div>
                )}

                {(item.steps || item.sleepHours || item.bodyTags?.length > 0 || item.keywords?.length > 0) && (
                  <div className="flex flex-wrap items-center gap-2 text-[11px] text-ink-secondary">
                    {item.steps ? (
                      <span className="metric-num inline-flex items-center gap-1 rounded-lg bg-card-elevated px-2 py-0.5">
                        <Footprints className="h-3 w-3 text-accent" />
                        {item.steps} 步
                      </span>
                    ) : null}
                    {item.sleepHours ? (
                      <span className="metric-num inline-flex items-center gap-1 rounded-lg bg-card-elevated px-2 py-0.5">
                        <MoonStar className="h-3 w-3 text-accent" />
                        {item.sleepHours}h
                      </span>
                    ) : null}
                    {item.bodyTags?.map((tag) => (
                      <span key={tag} className="rounded-lg bg-accent-soft px-2 py-0.5 text-accent">
                        {tag}
                      </span>
                    ))}
                    {item.keywords?.map((kw) => (
                      <span key={`kw_${kw}`} className="rounded-lg bg-card-elevated px-2 py-0.5 text-[10px] text-ink-muted">
                        #{kw}
                      </span>
                    ))}
                  </div>
                )}

                {item.diary?.trim() ? (
                  <p className="whitespace-pre-wrap text-sm leading-relaxed text-ink">
                    {item.diary}
                  </p>
                ) : (
                  <p className="text-xs italic text-ink-muted">（未填写日记正文）</p>
                )}

                <div className="flex justify-end border-t border-line-subtle pt-2">
                  <button
                    type="button"
                    onClick={() => onSelectEntry(item.date)}
                    className="meta-label text-[11px] text-ink-secondary hover:text-accent"
                  >
                    载入编辑 →
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      <SideDrawer
        open={Boolean(pendingDeleteItem)}
        onClose={() => setPendingDeleteItem(null)}
        title="删除此篇晚间记录"
        subtitle={isPrts ? 'DELETE LOG // 档案清除' : '确认删除'}
      >
        {pendingDeleteItem && (
          <div className="space-y-4 text-xs">
            <p className="leading-relaxed text-ink-secondary">
              确定要永久删除{' '}
              <span className="font-medium text-ink">
                {formatDateDisplay(pendingDeleteItem.date, theme)}
              </span>{' '}
              的记录吗？此操作无法撤销。
            </p>
            {(pendingDeleteItem.summary || pendingDeleteItem.diary?.trim()) && (
              <div className="rounded-xl bg-card-elevated p-3 text-[11px] leading-relaxed text-ink-secondary">
                {(pendingDeleteItem.diary?.trim() || pendingDeleteItem.summary).slice(0, 120)}
                {(pendingDeleteItem.diary?.trim() || pendingDeleteItem.summary).length > 120
                  ? '…'
                  : ''}
              </div>
            )}
            <button
              type="button"
              onClick={() => {
                onDeleteEntry(pendingDeleteItem.date);
                setPendingDeleteItem(null);
              }}
              className="w-full rounded-xl bg-danger py-2.5 font-medium text-white"
            >
              确认删除
            </button>
            <button
              type="button"
              onClick={() => setPendingDeleteItem(null)}
              className="theme-btn-ghost w-full py-2.5"
            >
              取消
            </button>
          </div>
        )}
      </SideDrawer>
    </div>
  );
}
