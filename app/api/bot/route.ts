import { NextRequest } from 'next/server';
import { botStart, botStop, botReset, botSetConfig, botTick, getBot } from '@/lib/bot';

export const dynamic = 'force-dynamic';

export async function GET() {
  const st = await botTick();
  return Response.json(st);
}

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => ({}));
  const action = body?.action;
  switch (action) {
    case 'start':
      return Response.json(botStart());
    case 'stop':
      return Response.json(botStop());
    case 'reset':
      return Response.json(botReset());
    case 'config': {
      const cfg = body?.config ?? {};
      const allowed = ['riskPct', 'minGrade', 'maxTotalPositions', 'cooldownMin'] as const;
      const patch: Record<string, unknown> = {};
      for (const k of allowed) {
        if (cfg[k] !== undefined) patch[k] = cfg[k];
      }
      return Response.json(botSetConfig(patch));
    }
    default: {
      const st = getBot().state;
      return Response.json({ error: 'acción no válida', state: st }, { status: 400 });
    }
  }
}
