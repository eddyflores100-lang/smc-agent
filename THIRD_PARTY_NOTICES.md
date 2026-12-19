# AliceLabs SMC · Atribuciones

El módulo `mesa/` usa HTML, CSS, JavaScript, SVG y Canvas propios. No empaqueta bibliotecas gráficas de TradingView. Los indicadores se calculan localmente con fórmulas públicas. Los servicios indicados requieren sus propias autorizaciones cuando corresponda.

| Componente | Uso |
| --- | --- |
| [TradingView](https://www.tradingview.com/policies/) | Widget oficial opcional con atribución visible y enlace a la página del instrumento. No se ingieren sus valoraciones en los modelos. |
| [Yahoo Finance](https://finance.yahoo.com/) | Velas y precios indicativos del servicio de mercado existente. |
| [U.S. Treasury](https://home.treasury.gov/), [Banco de Canadá](https://www.bankofcanada.ca/), [New York Fed](https://www.newyorkfed.org/), [BLS](https://www.bls.gov/developers/) | Series públicas macroeconómicas. Las tasas interanuales y cruces son cálculos de AliceLabs. |
| [Frankfurter](https://frankfurter.dev/), [Gold API](https://gold-api.com/), [Coinbase](https://www.coinbase.com/), [Kraken](https://www.kraken.com/) | Cotizaciones y contraste. |
| [Alternative.me](https://alternative.me/crypto/fear-and-greed-index/), [Polymarket](https://polymarket.com/) | Sentimiento de criptoactivos y probabilidades implícitas. |
| [Cloudflare](https://www.cloudflare.com/), [OpenRouter](https://openrouter.ai/), [Groq](https://groq.com/) | Alojamiento y comentarios generados mediante API. |
| [Market Data Lab](https://github.com/kevingtlin/Market-Data-Lab) y [Touhid-HZ](https://github.com/Touhid-HZ/xauusd-tick-data-2026) | Archivos de cotizaciones de Dukascopy para los ensayos históricos de oro al contado. El laboratorio publica resultados agregados y pronósticos, sin redistribuir las cotizaciones. |
| [River](https://github.com/online-ml/river) y [mlfinpy](https://github.com/baobach/mlfinpy) | Referencias para la [ponderación exponencial](https://github.com/online-ml/river/blob/main/river/ensemble/ewa.py), el [detector Page-Hinkley](https://github.com/online-ml/river/blob/main/river/drift/page_hinkley.py) y la [evaluación de señales en dos etapas](https://github.com/baobach/mlfinpy/blob/main/mlfinpy/labeling/labeling.py). La aplicación implementa sus propios cálculos. |
| [OANDA](https://developer.oanda.com/) | Integración v20 opcional. |

El árbol histórico Next.js mantiene dependencias independientes. Consultar los avisos de cada paquete y el archivo package-lock.json de la raíz. La disponibilidad de una API gratuita no concede por sí misma derechos comerciales de redistribución. No se ha certificado una licencia comercial de mercado para estos datos.
