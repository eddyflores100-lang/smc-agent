# Radar experimental de XAU/USD: DeerFlow, proveedores y evaluación

DeerFlow (ByteDance) resume evidencia pública que SMC recolecta por separado.
El agente no calcula entradas, no puntúa modelos y no envía órdenes. El reporte
es independiente de la evaluación cuantitativa; no se presume que la IA mejora
la precisión. OpenRouter es suficiente para empezar a resumir; Google Gemini
directo es una alternativa manual cuando exista cuota gratuita confirmada.
Ninguno sustituye un flujo bid/ask de XAU/USD.

## Arranque

1. Instala el [SDK oficial en el entorno del laboratorio](https://github.com/bytedance/deer-flow/blob/main/docs/guide/api-and-client.md).
2. Inyecta `OPENROUTER_API_KEY` y `FRED_API_KEY` desde el gestor privado del
   entorno de pruebas; no los pongas en el repositorio, el historial del shell
   ni en el chat. No se requiere dar la clave FRED a DeerFlow. OpenRouter usa
   `openrouter/free` por defecto; si especificas otro ID, debe terminar en `:free`.
   Alternativa manual: `GEMINI_API_KEY`, `SMC_GEMINI_ENABLED=1` y
   `SMC_GEMINI_MODEL`, previa confirmación de cuota sin cargo. No hay respaldo
   automático ni consumo de otro proveedor por error.
3. Genera y verifica primero el radar, luego el resumen:

       python gold_radar.py --fred-cache radar-cache > /ruta/privada/radar.json
       python deer_research.py /ruta/privada/radar.json --dry-run
       python deer_research.py /ruta/privada/radar.json --provider openrouter

   Comprueba que `alfred_DFII10` y `alfred_DTWEXBGS` indiquen `ok` para validar
   ALFRED. Una fuente caída o un dato en caché no cuentan como consulta autenticada.
   Una ejecución del resumen solo admite IDs de fuentes realmente presentes; la
   prosa de la IA debe revisarse, no se garantiza por esa validación.

## Cotizaciones y auditoría

- `python quote_collector.py privada.sqlite append --csv quotes.csv` recibe
  `timestamp_ms,bid,ask` de un proveedor autorizado; excluye valores inválidos,
  futuros o contradictorios. `python quote_collector.py privada.sqlite export-h1`
  exporta horas completas para SMC. La base y los CSV de mercado no van a Git.
- `OPENBLAS_NUM_THREADS=1 python forward_eval.py --csv xauusd_through_oct.csv --cutoff 2026-10-01`
  compara H1 y H4 sin solapar ventanas de prueba, con spread y deslizamiento.
  Octubre de 2026 ya se inspeccionó: reproducción histórica, no prueba prospectiva.
  H1: 278 casos y 52,16% de la combinación frente a 50,36% de referencia,
  sin señales calificadas de la combinación. H4: 63 casos, 50,79% para la
  combinación y la referencia; menos de 100 señales, sin mejora validada.
- El archivo oficial histórico de Dukascopy no respondió al ensayo en la nube.
  Un widget público rechazó el acceso automatizado. Este cambio no activa
  ninguna alimentación en vivo ni sustituye XAU/USD por futuros.

## Búsquedas de noticias opcionales
`gold_radar.py --search` consulta [Tavily](https://docs.tavily.com/documentation/api-reference/endpoint/search)
y [SerpApi Google News](https://serpapi.com/google-news-api) una vez por ejecución,
solo si existen `TAVILY_API_KEY` y `SERPAPI_API_KEY` respectivamente. Usa búsqueda
básica y registros de procedencia, sin inferir una hora de publicación faltante.
No queda programado ni está unido al modelo de precio. Usa solo claves de planes
gratuitos para evitar costes; el script no puede verificar el plan de la cuenta.

## Contexto macro y tokens de oro
`gold_radar.py --market-context` consulta la referencia diaria pública EUR/USD de
Frankfurter, sin clave. Si el laboratorio tiene `COINGECKO_API_KEY`, también
consulta PAXG y XAUT usando la API Demo con su cabecera de autenticación. Son
tokens de oro, no una cotización ni spread de XAU/USD. Ninguna fuente se usa
para un backtest de conocimiento histórico ni para operar.

## SEC EDGAR
`gold_radar.py --edgar` añade informes públicos de GLD e IAU con vínculo al
documento y hora de aceptación SEC, sin cuenta ni clave. Son avisos regulatorios
de fondos, no precios spot, flujos medidos ni órdenes. El recolector hace una
consulta por fondo por ejecución, sin reintentos ante bloqueos.
