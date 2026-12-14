'use client';

// ============================================================
// Gráfico de velas con superposiciones SMC dibujado en canvas:
// Order Blocks, FVG, liquidez (EQH/EQL), BOS/CHoCH, EMAs,
// niveles de entrada/SL/TP y posiciones abiertas del agente.
// ============================================================

import { useEffect, useRef, useState } from 'react';
import type { Candle, StructureSignal, OrderBlock, FVG, Liquidity, Setup, DealingRange } from '@/lib/smc';
import type { Position } from '@/lib/bot-types';
import { fmtPrice, fmtDateTimeGq, fmtMoney } from '@/lib/format';

const VISIBLE = 170;

interface Props {
  candles: Candle[];
  ema50: (number | null)[];
  ema200: (number | null)[];
  structures: StructureSignal[];
  orderBlocks: OrderBlock[];
  fvgs: FVG[];
  liquidity: Liquidity[];
  setups: Setup[];
  positions: Position[];
  decimals: number;
  symbolId: string;
  dealingRange: DealingRange | null;
}

interface Hover {
  x: number;
  y: number;
  candle: Candle | null;
}

export default function CandleChart(props: Props) {
  const { candles, ema50, ema200, structures, orderBlocks, fvgs, liquidity, setups, positions, decimals, symbolId, dealingRange } = props;
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const [hover, setHover] = useState<Hover | null>(null);
  const geomRef = useRef<{ i0: number; bw: number; slot: number; min: number; max: number; top: number; bot: number; w: number; h: number } | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const wrap = wrapRef.current;
    if (!canvas || !wrap) return;

    const draw = () => {
      const dpr = window.devicePixelRatio || 1;
      const w = wrap.clientWidth;
      const h = wrap.clientHeight;
      if (w === 0 || h === 0 || candles.length === 0) return;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);

      const n = candles.length;
      const i0 = Math.max(0, n - VISIBLE);
      const i1 = n - 1;
      const padR = 64;
      const padB = 22;
      const padT = 8;
      const cw = w - padR;
      const ch = h - padB - padT;
      const slot = cw / (i1 - i0 + 1);
      const bw = Math.max(2, Math.min(12, slot * 0.62));

      // rango de precios: velas visibles + zonas y niveles relevantes
      let min = Infinity;
      let max = -Infinity;
      for (let i = i0; i <= i1; i++) {
        min = Math.min(min, candles[i].low);
        max = Math.max(max, candles[i].high);
      }
      const include = (v: number) => {
        if (!isFinite(v)) return;
        min = Math.min(min, v);
        max = Math.max(max, v);
      };
      const lastSetup = setups.find((s) => s.status !== 'expirada');
      if (lastSetup) {
        include(lastSetup.stopLoss);
        include(lastSetup.takeProfit);
      }
      for (const p of positions) {
        include(p.sl);
        include(p.tp);
        include(p.entry);
      }
      const range = max - min || max * 0.001;
      min -= range * 0.07;
      max += range * 0.07;

      const xOf = (idx: number) => (idx - i0) * slot + slot / 2;
      const yOf = (p: number) => padT + ch - ((p - min) / (max - min)) * ch;

      geomRef.current = { i0, bw, slot, min, max, top: padT, bot: h - padB, w, h };

      // ---------- rejilla y ejes ----------
      ctx.font = '10px -apple-system, "Segoe UI", Roboto, sans-serif';
      ctx.textBaseline = 'middle';
      const gridLines = 6;
      ctx.strokeStyle = 'rgba(42, 50, 69, 0.55)';
      ctx.fillStyle = '#8b93a7';
      for (let g = 0; g <= gridLines; g++) {
        const p = min + ((max - min) * g) / gridLines;
        const y = yOf(p);
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(cw, y);
        ctx.stroke();
        ctx.textAlign = 'left';
        ctx.fillText(fmtPrice(p, decimals), cw + 6, y);
      }
      const tickCount = Math.max(4, Math.floor(cw / 110));
      for (let g = 0; g <= tickCount; g++) {
        const idx = i0 + Math.round(((i1 - i0) * g) / tickCount);
        const x = xOf(idx);
        ctx.strokeStyle = 'rgba(42, 50, 69, 0.35)';
        ctx.beginPath();
        ctx.moveTo(x, padT);
        ctx.lineTo(x, padT + ch);
        ctx.stroke();
        ctx.textAlign = 'center';
        const d = new Date(candles[idx].time * 1000);
        const label = d.toLocaleString('es-EC', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'America/Guayaquil' });
        ctx.fillText(label, x, h - padB / 2 + 3);
      }

      const clipZones = () => {
        ctx.save();
        ctx.beginPath();
        ctx.rect(0, padT, cw, ch);
        ctx.clip();
      };

      // ---------- Zonas premium / descuento (rango operativo) ----------
      if (dealingRange) {
        const yHi = yOf(dealingRange.high);
        const yEq = yOf(dealingRange.equilibrium);
        const yLo = yOf(dealingRange.low);
        ctx.fillStyle = 'rgba(242, 54, 69, 0.05)';
        ctx.fillRect(0, yHi, cw, Math.max(0, yEq - yHi));
        ctx.fillStyle = 'rgba(8, 153, 129, 0.05)';
        ctx.fillRect(0, yEq, cw, Math.max(0, yLo - yEq));
        ctx.setLineDash([6, 5]);
        ctx.strokeStyle = 'rgba(213, 219, 230, 0.4)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(0, yEq);
        ctx.lineTo(cw, yEq);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.font = '9px -apple-system, "Segoe UI", Roboto, sans-serif';
        ctx.textAlign = 'left';
        ctx.fillStyle = 'rgba(242, 54, 69, 0.8)';
        ctx.fillText('PREMIUM', 6, yHi + 10);
        ctx.fillStyle = 'rgba(213, 219, 230, 0.7)';
        ctx.fillText('50% equilibrio', 6, yEq - 6);
        ctx.fillStyle = 'rgba(8, 153, 129, 0.8)';
        ctx.fillText('DESCUENTO', 6, yLo - 6);
      }

      // ---------- Order Blocks ----------
      clipZones();
      for (const ob of orderBlocks) {
        const x1 = Math.max(0, xOf(ob.index) - slot / 2);
        const yTop = yOf(ob.top);
        const yBot = yOf(ob.bottom);
        const up = ob.direction === 'bullish';
        ctx.fillStyle = up ? 'rgba(8, 153, 129, 0.13)' : 'rgba(242, 54, 69, 0.12)';
        ctx.strokeStyle = up ? 'rgba(8, 153, 129, 0.85)' : 'rgba(242, 54, 69, 0.85)';
        ctx.setLineDash(ob.touched ? [5, 4] : []);
        ctx.lineWidth = 1.2;
        ctx.fillRect(x1, yTop, cw - x1, yBot - yTop);
        ctx.strokeRect(x1, yTop, cw - x1, yBot - yTop);
        ctx.setLineDash([]);
        ctx.fillStyle = up ? 'rgba(8, 153, 129, 0.95)' : 'rgba(242, 54, 69, 0.95)';
        ctx.font = '9px -apple-system, "Segoe UI", Roboto, sans-serif';
        ctx.textAlign = 'left';
        ctx.fillText(up ? 'OB alcista' : 'OB bajista', x1 + 4, yTop + 8);
      }

      // ---------- FVG ----------
      for (const f of fvgs) {
        if (f.index < i0 - 20) continue;
        const x1 = Math.max(0, xOf(f.index) - slot / 2);
        const yTop = yOf(f.top);
        const yBot = yOf(f.bottom);
        if (Math.abs(yTop - yBot) < 2) continue;
        const bull = f.direction === 'bullish';
        ctx.fillStyle = bull ? 'rgba(41, 98, 255, 0.10)' : 'rgba(156, 27, 176, 0.12)';
        ctx.setLineDash(f.filled ? [3, 3] : []);
        ctx.strokeStyle = bull ? 'rgba(41, 98, 255, 0.55)' : 'rgba(156, 27, 176, 0.6)';
        ctx.lineWidth = 1;
        ctx.fillRect(x1, yTop, cw - x1, yBot - yTop);
        ctx.strokeRect(x1, yTop, cw - x1, yBot - yTop);
        ctx.setLineDash([]);
        ctx.fillStyle = bull ? 'rgba(41, 98, 255, 0.85)' : 'rgba(186, 104, 200, 0.9)';
        ctx.font = '9px -apple-system, "Segoe UI", Roboto, sans-serif';
        ctx.textAlign = 'left';
        ctx.fillText(bull ? 'FVG' : 'FVG', x1 + 4, yBot - 6);
      }

      // ---------- Liquidez EQH / EQL ----------
      for (const l of liquidity) {
        if (l.index < i0) continue;
        const y = yOf(l.price);
        const x1 = Math.max(0, xOf(l.index) - slot * 2);
        const bull = l.side === 'low';
        ctx.setLineDash(l.swept ? [2, 3] : [7, 4]);
        ctx.strokeStyle = l.swept ? 'rgba(139, 147, 167, 0.7)' : bull ? 'rgba(8, 153, 129, 0.75)' : 'rgba(242, 54, 69, 0.75)';
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        ctx.moveTo(x1, y);
        ctx.lineTo(cw, y);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = l.swept ? '#8b93a7' : bull ? '#0abf9e' : '#ff6b76';
        ctx.font = '9px -apple-system, "Segoe UI", Roboto, sans-serif';
        ctx.textAlign = 'left';
        ctx.fillText(`${bull ? 'EQL' : 'EQH'}${l.swept ? ' barrida' : ''}`, x1 + 3, y - 5);
      }

      // ---------- BOS / CHoCH ----------
      for (const st of structures) {
        if (st.index < i0) continue;
        const y = yOf(st.price);
        const x1 = xOf(st.fromIndex);
        const x2 = xOf(st.index);
        const up = st.direction === 'bullish';
        ctx.setLineDash([2, 3]);
        ctx.strokeStyle = up ? 'rgba(8, 153, 129, 0.6)' : 'rgba(242, 54, 69, 0.6)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(x1, y);
        ctx.lineTo(x2, y);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = up ? '#0abf9e' : '#ff6b76';
        ctx.font = 'bold 10px -apple-system, "Segoe UI", Roboto, sans-serif';
        ctx.textAlign = 'center';
        const labelY = up ? y - 8 : y + 12;
        ctx.fillText(st.kind === 'CHoCH' ? 'CHoCH' : 'BOS', x2, labelY);
      }

      // ---------- EMAs ----------
      const drawEma = (arr: (number | null)[], color: string) => {
        ctx.strokeStyle = color;
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        let started = false;
        for (let i = i0; i <= i1; i++) {
          const v = arr[i];
          if (v === null || v === undefined) continue;
          const x = xOf(i);
          const y = yOf(v);
          if (!started) {
            ctx.moveTo(x, y);
            started = true;
          } else ctx.lineTo(x, y);
        }
        ctx.stroke();
      };
      drawEma(ema200, 'rgba(41, 98, 255, 0.9)');
      drawEma(ema50, 'rgba(240, 185, 11, 0.9)');

      // ---------- velas ----------
      for (let i = i0; i <= i1; i++) {
        const c = candles[i];
        const x = xOf(i);
        const up = c.close >= c.open;
        const col = up ? '#089981' : '#f23645';
        ctx.strokeStyle = col;
        ctx.fillStyle = col;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(x, yOf(c.high));
        ctx.lineTo(x, yOf(c.low));
        ctx.stroke();
        const yO = yOf(c.open);
        const yC = yOf(c.close);
        const top = Math.min(yO, yC);
        const hh = Math.max(1, Math.abs(yC - yO));
        ctx.fillRect(x - bw / 2, top, bw, hh);
      }
      ctx.restore();

      // ---------- niveles del setup principal ----------
      const labelLevel = (price: number, color: string, text: string, dash: number[]) => {
        const y = yOf(price);
        ctx.setLineDash(dash);
        ctx.strokeStyle = color;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(cw, y);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = color;
        ctx.font = 'bold 10px -apple-system, "Segoe UI", Roboto, sans-serif';
        ctx.textAlign = 'left';
        ctx.fillText(`${text} ${fmtPrice(price, decimals)}`, 6, y - 6);
      };
      if (lastSetup) {
        labelLevel(lastSetup.takeProfit, 'rgba(8, 153, 129, 0.95)', 'TP', [8, 5]);
        labelLevel(lastSetup.entry, 'rgba(213, 219, 230, 0.9)', 'Entrada', [4, 4]);
        labelLevel(lastSetup.stopLoss, 'rgba(242, 54, 69, 0.95)', 'SL', [8, 5]);
      }
      for (const p of positions) {
        const y = yOf(p.entry);
        const pnl = (p.lastPrice - p.entry) * p.size * (p.direction === 'BUY' ? 1 : -1);
        ctx.setLineDash([]);
        ctx.strokeStyle = 'rgba(197, 138, 249, 0.95)';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(cw, y);
        ctx.stroke();
        ctx.fillStyle = 'rgba(197, 138, 249, 0.95)';
        ctx.font = 'bold 10px -apple-system, "Segoe UI", Roboto, sans-serif';
        ctx.textAlign = 'left';
        ctx.fillText(`${p.direction} ${p.symbol} ${fmtMoney(pnl)}`, 6, y + 14);
      }

      // ---------- último precio ----------
      const lastC = candles[n - 1];
      const yLast = yOf(lastC.close);
      const up = lastC.close >= lastC.open;
      ctx.setLineDash([1, 3]);
      ctx.strokeStyle = up ? 'rgba(8, 153, 129, 0.8)' : 'rgba(242, 54, 69, 0.8)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, yLast);
      ctx.lineTo(cw, yLast);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = up ? '#089981' : '#f23645';
      ctx.fillRect(cw + 2, yLast - 8, padR - 4, 16);
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 10px -apple-system, "Segoe UI", Roboto, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(fmtPrice(lastC.close, decimals), cw + 6, yLast);
    };

    draw();
    const ro = new ResizeObserver(draw);
    ro.observe(wrap);
    return () => ro.disconnect();
  }, [candles, ema50, ema200, structures, orderBlocks, fvgs, liquidity, setups, positions, decimals, symbolId, dealingRange]);

  const onMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const geom = geomRef.current;
    const canvas = canvasRef.current;
    if (!geom || !canvas) return;
    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const idx = Math.min(candles.length - 1, Math.max(geom.i0, geom.i0 + Math.floor(x / geom.slot)));
    setHover({ x, y, candle: candles[idx] ?? null });
  };

  return (
    <div className="chart-wrap" ref={wrapRef}>
      <canvas ref={canvasRef} onMouseMove={onMove} onMouseLeave={() => setHover(null)} />
      {hover?.candle && (
        <div
          className="tooltip"
          style={{
            left: Math.min(hover.x + 14, (wrapRef.current?.clientWidth ?? 800) - 170),
            top: Math.max(4, hover.y - 60),
          }}
        >
          <div style={{ color: '#8b93a7' }}>{fmtDateTimeGq(hover.candle.time)}</div>
          <div>
            A <b>{fmtPrice(hover.candle.open, decimals)}</b> · M <b>{fmtPrice(hover.candle.high, decimals)}</b>
          </div>
          <div>
            m <b>{fmtPrice(hover.candle.low, decimals)}</b> · C <b>{fmtPrice(hover.candle.close, decimals)}</b>
          </div>
        </div>
      )}
    </div>
  );
}
