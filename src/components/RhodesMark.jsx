import React from 'react';
import rhodesLogo from '../assets/faction/rhodes.png';

// 罗德岛官方标志（取自 hexo-theme-arknights 的素材，非商用）
export function RhodesMark({ size = 22, className = '' }) {
  return (
    <img
      src={rhodesLogo}
      alt="Rhodes Island"
      width={size}
      height={size}
      className={`object-contain ${className}`}
      draggable={false}
    />
  );
}
