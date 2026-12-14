'use client';

// ============================================================
// Barra de veredicto: la respuesta rápida a "¿compro, vendo o
// espero?" — decisión del Asesor, riesgo de la cuenta, zona del
// rango operativo, sesgo multitemporal y sesgo macro.
// ============================================================

import type { AgentsResponse } from '@/lib/agent-types';
import type { DealingRange } from '@/lib/smc';

interface Props {
  agents: AgentsResponse | null;
  zone: DealingRange | null;
}

function trendClass(t: string): string {
  if (t === 'alcista') return 'vb-trend-up';
  if (t === 'bajista') return 'vb-trend-down';
  return 'vb-trend-flat';
}

function riskClass(score: number): string {
  if (score >= 85) return 'vb-risk-ext';
  if (score >= 65) return 'vb-risk-high';
  if (score >= 40) return 'vb-risk-med';
  return 'vb-risk-low';
}

export default function VerdictBar({ agents, zone }: Props) {
  const adv = agents?.advisor?.data ?? null;
  const risk = agents?.risk?.data ?? null;
  const mac = agents?.macro?.data ?? null;
  const mtf = agents?.mtf ?? null;
  const momento = adv?.momento ?? null;

  return (
    <div className="verdict-bar">
      <span className="vb-label">Veredicto IA</span>
      <span className={`vb-chip vb-big ${momento === 'COMPRAR' ? 'vb-buy' : momento === 'VENDER' ? 'vb-sell' : 'vb-wait'}`}>
        {momento ?? 'Consultando…'}
        {momento && adv ? ` · ${Math.round(adv.confianza)}%` : ''}
      </span>
      {risk && (
        <span className={`vb-chip ${riskClass(risk.score)}`} title="Gestor de Riesgo">
          Riesgo {risk.nivel_riesgo} · {risk.score}/100
        </span>
      )}
      {zone && (
        <span
          className={`vb-chip ${zone.zone === 'premium' ? 'vb-zone-prem' : zone.zone === 'descuento' ? 'vb-zone-disc' : 'vb-wait'}`}
          title="Posición del precio en el rango operativo"
        >
          Zona {zone.zone} · {zone.positionPct.toFixed(0)}%
        </span>
      )}
      {mtf && (
        <span className="vb-chip vb-mtf" title="Sesgo multitemporal">
          1h <b className={trendClass(mtf.h1)}>{mtf.h1}</b> · 4h <b className={trendClass(mtf.h4)}>{mtf.h4}</b>
        </span>
      )}
      {mac && mac.sesgo !== 'NEUTRAL' && (
        <span className={`vb-chip ${mac.sesgo === 'ALCISTA' ? 'vb-zone-disc' : 'vb-zone-prem'}`} title="Analista Macro">
          Macro {mac.sesgo}
        </span>
      )}
      {risk?.freno_activado && <span className="vb-chip vb-brake">FRENO ACTIVO</span>}
    </div>
  );
}
