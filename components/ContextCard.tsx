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
  const events = (ctx?.calendar ?? []).slice(0, 4);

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
      {events.length > 0 && (
        <div className="cal-list">
          <div className="cal-title">Eventos de alto impacto · próximas 48h</div>
          {events.map((e, i) => (
            <div className="cal-event" key={i}>
              <span className="cal-cur">{e.currency}</span>
              <span className="cal-name">{e.title}</span>
              <span className="cal-time">{e.hoursUntil <= 0 ? 'ahora' : `en ${Math.max(1, Math.round(e.hoursUntil))}h`}</span>
            </div>
          ))}
        </div>
      )}
      {!ctx && <div className="none">Cargando contexto…</div>}
    </div>
  );
}
