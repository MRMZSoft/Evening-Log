import { MINIMAL_FALLBACK_QUOTES, PRTS_TERRA_QUOTES } from '../data/quotes';

export async function fetchHitokoto(timeoutMs = 4500) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    // c=d 文学, c=i 诗词, c=k 哲学
    const res = await fetch('https://v1.hitokoto.cn/?c=d&c=i&c=k&encode=json', {
      signal: controller.signal,
    });
    if (!res.ok) {
      throw new Error(`Hitokoto HTTP ${res.status}`);
    }
    const data = await res.json();
    const text = String(data?.hitokoto || '').trim();
    if (!text) throw new Error('Hitokoto empty');
    const fromParts = [data?.from_who, data?.from].filter(Boolean);
    return {
      text,
      from: fromParts.join(' · ') || '一言',
      source: 'hitokoto',
    };
  } finally {
    clearTimeout(timer);
  }
}

export function pickLocalQuote(theme, customQuotes = [], excludeText = '') {
  const base = theme === 'prts' ? PRTS_TERRA_QUOTES : MINIMAL_FALLBACK_QUOTES;
  const userList = (customQuotes || [])
    .filter((q) => q && q.text?.trim())
    .map((q) => ({
      text: q.text.trim(),
      from: q.from?.trim() || '自定义语录',
      source: 'custom',
    }));

  const pool = [
    ...userList,
    ...base.map((q) => ({ ...q, source: theme === 'prts' ? 'prts-local' : 'minimal-local' })),
  ];

  const candidates = pool.filter((q) => q.text !== excludeText);
  const list = candidates.length > 0 ? candidates : pool;
  const idx = Math.floor(Math.random() * list.length);
  return list[idx] || pool[0];
}

// mode: 'auto' (极简联网 / PRTS本地) | 'online' (总是联网一言) | 'local' (仅本地语录库)
export async function resolveQuote({
  theme,
  mode = 'auto',
  customQuotes = [],
  excludeText = '',
}) {
  const shouldFetchOnline =
    mode === 'online' || (mode === 'auto' && theme !== 'prts');

  if (shouldFetchOnline) {
    try {
      const online = await fetchHitokoto(4500);
      if (online.text !== excludeText) {
        return online;
      }
      // Retry once if identical
      return await fetchHitokoto(4500);
    } catch {
      return pickLocalQuote(theme, customQuotes, excludeText);
    }
  }

  return pickLocalQuote(theme, customQuotes, excludeText);
}
