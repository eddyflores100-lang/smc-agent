export interface SymbolConfig {
  id: string;
  name: string;
  yahoo: string;
  decimals: number;
  base: number; // precio de referencia para el modo demo
  vol: number; // volatilidad por vela (modo demo)
}

export const SYMBOLS: SymbolConfig[] = [
  { id: 'XAUUSD', name: 'Oro / Dólar', yahoo: 'GC=F', decimals: 2, base: 3711.34, vol: 0.0022 },
  { id: 'EURUSD', name: 'Euro / Dólar', yahoo: 'EURUSD=X', decimals: 5, base: 1.1652, vol: 0.0009 },
  { id: 'GBPUSD', name: 'Libra / Dólar', yahoo: 'GBPUSD=X', decimals: 5, base: 1.3338, vol: 0.0011 },
  { id: 'BTCUSD', name: 'Bitcoin / USD', yahoo: 'BTC-USD', decimals: 1, base: 96500, vol: 0.0055 },
  { id: 'NAS100', name: 'Nasdaq 100', yahoo: 'NQ=F', decimals: 2, base: 25120, vol: 0.0038 },
];

export function symbolById(id: string): SymbolConfig {
  return SYMBOLS.find((s) => s.id === id) ?? SYMBOLS[0];
}

export interface TimeframeConfig {
  id: string;
  label: string;
  yahooInterval: string;
  range: string;
  agg: number; // número de velas de Yahoo por vela final
  seconds: number;
}

export const TIMEFRAMES: TimeframeConfig[] = [
  { id: '5m', label: '5 min', yahooInterval: '5m', range: '2d', agg: 1, seconds: 300 },
  { id: '15m', label: '15 min', yahooInterval: '15m', range: '5d', agg: 1, seconds: 900 },
  { id: '1h', label: '1 hora', yahooInterval: '60m', range: '15d', agg: 1, seconds: 3600 },
  { id: '4h', label: '4 horas', yahooInterval: '60m', range: '45d', agg: 4, seconds: 14400 },
];

export function tfById(id: string): TimeframeConfig {
  return TIMEFRAMES.find((t) => t.id === id) ?? TIMEFRAMES[1];
}
