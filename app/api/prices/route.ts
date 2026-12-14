import { SYMBOLS } from '@/lib/symbols';
import { getCandles } from '@/lib/data';

export const dynamic = 'force-dynamic';

export async function GET() {
  const out = [];
  for (const s of SYMBOLS) {
    try {
      const d = await getCandles(s.id, '15m', 420);
      out.push({
        id: s.id,
        name: s.name,
        price: d.price,
        changePct: d.changePct,
        decimals: s.decimals,
        source: d.source,
      });
    } catch {
      out.push({ id: s.id, name: s.name, price: null, changePct: 0, decimals: s.decimals, source: 'demo' });
    }
  }
  return Response.json({ prices: out });
}
