import React, { useEffect, useRef } from 'react';

// 基于 CSS Grid 0fr -> 1fr 的平滑展开/收起容器（零 JS 高度测量，收起态通过 inert 禁用交互与 Tab 聚焦）
export function Collapsible({ open, children, className = '' }) {
  const innerRef = useRef(null);

  useEffect(() => {
    if (innerRef.current) {
      innerRef.current.inert = !open;
    }
  }, [open]);

  return (
    <div
      className={`grid transition-[grid-template-rows,opacity] duration-[260ms] ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
        open ? 'grid-rows-[1fr] opacity-100' : 'pointer-events-none grid-rows-[0fr] opacity-0'
      } ${className}`}
      aria-hidden={!open}
    >
      <div ref={innerRef} className="min-h-0 overflow-hidden">
        {children}
      </div>
    </div>
  );
}
