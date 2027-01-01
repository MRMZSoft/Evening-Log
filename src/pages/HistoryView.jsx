import React, { useState } from 'react';
import { BookOpen, ChevronDown, Footprints, Grid, List, MoonStar, Radio, Trash2 } from 'lucide-react';
import { RecordWall } from '@/components/features/RecordWall';
import { SideDrawer } from '@/components/ui/SideDrawer';
import { Collapsible } from '@/components/ui/Collapsible';
import { formatDateDisplay, formatTimeShort } from '@/utils/date';

function resolveBroadcastForEntry(entry, broadcasts = []) {
  if (entry?.savedBroadcast?.text?.trim()) return entry.savedBroadcast;
  return (broadcasts || []).find((b) => b && b.date === entry?.date && b.text?.trim()) || null;
}

export function HistoryView({
  theme,
  entries,
  broadcasts = [],
  achievements,
  onManualCheckIn,
  onSelectEntry,
  onDeleteEntry,
}) {
  const isPrts = theme === 'prts';
  const [mode, setMode] = useState('wall'); // 'wall' | 'list'
  const [pendingDeleteItem, setPendingDeleteItem] = useState(null);
  const [expandedBroadcasts, setExpandedBroadcasts] = useState(() => new Set());
  const sorted = Object.values(entries || {}).sort((a, b) =>
    String(b.date || '').localeCompare(String(a.date || ''))
  );

  const toggleBroadcast = (dateKey) => {
    setExpandedBroadcasts((prev) => {
      const next = new Set(prev);
      if (next.has(dateKey)) next.delete(dateKey);
      else next.add(dateKey);
      return next;
    });
  };

  return (
    <div className="animate-soft-in view-safe-pb space-y-4 px-5 pt-2">
      <section className="flex items-center justify-between gap-3 pt-1">
        <div className="flex items-baseline gap-2">
          <h1 className="text-[1.375rem] font-semibold tracking-tight text-ink">
            {isPrts ? '档案库' : '历史'}
          </h1>
          <span className="metric-num text-xs text-ink-muted">{sorted.length} 篇</span>
        </div>

        {/* Record Wall / List toggle */}
        <div className="flex shrink-0 rounded-xl bg-card p-1">
          <button
            type="button"
            onClick={() => setMode('wall')}
            className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[0.6875rem] transition-colors ${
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
            className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[0.6875rem] transition-colors ${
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
        <RecordWall
          theme={theme}
          entries={entries}
          broadcasts={broadcasts}
          achievements={achievements}
          onManualCheckIn={onManualCheckIn}
          onSelectEntry={onSelectEntry}
        />
      ) : sorted.length === 0 ? (
        <div className="surface-card flex flex-col items-center justify-center gap-2.5 px-6 py-10 text-center">
          <BookOpen className="h-7 w-7 text-ink-muted" />
          <div className="text-sm font-medium text-ink">暂无记录</div>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 md:items-start">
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
                      <div className="metric-num mt-0.5 text-[0.625rem] text-ink-muted">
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
                  <div className="flex flex-wrap items-center gap-2 text-[0.6875rem] text-ink-secondary">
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
                      <span key={`kw_${kw}`} className="rounded-lg bg-card-elevated px-2 py-0.5 text-[0.625rem] text-ink-muted">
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

                {Array.isArray(item.fragments) && item.fragments.length > 0 && (
                  <div
                    className={`space-y-1 rounded-xl px-3 py-2 text-[0.6875rem] ${
                      isPrts ? 'bg-bg/55 font-mono' : 'bg-card-elevated/55'
                    }`}
                  >
                    <div className="meta-label text-[0.5625rem] text-ink-muted">
                      碎片速记（{item.fragments.length}）
                    </div>
                    {item.fragments.map((f, idx) => (
                      <div key={f.id || idx} className="flex gap-2 leading-relaxed">
                        <span className={`metric-num shrink-0 ${isPrts ? 'text-[#38BDF8]' : 'text-accent'}`}>
                          [{f.time || '--:--'}]
                        </span>
                        <span className="break-words text-ink-secondary">{f.text}</span>
                      </div>
                    ))}
                  </div>
                )}

                {(() => {
                  const bc = resolveBroadcastForEntry(item, broadcasts);
                  if (!bc) return null;
                  const isOpen = expandedBroadcasts.has(item.date);
                  return (
                    <div className="rounded-xl bg-bg/55 px-3 py-2">
                      <button
                        type="button"
                        onClick={() => toggleBroadcast(item.date)}
                        className="flex w-full items-center justify-between gap-2 text-left text-[0.6875rem]"
                      >
                        <span className="inline-flex min-w-0 items-center gap-1.5 text-ink-secondary">
                          <Radio className="h-3 w-3 shrink-0 text-accent" />
                          <span className="truncate font-medium text-ink">
                            当日播报{bc.personaName ? ` · ${bc.personaName}` : ''}
                          </span>
                          {bc.model && bc.model !== 'local-mock' && (
                            <span className="metric-num hidden shrink-0 rounded bg-card-elevated px-1 py-0.5 text-[0.5625rem] text-ink-muted sm:inline">
                              {bc.model}
                            </span>
                          )}
                          {bc.createdAt && (
                            <span className="metric-num shrink-0 text-[0.625rem] text-ink-muted">
                              {formatTimeShort(bc.createdAt)}
                            </span>
                          )}
                        </span>
                        <ChevronDown
                          className={`h-3.5 w-3.5 shrink-0 text-ink-muted transition-transform duration-200 ${
                            isOpen ? 'rotate-180' : ''
                          }`}
                        />
                      </button>
                      <Collapsible open={isOpen}>
                        <div className="pt-2 text-xs leading-relaxed text-ink-secondary">
                          <p className="prts-serif whitespace-pre-wrap">{bc.text}</p>
                        </div>
                      </Collapsible>
                    </div>
                  );
                })()}

                <div className="flex justify-end border-t border-line-subtle pt-2">
                  <button
                    type="button"
                    onClick={() => onSelectEntry(item.date)}
                    className="meta-label text-[0.6875rem] text-ink-secondary hover:text-accent"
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
              <div className="rounded-xl bg-card-elevated p-3 text-[0.6875rem] leading-relaxed text-ink-secondary">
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
