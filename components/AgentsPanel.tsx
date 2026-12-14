'use client';

// ============================================================
// Panel de Consejeros IA: Asesor Estructural, Gestor de Riesgo
// (con medidor de riesgo y freno de emergencia) y Analista Macro
// ============================================================

import type { AgentsResponse, AdvisorOutput, RiskOutput, MacroOutput, AgentResult } from '@/lib/agent-types';
import { fmtTimeGq } from '@/lib/format';

interface Props {
  agents: AgentsResponse | null;
  loading: boolean;
  onRefresh: () => void;
}

function momentoClass(m: string): string {
  if (m === 'COMPRAR') return 'mv-buy';
  if (m === 'VENDER') return 'mv-sell';
  return 'mv-wait';
}

function RiskGauge({ score, nivel }: { score: number; nivel: string }) {
  const clamped = Math.max(0, Math.min(100, score));
  const angle = (clamped / 100) * 180 - 90; // -90..90
  const rad = (angle * Math.PI) / 180;
  const r = 34;
  const cx = 42;
  const cy = 40;
  const nx = cx - r * Math.cos(rad + Math.PI / 2) * 0;
  const px = cx + r * Math.sin(rad);
  const py = cy - r * Math.cos(rad);
  const color = clamped >= 85 ? '#f23645' : clamped >= 65 ? '#ff9800' : clamped >= 40 ? '#f0b90b' : '#089981';
  return (
    <div className="gauge">
      <svg width="84" height="48" viewBox="0 0 84 48">
        <path d="M 8 40 A 34 34 0 0 1 76 40" fill="none" stroke="#2a3245" strokeWidth="7" strokeLinecap="round" />
        <path d="M 8 40 A 34 34 0 0 1 76 40" fill="none" stroke={color} strokeWidth="7" strokeLinecap="round"
          strokeDasharray={`${(clamped / 100) * 106.8} 200`} />
        <line x1={cx} y1={cy} x2={px} y2={py} stroke="#d5dbe6" strokeWidth="2" strokeLinecap="round" />
        <circle cx={cx} cy={cy} r="3.5" fill="#d5dbe6" />
      </svg>
      <div className="gauge-val" style={{ color }}>{clamped}</div>
      <div className="gauge-lvl">{nivel}</div>
    </div>
  );
}

function AgentHeader({ title, res, icon }: { title: string; res: AgentResult<unknown> | undefined; icon: string }) {
  return (
    <div className="ag-title">
      <span className="ag-icon">{icon}</span>
      <span>{title}</span>
      {res?.fallback && <span className="ag-fb">heurístico</span>}
      <span className="ag-time">{res ? fmtTimeGq(res.updatedAt / 1000) : ''}</span>
    </div>
  );
}

export default function AgentsPanel({ agents, loading, onRefresh }: Props) {
  const adv = agents?.advisor?.data as AdvisorOutput | null | undefined;
  const risk = agents?.risk?.data as RiskOutput | null | undefined;
  const mac = agents?.macro?.data as MacroOutput | null | undefined;

  return (
    <div className="card">
      <h3>
        <span className="dot on" style={{ background: 'var(--purple)' }} /> Consejeros IA
        <button className="mini-btn" onClick={onRefresh} disabled={loading} title="Volver a consultar a los agentes">
          {loading ? <span className="spinner" /> : 'Actualizar'}
        </button>
      </h3>

      {/* --- Asesor Estructural --- */}
      <div className="agent-box">
        <AgentHeader title="Asesor Estructural" res={agents?.advisor} icon="◆" />
        {adv ? (
          <>
            <div className={`momento ${momentoClass(adv.momento)}`}>{adv.momento}</div>
            <div className="conf-bar">
              <div className="conf-fill" style={{ width: `${adv.confianza}%` }} />
              <span className="conf-txt">Confianza {Math.round(adv.confianza)}%</span>
            </div>
            <p className="ag-res">{adv.resumen}</p>
            {adv.razones.length > 0 && (
              <ul className="setup-conf">
                {adv.razones.map((r, i) => (
                  <li key={i}>{r}</li>
                ))}
              </ul>
            )}
            {adv.nota_risk && <p className="ag-note">{adv.nota_risk}</p>}
          </>
        ) : (
          <div className="none">{loading ? <span className="spinner" /> : 'Sin consejo todavía'}</div>
        )}
      </div>

      {/* --- Gestor de Riesgo --- */}
      <div className="agent-box">
        <AgentHeader title="Gestor de Riesgo" res={agents?.risk} icon="▲" />
        {risk ? (
          <div className="risk-row">
            <RiskGauge score={risk.score} nivel={risk.nivel_riesgo} />
            <div className="risk-body">
              <p className="ag-res">{risk.resumen}</p>
              {risk.recomendaciones.length > 0 && (
                <ul className="setup-conf">
                  {risk.recomendaciones.map((r, i) => (
                    <li key={i}>{r}</li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        ) : (
          <div className="none">{loading ? <span className="spinner" /> : 'Sin análisis de riesgo'}</div>
        )}
      </div>

      {/* --- Analista Macro --- */}
      <div className="agent-box">
        <AgentHeader title="Analista Macro" res={agents?.macro} icon="●" />
        {mac ? (
          <>
            <div className={`momento ${mac.sesgo === 'ALCISTA' ? 'mv-buy' : mac.sesgo === 'BAJISTA' ? 'mv-sell' : 'mv-wait'}`} style={{ fontSize: 11 }}>
              Sesgo {mac.sesgo}
            </div>
            <p className="ag-res">{mac.resumen}</p>
            {mac.puntos.length > 0 && (
              <ul className="setup-conf">
                {mac.puntos.map((r, i) => (
                  <li key={i}>{r}</li>
                ))}
              </ul>
            )}
          </>
        ) : (
          <div className="none">{loading ? <span className="spinner" /> : 'Sin análisis macro'}</div>
        )}
      </div>
    </div>
  );
}
