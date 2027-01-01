import React, { useCallback, useEffect, useState } from 'react';
import { Check, Copy, RefreshCw } from 'lucide-react';
import { pickLocalQuote, resolveQuote } from '@/services/quoteService';
import { getTodayKey } from '@/utils/date';
import { hapticTap } from '@/utils/haptics';
import { QUOTE_CACHE_KEY } from '@/utils/storage';

function readCachedQuote(theme, mode) {
  try {
    const raw = localStorage.getItem(QUOTE_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (
      parsed &&
      parsed.date === getTodayKey() &&
      parsed.theme === theme &&
      parsed.mode === mode &&
      parsed.quote?.text
    ) {
      return parsed.quote;
    }
  } catch {
    // ignore
  }
  return null;
}

function writeCachedQuote(theme, mode, quote) {
  try {
    localStorage.setItem(
      QUOTE_CACHE_KEY,
      JSON.stringify({ date: getTodayKey(), theme, mode, quote })
    );
  } catch {
    // ignore
  }
}

export function DailyQuoteCard({
  theme,
  quoteMode = 'auto',
  customQuotes = [],
  todayKey,
  onQuoteChange,
}) {
  const isPrts = theme === 'prts';
  const [quote, setQuote] = useState(
    () => readCachedQuote(theme, quoteMode) || pickLocalQuote(theme, customQuotes)
  );
  const [loading, setLoading] = useState(false);
  const [copied, setCopied] = useState(false);

  const loadQuote = useCallback(
    async (force = false) => {
      if (!force) {
        const cached = readCachedQuote(theme, quoteMode);
        if (cached) {
          const deletedCustom =
            cached.source === 'custom' &&
            !(customQuotes || []).some((q) => q?.text?.trim() === cached.text);
          if (!deletedCustom) {
            setQuote(cached);
            return;
          }
        }
      }
      setLoading(true);
      try {
        const next = await resolveQuote({
          theme,
          mode: quoteMode,
          customQuotes,
          excludeText: force ? quote?.text || '' : '',
        });
        setQuote(next);
        writeCachedQuote(theme, quoteMode, next);
      } finally {
        setLoading(false);
      }
    },
    [theme, quoteMode, customQuotes, quote?.text]
  );

  // Refresh automatically when switching theme, quoteMode, rolling over midnight, or deleting the active custom quote
  useEffect(() => {
    const cached = readCachedQuote(theme, quoteMode);
    if (cached) {
      const deletedCustom =
        cached.source === 'custom' &&
        !(customQuotes || []).some((q) => q?.text?.trim() === cached.text);
      if (!deletedCustom) {
        setQuote(cached);
        return;
      }
    }
    loadQuote(false);
  }, [theme, quoteMode, todayKey, customQuotes]); // eslint-disable-line react-hooks/exhaustive-deps

  // Notify parent whenever the displayed daily quote changes (e.g. to sync Android 4x2 widget)
  useEffect(() => {
    if (quote?.text) {
      onQuoteChange?.(quote.text);
    }
  }, [quote?.text, onQuoteChange]);

  const handleRefresh = () => {
    hapticTap();
    loadQuote(true);
  };

  const handleCopy = async () => {
    if (!quote?.text) return;
    hapticTap();
    const formatted = quote.from ? `${quote.text} —— ${quote.from}` : quote.text;
    try {
      await navigator.clipboard.writeText(formatted);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      // ignore
    }
  };

  return (
    <div
      className={`flex items-start gap-2.5 pl-3 ${
        isPrts ? 'border-l-2 border-accent/65' : 'border-l border-line-strong'
      }`}
    >
      <div className="min-w-0 flex-1">
        <p className="prts-serif text-xs leading-relaxed text-ink-secondary">
          {quote?.text}
          {quote?.from && (
            <span className="ml-1.5 text-[0.6875rem] text-ink-muted">· {quote.from}</span>
          )}
        </p>
      </div>
      <div className="flex shrink-0 items-center gap-0.5 pt-0.5">
        <button
          type="button"
          onClick={handleCopy}
          className="rounded-md p-1 text-ink-muted/70 transition-colors hover:text-ink"
          aria-label="复制每日一言"
          title="复制"
        >
          {copied ? (
            <Check className="h-3 w-3 text-ok" />
          ) : (
            <Copy className="h-3 w-3" />
          )}
        </button>
        <button
          type="button"
          onClick={handleRefresh}
          disabled={loading}
          className="rounded-md p-1 text-ink-muted/70 transition-colors hover:text-accent disabled:opacity-45"
          aria-label="换一句"
          title="换一句"
        >
          <RefreshCw className={`h-3 w-3 ${loading ? 'animate-spin' : ''}`} />
        </button>
      </div>
    </div>
  );
}
