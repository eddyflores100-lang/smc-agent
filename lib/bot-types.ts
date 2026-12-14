// Tipos compartidos del agente (seguros para importar en el cliente)

export interface Position {
  id: string;
  symbol: string;
  direction: 'BUY' | 'SELL';
  size: number;
  entry: number;
  sl: number;
  tp: number;
  openedAt: number;
  grade: string;
  kind: string;
  rr: number;
  confluences: string[];
  lastPrice: number;
}

export interface Trade {
  id: string;
  symbol: string;
  direction: 'BUY' | 'SELL';
  size: number;
  entry: number;
  exit: number;
  sl: number;
  tp: number;
  pnl: number;
  openedAt: number;
  closedAt: number;
  result: 'WIN' | 'LOSS';
  reason: 'TP' | 'SL';
  grade: string;
  rr: number;
  confluences: string[];
}

export interface LogEntry {
  t: number;
  level: 'info' | 'success' | 'warn' | 'trade' | 'error';
  msg: string;
}

export interface BotConfig {
  riskPct: number;
  minGrade: 'A+' | 'A' | 'B';
  maxTotalPositions: number;
  cooldownMin: number;
  timeframe: '15m';
  enabledSymbols: string[];
}

export interface BotState {
  running: boolean;
  guardActive: boolean;
  guardReason: string | null;
  balance: number;
  positions: Position[];
  history: Trade[];
  logs: LogEntry[];
  config: BotConfig;
  cooldownUntil: Record<string, number>;
  equityCurve: { t: number; e: number }[];
  stats: {
    wins: number;
    losses: number;
    winRate: number;
    pnlTotal: number;
    bestPnl: number;
    worstPnl: number;
  };
  lastCycle: number;
  dataSources: Record<string, string>;
  startedAt: number | null;
}
