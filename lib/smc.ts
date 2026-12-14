// ============================================================
// Motor de análisis Smart Money Concepts (SMC)
// Detecta: estructura de mercado (BOS / CHoCH), Order Blocks,
// Fair Value Gaps (FVG), liquidez (EQH/EQL y barridos) y genera
// setups con entrada, stop loss, take profit y calificación.
// ============================================================

export interface Candle {
  time: number; // unix segundos
  open: number;
  high: number;
  low: number;
  close: number;
  volume?: number | null;
}

export interface Swing {
  index: number;
  time: number;
  price: number;
  type: 'high' | 'low';
}

export interface StructureSignal {
  index: number;
  time: number;
  price: number; // nivel roto
  kind: 'BOS' | 'CHoCH';
  direction: 'bullish' | 'bearish';
  fromIndex: number; // índice del swing roto (para dibujar)
  obId: string;
}

export interface OrderBlock {
  id: string;
  direction: 'bullish' | 'bearish';
  top: number;
  bottom: number;
  index: number;
  time: number;
  touched: boolean;
  structureKind: 'BOS' | 'CHoCH';
}

export interface FVG {
  id: string;
  direction: 'bullish' | 'bearish';
  top: number;
  bottom: number;
  index: number;
  time: number;
  filled: boolean;
}

export interface Liquidity {
  id: string;
  side: 'high' | 'low'; // 'high' = liquidez de compra (EQH), 'low' = de venta (EQL)
  price: number;
  count: number;
  index: number; // índice del último miembro del grupo
  swept: boolean;
  sweptAt: number | null;
}

export interface DealingRange {
  high: number;
  low: number;
  equilibrium: number;
  positionPct: number;
  zone: 'premium' | 'descuento' | 'equilibrio';
}

export type SetupStatus = 'esperando_retest' | 'en_zona' | 'expirada';

export interface Setup {
  id: string;
  symbol: string;
  direction: 'BUY' | 'SELL';
  kind: 'BOS' | 'CHoCH';
  entry: number;
  stopLoss: number;
  takeProfit: number;
  rr: number;
  grade: 'A+' | 'A' | 'B' | 'C';
  score: number;
  confluences: string[];
  index: number;
  time: number;
  zoneTop: number;
  zoneBottom: number;
  price: number;
  status: SetupStatus;
  reason: string;
  ageBars: number;
}

export interface Analysis {
  candles: Candle[];
  ema50: (number | null)[];
  ema200: (number | null)[];
  swings: Swing[];
  structures: StructureSignal[];
  orderBlocks: OrderBlock[];
  fvgs: FVG[];
  liquidity: Liquidity[];
  setups: Setup[];
  trend: 'alcista' | 'bajista' | 'lateral';
  dealingRange: DealingRange | null;
  atr: number;
  price: number;
  lastIndex: number;
}

// ---------- Indicadores básicos ----------

export function ema(values: number[], period: number): (number | null)[] {
  const out: (number | null)[] = new Array(values.length).fill(null);
  if (values.length < period) return out;
  const k = 2 / (period + 1);
  let acc = 0;
  for (let i = 0; i < period; i++) acc += values[i];
  let prev = acc / period;
  out[period - 1] = prev;
  for (let i = period; i < values.length; i++) {
    prev = values[i] * k + prev * (1 - k);
    out[i] = prev;
  }
  return out;
}

export function atr(candles: Candle[], period = 14): number {
  const n = candles.length;
  if (n < period + 1) {
    const p = candles[n - 1]?.close ?? 1;
    return p * 0.002;
  }
  let sum = 0;
  for (let i = n - period; i < n; i++) {
    const c = candles[i];
    const prevClose = candles[i - 1].close;
    const tr = Math.max(c.high - c.low, Math.abs(c.high - prevClose), Math.abs(c.low - prevClose));
    sum += tr;
  }
  return sum / period;
}

// ---------- Detección de swings (pivotes fractales) ----------

export function detectSwings(candles: Candle[], lb = 3): Swing[] {
  const n = candles.length;
  const swings: Swing[] = [];
  for (let i = lb; i < n - lb; i++) {
    let isHigh = true;
    let isLow = true;
    for (let k = i - lb; k <= i + lb; k++) {
      if (k === i) continue;
      if (candles[k].high >= candles[i].high) isHigh = false;
      if (candles[k].low <= candles[i].low) isLow = false;
    }
    if (isHigh) swings.push({ index: i, time: candles[i].time, price: candles[i].high, type: 'high' });
    else if (isLow) swings.push({ index: i, time: candles[i].time, price: candles[i].low, type: 'low' });
  }
  return swings;
}

// ---------- Sesiones de mercado (UTC) ----------

export function marketSessions(time: number): { london: boolean; ny: boolean; asia: boolean; labels: string[] } {
  const d = new Date(time * 1000);
  const h = d.getUTCHours() + d.getUTCMinutes() / 60;
  const london = h >= 7 && h < 16.5;
  const ny = h >= 13.5 && h < 20;
  const asia = h >= 23 || h < 7;
  const labels: string[] = [];
  if (asia) labels.push('Asia');
  if (london) labels.push('Londres');
  if (ny) labels.push('Nueva York');
  return { london, ny, asia, labels };
}

// ---------- Análisis completo ----------

export function analyzeMarket(candles: Candle[], symbol = '', swingLb = 3): Analysis {
  const n = candles.length;
  const closes = candles.map((c) => c.close);
  const ema50 = ema(closes, 50);
  const ema200 = ema(closes, 200);
  const atrVal = atr(candles, 14);
  const swings = detectSwings(candles, swingLb);
  const price = closes[n - 1];

  // ----- Estructura: BOS y CHoCH -----
  let trend: 'bull' | 'bear' | null = null;
  const structures: StructureSignal[] = [];
  const orderBlocks: OrderBlock[] = [];
  let obCounter = 0;

  let curHigh: Swing | null = null;
  let curLow: Swing | null = null;
  let highBroken = false;
  let lowBroken = false;
  let swingPtr = 0;

  for (let j = swingLb + 1; j < n; j++) {
    // activar swings ya confirmados (índice + lookback <= j)
    while (swingPtr < swings.length && swings[swingPtr].index + swingLb <= j) {
      const s = swings[swingPtr];
      if (s.type === 'high') {
        curHigh = s;
        highBroken = false;
      } else {
        curLow = s;
        lowBroken = false;
      }
      swingPtr++;
    }
    const c = candles[j];

    // Ruptura al alza
    if (curHigh && !highBroken && c.close > curHigh.price) {
      const kind: 'BOS' | 'CHoCH' = trend === 'bear' ? 'CHoCH' : 'BOS';
      trend = 'bull';
      highBroken = true;
      // Order Block alcista: última vela bajista antes del impulso
      let obIndex = -1;
      const start = curLow ? Math.max(curLow.index, j - 30) : Math.max(swingLb, j - 30);
      for (let k = j - 1; k >= start; k--) {
        if (candles[k].close < candles[k].open) {
          obIndex = k;
          break;
        }
      }
      if (obIndex === -1) obIndex = j - 1;
      const ob: OrderBlock = {
        id: `ob-${obCounter++}`,
        direction: 'bullish',
        top: candles[obIndex].high,
        bottom: candles[obIndex].low,
        index: obIndex,
        time: candles[obIndex].time,
        touched: false,
        structureKind: kind,
      };
      orderBlocks.push(ob);
      structures.push({
        index: j,
        time: c.time,
        price: curHigh.price,
        kind,
        direction: 'bullish',
        fromIndex: curHigh.index,
        obId: ob.id,
      });
    }

    // Ruptura a la baja
    if (curLow && !lowBroken && c.close < curLow.price) {
      const kind: 'BOS' | 'CHoCH' = trend === 'bull' ? 'CHoCH' : 'BOS';
      trend = 'bear';
      lowBroken = true;
      // Order Block bajista: última vela alcista antes del impulso
      let obIndex = -1;
      const start = curHigh ? Math.max(curHigh.index, j - 30) : Math.max(swingLb, j - 30);
      for (let k = j - 1; k >= start; k--) {
        if (candles[k].close > candles[k].open) {
          obIndex = k;
          break;
        }
      }
      if (obIndex === -1) obIndex = j - 1;
      const ob: OrderBlock = {
        id: `ob-${obCounter++}`,
        direction: 'bearish',
        top: candles[obIndex].high,
        bottom: candles[obIndex].low,
        index: obIndex,
        time: candles[obIndex].time,
        touched: false,
        structureKind: kind,
      };
      orderBlocks.push(ob);
      structures.push({
        index: j,
        time: c.time,
        price: curLow.price,
        kind,
        direction: 'bearish',
        fromIndex: curLow.index,
        obId: ob.id,
      });
    }
  }

  // Marcar OB mitigados (el precio volvió a la zona)
  for (const ob of orderBlocks) {
    for (let k = ob.index + 2; k < n; k++) {
      if (ob.direction === 'bullish' && candles[k].low <= ob.top) ob.touched = true;
      if (ob.direction === 'bearish' && candles[k].high >= ob.bottom) ob.touched = true;
    }
  }
  const recentOBs = orderBlocks.slice(-14);

  // ----- Fair Value Gaps (FVG) -----
  const fvgs: FVG[] = [];
  let fvgCounter = 0;
  for (let i = 2; i < n; i++) {
    const a = candles[i - 2];
    const c = candles[i];
    if (c.low > a.high) {
      fvgs.push({
        id: `fvg-${fvgCounter++}`,
        direction: 'bullish',
        top: c.low,
        bottom: a.high,
        index: i,
        time: c.time,
        filled: false,
      });
    } else if (c.high < a.low) {
      fvgs.push({
        id: `fvg-${fvgCounter++}`,
        direction: 'bearish',
        top: a.low,
        bottom: c.high,
        index: i,
        time: c.time,
        filled: false,
      });
    }
  }
  for (const f of fvgs) {
    for (let k = f.index + 1; k < n; k++) {
      if (f.direction === 'bullish' && candles[k].low <= f.bottom) f.filled = true;
      if (f.direction === 'bearish' && candles[k].high >= f.top) f.filled = true;
    }
  }
  const recentFVGs = fvgs.filter((f) => !f.filled || n - 1 - f.index <= 20).slice(-10);

  // ----- Liquidez: EQH / EQL y barridos -----
  const liquidity: Liquidity[] = [];
  const tol = Math.max(atrVal * 0.3, price * 0.0004);
  const buildLiquidity = (type: 'high' | 'low') => {
    const pts = swings.filter((s) => s.type === type);
    let cluster: Swing[] = [];
    const flush = () => {
      if (cluster.length >= 2) {
        const level = cluster.reduce((a, s) => a + s.price, 0) / cluster.length;
        const lastIdx = cluster[cluster.length - 1].index;
        let swept = false;
        let sweptAt: number | null = null;
        for (let k = lastIdx + 1; k < n; k++) {
          if (type === 'high' && candles[k].high > level + tol * 0.2 && candles[k].close < level) {
            swept = true;
            sweptAt = k;
            break;
          }
          if (type === 'low' && candles[k].low < level - tol * 0.2 && candles[k].close > level) {
            swept = true;
            sweptAt = k;
            break;
          }
        }
        liquidity.push({
          id: `liq-${liquidity.length}`,
          side: type,
          price: level,
          count: cluster.length,
          index: lastIdx,
          swept,
          sweptAt,
        });
      }
      cluster = [];
    };
    for (const p of pts) {
      if (cluster.length === 0 || Math.abs(p.price - cluster[cluster.length - 1].price) <= tol) {
        cluster.push(p);
      } else {
        flush();
        cluster = [p];
      }
    }
    flush();
  };
  buildLiquidity('high');
  buildLiquidity('low');
  const recentLiquidity = liquidity.slice(-10);

  // ----- Tendencia de fondo -----
  const e50 = ema50[n - 1];
  const e200 = ema200[n - 1];
  let trendLabel: 'alcista' | 'bajista' | 'lateral' = 'lateral';
  if (e50 && e200) {
    const diff = (e50 - e200) / e200;
    if (diff > 0.0005) trendLabel = 'alcista';
    else if (diff < -0.0005) trendLabel = 'bajista';
  }

  // ----- Rango operativo: zonas premium / descuento (dealing range) -----
  // Se construye con el último swing alto y el último swing bajo confirmados;
  // el 50% del rango es el equilibrio. Comprar en descuento y vender en
  // premium es una confluencia SMC clásica.
  const lastHighSwing = [...swings].reverse().find((s) => s.type === 'high');
  const lastLowSwing = [...swings].reverse().find((s) => s.type === 'low');
  let dealingRange: DealingRange | null = null;
  if (lastHighSwing && lastLowSwing && lastHighSwing.price > lastLowSwing.price) {
    const span = lastHighSwing.price - lastLowSwing.price;
    const pos = ((price - lastLowSwing.price) / span) * 100;
    dealingRange = {
      high: lastHighSwing.price,
      low: lastLowSwing.price,
      equilibrium: lastLowSwing.price + span / 2,
      positionPct: Math.max(0, Math.min(100, pos)),
      zone: pos > 55 ? 'premium' : pos < 45 ? 'descuento' : 'equilibrio',
    };
  }

  // ----- Setups (señales) -----
  const sessions = marketSessions(candles[n - 1].time);
  const setups: Setup[] = [];
  const recentStructures = structures.filter((s) => n - 1 - s.index <= 28);
  const considered = new Set<string>();

  for (let si = recentStructures.length - 1; si >= 0 && setups.length < 3; si--) {
    const st = recentStructures[si];
    const ob = recentOBs.find((o) => o.id === st.obId);
    if (!ob || considered.has(st.obId)) continue;
    considered.add(st.obId);

    const bullish = st.direction === 'bullish';
    const entry = bullish ? ob.top : ob.bottom;
    const buffer = atrVal * 0.6;
    const sl = bullish ? ob.bottom - buffer : ob.top + buffer;
    const risk = Math.abs(entry - sl);
    if (risk <= 0) continue;

    // Take profit: siguiente nivel de liquidez / swing opuesto
    let tp: number;
    if (bullish) {
      const candidates = swings
        .filter((s) => s.type === 'high' && s.price > entry + risk * 1.2 && s.index <= st.index)
        .map((s) => s.price)
        .sort((a, b) => a - b);
      const liqCandidates = recentLiquidity
        .filter((l) => l.side === 'high' && !l.swept && l.price > entry + risk * 1.2)
        .map((l) => l.price)
        .sort((a, b) => a - b);
      const all = [...new Set([...candidates, ...liqCandidates])];
      tp = all.length > 0 ? all[0] : entry + risk * 2.2;
    } else {
      const candidates = swings
        .filter((s) => s.type === 'low' && s.price < entry - risk * 1.2 && s.index <= st.index)
        .map((s) => s.price)
        .sort((a, b) => b - a);
      const liqCandidates = recentLiquidity
        .filter((l) => l.side === 'low' && !l.swept && l.price < entry - risk * 1.2)
        .map((l) => l.price)
        .sort((a, b) => b - a);
      const all = [...new Set([...candidates, ...liqCandidates])];
      tp = all.length > 0 ? all[0] : entry - risk * 2.2;
    }
    const reward = Math.abs(tp - entry);
    const rr = reward / risk;
    if (rr < 1.2) continue; // demasiado ajustado, sin ventaja

    // Estado del setup respecto al precio actual
    let status: SetupStatus = 'esperando_retest';
    if (bullish) {
      if (price < ob.bottom) status = 'expirada';
      else if (price <= ob.top) status = 'en_zona';
      if (price >= tp) status = 'expirada';
    } else {
      if (price > ob.top) status = 'expirada';
      else if (price >= ob.bottom) status = 'en_zona';
      if (price <= tp) status = 'expirada';
    }

    // Confluencias
    const confluences: string[] = [];
    let score = 0;
    const dirTxt = bullish ? 'alcista' : 'bajista';

    confluences.push(`${st.kind} ${dirTxt} confirmado (ruptura de estructura en ${st.price.toLocaleString('es-EC', { maximumFractionDigits: 4 })})`);
    score += st.kind === 'CHoCH' ? 2 : 1.5;

    confluences.push('Retest del Order Block de origen');
    score += 1.5;

    const emaAligned = bullish ? (e50 ?? 0) > (e200 ?? 0) : (e50 ?? 0) < (e200 ?? 0);
    if (emaAligned) {
      confluences.push(`Tendencia de fondo ${trendLabel} (EMA50 ${bullish ? '>' : '<'} EMA200)`);
      score += 1;
    }

    if (sessions.london || sessions.ny) {
      confluences.push('Sesión de alta liquidez activa (Londres / Nueva York)');
      score += 1;
    }

    const fvgOk = recentFVGs.some(
      (f) => f.direction === st.direction && f.index > st.index - 8 && Math.abs(f.bottom - ob.bottom) < atrVal * 3
    );
    if (fvgOk) {
      confluences.push(`FVG ${dirTxt} de confluencia en la zona`);
      score += 1;
    }

    const sweepOk = recentLiquidity.some((l) => {
      if (!l.swept || l.sweptAt === null) return false;
      if (l.sweptAt > st.index || st.index - l.sweptAt > 18) return false;
      return bullish ? l.side === 'low' : l.side === 'high';
    });
    if (sweepOk) {
      confluences.push('Barrido de liquidez previo (caza de stops)');
      score += 1.5;
    }

    if (rr >= 2) {
      confluences.push('Ratio riesgo/beneficio ≥ 2:1');
      score += 1;
    }

    if (dealingRange) {
      const posTxt = `${dealingRange.positionPct.toFixed(0)}% del rango operativo`;
      if (bullish && dealingRange.zone === 'descuento') {
        confluences.push(`Precio en descuento del rango operativo (${posTxt})`);
        score += 1;
      } else if (!bullish && dealingRange.zone === 'premium') {
        confluences.push(`Precio en premium del rango operativo (${posTxt})`);
        score += 1;
      }
    }

    const grade: Setup['grade'] = score >= 6.5 ? 'A+' : score >= 5 ? 'A' : score >= 3.5 ? 'B' : 'C';

    const zoneTxt = `${ob.bottom.toLocaleString('es-EC', { maximumFractionDigits: 2 })} – ${ob.top.toLocaleString('es-EC', { maximumFractionDigits: 2 })}`;
    setups.push({
      id: `setup-${symbol}-${st.index}-${st.kind}-${st.direction}`,
      symbol,
      direction: bullish ? 'BUY' : 'SELL',
      kind: st.kind,
      entry,
      stopLoss: sl,
      takeProfit: tp,
      rr,
      grade,
      score,
      confluences,
      index: st.index,
      time: st.time,
      zoneTop: ob.top,
      zoneBottom: ob.bottom,
      price,
      status,
      reason: `${st.kind} ${dirTxt} confirmado; el precio ${
        status === 'en_zona' ? 'está operando dentro del' : status === 'esperando_retest' ? 'aún no regresa al' : 'ya rompió el'
      } Order Block ${zoneTxt}. ${confluences.length} confluencias detectadas.`,
      ageBars: n - 1 - st.index,
    });
  }

  return {
    candles,
    ema50,
    ema200,
    swings,
    structures,
    orderBlocks: recentOBs,
    fvgs: recentFVGs,
    liquidity: recentLiquidity,
    setups,
    trend: trendLabel,
    dealingRange,
    atr: atrVal,
    price,
    lastIndex: n - 1,
  };
}
