'use client';

// ============================================================
// SMC Agent — Dashboard principal
// Análisis Smart Money Concepts + agente de auto-ejecución.
// ============================================================

import { useCallback, useEffect, useRef, useState } from 'react';
import CandleChart from '@/components/CandleChart';
import AgentsPanel from '@/components/AgentsPanel';
import ContextCard from '@/components/ContextCard';
import GlossaryModal from '@/components/GlossaryModal';
import VerdictBar from '@/components/VerdictBar';
import DictamenCard from '@/components/DictamenCard';
import { SYMBOLS, TIMEFRAMES } from '@/lib/symbols';
import type { Candle, StructureSignal, OrderBlock, FVG, Liquidity, Setup, DealingRange } from '@/lib/smc';
import type { BotState } from '@/lib/bot-types';
import type { AgentsResponse, MarketContextResponse, DictamenOutput, AgentResult } from '@/lib/agent-types';
import { fmtPrice, fmtMoney, fmtPct, fmtTimeGq, fmtDateTimeGq } from '@/lib/format';

interface PriceItem {
  id: string;
  name: string;
  price: number | null;
  changePct: number;
  decimals: number;
}

interface AnalyzeResponse {
  symbol: string;
  name: string;
  decimals: number;
  timeframe: string;
  source: 'yahoo' | 'demo';
  price: number;
  changePct: number;
  candles: Candle[];
  ema50: (number | null)[];
  ema200: (number | null)[];
  structures: StructureSignal[];
  orderBlocks: OrderBlock[];
  fvgs: FVG[];
  liquidity: Liquidity[];
  setups: Setup[];
  trend: 'alcista' | 'bajista' | 'lateral';
  dealingRange: DealingRange | null;
  atr: number;
}

const emptyAnalyze: AnalyzeResponse | null = null;

export default function Home() {
  const [symbol, setSymbol] = useState('XAUUSD');
  const [tf, setTf] = useState('15m');
  const [an, setAn] = useState<AnalyzeResponse | null>(emptyAnalyze);
  const [prices, setPrices] = useState<PriceItem[]>([]);
  const [bot, setBot] = useState<BotState | null>(null);
  const [busy, setBusy] = useState(false);
  const [agents, setAgents] = useState<AgentsResponse | null>(null);
  const [agentsLoading, setAgentsLoading] = useState(false);
  const [ctx, setCtx] = useState<MarketContextResponse | null>(null);
  const [dictamen, setDictamen] = useState<AgentResult<DictamenOutput> | null>(null);
  const [dictamenLoading, setDictamenLoading] = useState(false);
  const [showGlossary, setShowGlossary] = useState(false);
  const anRef = useRef(an);
  anRef.current = an;

  const loadAnalyze = useCallback(async () => {
    try {
      const res = await fetch(`/api/analyze?symbol=${symbol}&tf=${tf}`, { cache: 'no-store' });
      if (res.ok) setAn(await res.json());
    } catch {
      /* reintenta en el siguiente ciclo */
    }
  }, [symbol, tf]);

  const loadPrices = useCallback(async () => {
    try {
      const res = await fetch('/api/prices', { cache: 'no-store' });
      if (res.ok) {
        const j = await res.json();
        setPrices(j.prices ?? []);
      }
    } catch {
      /* ignora */
    }
  }, []);

  const loadBot = useCallback(async () => {
    try {
      const res = await fetch('/api/bot', { cache: 'no-store' });
      if (res.ok) setBot(await res.json());
    } catch {
      /* ignora */
    }
  }, []);

  useEffect(() => {
    loadAnalyze();
    const t = setInterval(loadAnalyze, 30000);
    return () => clearInterval(t);
  }, [loadAnalyze]);

  useEffect(() => {
    loadPrices();
    const t = setInterval(loadPrices, 25000);
    return () => clearInterval(t);
  }, [loadPrices]);

  useEffect(() => {
    loadBot();
    const t = setInterval(loadBot, 4000);
    return () => clearInterval(t);
  }, [loadBot]);

  const loadAgents = useCallback(
    async (refresh = false) => {
      setAgentsLoading(true);
      try {
        const res = await fetch(`/api/agents?symbol=${symbol}&tf=${tf}${refresh ? '&refresh=1' : ''}`, { cache: 'no-store' });
        if (res.ok) setAgents(await res.json());
      } catch {
        /* reintenta */
      }
      setAgentsLoading(false);
    },
    [symbol, tf]
  );

  const loadContext = useCallback(async () => {
    try {
      const res = await fetch(`/api/context?symbol=${symbol}`, { cache: 'no-store' });
      if (res.ok) setCtx(await res.json());
    } catch {
      /* ignora */
    }
  }, [symbol]);

  useEffect(() => {
    loadAgents(false);
    const t = setInterval(() => loadAgents(true), 300000);
    return () => clearInterval(t);
  }, [loadAgents]);

  const loadDictamen = useCallback(
    async (refresh = false) => {
      setDictamenLoading(true);
      try {
        const res = await fetch(`/api/agents?agent=dictamen&symbol=${symbol}&tf=${tf}${refresh ? '&refresh=1' : ''}`, { cache: 'no-store' });
        if (res.ok) {
          const j = await res.json();
          setDictamen(j.dictamen ?? null);
        }
      } catch {
        /* reintenta con el botón */
      }
      setDictamenLoading(false);
    },
    [symbol, tf]
  );

  useEffect(() => {
    loadDictamen(false);
  }, [loadDictamen]);

  useEffect(() => {
    loadContext();
    const t = setInterval(loadContext, 240000);
    return () => clearInterval(t);
  }, [loadContext]);

  const botAction = async (action: string, config?: Record<string, unknown>) => {
    setBusy(true);
    try {
      const res = await fetch('/api/bot', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, config }),
      });
      if (res.ok) setBot(await res.json());
    } catch {
      /* ignora */
    }
    setBusy(false);
    setTimeout(loadAnalyze, 300);
  };

  const symCfg = SYMBOLS.find((s) => s.id === symbol) ?? SYMBOLS[0];
  const positions = (bot?.positions ?? []).filter((p) => p.symbol === symbol);
  const posAll = bot?.positions ?? [];
  const lastTime = an?.candles.length ? an.candles[an.candles.length - 1].time : 0;
  const sessions = an ? an.setups : [];

  const eq = bot ? bot.balance + posAll.reduce((a, p) => a + (p.lastPrice - p.entry) * p.size * (p.direction === 'BUY' ? 1 : -1), 0) : 0;
  const pnlOpen = eq - (bot?.balance ?? 0);

  return (
    <div className="app">
      {/* ---------- Cabecera ---------- */}
      <header className="header">
        <div className="brand">
          <div className="logo">SM</div>
          <div>
            SMC Agent
            <small>Smart Money Concepts · Bot de trading</small>
          </div>
        </div>

        <div className="symbol-tabs">
          {SYMBOLS.map((s) => {
            const p = prices.find((x) => x.id === s.id);
            const cur = p?.price ?? null;
            return (
              <button
                key={s.id}
                className={`tab ${symbol === s.id ? 'active' : ''}`}
                onClick={() => setSymbol(s.id)}
                title={s.name}
              >
                {s.id}
                <span className="sub">{cur !== null ? fmtPrice(cur, s.decimals) : '···'}</span>
              </button>
            );
          })}
        </div>

        <div className="tf-tabs">
          {TIMEFRAMES.map((t) => (
            <button key={t.id} className={`tab ${tf === t.id ? 'active' : ''}`} onClick={() => setTf(t.id)}>
              {t.label}
            </button>
          ))}
        </div>

        <div className="session-badge">
          <button className="mini-btn" onClick={() => setShowGlossary(true)} title="Glosario de conceptos SMC">? Glosario</button>
          {an && (
            <>
              {['Asia', 'Londres', 'Nueva York'].map((nombre) => {
                const activa =
                  (nombre === 'Asia' && new Date(lastTime * 1000).getUTCHours() >= 23) ||
                  (nombre === 'Asia' && new Date(lastTime * 1000).getUTCHours() < 7) ||
                  (nombre === 'Londres' && new Date(lastTime * 1000).getUTCHours() >= 7 && new Date(lastTime * 1000).getUTCHours() < 16) ||
                  (nombre === 'Nueva York' && new Date(lastTime * 1000).getUTCHours() >= 13 && new Date(lastTime * 1000).getUTCHours() < 20);
                return (
                  <span key={nombre} className={`session-chip ${activa ? 'on' : ''}`}>
                    {nombre}
                  </span>
                );
              })}
            </>
          )}
          <span className="sim-badge">CUENTA DE SIMULACIÓN</span>
        </div>
      </header>

      <VerdictBar agents={agents} zone={an?.dealingRange ?? null} />

      <div className="main">
        {/* ---------- Columna del gráfico ---------- */}
        <div className="chart-col">
          <div className="chart-top">
            <h2>
              {symCfg.id} <span style={{ color: '#8b93a7', fontWeight: 500 }}>· {symCfg.name} · {TIMEFRAMES.find((t) => t.id === tf)?.label}</span>
            </h2>
            {an && (
              <>
                <span className="big-price">{fmtPrice(an.price, an.decimals)}</span>
                <span className={`chg ${an.changePct >= 0 ? 'up' : 'down'}`}>{fmtPct(an.changePct)}</span>
                <span className={`trend-chip ${an.trend}`}>Tendencia {an.trend}</span>
              </>
            )}
            {an?.dealingRange && (
              <span
                className={`zone-chip ${an.dealingRange.zone}`}
                title="Posición del precio en el rango operativo (dealing range)"
              >
                Zona {an.dealingRange.zone} · {an.dealingRange.positionPct.toFixed(0)}%
              </span>
            )}
            {an && (
              <span className="source-chip">
                {an.source === 'yahoo' ? 'Datos: Yahoo Finance' : 'Datos: modo demo'} · {fmtTimeGq(lastTime)} (Guayaquil)
              </span>
            )}
          </div>

          {an ? (
            <CandleChart
              candles={an.candles}
              ema50={an.ema50}
              ema200={an.ema200}
              structures={an.structures}
              orderBlocks={an.orderBlocks}
              fvgs={an.fvgs}
              liquidity={an.liquidity}
              setups={an.setups}
              positions={positions}
              decimals={an.decimals}
              symbolId={symbol}
              dealingRange={an.dealingRange}
            />
          ) : (
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', flex: 1, color: '#8b93a7', gap: 8 }}>
              <span className="spinner" /> Cargando velas y análisis SMC…
            </div>
          )}

          <div className="legend">
            <span className="lg-ob-up">Order Block alcista</span>
            <span className="lg-ob-down">Order Block bajista</span>
            <span className="lg-fvg-up">FVG alcista</span>
            <span className="lg-fvg-down">FVG bajista</span>
            <span className="lg-eqh">Liquidez EQH (barrida = gris)</span>
            <span className="lg-eql">Liquidez EQL</span>
            <span className="lg-ema50">EMA 50</span>
            <span className="lg-ema200">EMA 200</span>
            <span className="lg-zone-prem">Premium</span>
            <span className="lg-zone-disc">Descuento</span>
            <span className="lg-zone-eq">50% equilibrio</span>
          </div>
        </div>

        {/* ---------- Panel lateral ---------- */}
        <aside className="side">
          {/* Consejeros IA */}
          <AgentsPanel agents={agents} loading={agentsLoading} onRefresh={() => loadAgents(true)} />

          {/* Dictamen del Comité (síntesis de los tres agentes) */}
          <DictamenCard dictamen={dictamen} loading={dictamenLoading} onGenerate={() => loadDictamen(true)} />

          {/* Contexto de mercado */}
          <ContextCard ctx={ctx} />

          {/* Agente */}
          <div className="card">
            <h3>
              <span className={`dot ${bot?.running ? 'on' : ''}`} /> Agente de auto-ejecución
              {bot?.guardActive && <span className="guard-badge">FRENO ACTIVO</span>}
            </h3>
            <div className="bot-grid">
              <span className="k">Estado</span>
              <span className={`v ${bot?.running ? 'up' : ''}`}>{bot?.running ? 'ACTIVO' : 'DETENIDO'}</span>
              <span className="k">Balance</span>
              <span className="v">{fmtMoney(bot?.balance ?? 0)}</span>
              <span className="k">Equity</span>
              <span className="v">{fmtMoney(eq)}</span>
              <span className="k">PnL abierto</span>
              <span className={`v ${pnlOpen >= 0 ? 'up' : 'down'}`}>{fmtMoney(pnlOpen)}</span>
              <span className="k">Win rate</span>
              <span className="v">{bot ? `${bot.stats.winRate.toFixed(0)}%` : '—'}</span>
              <span className="k">Operaciones</span>
              <span className="v">{bot ? bot.stats.wins + bot.stats.losses : 0}</span>
              <span className="k">PnL total</span>
              <span className={`v ${(bot?.stats.pnlTotal ?? 0) >= 0 ? 'up' : 'down'}`}>{fmtMoney(bot?.stats.pnlTotal ?? 0)}</span>
              <span className="k">Ciclo</span>
              <span className="v">{bot?.lastCycle ? fmtTimeGq(bot.lastCycle / 1000) : '—'}</span>
            </div>
            <div className="bot-actions">
              {!bot?.running ? (
                <button className="btn start" disabled={busy} onClick={() => botAction('start')}>
                  Iniciar agente
                </button>
              ) : (
                <button className="btn stop" disabled={busy} onClick={() => botAction('stop')}>
                  Detener agente
                </button>
              )}
              <button className="btn ghost" disabled={busy} onClick={() => botAction('reset')}>
                Reiniciar
              </button>
            </div>
            <div className="cfg-row">
              <span className="lbl">Riesgo por operación</span>
              <div className="seg">
                {[0.5, 1, 2].map((r) => (
                  <button
                    key={r}
                    className={bot?.config.riskPct === r ? 'active' : ''}
                    onClick={() => botAction('config', { config: { riskPct: r } })}
                  >
                    {r}%
                  </button>
                ))}
              </div>
            </div>
            <div className="cfg-row">
              <span className="lbl">Calificación mínima</span>
              <div className="seg">
                {(['A+', 'A', 'B'] as const).map((g) => (
                  <button
                    key={g}
                    className={bot?.config.minGrade === g ? 'active' : ''}
                    onClick={() => botAction('config', { config: { minGrade: g } })}
                  >
                    {g}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Posiciones abiertas */}
          <div className="card">
            <h3>Posiciones abiertas ({posAll.length})</h3>
            {posAll.length === 0 && <div className="none">Sin posiciones abiertas</div>}
            {posAll.map((p) => {
              const pnl = (p.lastPrice - p.entry) * p.size * (p.direction === 'BUY' ? 1 : -1);
              return (
                <div className="pos" key={p.id}>
                  <div className="pos-head">
                    <span>{p.symbol}</span>
                    <span className={`side-tag ${p.direction === 'BUY' ? 'buy' : 'sell'}`}>{p.direction === 'BUY' ? 'COMPRA' : 'VENTA'}</span>
                    <span className="grade gAplus" style={{ background: '#5b6472' }}>{p.grade}</span>
                    <span className={`pos-pnl ${pnl >= 0 ? 't-win' : 't-loss'}`}>{fmtMoney(pnl)}</span>
                  </div>
                  <div className="pos-nums">
                    <div>
                      <div className="k">Entrada</div>
                      <div className="v">{fmtPrice(p.entry, decimalsOf(p.symbol))}</div>
                    </div>
                    <div>
                      <div className="k">Actual</div>
                      <div className="v">{fmtPrice(p.lastPrice, decimalsOf(p.symbol))}</div>
                    </div>
                    <div>
                      <div className="k">Stop Loss</div>
                      <div className="v t-loss">{fmtPrice(p.sl, decimalsOf(p.symbol))}</div>
                    </div>
                    <div>
                      <div className="k">Take Profit</div>
                      <div className="v t-win">{fmtPrice(p.tp, decimalsOf(p.symbol))}</div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Señales del motor */}
          <div className="card">
            <h3>Señales del motor · {symbol}</h3>
            {sessions.length === 0 && <div className="none">Sin setups activos ahora mismo</div>}
            {sessions.map((s) => (
              <div className="setup" key={s.id}>
                <div className="setup-head">
                  <span className={`grade ${gradeClass(s.grade)}`}>{s.grade}</span>
                  <span className={`side-tag ${s.direction === 'BUY' ? 'buy' : 'sell'}`}>
                    {s.direction === 'BUY' ? 'COMPRA' : 'VENTA'} · {s.kind}
                  </span>
                  <span className={`setup-status ${s.status === 'en_zona' ? 'st-zona' : s.status === 'esperando_retest' ? 'st-espera' : 'st-expirada'}`}>
                    {s.status === 'en_zona' ? 'En zona de entrada' : s.status === 'esperando_retest' ? 'Esperando retest' : 'Expirada'}
                  </span>
                </div>
                <div className="setup-nums">
                  <div>
                    <div className="k">Entrada</div>
                    <div className="v">{fmtPrice(s.entry, an?.decimals ?? 2)}</div>
                  </div>
                  <div>
                    <div className="k">Stop Loss</div>
                    <div className="v t-loss">{fmtPrice(s.stopLoss, an?.decimals ?? 2)}</div>
                  </div>
                  <div>
                    <div className="k">Take Profit</div>
                    <div className="v t-win">{fmtPrice(s.takeProfit, an?.decimals ?? 2)}</div>
                  </div>
                  <div>
                    <div className="k">R/B</div>
                    <div className="v">{s.rr.toFixed(1)}:1</div>
                  </div>
                </div>
                <ul className="setup-conf">
                  {s.confluences.map((c, i) => (
                    <li key={i}>{c}</li>
                  ))}
                </ul>
              </div>
            ))}
          </div>

          {/* Historial */}
          <div className="card">
            <h3>Historial de operaciones</h3>
            {(bot?.history.length ?? 0) === 0 && <div className="none">Aún no hay operaciones cerradas</div>}
            {bot && bot.history.length > 0 && (
              <table className="hist">
                <thead>
                  <tr>
                    <th>Hora</th>
                    <th>Par</th>
                    <th>Dir</th>
                    <th>Calif</th>
                    <th>Salida</th>
                    <th>PnL</th>
                  </tr>
                </thead>
                <tbody>
                  {[...bot.history].reverse().slice(0, 12).map((t) => (
                    <tr key={t.id}>
                      <td>{fmtDateTimeGq(t.closedAt / 1000)}</td>
                      <td>{t.symbol}</td>
                      <td className={t.direction === 'BUY' ? 't-win' : 't-loss'}>{t.direction === 'BUY' ? 'C' : 'V'}</td>
                      <td>{t.grade}</td>
                      <td>{t.reason === 'TP' ? 'TP' : 'SL'}</td>
                      <td className={t.pnl >= 0 ? 't-win' : 't-loss'}>{fmtMoney(t.pnl)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>

          {/* Registro del agente */}
          <div className="card">
            <h3>Registro del agente</h3>
            <div className="logbox">
              {[...(bot?.logs ?? [])].reverse().map((l, i) => (
                <div className="log-line" key={`${l.t}-${i}`}>
                  <span className="t">{fmtDateTimeGq(l.t / 1000)}</span>
                  <span className={`lv-${l.level}`}>{l.msg}</span>
                </div>
              ))}
              {(bot?.logs.length ?? 0) === 0 && <div className="none">Sin eventos todavía</div>}
            </div>
          </div>
        </aside>
      </div>

      <GlossaryModal open={showGlossary} onClose={() => setShowGlossary(false)} />
      <footer className="footer">
        Herramienta educativa de análisis técnico con cuenta de simulación — las operaciones NO se ejecutan en un broker real. No constituye asesoría
        financiera; el trading conlleva riesgo de pérdida. Para conectar tu broker real (FXCM / MT5) se requieren credenciales API propias.
      </footer>
    </div>
  );
}

function gradeClass(g: string): string {
  if (g === 'A+') return 'gAplus';
  if (g === 'A') return 'gA';
  if (g === 'B') return 'gB';
  return 'gC';
}

function decimalsOf(symbolId: string): number {
  return SYMBOLS.find((s) => s.id === symbolId)?.decimals ?? 2;
}
