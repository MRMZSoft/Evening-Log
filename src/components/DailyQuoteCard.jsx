import React, { useCallback, useEffect, useState } from 'react';
import { Check, Copy, RefreshCw } from 'lucide-react';
import { pickLocalQuote, resolveQuote } from '../services/quoteService';
import { getTodayKey } from '../utils/date';
import { hapticTap } from '../utils/haptics';

const QUOTE_CACHE_KEY = 'evening_diary_daily_quote_v1';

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

export function DailyQuoteCard({ theme, quoteMode = 'auto', customQuotes = [], todayKey }) {
  const isPrts = theme === 'prts';
  const [quote, setQuote] = useState(
    () =>
      readCachedQuote(theme, quoteMode) ||
      pickLocalQuote(theme, customQuotes)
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
    <section
      className={`surface-card px-4 py-3.5 ${
        isPrts ? 'border-l-2 border-l-accent' : ''
      }`}
    >
      <div className="mb-1.5 flex items-center justify-between gap-2">
        <span className="meta-label text-[10px] text-ink-muted">
          {isPrts
            ? quote?.source === 'hitokoto'
              ? 'HITOKOTO // 外部一言'
              : 'PRTS // 每日语录'
            : '每日一言'}
        </span>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={handleCopy}
            className="rounded-lg p-1 text-ink-muted transition-colors hover:text-ink"
            aria-label="复制每日一言"
            title="复制"
          >
            {copied ? (
              <Check className="h-3.5 w-3.5 text-ok" />
            ) : (
              <Copy className="h-3.5 w-3.5" />
            )}
          </button>
          <button
            type="button"
            onClick={handleRefresh}
            disabled={loading}
            className="rounded-lg p-1 text-ink-muted transition-colors hover:text-accent disabled:opacity-45"
            aria-label="换一句"
            title="换一句"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      <p className="prts-serif text-[13px] leading-relaxed text-ink">
        {quote?.text}
      </p>

      {quote?.from && (
        <div className="mt-1.5 text-right text-[11px] text-ink-muted">
          —— {quote.from}
        </div>
      )}
    </section>
  );
}
