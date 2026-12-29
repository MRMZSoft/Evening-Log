import React, { useMemo } from 'react';
import { Download } from 'lucide-react';
import { SideDrawer } from '@/components/ui/SideDrawer';
import manualRaw from '../../../docs/MANUAL.md?raw';

function renderInline(text) {
  const parts = [];
  const regex = /(\*\*[^*]+\*\*|`[^`]+`|\*[^*]+\*)/g;
  let lastIndex = 0;
  let match;
  let key = 0;

  while ((match = regex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      parts.push(text.slice(lastIndex, match.index));
    }
    const token = match[0];
    if (token.startsWith('**') && token.endsWith('**')) {
      parts.push(
        <strong key={key++} className="font-semibold text-ink">
          {token.slice(2, -2)}
        </strong>
      );
    } else if (token.startsWith('`') && token.endsWith('`')) {
      parts.push(
        <code
          key={key++}
          className="metric-num rounded bg-card-elevated px-1 py-0.5 text-[0.6875rem] text-accent"
        >
          {token.slice(1, -1)}
        </code>
      );
    } else if (token.startsWith('*') && token.endsWith('*')) {
      parts.push(
        <em key={key++} className="italic text-ink-secondary">
          {token.slice(1, -1)}
        </em>
      );
    }
    lastIndex = regex.lastIndex;
  }

  if (lastIndex < text.length) {
    parts.push(text.slice(lastIndex));
  }
  return parts.length > 0 ? parts : text;
}

function parseMarkdown(md) {
  const lines = String(md || '').replace(/\r\n/g, '\n').split('\n');
  const blocks = [];
  const sections = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    if (!trimmed) {
      i += 1;
      continue;
    }

    // Fenced code block
    if (trimmed.startsWith('```')) {
      const codeLines = [];
      i += 1;
      while (i < lines.length && !lines[i].trim().startsWith('```')) {
        codeLines.push(lines[i]);
        i += 1;
      }
      i += 1; // skip closing ```
      blocks.push({ type: 'code', text: codeLines.join('\n') });
      continue;
    }

    // Horizontal rule
    if (/^-{3,}$/.test(trimmed)) {
      blocks.push({ type: 'hr' });
      i += 1;
      continue;
    }

    // Headings
    const hMatch = trimmed.match(/^(#{1,3})\s+(.+)$/);
    if (hMatch) {
      const level = hMatch[1].length;
      const text = hMatch[2].trim();
      const id = level === 2 ? `manual-sec-${sections.length}` : undefined;
      if (level === 2) {
        sections.push({ id, label: text.replace(/^\d+\.\s*/, '') });
      }
      blocks.push({ type: 'heading', level, text, id });
      i += 1;
      continue;
    }

    // Blockquote
    if (trimmed.startsWith('>')) {
      const quoteLines = [];
      while (i < lines.length && lines[i].trim().startsWith('>')) {
        quoteLines.push(lines[i].trim().replace(/^>\s?/, ''));
        i += 1;
      }
      blocks.push({ type: 'quote', lines: quoteLines });
      continue;
    }

    // Markdown table
    if (trimmed.startsWith('|') && i + 1 < lines.length && /^\|[\s:|-]+\|?$/.test(lines[i + 1].trim())) {
      const parseRow = (row) =>
        row
          .trim()
          .replace(/^\|/, '')
          .replace(/\|$/, '')
          .split('|')
          .map((c) => c.trim());

      const headers = parseRow(trimmed);
      i += 2; // skip header & separator
      const rows = [];
      while (i < lines.length && lines[i].trim().startsWith('|')) {
        rows.push(parseRow(lines[i]));
        i += 1;
      }
      blocks.push({ type: 'table', headers, rows });
      continue;
    }

    // Unordered list
    if (/^[-*]\s+/.test(trimmed)) {
      const items = [];
      while (i < lines.length && /^[-*]\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^[-*]\s+/, ''));
        i += 1;
      }
      blocks.push({ type: 'ul', items });
      continue;
    }

    // Ordered list
    if (/^\d+\.\s+/.test(trimmed)) {
      const items = [];
      while (i < lines.length && /^\d+\.\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^\d+\.\s+/, ''));
        i += 1;
      }
      blocks.push({ type: 'ol', items });
      continue;
    }

    // Paragraph
    const para = [];
    while (
      i < lines.length &&
      lines[i].trim() &&
      !/^(#{1,3}\s+|```|>|-{3,}$|[-*]\s+|\d+\.\s+|\|)/.test(lines[i].trim())
    ) {
      para.push(lines[i].trim());
      i += 1;
    }
    blocks.push({ type: 'p', text: para.join(' ') });
  }

  return { blocks, sections };
}

export function ManualDrawer({ open, onClose, theme }) {
  const isPrts = theme === 'prts';
  const { blocks, sections } = useMemo(() => parseMarkdown(manualRaw), []);

  const handleDownload = () => {
    const blob = new Blob([manualRaw], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = '晚间简报-应用说明书.md';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const scrollToSection = (id) => {
    const el = document.getElementById(id);
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <SideDrawer
      open={open}
      onClose={onClose}
      title="应用说明书"
      subtitle={isPrts ? 'MANUAL // 使用指南' : '说明书'}
    >
      <div className="space-y-4 text-xs leading-relaxed text-ink-secondary">
        {/* Quick chapter index + export */}
        <div className="space-y-2 rounded-2xl bg-card-elevated/55 p-3">
          <div className="flex items-center justify-between gap-2">
            <span className="meta-label text-[0.625rem] text-ink-muted">
              {isPrts ? 'CONTENTS // 快速跳转' : '目录跳转'}
            </span>
            <button
              type="button"
              onClick={handleDownload}
              className="inline-flex items-center gap-1 text-[0.6875rem] text-accent hover:opacity-80"
            >
              <Download className="h-3 w-3" />
              <span>导出 .md</span>
            </button>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {sections.map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => scrollToSection(s.id)}
                className="rounded-lg bg-card px-2 py-1 text-[0.625rem] text-ink-secondary transition-colors hover:text-accent"
              >
                {s.label}
              </button>
            ))}
          </div>
        </div>

        {/* Rendered manual content */}
        <article className="space-y-3 pb-4">
          {blocks.map((block, idx) => {
            if (block.type === 'heading') {
              if (block.level === 1) {
                return (
                  <h2 key={idx} className="text-base font-semibold tracking-tight text-ink">
                    {block.text}
                  </h2>
                );
              }
              if (block.level === 2) {
                return (
                  <h3
                    key={idx}
                    id={block.id}
                    className="scroll-mt-3 border-b border-line-subtle pt-3 pb-1.5 text-sm font-semibold text-ink"
                  >
                    <span className="text-accent">#</span> {block.text}
                  </h3>
                );
              }
              return (
                <h4 key={idx} className="pt-1.5 text-xs font-semibold text-ink">
                  {block.text}
                </h4>
              );
            }

            if (block.type === 'hr') {
              return <hr key={idx} className="border-line-subtle" />;
            }

            if (block.type === 'quote') {
              return (
                <blockquote
                  key={idx}
                  className="space-y-1 rounded-xl border-l-2 border-accent bg-card-elevated/50 px-3 py-2 text-[0.6875rem] text-ink-secondary"
                >
                  {block.lines.map((l, li) => (
                    <div key={li}>{renderInline(l)}</div>
                  ))}
                </blockquote>
              );
            }

            if (block.type === 'code') {
              return (
                <pre
                  key={idx}
                  className="metric-num overflow-x-auto rounded-xl bg-bg/70 p-3 text-[0.625rem] leading-relaxed text-ink-secondary"
                >
                  <code>{block.text}</code>
                </pre>
              );
            }

            if (block.type === 'table') {
              return (
                <div key={idx} className="overflow-x-auto rounded-xl border border-line-subtle">
                  <table className="w-full border-collapse text-left text-[0.6875rem]">
                    <thead className="bg-card-elevated/80 text-ink">
                      <tr>
                        {block.headers.map((h, hi) => (
                          <th key={hi} className="px-2.5 py-2 font-medium">
                            {renderInline(h)}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-line-subtle">
                      {block.rows.map((row, ri) => (
                        <tr key={ri}>
                          {row.map((cell, ci) => (
                            <td key={ci} className="px-2.5 py-2 align-top text-ink-secondary">
                              {renderInline(cell)}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              );
            }

            if (block.type === 'ul') {
              return (
                <ul key={idx} className="list-disc space-y-1 pl-4">
                  {block.items.map((item, ii) => (
                    <li key={ii}>{renderInline(item)}</li>
                  ))}
                </ul>
              );
            }

            if (block.type === 'ol') {
              return (
                <ol key={idx} className="list-decimal space-y-1 pl-4">
                  {block.items.map((item, ii) => (
                    <li key={ii}>{renderInline(item)}</li>
                  ))}
                </ol>
              );
            }

            return <p key={idx}>{renderInline(block.text)}</p>;
          })}
        </article>
      </div>
    </SideDrawer>
  );
}
