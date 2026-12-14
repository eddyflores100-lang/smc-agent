import { NextRequest } from 'next/server';
import { getAllAgents, getAgent } from '@/lib/agents';

export const dynamic = 'force-dynamic';
export const maxDuration = 120;

export async function GET(req: NextRequest) {
  const symbol = req.nextUrl.searchParams.get('symbol') ?? 'XAUUSD';
  const tf = req.nextUrl.searchParams.get('tf') ?? '15m';
  const refresh = req.nextUrl.searchParams.get('refresh') === '1';
  const agent = req.nextUrl.searchParams.get('agent');
  try {
    if (agent === 'dictamen') {
      const dictamen = await getAgent('dictamen', symbol, tf, refresh);
      return Response.json({ dictamen, fetchedAt: Date.now() });
    }
    const result = await getAllAgents(symbol, tf, refresh);
    return Response.json({ ...result, fetchedAt: Date.now() });
  } catch (e) {
    return Response.json({ error: e instanceof Error ? e.message : 'error' }, { status: 500 });
  }
}
