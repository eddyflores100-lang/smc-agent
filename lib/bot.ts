// ============================================================
// Agente de trading SMC — auto-ejecución en cuenta de simulación
// El agente cicla cada 20 segundos: analiza los pares habilitados
// con el motor SMC, verifica SL/TP de posiciones abiertas y abre
// nuevas operaciones cuando una señal de alta calificación está
// dentro de la zona de entrada. El estado se persiste en disco.
// ============================================================

import fs from 'fs';
import path from 'path';
import { analyzeMarket, Setup, marketSessions } from './smc';
import { getCandles } from './data';
import { SYMBOLS, symbolById } from './symbols';
import type { Position, Trade, LogEntry, BotConfig, BotState } from './bot-types';

export type { Position, Trade, LogEntry, BotConfig, BotState };

const DEFAULT_CONFIG: BotConfig = {
  riskPct: 1,
  minGrade: 'A',
  maxTotalPositions: 6,
  cooldownMin: 12,
  timeframe: '15m',
  enabledSymbols: SYMBOLS.map((s) => s.id),
};

const INITIAL_BALANCE = 10000;
const DATA_FILE = path.join(process.cwd(), 'data', 'bot-state.json');

interface BotRuntime {
  state: BotState;
  timer: ReturnType<typeof setInterval> | null;
  cycling: boolean;
}

declare global {
  // eslint-disable-next-line no-var
  var __smcBot: BotRuntime | undefined;
}

function defaultState(): BotState {
  return {
    running: false,
    guardActive: false,
    guardReason: null,
    balance: INITIAL_BALANCE,
    positions: [],
    history: [],
    logs: [
      {
        t: Date.now(),
        level: 'info',
        msg: 'Agente SMC inicializado con cuenta de simulación de $10.000. Pulsa Iniciar para operar.',
      },
    ],
    config: { ...DEFAULT_CONFIG, enabledSymbols: [...DEFAULT_CONFIG.enabledSymbols] },
    cooldownUntil: {},
    equityCurve: [{ t: Date.now(), e: INITIAL_BALANCE }],
    stats: { wins: 0, losses: 0, winRate: 0, pnlTotal: 0, bestPnl: 0, worstPnl: 0 },
    lastCycle: 0,
    dataSources: {},
    startedAt: null,
  };
}

function loadState(): BotState {
  try {
    const raw = fs.readFileSync(DATA_FILE, 'utf8');
    const st = JSON.parse(raw) as BotState;
    if (st && typeof st.balance === 'number' && st.config) {
      st.config = { ...DEFAULT_CONFIG, ...st.config };
      st.guardActive = st.guardActive ?? false;
      st.guardReason = st.guardReason ?? null;
      return st;
    }
  } catch {
    /* primera ejecución */
  }
  return defaultState();
}

function saveState(st: BotState) {
  try {
    fs.mkdirSync(path.dirname(DATA_FILE), { recursive: true });
    const clean = { ...st, positions: st.positions, history: st.history.slice(-120), logs: st.logs.slice(-160) };
    fs.writeFileSync(DATA_FILE, JSON.stringify(clean));
  } catch {
    /* best effort */
  }
}

function log(st: BotState, level: LogEntry['level'], msg: string) {
  st.logs.push({ t: Date.now(), level, msg });
  if (st.logs.length > 200) st.logs.splice(0, st.logs.length - 200);
}

function refreshStats(st: BotState) {
  const wins = st.history.filter((h) => h.result === 'WIN').length;
  const losses = st.history.filter((h) => h.result === 'LOSS').length;
  const total = wins + losses;
  st.stats.wins = wins;
  st.stats.losses = losses;
  st.stats.winRate = total > 0 ? (wins / total) * 100 : 0;
  st.stats.pnlTotal = st.history.reduce((a, h) => a + h.pnl, 0);
  st.stats.bestPnl = st.history.reduce((a, h) => Math.max(a, h.pnl), 0);
  st.stats.worstPnl = st.history.reduce((a, h) => Math.min(a, h.pnl), 0);
}

function equity(st: BotState): number {
  return st.balance + st.positions.reduce((a, p) => a + (p.lastPrice - p.entry) * p.size * (p.direction === 'BUY' ? 1 : -1), 0);
}

function gradeOk(grade: string, min: 'A+' | 'A' | 'B'): boolean {
  const order = { 'A+': 3, A: 2, B: 1, C: 0 };
  return (order[grade as keyof typeof order] ?? 0) >= order[min];
}

// Ciclo principal del agente
async function cycle(rt: BotRuntime) {
  if (rt.cycling) return;
  rt.cycling = true;
  const st = rt.state;
  try {
    const tf = st.config.timeframe;
    for (const symId of st.config.enabledSymbols) {
      const sym = symbolById(symId);
      let data;
      try {
        data = await getCandles(symId, tf, 420);
      } catch {
        continue;
      }
      st.dataSources[symId] = data.source;
      // Never open or settle a paper position using generated fallback candles.
      if (data.source !== 'yahoo') continue;
      const an = analyzeMarket(data.candles, symId);
      const last = data.candles[data.candles.length - 1];

      // 1) Gestionar posiciones abiertas: SL / TP con la última vela
      for (const p of [...st.positions]) {
        if (p.symbol !== symId) continue;
        p.lastPrice = last.close;
        let exit: number | null = null;
        let reason: 'TP' | 'SL' | null = null;
        if (p.direction === 'BUY') {
          if (last.low <= p.sl) {
            exit = p.sl;
            reason = 'SL';
          } else if (last.high >= p.tp) {
            exit = p.tp;
            reason = 'TP';
          }
        } else {
          if (last.high >= p.sl) {
            exit = p.sl;
            reason = 'SL';
          } else if (last.low <= p.tp) {
            exit = p.tp;
            reason = 'TP';
          }
        }
        if (exit !== null && reason) {
          const dirMul = p.direction === 'BUY' ? 1 : -1;
          const pnl = (exit - p.entry) * p.size * dirMul;
          st.balance += pnl;
          st.positions = st.positions.filter((x) => x.id !== p.id);
          st.history.push({
            id: p.id,
            symbol: p.symbol,
            direction: p.direction,
            size: p.size,
            entry: p.entry,
            exit,
            sl: p.sl,
            tp: p.tp,
            pnl,
            openedAt: p.openedAt,
            closedAt: Date.now(),
            result: pnl >= 0 ? 'WIN' : 'LOSS',
            reason,
            grade: p.grade,
            rr: p.rr,
            confluences: p.confluences,
          });
          if (st.history.length > 200) st.history.shift();
          st.cooldownUntil[symId] = Date.now() + st.config.cooldownMin * 60000;
          log(
            st,
            pnl >= 0 ? 'success' : 'warn',
            `${symId} ${p.direction} cerrada por ${reason === 'TP' ? 'Take Profit' : 'Stop Loss'} @ ${exit.toLocaleString('es-EC', { maximumFractionDigits: 4 })} · PnL ${pnl >= 0 ? '+' : '-'}$${Math.abs(pnl).toFixed(2)}`
          );
          refreshStats(st);
        }
      }

      // 2) Buscar nuevas entradas (si el freno de riesgo no está activo)
      if (st.running && !st.guardActive && st.positions.filter((p) => p.symbol === symId).length === 0) {
        const valid = an.setups.filter(
          (s: Setup) => s.status === 'en_zona' && gradeOk(s.grade, st.config.minGrade)
        );
        const setup = valid[0];
        const now = Date.now();
        const cooldownOk = (st.cooldownUntil[symId] ?? 0) < now;
        const totalOk = st.positions.length < st.config.maxTotalPositions;

        if (setup && cooldownOk && totalOk) {
          const riskAmount = (st.balance * st.config.riskPct) / 100;
          const slDist = Math.abs(setup.entry - setup.stopLoss);
          if (slDist > 0 && riskAmount > 1) {
            const size = riskAmount / slDist;
            const entryPrice = last.close;
            // el precio debe seguir en zona al precio actual
            const inZone = entryPrice <= setup.zoneTop && entryPrice >= setup.zoneBottom;
            if (inZone) {
              const dirMul = setup.direction === 'BUY' ? 1 : -1;
              const rr = Math.abs(setup.takeProfit - entryPrice) / slDist;
              const pos: Position = {
                id: `${symId}-${now}`,
                symbol: symId,
                direction: setup.direction,
                size,
                entry: entryPrice,
                sl: setup.stopLoss,
                tp: setup.takeProfit,
                openedAt: now,
                grade: setup.grade,
                kind: setup.kind,
                rr,
                confluences: setup.confluences,
                lastPrice: entryPrice,
              };
              st.positions.push(pos);
              log(
                st,
                'trade',
                `${symId} ${setup.direction} ${setup.grade} abierta @ ${entryPrice.toLocaleString('es-EC', { maximumFractionDigits: 4 })} · SL ${setup.stopLoss.toLocaleString('es-EC', { maximumFractionDigits: 4 })} · TP ${setup.takeProfit.toLocaleString('es-EC', { maximumFractionDigits: 4 })} · ${setup.kind} ${st.config.riskPct}% de riesgo`
              );
            }
          }
        }
      }

      // log de detección (solo cuando hay setups recientes visibles)
      const newest = an.setups[0];
      if (newest && newest.ageBars <= 3) {
        const key = `lastsig-${symId}`;
        const lastSig = st.cooldownUntil[key] ?? 0;
        if (Date.now() - lastSig > 5 * 60000) {
          const sessions = marketSessions(last.time);
          log(
            st,
            'info',
            `${symId}: ${newest.kind} ${newest.direction === 'BUY' ? 'alcista' : 'bajista'} (${newest.grade}) ${newest.status === 'en_zona' ? 'en zona de entrada' : 'esperando retest'} · sesión ${sessions.labels.join(' + ') || 'Asia'}`
          );
          st.cooldownUntil[key] = Date.now();
        }
      }
    }

    // 3) Registrar curva de equity
    const eq = equity(st);
    st.equityCurve.push({ t: Date.now(), e: eq });
    if (st.equityCurve.length > 600) st.equityCurve.shift();
    st.lastCycle = Date.now();
    saveState(st);
  } catch (e) {
    log(st, 'error', `Error en el ciclo del agente: ${e instanceof Error ? e.message : String(e)}`);
  } finally {
    rt.cycling = false;
  }
}

function ensureTimer(rt: BotRuntime) {
  if (rt.timer) return;
  rt.timer = setInterval(() => {
    void cycle(rt);
  }, 20000);
}

// ---------- API pública del bot ----------

export function getBot(): BotRuntime {
  if (!globalThis.__smcBot) {
    const st = loadState();
    const rt: BotRuntime = { state: st, timer: null, cycling: false };
    globalThis.__smcBot = rt;
    if (st.running) ensureTimer(rt);
  }
  const rt = globalThis.__smcBot!;
  // normalización de campos añadidos en versiones posteriores
  rt.state.guardActive = rt.state.guardActive ?? false;
  rt.state.guardReason = rt.state.guardReason ?? null;
  return rt;
}

export function botStart(): BotState {
  const rt = getBot();
  rt.state.running = true;
  if (!rt.state.startedAt) rt.state.startedAt = Date.now();
  log(rt.state, 'success', 'Agente INICIADO: buscará señales A+/A y ejecutará órdenes automáticamente (simulación).');
  ensureTimer(rt);
  void cycle(rt);
  saveState(rt.state);
  return rt.state;
}

export function botStop(): BotState {
  const rt = getBot();
  rt.state.running = false;
  log(rt.state, 'warn', 'Agente DETENIDO: mantiene posiciones abiertas para su seguimiento pero no abre nuevas.');
  saveState(rt.state);
  return rt.state;
}

export function botReset(): BotState {
  const rt = getBot();
  if (rt.timer) {
    clearInterval(rt.timer);
    rt.timer = null;
  }
  rt.state = defaultState();
  rt.state.logs = [{ t: Date.now(), level: 'info', msg: 'Cuenta de simulación reiniciada a $10.000. Historial limpio.' }];
  saveState(rt.state);
  return rt.state;
}

export function botSetConfig(partial: Partial<BotConfig>): BotState {
  const rt = getBot();
  rt.state.config = { ...rt.state.config, ...partial };
  log(rt.state, 'info', `Configuración actualizada: riesgo ${rt.state.config.riskPct}%, calificación mínima ${rt.state.config.minGrade}.`);
  saveState(rt.state);
  return rt.state;
}

export function botSetGuard(active: boolean, reason: string): BotState {
  const rt = getBot();
  if (rt.state.guardActive === active) return rt.state;
  rt.state.guardActive = active;
  rt.state.guardReason = active ? reason : null;
  log(rt.state, active ? 'warn' : 'success', reason);
  saveState(rt.state);
  return rt.state;
}

export async function botTick(): Promise<BotState> {
  const rt = getBot();
  await cycle(rt);
  return rt.state;
}
