// ============================================================
// Capa de contexto de mercado — APIs 100% gratuitas y sin clave
// - Índice Miedo y Avaricia (alternative.me) para cripto
// - VIX, DXY (índice dólar) y bono USA 10Y vía Yahoo Finance
// - Titulares de noticias en español vía Google News RSS
// Todo con caché TTL para no saturar las fuentes.
// ============================================================

const cache = new Map<string, { ts: number; data: unknown }>();

async function cached<T>(key: string, ttlMs: number, fn: () => Promise<T>): Promise<T> {
  const hit = cache.get(key);
  if (hit && Date.now() - hit.ts < ttlMs) return hit.data as T;
  const data = await fn();
  cache.set(key, { ts: Date.now(), data });
  return data;
}

async function fetchText(url: string, timeoutMs = 9000): Promise<string> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: ctrl.signal,
      cache: 'no-store',
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/126.0 Safari/537.36',
        Accept: 'application/json, text/xml, */*',
      },
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.text();
  } finally {
    clearTimeout(timer);
  }
}

// ---------- Miedo y Avaricia (cripto) ----------

export interface FearGreed {
  value: number;
  label: string;
  labelEs: string;
}

const FG_ES: Record<string, string> = {
  'Extreme Fear': 'Miedo extremo',
  Fear: 'Miedo',
  Neutral: 'Neutral',
  Greed: 'Avaricia',
  'Extreme Greed': 'Avaricia extrema',
};

export function getFearGreed(): Promise<FearGreed | null> {
  return cached('fng', 10 * 60000, async () => {
    try {
      const txt = await fetchText('https://api.alternative.me/fng/?limit=1');
      const j = JSON.parse(txt);
      const d = j?.data?.[0];
      if (!d) return null;
      const label = String(d.value_classification ?? '');
      return {
        value: Number(d.value),
        label,
        labelEs: FG_ES[label] ?? label,
      };
    } catch {
      return null;
    }
  });
}

// ---------- Indicadores macro vía Yahoo ----------

export interface MacroQuote {
  id: string;
  name: string;
  price: number;
  changePct: number;
}

async function yahooQuote(yahooSymbol: string, id: string, name: string): Promise<MacroQuote | null> {
  try {
    const txt = await fetchText(
      `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(yahooSymbol)}?interval=60m&range=2d`
    );
    const j = JSON.parse(txt);
    const r = j?.chart?.result?.[0];
    if (!r?.meta) return null;
    const price = r.meta.regularMarketPrice;
    const prev = r.meta.chartPreviousClose ?? r.meta.previousClose ?? price;
    return { id, name, price, changePct: ((price - prev) / prev) * 100 };
  } catch {
    return null;
  }
}

export function getMacro(): Promise<MacroQuote[]> {
  return cached('macro', 5 * 60000, async () => {
    const jobs: Promise<MacroQuote | null>[] = [
      yahooQuote('^VIX', 'VIX', 'Volatilidad (VIX)'),
      yahooQuote('DX-Y.NYB', 'DXY', 'Índice del dólar'),
      yahooQuote('^TNX', 'US10Y', 'Bono USA 10 años'),
      yahooQuote('GC=F', 'ORO', 'Oro (COMEX)'),
      yahooQuote('BTC-USD', 'BTC', 'Bitcoin'),
    ];
    const out = await Promise.all(jobs);
    return out.filter((x): x is MacroQuote => x !== null);
  });
}

// ---------- Noticias (Google News RSS, español) ----------

export interface NewsItem {
  title: string;
  source: string;
  pubDate: string;
}

const NEWS_QUERIES: Record<string, string> = {
  XAUUSD: 'precio del oro',
  EURUSD: 'euro dolar',
  GBPUSD: 'libra esterlina dolar',
  BTCUSD: 'bitcoin',
  NAS100: 'nasdaq bolsa',
};

function decodeEntities(s: string): string {
  return s
    .replace(/<!\[CDATA\[(.*?)\]\]>/gs, '$1')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&nbsp;/g, ' ');
}

function tagContent(xml: string, tag: string): string {
  const m = xml.match(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)</${tag}>`));
  return m ? decodeEntities(m[1]).trim() : '';
}

export function getNews(symbolId: string, limit = 8): Promise<NewsItem[]> {
  const q = NEWS_QUERIES[symbolId] ?? symbolId;
  return cached(`news:${symbolId}`, 10 * 60000, async () => {
    try {
      const url = `https://news.google.com/rss/search?q=${encodeURIComponent(q)}&hl=es-419&gl=US&ceid=US:es-419`;
      const xml = await fetchText(url);
      const items = xml.split('<item>').slice(1, 1 + limit);
      return items.map((it) => ({
        title: tagContent(it, 'title'),
        source: tagContent(it, 'source') || 'Google Noticias',
        pubDate: tagContent(it, 'pubDate'),
      }));
    } catch {
      return [];
    }
  });
}

export interface MarketContext {
  fearGreed: FearGreed | null;
  macro: MacroQuote[];
  news: NewsItem[];
  fetchedAt: number;
}

export function getMarketContext(symbolId: string): Promise<MarketContext> {
  return cached(`ctx:${symbolId}`, 5 * 60000, async () => {
    const [fearGreed, macro, news] = await Promise.all([
      getFearGreed(),
      getMacro(),
      getNews(symbolId),
    ]);
    return { fearGreed, macro, news, fetchedAt: Date.now() };
  });
}
