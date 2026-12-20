# AliceLabs SMC · Terminal de mercados

[Mercados 24/7](https://smc.utalabs.tech/mesa/spot/mercados) · [Capturas de las últimas 24 horas](https://smc.utalabs.tech/mesa/spot/muestras.csv) · [Metodología y resultados por activo](./mesa/MERCADOS.md)

[Políticas](https://smc.utalabs.tech/mesa/politicas.html) · [Licencia](./LICENSE) · [Créditos](./THIRD_PARTY_NOTICES.md)

[Simulador de oro por periodos](https://smc.utalabs.tech/mesa/simulador.html?s=XAUUSD&estudio=SPOT1H&periodo=forward) · [Método y resultados](./mesa/NEURAL.md) · [Comparaciones en CSV](./mesa/comparacion-horaria.csv)

## Empieza aquí

**SMC es una mesa de mercados y un laboratorio de evaluación, no un servicio de señales verificadas.** Agrupa gráficos, contexto de fuentes públicas y resultados históricos para que puedas ver qué se observó y qué pudo medir el modelo.

1. Abre el [panel web](https://smc.utalabs.tech/) y elige un instrumento.
2. En oro, revisa si la fuente indica **XAU/USD al contado** o **GC futuros**. Son instrumentos distintos.
3. En **Informes**, compara el resultado histórico con la referencia y mira cuántas observaciones se evaluaron. Un acierto de dirección no equivale a rentabilidad; el informe histórico sin costes no demuestra una ventaja operativa.

No necesitas conectar un bróker para explorar el panel público. El código Next.js de la raíz corresponde a una versión anterior; consulta las notas de arquitectura antes de usarlo o desplegarlo.

## Herramientas del gráfico

La barra de dibujo incluye líneas de tendencia, niveles horizontales, medición porcentual, deshacer y borrado. El gráfico permite zoom, desplazamiento, exportación PNG y visualización clara u oscura. El selector de indicadores configura EMA de 20, 50 y 200, SMA de 20 y Bollinger de 20 con dos desviaciones. El panel inferior alterna RSI, histograma MACD, estocástico, ATR y volumen. La tabla compara 5 minutos, 15 minutos, 1 hora y 4 horas. Los ajustes visuales se guardan en el navegador.

## Evaluación y generación de comentarios

El modelo de vecinos calcula una frecuencia de subida a una hora. En cada paso se reduce la distancia respecto a 0,5 mediante un peso estimado con los resultados anteriores. Si x es la frecuencia menos 0,5 e y es el resultado binario menos 0,5, el peso es (0,25 + suma de xy) / (1 + suma de x²), limitado a [0,1, 1]. Se publican el Brier original y el ajustado, los aciertos y la cobertura empírica del intervalo. No se usa la vela evaluada para ajustar su propio pronóstico.

Para desplegar, definir los secretos `OPENROUTER_API_KEY` y `GROQ_API_KEY` solo en Cloudflare. Aplicar el esquema D1 antes del primer despliegue. D1 registra un lote horario con una reclamación atómica y permite un único reintento de un trabajo interrumpido tras 90 segundos. Desde el minuto 7, una visita puede iniciar un lote omitido. El Worker usa modelos gratuitos de OpenRouter, después Groq si el proyecto lo permite y por último Workers AI. Si fallan queda disponible la interpretación estadística. El plan de Groq depende de la cuenta. No se comparten secretos, datos del bróker ni datos de visitantes en prompts.

El BLS aporta el IPC urbano sin ajuste estacional y la tasa de desempleo ajustada. Los valores incluyen el mes observado. Si el BLS no responde se utiliza la última lectura disponible.


[Panel principal](https://smc.utalabs.tech/) · [Informes y conexión de cuenta](https://smc.utalabs.tech/mesa)

La [mesa](./mesa) se ejecuta en el Worker `smc-insights`. El Worker existente `smc-agent` proporciona los gráficos y la serie pública de precios. La versión de Next.js en la raíz de este repositorio es anterior a la que se encuentra en producción. No reemplazar el Worker principal con ese código. Los dos servicios mantienen separados la simulación del tablero y el acceso al bróker.

## Gráfico y comparativa

La portada usa un gráfico interactivo de velas o línea, desplazamiento, zoom, vista ampliada y menú inferior en móvil. En una hora se superponen la mediana estimada por SMC y Supertrend (ATR de Wilder de 10 períodos, multiplicador 3). La línea violeta se calcula aquí a partir de precios de Yahoo. No es una predicción de TradingView. El valor de la banda es un umbral de tendencia y no un objetivo de precio. El [terminal clásico](https://smc.utalabs.tech/mesa/terminal) conserva el escáner, consejeros y simulador. Para enlazar directamente a otro activo usar [la vista del instrumento](https://smc.utalabs.tech/mesa/inicio?s=EURUSD).

- El widget oficial de [TradingView](https://www.tradingview.com/widget-docs/widgets/symbol-details/technical-analysis/) se abre bajo demanda en un origen independiente, sin acceso al formulario de cuenta. El Worker no extrae sus valoraciones.
- En Bitcoin, la probabilidad implícita de Polymarket se contrasta con la frecuencia de subida de SMC. El contrato usa su propia fuente y se negocia durante la hora. La comparación no equivale a un resultado oficial de liquidación.
- En el minuto 6 de cada hora UTC el Worker guarda observaciones en D1, comprueba los cierres previos y conserva hasta 360 registros por instrumento. Se omiten empates y cierres ausentes. Para destacar una referencia exige 30 discrepancias resueltas y una diferencia de 10 puntos porcentuales. El historial en vivo se muestra separado del análisis retrospectivo.
- La cadena de IA solo redacta comentarios a partir de datos públicos. Si falta cuota, el panel explica el contraste a partir de cifras observadas. Nunca se reentrenan pesos ni se modifican permisos o reglas de ejecución con estos resultados.

## Qué mide el informe

Para EURUSD, GBPUSD, BTCUSD, XAUUSD y NAS100 se omiten las velas abiertas y las series de demostración. El oro y el Nasdaq usan futuros GC y NQ en el gráfico. El oro al contado se muestra por separado. El informe se puede imprimir, guardar como PDF o descargar en JSON sin datos de cuenta.

Se buscan 36 ventanas históricas de volatilidad y retornos similares. Para cada uno de los últimos 96 intervalos candidatos, se usan solo resultados conocidos al comienzo de ese intervalo. Se omiten ventanas discontinuas. El Brier mide el error cuadrático medio del pronóstico de subida. Asignar un 50 % constante produce 0,25. Es una prueba temporal de dirección sobre precios históricos, sin costos de negociación. No mide ganancias ni garantiza resultados futuros.

Las referencias externas aportan contexto a la lectura, sin votos artificiales en el modelo. Cada una tiene su propio plazo de actualización. Las cuotas y la disponibilidad pueden cambiar.

| Proveedor | Serie |
| --- | --- |
| [U.S. Treasury](https://home.treasury.gov/treasury-daily-interest-rate-xml-feed) | Rendimientos a 2 y 10 años y diferencia en puntos básicos |
| [Frankfurter](https://frankfurter.dev/) | Referencias diarias del BCE |
| [Gold API](https://gold-api.com/) | Oro al contado |
| [Coinbase](https://api.exchange.coinbase.com/products/BTC-USD/ticker) | Precio de BTC en USD |
| [Kraken](https://api.kraken.com/0/public/Ticker?pair=XBTUSD) | Contraste de BTC en USD |
| [Alternative.me](https://alternative.me/crypto/fear-and-greed-index/) | Sentimiento cripto diario |
| [Banco de Canadá](https://www.bankofcanada.ca/valet/) | Cruces diarios del euro y libra vía CAD |
| [Reserva Federal de Nueva York](https://www.newyorkfed.org/markets/reference-rates/sofr) | SOFR y variación en puntos básicos |
| [Polymarket](https://polymarket.com/) | Expectativas de BTC de la hora en curso |

## Cuenta externa

El panel acepta un [token de OANDA v20](https://developer.oanda.com/rest-live-v20/authentication/) y permite seleccionar una subcuenta compatible. El token puede acceder a varias subcuentas. Solo se envía en el cuerpo de la petición HTTPS del navegador al Worker y en la autorización del Worker a OANDA. No se persiste en el navegador, KV ni en el código. No se comparte con los modelos de IA. Mantener deshabilitados los registros de cuerpos y cabeceras privadas.

- Al cerrar el panel, desconectar o finalizar la sesión se elimina la referencia al token. Desconectar no revoca el acceso en OANDA ni cancela órdenes enviadas.
- **Práctica** admite una entrada automática por activación en EUR/USD o GBP/USD. Requiere una cuenta de práctica en USD sin operaciones ni órdenes pendientes, con patrimonio y margen disponible de al menos 100 USD. Se revisa cada cinco minutos mientras el panel sigue abierto, durante un máximo de una hora. El navegador puede suspender pestañas en segundo plano. Evitar varias sesiones simultáneas.
- El agente de práctica usa velas y precios de OANDA. Filtra por calidad del historial, spread, antigüedad del precio y estado de la cuenta. Tamaño fijo de 100 unidades, stop a 20 pips y objetivo a 40 desde la cotización. No reintenta automáticamente un envío incierto.
- **Real** permite consultar la cuenta y añadir un stop GTC a una operación sin protección en EUR/USD o GBP/USD. El usuario elige distancia y confirma el precio de cada stop. El servidor verifica el estado y la cotización de nuevo. No abre posiciones reales. Un stop puede cerrar con pérdidas y no garantiza el precio de ejecución.
- La simulación histórica del panel principal tiene estado compartido. No introducir credenciales allí. El agente externo funciona de manera independiente.

## Comprobar y desplegar solo la mesa

Desde `mesa/`, con Node 22+ y acceso a la cuenta correcta de Cloudflare:

```sh
node tests.mjs
node build.mjs
npx wrangler d1 execute smc-insights-eval --remote --file=schema.sql
npx wrangler deploy
```

Las pruebas usan un bróker simulado sin llamadas a cuentas. El despliegue requiere el servicio `smc-agent` ya existente y su dominio personalizado. La ruta raíz sirve la portada y las rutas `/mesa*` sirven el nuevo panel. Los archivos cliente se empaquetan durante la compilación. No incluir credenciales en el repositorio.

---

## Panel de simulación original · Next.js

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
