import React from 'react';
import { CheckCircle2, Circle, Clock } from 'lucide-react';

export function TodayTasksPrompt({ theme, tasks = [], onToggleComplete, onGoSchedule }) {
  if (!tasks || tasks.length === 0) return null;
  const isPrts = theme === 'prts';

  return (
    <section className="surface-card space-y-2.5 p-4">
      <div className="flex items-center justify-between gap-2">
        <div className="text-[0.6875rem] font-medium text-accent">
          {isPrts ? `今日待办 (${tasks.length})` : `今日未完成 · ${tasks.length}`}
        </div>
        {onGoSchedule && (
          <button
            type="button"
            onClick={onGoSchedule}
            className="text-[0.6875rem] text-ink-muted hover:text-accent"
          >
            全部日程
          </button>
        )}
      </div>

      <div className="space-y-1.5">
        {tasks.slice(0, 4).map((task) => (
          <button
            key={task.id}
            type="button"
            onClick={() => onToggleComplete(task.id)}
            className="flex w-full items-center gap-2.5 rounded-xl bg-card-elevated/70 px-3 py-2 text-left transition-colors hover:bg-card-elevated"
          >
            {task.completed ? (
              <CheckCircle2 className="h-4 w-4 shrink-0 text-ok" />
            ) : (
              <Circle className="h-4 w-4 shrink-0 text-ink-muted" />
            )}
            <span className="min-w-0 flex-1 truncate text-xs text-ink">{task.title}</span>
            {task.time && (
              <span className="metric-num inline-flex shrink-0 items-center gap-1 text-[0.625rem] text-ink-muted">
                <Clock className="h-2.5 w-2.5" />
                {task.time}
              </span>
            )}
            {task.important && (
              <span className="shrink-0 rounded-md bg-accent-soft px-1.5 py-0.5 text-[0.5625rem] text-accent">
                重要
              </span>
            )}
          </button>
        ))}
      </div>
    </section>
  );
}
