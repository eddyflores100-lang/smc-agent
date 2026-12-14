'use client';

// ============================================================
// Dictamen del Comité: un cuarto agente que sintetiza los tres
// veredictos (asesor, riesgo y macro) en una decisión final con
// gestión sugerida e invalidación de la idea.
// ============================================================

import type { AgentResult, DictamenOutput } from '@/lib/agent-types';
import { fmtTimeGq } from '@/lib/format';

interface Props {
  dictamen: AgentResult<DictamenOutput> | null;
  loading: boolean;
  onGenerate: () => void;
}

export default function DictamenCard({ dictamen, loading, onGenerate }: Props) {
  const d = dictamen?.data ?? null;
  const decClass = d?.decision === 'COMPRAR' ? 'vb-buy' : d?.decision === 'VENDER' ? 'vb-sell' : 'vb-wait';

  return (
    <div className="card">
      <h3>
        <span className="dot on" style={{ background: 'var(--yellow)' }} /> Dictamen del Comité
        <button
          className="mini-btn"
          onClick={onGenerate}
          disabled={loading}
          title="Sintetiza los tres veredictos en un dictamen final"
        >
          {loading ? <span className="spinner" /> : dictamen ? 'Actualizar' : 'Generar'}
        </button>
      </h3>
      {d && dictamen ? (
        <>
          <div className={`momento ${decClass}`} style={{ fontSize: 11 }}>
            Decisión: {d.decision}
          </div>
          <p className="dictamen-text">{d.texto}</p>
          <div className="ag-time">
            {dictamen.fallback ? 'síntesis local (sin IA)' : 'síntesis IA'} · {fmtTimeGq(dictamen.updatedAt / 1000)}
          </div>
        </>
      ) : (
        <div className="none">
          {loading ? <span className="spinner" /> : 'Pulsa "Generar" para sintetizar los tres veredictos en un dictamen final con gestión sugerida.'}
        </div>
      )}
    </div>
  );
}
