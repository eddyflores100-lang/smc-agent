// ============================================================
// Capa de contexto de mercado — APIs 100% gratuitas y sin clave
// - Índice Miedo y Avaricia (alternative.me) para cripto
// - VIX, DXY, tasas USA vía Yahoo Finance
// - Titulares de noticias en español vía Google News RSS
// - Calendario económico semanal de alto impacto (ForexFactory,
//   mirror público nfs.faireconomy.media)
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

// ---------- Calendario económico de alto impacto ----------

export interface CalendarEvent {
  title: string;
  currency: string;
  date: string; // ISO
  hoursUntil: number;
}

export function getCalendar(): Promise<CalendarEvent[]> {
  // A diferencia del resto de fuentes, aquí solo se cachea si hay datos:
  // si el mirror responde 429 o falla, la próxima petición lo reintenta
  // en lugar de servir un array vacío durante 15 minutos.
  return (async () => {
    const key = 'calendar';
    const hit = cache.get(key) as { ts: number; data: CalendarEvent[] } | undefined;
    if (hit && Date.now() - hit.ts < 15 * 60000) return hit.data;
    let events: CalendarEvent[] = [];
    try {
      const txt = await fetchText('https://nfs.faireconomy.media/ff_calendar_thisweek.json');
      const raw = JSON.parse(txt) as { title?: string; country?: string; date?: string; impact?: string }[];
      const now = Date.now();
      const RELEVANT = new Set(['USD', 'EUR', 'GBP', 'ALL']);
      events = raw
        .filter((e) => e.impact === 'High' && e.date && RELEVANT.has(String(e.country ?? '').toUpperCase()))
        .map((e) => {
          const t = new Date(e.date as string).getTime();
          return {
            title: String(e.title ?? 'Evento'),
            currency: String(e.country ?? ''),
            date: e.date as string,
            hoursUntil: (t - now) / 3600000,
          };
        })
        .filter((e) => e.hoursUntil > -1 && e.hoursUntil < 48)
        .sort((a, b) => a.hoursUntil - b.hoursUntil)
        .slice(0, 6);
    } catch {
      events = [];
    }
    if (events.length > 0) cache.set(key, { ts: Date.now(), data: events });
    return events;
  })();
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
  calendar: CalendarEvent[];
  fetchedAt: number;
}

export function getMarketContext(symbolId: string): Promise<MarketContext> {
  return cached(`ctx:${symbolId}`, 5 * 60000, async () => {
    const [fearGreed, macro, news, calendar] = await Promise.all([
      getFearGreed(),
      getMacro(),
      getNews(symbolId),
      getCalendar(),
    ]);
    return { fearGreed, macro, news, calendar, fetchedAt: Date.now() };
  });
}
