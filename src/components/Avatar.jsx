import React from 'react';

export function Avatar({ src, name = '', theme = 'minimal', size = 44, className = '' }) {
  const isPrts = theme === 'prts';
  const initial = (name || '?').trim().charAt(0);

  return (
    <div
      className={`shrink-0 overflow-hidden bg-card-elevated ${
        isPrts ? 'rounded-2xl ring-[1.5px] ring-accent/70' : 'rounded-full'
      } ${className}`}
      style={{ width: size, height: size }}
    >
      {src ? (
        <img src={src} alt={name} className="h-full w-full object-cover" draggable={false} />
      ) : (
        <span
          className="flex h-full w-full items-center justify-center text-ink-secondary"
          style={{ fontSize: size * 0.4 }}
        >
          {initial}
        </span>
      )}
    </div>
  );
}
