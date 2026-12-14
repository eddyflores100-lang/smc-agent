# SMC Agent — Bot de trading Smart Money Concepts con IA

Dashboard web profesional de análisis **Smart Money Concepts (SMC)** en español, con un **agente de auto-ejecución** en cuenta de simulación, **tres consejeros de IA** que aconsejan el momento de comprar/vender y lo arriesgada que se pone la situación, y un **cuarto agente sintetizador** que redacta el dictamen final del comité.

> Herramienta educativa. Las operaciones se ejecutan sobre una **cuenta de simulación** de $10.000 — no se conecta a ningún broker real ni constituye asesoría financiera.

## Qué hace

### Motor SMC (análisis técnico)
- **BOS / CHoCH**: rupturas de estructura y cambios de carácter, con etiquetas sobre el gráfico
- **Order Blocks**: zonas verdes (alcistas) y rojas (bajistas) con detección de mitigación
- **FVG (Fair Value Gaps)**: huecos de valor con estado de relleno
- **Liquidez**: máximos/mínimos iguales (EQH/EQL) y barridos (caza de stops)
- **Zonas Premium / Descuento**: rango operativo con el último swing alto y bajo, línea del 50% (equilibrio) dibujada en el gráfico y confluencia al comprar en descuento o vender en premium
- **Sesgo multitemporal**: tendencia de fondo calculada también en 1h y 4h y usada por los agentes y la interfaz
- **Confluencia**: EMA 50/200, sesiones Londres/Nueva York, ratio R/B >= 2
- **Setups calificados** A+/A/B/C con entrada, stop loss, take profit y R/B

### Agente de auto-ejecución (paper trading)
- Ciclo cada 20 s: analiza los 5 pares, gestiona SL/TP de posiciones y abre nuevas operaciones en señales A+/A dentro de la zona
- Balance, equity, win rate, curva de ganancias e historial persistente en disco
- Riesgo por operación configurable (0.5% / 1% / 2%) y cooldown entre operaciones
- **Freno de emergencia**: si el Gestor de Riesgo IA puntúa el riesgo >= 85/100, pausa las nuevas entradas automáticamente

### Consejeros de IA (LLM)
| Agente | Función |
| --- | --- |
| **Asesor Estructural** | Aconseja COMPRAR / VENDER / ESPERAR con % de confianza y razones SMC (incluye sesgo multitemporal y zona del rango) |
| **Gestor de Riesgo** | Mide el nivel de riesgo (medidor 0–100) considerando pérdidas flotantes, rachas de pérdidas, VIX, sentimiento extremo y **eventos económicos de alto impacto próximos**; puede activar el freno del bot |
| **Analista Macro** | Interpreta VIX, índice del dólar (DXY), bono USA 10Y, Miedo y Avaricia, calendario y titulares de noticias |
| **Dictamen del Comité** | Sintetiza los tres veredictos en una decisión final con tamaño de posición sugerido y qué invalidaría la idea |

Con respaldo heurístico si la API del LLM no responde, y cola de peticiones con reintentos para evitar límites de tasa.

### APIs gratuitas integradas (sin clave)
- **Yahoo Finance**: velas OHLC de XAUUSD (GC=F), EURUSD, GBPUSD, BTCUSD y NAS100 (NQ=F) en 5m/15m/1h/4h + VIX, DXY y tasas
- **Alternative.me**: Índice Miedo y Avaricia cripto
- **ForexFactory (mirror público)**: calendario económico semanal filtrado a eventos de alto impacto USD/EUR/GBP de las próximas 48 h
- **Google News RSS**: titulares en español por activo para el análisis macro

## Interfaz
- **Barra de veredicto**: decisión del asesor, nivel de riesgo, zona del rango operativo, sesgo 1h/4h y sesgo macro de un vistazo
- Gráfico de velas propio (canvas) estilo TradingView con zonas SMC y premium/descuento dibujadas
- Panel de consejeros IA con medidor de riesgo semicircular + Dictamen del Comité a petición
- Contexto de mercado (chips macro + noticias + próximos eventos de alto impacto)
- Glosario SMC integrado (botón "? Glosario")
- Horario de Guayaquil (America/Guayaquil) en toda la interfaz

## Capturas del flujo
1. Eliges par y marco temporal → el motor dibuja estructura, OBs, FVGs y liquidez
2. Los consejeros IA evalúan el momento y el riesgo
3. El agente ejecuta automáticamente las señales A+/A y registra todo

## Stack
- Next.js 14 (App Router) + React 18 + TypeScript
- Canvas propio para el gráfico (sin librerías de gráficos)
- `z-ai-web-dev-sdk` para los agentes LLM
- Persistencia JSON local (`data/bot-state.json`)

## Ejecutar

```bash
npm install
npm run dev        # http://localhost:3000
```

Producción:

```bash
npm run build && npm start
```

## Estructura

```
app/
  page.tsx              # Dashboard principal
  api/analyze|candles|prices|context|agents|bot/
components/
  CandleChart.tsx       # Gráfico canvas con overlays SMC y premium/descuento
  AgentsPanel.tsx       # Panel de consejeros IA + medidor de riesgo
  VerdictBar.tsx        # Barra de veredicto rápido (decisión, riesgo, zona, MTF)
  DictamenCard.tsx      # Dictamen del Comité (síntesis de los 3 agentes)
  ContextCard.tsx       # Contexto macro + noticias + calendario
  GlossaryModal.tsx     # Glosario SMC
lib/
  smc.ts                # Motor SMC (estructura, OB, FVG, liquidez, dealing range, setups)
  data.ts               # Yahoo Finance + respaldo demo
  context.ts            # APIs gratuitas (Fear&Greed, macro, noticias, calendario)
  agents.ts             # Agentes IA (LLM + fallbacks + freno de riesgo + dictamen)
  bot.ts                # Agente de auto-ejecución y persistencia
  bot-types.ts          # Tipos compartidos (cliente/seguro)
  agent-types.ts        # Tipos de agentes (cliente/seguro)
```

## Roadmap
- [x] Motor SMC + gráfico + agente de simulación
- [x] Consejeros IA + freno de riesgo automático
- [x] Contexto macro y noticias multifuente
- [x] Calendario económico de alto impacto + zonas premium/descuento + sesgo multitemporal
- [x] Dictamen del Comité (agente sintetizador)
- [ ] Conexión a broker real vía API (MT5 / FXCM) — requiere credenciales del usuario
- [ ] Webhooks de TradingView como fuente de señales externa
- [ ] Backtesting histórico de la estrategia

## Inspiración / referencias
- [joshyattridge/smart-money-concepts](https://github.com/joshyattridge/smart-money-concepts) y [smtlab/smartmoneyconcepts](https://github.com/smtlab/smartmoneyconcepts) — librerías Python de referencia para indicadores SMC (BOS/CHoCH, OB, FVG, liquidez)
- [Gifted87/TradingBot](https://github.com/Gifted87/TradingBot) — sistema multi-agente de IA para análisis de mercados con SMC y Wyckoff
- [SiyabongaDlamini/SmartMoney.MQ5](https://github.com/SiyabongaDlamini/SmartMoney.MQ5) — EA de MT5 con barridos de liquidez y zonas premium/descuento
- Conceptos ICT / Inner Circle Trader sobre estructura de mercado y liquidez

## Descargo de responsabilidad
Este proyecto es **educativo**. El trading apalancado implica riesgo de pérdida de capital. El rendimiento pasado de una estrategia de simulación no garantiza resultados en cuentas reales.
