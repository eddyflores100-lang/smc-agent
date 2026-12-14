import { NextRequest } from 'next/server';
import { getMarketContext } from '@/lib/context';
import { symbolById } from '@/lib/symbols';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const symbol = req.nextUrl.searchParams.get('symbol') ?? 'XAUUSD';
  const sym = symbolById(symbol);
  try {
    const ctx = await getMarketContext(sym.id);
    return Response.json({ symbol: sym.id, ...ctx });
  } catch (e) {
    return Response.json({ error: e instanceof Error ? e.message : 'error' }, { status: 500 });
  }
}
