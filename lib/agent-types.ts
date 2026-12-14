// Tipos de los agentes de IA (seguros para importar en el cliente)

export interface AdvisorOutput {
  momento: 'COMPRAR' | 'VENDER' | 'ESPERAR';
  confianza: number;
  resumen: string;
  razones: string[];
  nota_risk: string;
}

export interface RiskOutput {
  nivel_riesgo: 'BAJO' | 'MEDIO' | 'ALTO' | 'EXTREMO';
  score: number;
  resumen: string;
  recomendaciones: string[];
  freno_activado: boolean;
}

export interface MacroOutput {
  sesgo: 'ALCISTA' | 'BAJISTA' | 'NEUTRAL';
  resumen: string;
  puntos: string[];
}

export interface DictamenOutput {
  decision: 'COMPRAR' | 'VENDER' | 'ESPERAR';
  texto: string;
}

export interface MtfBias {
  h1: string;
  h4: string;
}

export interface AgentResult<T> {
  agent: string;
  symbol: string;
  ok: boolean;
  fallback: boolean;
  updatedAt: number;
  data: T | null;
  error?: string;
}

export interface AgentsResponse {
  advisor: AgentResult<AdvisorOutput>;
  risk: AgentResult<RiskOutput>;
  macro: AgentResult<MacroOutput>;
  mtf?: MtfBias | null;
  fetchedAt: number;
}

export interface DictamenResponse {
  dictamen: AgentResult<DictamenOutput>;
  fetchedAt: number;
}

export interface CalendarEvent {
  title: string;
  currency: string;
  date: string;
  hoursUntil: number;
}

export interface FearGreed {
  value: number;
  label: string;
  labelEs: string;
}

export interface MacroQuote {
  id: string;
  name: string;
  price: number;
  changePct: number;
}

export interface NewsItem {
  title: string;
  source: string;
  pubDate: string;
}

export interface MarketContextResponse {
  symbol: string;
  fearGreed: FearGreed | null;
  macro: MacroQuote[];
  news: NewsItem[];
  calendar: CalendarEvent[];
  fetchedAt: number;
}
