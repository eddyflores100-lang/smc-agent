import { NextRequest } from 'next/server';
import { getCandles } from '@/lib/data';
import { symbolById, tfById } from '@/lib/symbols';
import { analyzeMarket } from '@/lib/smc';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const symbol = req.nextUrl.searchParams.get('symbol') ?? 'XAUUSD';
  const tf = req.nextUrl.searchParams.get('tf') ?? '15m';
  const sym = symbolById(symbol);
  const t = tfById(tf);
  try {
    const data = await getCandles(sym.id, t.id, 420);
    const an = analyzeMarket(data.candles, sym.id);
    return Response.json({
      symbol: sym.id,
      name: sym.name,
      decimals: sym.decimals,
      timeframe: t.id,
      source: data.source,
      price: data.price,
      changePct: data.changePct,
      candles: an.candles,
      ema50: an.ema50,
      ema200: an.ema200,
      structures: an.structures,
      orderBlocks: an.orderBlocks,
      fvgs: an.fvgs,
      liquidity: an.liquidity,
      setups: an.setups,
      trend: an.trend,
      dealingRange: an.dealingRange,
      atr: an.atr,
      lastIndex: an.lastIndex,
    });
  } catch (e) {
    return Response.json({ error: e instanceof Error ? e.message : 'error' }, { status: 500 });
  }
}
