// ============================================================
// Capa de datos: velas desde la API pública de Yahoo Finance
// (sin clave, con caché) + generador de respaldo en modo demo
// por si la red externa no está disponible.
// ============================================================

import { Candle } from './smc';
import { SYMBOLS, symbolById, TimeframeConfig, TIMEFRAMES } from './symbols';

export interface CandleResponse {
  candles: Candle[];
  source: 'yahoo' | 'demo';
  price: number;
  changePct: number;
  fetchedAt: number;
}

interface CacheEntry {
  ts: number;
  data: CandleResponse;
}

const cache = new Map<string, CacheEntry>();

function mulberry32(seed: number) {
  return function () {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hashStr(s: string): number {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (Math.imul(31, h) + s.charCodeAt(i)) | 0;
  return Math.abs(h);
}

// Generador de velas sintéticas realistas (solo si Yahoo no responde)
function synthCandles(symbolId: string, tf: TimeframeConfig, count: number): Candle[] {
  const sym = symbolById(symbolId);
  const rnd = mulberry32(hashStr(symbolId + tf.id) + Math.floor(Date.now() / (tf.seconds * 1000)));
  const step = tf.seconds;
  const now = Math.floor(Date.now() / (step * 1000)) * step;
  const vol = sym.vol * Math.sqrt(tf.seconds / 900);
  let price = sym.base;
  const candles: Candle[] = [];
  // regresa el precio hacia la base para mantener coherencia
  for (let i = count - 1; i >= 0; i--) {
    const time = now - i * step;
    const drift = (sym.base - price) / sym.base * 0.25;
    const shock = (rnd() - 0.5) * 2 * vol;
    const change = shock + drift;
    const open = price;
    const close = Math.max(open * (1 + change), 0.0001);
    const wick = Math.abs(change) + vol * rnd() * 0.9;
    const high = Math.max(open, close) * (1 + wick * 0.6);
    const low = Math.min(open, close) * (1 - wick * 0.6);
    candles.push({ time, open, high, low, close, volume: null });
    price = close;
  }
  return candles;
}

function aggregate(candles: Candle[], agg: number): Candle[] {
  if (agg <= 1) return candles;
  const out: Candle[] = [];
  const bucketMs = agg * 300 * 1000; // velas de 60m agregadas a N horas
  let cur: Candle | null = null;
  let curKey = -1;
  for (const c of candles) {
    const key = Math.floor((c.time * 1000) / bucketMs);
    if (key !== curKey) {
      if (cur) out.push(cur);
      cur = { ...c };
      curKey = key;
    } else if (cur) {
      cur.high = Math.max(cur.high, c.high);
      cur.low = Math.min(cur.low, c.low);
      cur.close = c.close;
      cur.volume = (cur.volume ?? 0) + (c.volume ?? 0);
    }
  }
  if (cur) out.push(cur);
  return out;
}

async function fetchYahoo(symId: string, tf: TimeframeConfig): Promise<Candle[]> {
  const sym = symbolById(symId);
  const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(
    sym.yahoo
  )}?interval=${tf.yahooInterval}&range=${tf.range}`;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 9000);
  try {
    const res = await fetch(url, {
      signal: ctrl.signal,
      cache: 'no-store',
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36',
        Accept: 'application/json',
      },
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const json = await res.json();
    const result = json?.chart?.result?.[0];
    if (!result?.timestamp) throw new Error('respuesta inválida');
    const q = result.indicators?.quote?.[0];
    if (!q) throw new Error('sin indicadores');
    const candles: Candle[] = [];
    for (let i = 0; i < result.timestamp.length; i++) {
      const o = q.open[i];
      const h = q.high[i];
      const l = q.low[i];
      const c = q.close[i];
      if (o == null || h == null || l == null || c == null) continue;
      candles.push({ time: result.timestamp[i], open: o, high: h, low: l, close: c, volume: q.volume?.[i] ?? null });
    }
    const agg = aggregate(candles, tf.agg);
    if (agg.length < 30) throw new Error('pocas velas');
    return agg;
  } finally {
    clearTimeout(timer);
  }
}

export async function getCandles(symbolId: string, tfId: string, limit = 420): Promise<CandleResponse> {
  const tf = TIMEFRAMES.find((t) => t.id === tfId) ?? TIMEFRAMES[1];
  const key = `${symbolId}:${tfId}`;
  const ttl = tf.id === '5m' ? 30000 : 60000;
  const hit = cache.get(key);
  const now = Date.now();
  if (hit && now - hit.ts < ttl) return hit.data;

  let data: CandleResponse;
  try {
    const raw = await fetchYahoo(symbolId, tf);
    const candles = raw.slice(-limit);
    const price = candles[candles.length - 1].close;
    let prevRef = candles[candles.length - 97]?.close ?? candles[0].close;
    if (raw.length > 96 + tf.agg) prevRef = raw[raw.length - 1 - 96 * tf.agg].close;
    const changePct = ((price - prevRef) / prevRef) * 100;
    data = { candles, source: 'yahoo', price, changePct, fetchedAt: now };
  } catch {
    const candles = synthCandles(symbolId, tf, limit);
    const price = candles[candles.length - 1].close;
    const prev = candles[Math.max(0, candles.length - 97)].close;
    data = { candles, source: 'demo', price, changePct: ((price - prev) / prev) * 100, fetchedAt: now };
  }
  cache.set(key, { ts: now, data });
  if (cache.size > 80) {
    const oldest = [...cache.entries()].sort((a, b) => a[1].ts - b[1].ts)[0];
    if (oldest) cache.delete(oldest[0]);
  }
  return data;
}

export { SYMBOLS };
