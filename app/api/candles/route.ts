import { NextRequest } from 'next/server';
import { getCandles } from '@/lib/data';
import { symbolById, tfById } from '@/lib/symbols';
import { marketSessions } from '@/lib/smc';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const symbol = req.nextUrl.searchParams.get('symbol') ?? 'XAUUSD';
  const tf = req.nextUrl.searchParams.get('tf') ?? '15m';
  const sym = symbolById(symbol);
  const t = tfById(tf);
  try {
    const data = await getCandles(sym.id, t.id, 420);
    const lastTime = data.candles[data.candles.length - 1].time;
    return Response.json({
      symbol: sym.id,
      name: sym.name,
      decimals: sym.decimals,
      timeframe: t.id,
      source: data.source,
      price: data.price,
      changePct: data.changePct,
      sessions: marketSessions(lastTime),
      candles: data.candles,
    });
  } catch (e) {
    return Response.json({ error: e instanceof Error ? e.message : 'error' }, { status: 500 });
  }
}
