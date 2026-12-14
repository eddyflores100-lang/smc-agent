'use client';

// ============================================================
// Contexto de mercado: chips macro (VIX, DXY, US10Y...),
// índice Miedo y Avaricia y titulares de noticias (RSS gratuito)
// ============================================================

import type { MarketContextResponse } from '@/lib/agent-types';
import { fmtPct } from '@/lib/format';

export default function ContextCard({ ctx }: { ctx: MarketContextResponse | null }) {
  const fg = ctx?.fearGreed;
  const fgClass = fg ? (fg.value <= 25 ? 'fg-fear' : fg.value >= 75 ? 'fg-greed' : 'fg-neutral') : '';
  const news = ctx?.news?.slice(0, 4) ?? [];

  return (
    <div className="card">
      <h3>Contexto de mercado</h3>
      <div className="macro-chips">
        {(ctx?.macro ?? []).map((m) => (
          <span key={m.id} className={`macro-chip ${m.changePct >= 0 ? 'up' : 'down'}`} title={m.name}>
            <b>{m.id}</b> {m.id === 'US10Y' ? m.price.toFixed(2) : m.price.toFixed(2)} <i>{fmtPct(m.changePct)}</i>
          </span>
        ))}
        {fg && (
          <span className={`macro-chip fg ${fgClass}`} title="Índice Miedo y Avaricia (cripto, alternative.me)">
            M&A {fg.value} · {fg.labelEs}
          </span>
        )}
      </div>
      {news.length > 0 && (
        <div className="news-list">
          {news.map((n, i) => (
            <div className="news-item" key={i}>
              <span className="news-dot" /> {n.title}
            </div>
          ))}
        </div>
      )}
      {!ctx && <div className="none">Cargando contexto…</div>}
    </div>
  );
}
