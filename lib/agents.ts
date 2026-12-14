// ============================================================
// Agentes de IA para el SMC Agent (solo backend):
//  - Asesor Estructural: aconseja el momento de comprar/vender
//  - Gestor de Riesgo: mide lo arriesgado que se pone la cuenta
//    y activa un freno de emergencia en el bot si hace falta
//  - Analista Macro: interpreta VIX, DXY, tasas, Miedo/Avaricia
//    y titulares de noticias
// Usa z-ai-web-dev-sdk con respaldo heurístico si la IA falla.
// ============================================================

import ZAI from 'z-ai-web-dev-sdk';
import { analyzeMarket } from './smc';
import { getCandles } from './data';
import { getMarketContext } from './context';
import { symbolById } from './symbols';
import { getBot, botSetGuard } from './bot';
import type { BotState } from './bot-types';
import type { AdvisorOutput, RiskOutput, MacroOutput, DictamenOutput, MtfBias, AgentResult } from './agent-types';

export type { AdvisorOutput, RiskOutput, MacroOutput, DictamenOutput, MtfBias, AgentResult };

const CACHE_TTL = 4 * 60000;
const agentCache = new Map<string, { ts: number; result: AgentResult<unknown> }>();

// ---------- Contexto compartido para los agentes ----------

async function buildContext(symbolId: string, tf = '15m') {
  const sym = symbolById(symbolId);
  const [candleRes, c1h, c4h, ctx] = await Promise.all([
    getCandles(symbolId, tf, 420),
    getCandles(symbolId, '1h', 320),
    getCandles(symbolId, '4h', 320),
    getMarketContext(symbolId),
  ]);
  const an = analyzeMarket(candleRes.candles, symbolId);
  const an1h = analyzeMarket(c1h.candles, symbolId);
  const an4h = analyzeMarket(c4h.candles, symbolId);
  const bot = getBot().state as BotState;

  const recentStructures = an.structures.slice(-4).map((s) => ({
    tipo: s.kind,
    direccion: s.direction === 'bullish' ? 'alcista' : 'bajista',
    nivel: Number(s.price.toFixed(sym.decimals)),
    hace_velas: an.candles.length - 1 - s.index,
  }));

  const positions = bot.positions.map((p) => ({
    simbolo: p.symbol,
    direccion: p.direction,
    entrada: Number(p.entry.toFixed(sym.decimals)),
    actual: Number(p.lastPrice.toFixed(sym.decimals)),
    sl: Number(p.sl.toFixed(sym.decimals)),
    tp: Number(p.tp.toFixed(sym.decimals)),
    pnl_flotante: Number(((p.lastPrice - p.entry) * p.size * (p.direction === 'BUY' ? 1 : -1)).toFixed(2)),
  }));

  const lastTrades = bot.history.slice(-5).map((t) => ({
    simbolo: t.symbol,
    resultado: t.result,
    pnl: Number(t.pnl.toFixed(2)),
    salida: t.reason,
  }));

  return {
    activo: `${sym.id} (${sym.name})`,
    marco_tiempo: tf,
    precio_actual: Number(an.price.toFixed(sym.decimals)),
    tendencia: an.trend,
    atr: Number(an.atr.toFixed(sym.decimals)),
    estructura_reciente: recentStructures,
    setups: an.setups.slice(0, 2).map((s) => ({
      direccion: s.direction,
      calificacion: s.grade,
      estado: s.status,
      entrada: Number(s.entry.toFixed(sym.decimals)),
      sl: Number(s.stopLoss.toFixed(sym.decimals)),
      tp: Number(s.takeProfit.toFixed(sym.decimals)),
      rr: Number(s.rr.toFixed(2)),
      confluencias: s.confluences,
    })),
    liquidez: an.liquidity.slice(-5).map((l) => ({
      tipo: l.side === 'high' ? 'EQH' : 'EQL',
      precio: Number(l.price.toFixed(sym.decimals)),
      barrida: l.swept,
    })),
    fvgs: an.fvgs.slice(-4).map((f) => ({ direccion: f.direction, rellenado: f.filled })),
    bot: {
      corriendo: bot.running,
      balance: Number(bot.balance.toFixed(2)),
      posiciones_abiertas: positions,
      historial_reciente: lastTrades,
      win_rate: Number(bot.stats.winRate.toFixed(1)),
      pnl_total: Number(bot.stats.pnlTotal.toFixed(2)),
      riesgo_por_operacion_pct: bot.config.riskPct,
      max_posiciones: bot.config.maxTotalPositions,
      posiciones_activas: bot.positions.length,
      riesgo_usado_pct: bot.config.riskPct,
      drawdown_abierto_pct: Number(
        (((Math.min(...[...bot.equityCurve.slice(-60).map((e) => e.e)]) - Math.max(...[...bot.equityCurve.slice(-60).map((e) => e.e)])) / 10000) * 100).toFixed(2)
      ),
    },
    sesgo_multitemporal: { m1h: an1h.trend, m4h: an4h.trend },
    zona_precio: an.dealingRange
      ? { zona: an.dealingRange.zone, posicion_pct: Math.round(an.dealingRange.positionPct) }
      : null,
    eventos_alto_impacto: ctx.calendar.slice(0, 3).map((e) => ({
      titulo: e.title,
      moneda: e.currency,
      en_horas: Math.max(0, Math.round(e.hoursUntil)),
    })),
    contexto_mercado: {
      miedo_avaricia: ctx.fearGreed
        ? { valor: ctx.fearGreed.value, clasificacion: ctx.fearGreed.labelEs }
        : null,
      macro: ctx.macro.map((m) => ({ id: m.id, nombre: m.name, precio: Number(m.price.toFixed(2)), cambio_pct: Number(m.changePct.toFixed(2)) })),
      noticias: ctx.news.slice(0, 6).map((n) => n.title),
    },
  };
}

// ---------- Llamada al LLM con reintentos ----------

// Cola para no saturar la API del LLM (evita 429 por llamadas concurrentes)
let llmQueue: Promise<unknown> = Promise.resolve();
function enCola<T>(fn: () => Promise<T>): Promise<T> {
  const p = llmQueue.then(fn, fn);
  llmQueue = p.catch(() => undefined);
  return p;
}

async function llmJson(system: string, user: string, timeoutMs = 45000): Promise<Record<string, unknown> | null> {
  return enCola(async () => {
    for (let attempt = 1; attempt <= 3; attempt++) {
      try {
        const zai = await ZAI.create();
        const completion = (await Promise.race([
          zai.chat.completions.create({
            messages: [
              { role: 'assistant', content: system },
              { role: 'user', content: user },
            ],
            thinking: { type: 'disabled' },
          }),
          new Promise((_, rej) => setTimeout(() => rej(new Error('timeout LLM')), timeoutMs)),
        ])) as { choices?: { message?: { content?: string } }[] };
        const text = completion?.choices?.[0]?.message?.content ?? '';
        const clean = text.replace(/```json/gi, '').replace(/```/g, '').trim();
        const start = clean.indexOf('{');
        const end = clean.lastIndexOf('}');
        if (start === -1 || end === -1) throw new Error('sin JSON en la respuesta');
        return JSON.parse(clean.slice(start, end + 1));
      } catch (e) {
        const msg = e instanceof Error ? e.message : String(e);
        if (attempt === 3) {
          console.error('[agents] LLM falló tras 3 intentos:', msg);
          return null;
        }
        // 429 / límite de peticiones: espera más larga
        await new Promise((r) => setTimeout(r, msg.includes('429') ? 6000 : 1200));
      }
    }
    return null;
  });
}

// ---------- Fallbacks heurísticos ----------

function heuristicAdvisor(ctx: Awaited<ReturnType<typeof buildContext>>): AdvisorOutput {
  const s = ctx.setups[0];
  const alineado = ctx.tendencia === 'alcista';
  if (s && (s.calificacion === 'A+' || s.calificacion === 'A') && s.estado === 'en_zona') {
    const comprar = s.direccion === 'BUY';
    return {
      momento: comprar ? 'COMPRAR' : 'VENDER',
      confianza: Math.min(92, 55 + s.rr * 10 + s.confluencias.length * 3),
      resumen: `Setup ${s.calificacion} ${comprar ? 'de compra' : 'de venta'} activo dentro de la zona de entrada con R/B ${s.rr.toFixed(1)}:1 y ${s.confluencias.length} confluencias.`,
      razones: s.confluencias.slice(0, 3),
      nota_risk: ctx.tendencia === (comprar ? 'alcista' : 'bajista')
        ? 'La tendencia de fondo acompaña la operación.'
        : 'Ojo: la tendencia de fondo NO acompaña; reduce tamaño.',
    };
  }
  return {
    momento: 'ESPERAR',
    confianza: 55 + (alineado ? 8 : 0) + (ctx.setups.length ? 5 : 0),
    resumen: s
      ? `Hay un setup ${s.calificacion} pero el precio aún no regresa a la zona (${s.estado.replace('_', ' ')}). No forzar la entrada.`
      : 'No hay setups válidos ahora mismo: la mejor operación suele ser no operar.',
    razones: ['Sin retest de Order Block en zona', alineado ? 'Tendencia de fondo alcista' : 'Tendencia de fondo no clara'],
    nota_risk: 'Mantén el capital a la espera de estructura confirmada.',
  };
}

function heuristicRisk(ctx: Awaited<ReturnType<typeof buildContext>>): RiskOutput {
  let score = 25;
  const notas: string[] = [];
  const pnlFlot = ctx.bot.posiciones_abiertas.reduce((a, p) => a + p.pnl_flotante, 0);
  if (pnlFlot < -300) {
    score += 20;
    notas.push('Pérdida flotante relevante en posiciones abiertas');
  } else if (pnlFlot < -100) score += 10;
  const lossesSeguidos = (() => {
    let c = 0;
    for (const t of [...ctx.bot.historial_reciente].reverse()) {
      if (t.resultado === 'LOSS') c++;
      else break;
    }
    return c;
  })();
  if (lossesSeguidos >= 3) {
    score += 20;
    notas.push(`${lossesSeguidos} pérdidas consecutivas recientes`);
  } else if (lossesSeguidos === 2) score += 10;
  const vix = ctx.contexto_mercado.macro.find((m) => m.id === 'VIX');
  if (vix && vix.precio > 25) {
    score += 15;
    notas.push(`VIX alto (${vix.precio.toFixed(1)}): volatilidad elevada`);
  }
  const fg = ctx.contexto_mercado.miedo_avaricia;
  if (fg && (fg.valor <= 10 || fg.valor >= 90)) {
    score += 10;
    notas.push(`Sentimiento extremo del mercado (${fg.clasificacion})`);
  }
  const ev = ctx.eventos_alto_impacto?.[0];
  if (ev && ev.en_horas <= 6) {
    score += 18;
    notas.push(`Evento de alto impacto (${ev.moneda}) en ~${ev.en_horas}h: ${ev.titulo}`);
  } else if (ev && ev.en_horas <= 24) {
    score += 10;
    notas.push(`Evento de alto impacto (${ev.moneda}) en ~${ev.en_horas}h: ${ev.titulo}`);
  }
  if (ctx.bot.posiciones_activas >= ctx.bot.max_posiciones) {
    score += 10;
    notas.push('Cartera de posiciones al máximo');
  }
  score = Math.max(5, Math.min(100, score));
  const nivel = score >= 85 ? 'EXTREMO' : score >= 65 ? 'ALTO' : score >= 40 ? 'MEDIO' : 'BAJO';
  return {
    nivel_riesgo: nivel,
    score,
    resumen:
      nivel === 'EXTREMO'
        ? 'Riesgo extremo: conviene pausar nuevas entradas y proteger el capital.'
        : nivel === 'ALTO'
          ? 'Riesgo elevado: reduce el tamaño de las nuevas operaciones.'
          : nivel === 'MEDIO'
            ? 'Riesgo moderado: mantener gestión estándar con vigilancia.'
            : 'Riesgo contenido: condiciones normales para operar el plan.',
    recomendaciones: notas.length ? notas : ['Sin señales de estrés: mantén la disciplina del 1% de riesgo'],
    freno_activado: false,
  };
}

function heuristicMacro(ctx: Awaited<ReturnType<typeof buildContext>>): MacroOutput {
  const get = (id: string) => ctx.contexto_mercado.macro.find((m) => m.id === id);
  const dxy = get('DXY');
  const vix = get('VIX');
  const puntos: string[] = [];
  let sesgo: MacroOutput['sesgo'] = 'NEUTRAL';
  if (ctx.activo.startsWith('XAU')) {
    if (dxy && dxy.cambio_pct < -0.2) {
      sesgo = 'ALCISTA';
      puntos.push(`El dólar se debilita (DXY ${dxy.cambio_pct.toFixed(2)}%): suele impulsar el oro.`);
    } else if (dxy && dxy.cambio_pct > 0.2) {
      sesgo = 'BAJISTA';
      puntos.push(`El dólar se fortalece (DXY ${dxy.cambio_pct.toFixed(2)}%): presión sobre el oro.`);
    }
  }
  if (vix) {
    puntos.push(
      vix.precio > 25
        ? `VIX ${vix.precio.toFixed(1)}: volatilidad alta, movimientos amplios y stops frágiles.`
        : `VIX ${vix.precio.toFixed(1)}: volatilidad contenida.`
    );
  }
  const fg = ctx.contexto_mercado.miedo_avaricia;
  if (fg) puntos.push(`Índice Miedo y Avaricia en ${fg.valor} (${fg.clasificacion}).`);
  const mtf = ctx.sesgo_multitemporal;
  if (mtf) puntos.push(`Sesgo multitemporal: 1h ${mtf.m1h} · 4h ${mtf.m4h}.`);
  const ev = ctx.eventos_alto_impacto?.[0];
  if (ev) puntos.push(`Próximo evento de alto impacto: ${ev.titulo} (${ev.moneda}) en ~${ev.en_horas}h.`);
  if (ctx.contexto_mercado.noticias.length) {
    puntos.push(`${ctx.contexto_mercado.noticias.length} titulares recientes cargados para ${ctx.activo}.`);
  }
  return { sesgo, resumen: `Sesgo macro ${sesgo.toLowerCase()} para ${ctx.activo} según las APIs gratuitas disponibles.`, puntos };
}

// ---------- Ejecución de cada agente ----------

async function runAdvisor(symbolId: string, tf: string): Promise<AgentResult<AdvisorOutput>> {
  const ctx = await buildContext(symbolId, tf);
  const sys =
    'Eres el Asesor Estructural de un sistema de trading Smart Money Concepts. Recibes análisis técnico (BOS/CHoCH, Order Blocks, FVG, liquidez) y el estado de la cuenta. Tu trabajo: aconsejar el momento de operar. Responde EXCLUSIVAMENTE con JSON válido, sin markdown, con este esquema: {"momento":"COMPRAR|VENDER|ESPERAR","confianza":0-100,"resumen":"máx 2 frases en español","razones":["máx 3 razones cortas en español"],"nota_risk":"1 frase sobre el riesgo de la idea en español"}. Sé conservador: si no hay confluencia clara responde ESPERAR.';
  const out = await llmJson(sys, JSON.stringify(ctx));
  if (out && out.momento) {
    const momento = ['COMPRAR', 'VENDER', 'ESPERAR'].includes(String(out.momento)) ? (out.momento as AdvisorOutput['momento']) : 'ESPERAR';
    return {
      agent: 'advisor',
      symbol: symbolId,
      ok: true,
      fallback: false,
      updatedAt: Date.now(),
      data: {
        momento,
        confianza: Math.max(0, Math.min(100, Number(out.confianza) || 50)),
        resumen: String(out.resumen ?? ''),
        razones: Array.isArray(out.razones) ? out.razones.slice(0, 3).map(String) : [],
        nota_risk: String(out.nota_risk ?? ''),
      },
    };
  }
  return { agent: 'advisor', symbol: symbolId, ok: true, fallback: true, updatedAt: Date.now(), data: heuristicAdvisor(ctx) };
}

async function runRisk(symbolId: string, tf: string): Promise<AgentResult<RiskOutput>> {
  const ctx = await buildContext(symbolId, tf);
  const sys =
    'Eres el Gestor de Riesgo de una cuenta de trading (simulación) con Smart Money Concepts. Evaluas cuán arriesgada está la situación: pérdidas flotantes, rachas de pérdidas, volatilidad (VIX), sentimiento extremo y sobreexposición. Responde EXCLUSIVAMENTE con JSON válido, sin markdown: {"nivel_riesgo":"BAJO|MEDIO|ALTO|EXTREMO","score":0-100,"resumen":"máx 2 frases en español","recomendaciones":["máx 3 recomendaciones accionables en español"]}. Score >=85 significa frenar nuevas entradas inmediatamente.';
  const out = await llmJson(sys, JSON.stringify(ctx));
  let data: RiskOutput;
  let fallback = false;
  if (out && out.nivel_riesgo && ['BAJO', 'MEDIO', 'ALTO', 'EXTREMO'].includes(String(out.nivel_riesgo))) {
    data = {
      nivel_riesgo: out.nivel_riesgo as RiskOutput['nivel_riesgo'],
      score: Math.max(0, Math.min(100, Number(out.score) || 40)),
      resumen: String(out.resumen ?? ''),
      recomendaciones: Array.isArray(out.recomendaciones) ? out.recomendaciones.slice(0, 3).map(String) : [],
      freno_activado: false,
    };
  } else {
    fallback = true;
    data = heuristicRisk(ctx);
  }
  // Freno de emergencia automático del bot
  const shouldBrake = data.score >= 85;
  const shouldRelease = data.score < 70;
  const bot = getBot().state as BotState;
  if (shouldBrake && !bot.guardActive) {
    data.freno_activado = true;
    botSetGuard(true, `Gestor de Riesgo IA: score ${data.score}/100 (${data.nivel_riesgo}). Freno automático de nuevas entradas activado.`);
  } else if (shouldRelease && bot.guardActive) {
    botSetGuard(false, `Gestor de Riesgo IA: score ${data.score}/100 (${data.nivel_riesgo}). Freno liberado, se reanudan nuevas entradas.`);
  }
  return { agent: 'risk', symbol: symbolId, ok: true, fallback, updatedAt: Date.now(), data };
}

async function runMacro(symbolId: string, tf: string): Promise<AgentResult<MacroOutput>> {
  const ctx = await buildContext(symbolId, tf);
  const sys =
    'Eres un Analista Macro para traders. Recibes VIX, índice del dólar, tasas USA, Miedo y Avaricia, noticias en español y el activo que opera el usuario. Responde EXCLUSIVAMENTE con JSON válido, sin markdown: {"sesgo":"ALCISTA|BAJISTA|NEUTRAL","resumen":"máx 2 frases en español","puntos":["máx 4 puntos cortos en español interpretando los datos"]}.';
  const out = await llmJson(sys, JSON.stringify(ctx));
  if (out && out.sesgo && ['ALCISTA', 'BAJISTA', 'NEUTRAL'].includes(String(out.sesgo))) {
    return {
      agent: 'macro',
      symbol: symbolId,
      ok: true,
      fallback: false,
      updatedAt: Date.now(),
      data: {
        sesgo: out.sesgo as MacroOutput['sesgo'],
        resumen: String(out.resumen ?? ''),
        puntos: Array.isArray(out.puntos) ? out.puntos.slice(0, 4).map(String) : [],
      },
    };
  }
  return { agent: 'macro', symbol: symbolId, ok: true, fallback: true, updatedAt: Date.now(), data: heuristicMacro(ctx) };
}

// ---------- Dictamen del Comité (sintetizador) ----------

async function runDictamen(symbolId: string, tf: string): Promise<AgentResult<DictamenOutput>> {
  const ctx = await buildContext(symbolId, tf);
  const [adv, risk, mac] = await Promise.all([
    getAgent('advisor', symbolId, tf),
    getAgent('risk', symbolId, tf),
    getAgent('macro', symbolId, tf),
  ]);
  const advData = (adv.data ?? null) as AdvisorOutput | null;
  const riskData = (risk.data ?? null) as RiskOutput | null;
  const macData = (mac.data ?? null) as MacroOutput | null;
  const sys =
    'Eres el presidente del comité de trading de un sistema Smart Money Concepts. Recibes el contexto del mercado y los veredictos de tres agentes: Asesor Estructural (momento de operar), Gestor de Riesgo (nivel de riesgo de la cuenta) y Analista Macro (sesgo macro). Sintetiza UN dictamen final en español de 3 a 5 frases que incluya: la decisión clara (COMPRAR/VENDER/ESPERAR), si conviene entrar de inmediato o esperar confirmación, el tamaño de posición sugerido según el riesgo (tamaño completo / la mitad / mínimo / no operar) y qué invalidaría la idea. Responde EXCLUSIVAMENTE con JSON válido, sin markdown: {"decision":"COMPRAR|VENDER|ESPERAR","texto":"dictamen en español"}. Si el riesgo es EXTREMO o ALTO, sé conservador.';
  const user = JSON.stringify({
    contexto: ctx,
    veredictos: { asesor_estructural: advData, gestor_riesgo: riskData, analista_macro: macData },
  });
  const out = await llmJson(sys, user);
  if (out && out.texto) {
    const decision = ['COMPRAR', 'VENDER', 'ESPERAR'].includes(String(out.decision))
      ? (out.decision as DictamenOutput['decision'])
      : 'ESPERAR';
    return {
      agent: 'dictamen',
      symbol: symbolId,
      ok: true,
      fallback: false,
      updatedAt: Date.now(),
      data: { decision, texto: String(out.texto) },
    };
  }
  // Respaldo determinista: sintetiza los tres veredictos sin LLM
  const decision = advData?.momento ?? 'ESPERAR';
  const tamano = !riskData
    ? 'tamaño estándar'
    : riskData.score >= 85
      ? 'no operar; protege el capital'
      : riskData.score >= 65
        ? 'tamaño mínimo (0.5% de riesgo)'
        : riskData.score >= 40
          ? 'la mitad del tamaño habitual'
          : 'tamaño completo';
  const invalidacion = ctx.setups[0]
    ? `un cierre más allá del stop (${ctx.setups[0].sl}) invalidaría el escenario`
    : 'un BOS contrario en el marco de tiempo actual invalidaría el escenario';
  const texto = [
    decision === 'ESPERAR'
      ? 'El comité recomienda mantenerse al margen hasta que aparezca confluencia clara entre estructura y riesgo.'
      : `El comité apoya la idea de ${decision.toLowerCase()} con ${Math.round(advData?.confianza ?? 50)}% de confianza del Asesor Estructural.`,
    riskData?.resumen ?? '',
    `Gestión sugerida: ${tamano}.`,
    macData?.resumen ?? '',
    `Invalidación: ${invalidacion}.`,
  ]
    .filter(Boolean)
    .join(' ');
  return { agent: 'dictamen', symbol: symbolId, ok: true, fallback: true, updatedAt: Date.now(), data: { decision, texto } };
}

// ---------- API pública con caché ----------

export async function getAgent(
  agent: 'advisor' | 'risk' | 'macro' | 'dictamen',
  symbolId: string,
  tf = '15m',
  refresh = false
): Promise<AgentResult<unknown>> {
  const key = `${agent}:${symbolId}:${tf}`;
  if (!refresh) {
    const hit = agentCache.get(key);
    if (hit && Date.now() - hit.ts < CACHE_TTL) return hit.result;
  }
  let result: AgentResult<unknown>;
  try {
    if (agent === 'advisor') result = await runAdvisor(symbolId, tf);
    else if (agent === 'risk') result = await runRisk(symbolId, tf);
    else if (agent === 'dictamen') result = await runDictamen(symbolId, tf);
    else result = await runMacro(symbolId, tf);
  } catch (e) {
    result = {
      agent,
      symbol: symbolId,
      ok: false,
      fallback: false,
      updatedAt: Date.now(),
      data: null,
      error: e instanceof Error ? e.message : 'error desconocido',
    };
  }
  agentCache.set(key, { ts: Date.now(), result });
  return result;
}

export async function getAllAgents(symbolId: string, tf = '15m', refresh = false) {
  const [advisor, risk, macro] = await Promise.all([
    getAgent('advisor', symbolId, tf, refresh),
    getAgent('risk', symbolId, tf, refresh),
    getAgent('macro', symbolId, tf, refresh),
  ]);
  // Sesgo multitemporal para la UI (1h y 4h)
  let mtf: MtfBias | null = null;
  try {
    const [c1, c4] = await Promise.all([getCandles(symbolId, '1h', 320), getCandles(symbolId, '4h', 320)]);
    mtf = { h1: analyzeMarket(c1.candles, symbolId).trend, h4: analyzeMarket(c4.candles, symbolId).trend };
  } catch {
    mtf = null;
  }
  return { advisor, risk, macro, mtf };
}
