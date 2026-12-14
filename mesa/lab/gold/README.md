# SMC | Laboratorio XAU/USD
Prueba local de investigación. No modifica SMC, ni se conecta a un broker ni cursa órdenes.
Fuente: copia pública de cotizaciones Dukascopy de XAU/USD (no futuros), enero-septiembre de 2026:
https://github.com/kevingtlin/Market-Data-Lab/blob/main/XAUUSD_DUKASCOPY_M1_BID_ASK_README.md
Se sincronizan ambas caras por minuto y se usan solo horas completas. El conjunto de datos no se redistribuye.
La señal usa exclusivamente horas ya cerradas. Se simula la entrada al abrir la hora siguiente y la salida al cerrar esa hora, con precios bid/ask y 1 punto básico adicional por operación completa. No reproduce el spread de OANDA ni garantiza ejecución. Los puntos básicos netos son sumas sin apalancamiento ni capitalización, no retornos de cuenta.
Instalar numpy y scikit-learn. Para reproducir, colocar archivos xauusd_{bid,ask}_m1_YYYY_MM.csv en source (timestamp Unix en ms; precios open,high,low,close):
```
python pair_minutes.py source > xauusd_h1.csv
python gold_spot.py --csv xauusd_h1.csv
python -m unittest -v
```
Orden cronológico: 60% entrenamiento, 20% selección, 20% prueba, con una hora de separación donde corresponde. Umbral elegido solo si la validación ofrece resultado positivo y una cobertura mínima (al menos 100 señales y 5%). Si no, el modelo se abstiene. El 70% no se alcanzó. No se incluyeron tasas reales, dólar ni calendario por falta de descargas verificadas a fecha; no se ajusten reglas usando la muestra final.

## Transformer experimental
`gold_transformer.py` implementa atención entrenable con ventanas de 24 horas, divididas en seis bloques de cuatro horas, inspirado por [PatchTST](https://github.com/yuqinie98/PatchTST). No incorpora código externo. Combina probabilidades usando calibración logística inspirada por [OpenGravity](https://github.com/eddyflores100-lang/OpenGravity), transiciones suavizadas inspiradas por [Lottery Predictor](https://github.com/eddyflores100-lang/lottery-predictor) y el par EMA 9/21 del trabajo previo de AliceLabs. Los modelos separados sirven para contrastar la combinación. La separación de variables externas y el calendario conocido de antemano se inspira en [Temporal Fusion Transformer](https://research.google/pubs/temporal-fusion-transformers-for-interpretable-multi-horizon-time-series-forecasting/), sin afirmar equivalencia.
Entrenamiento, calibración, selección de umbral y prueba final son bloques cronológicos diferentes. La prueba final usa 278 horas del 1 al 19 de octubre de 2026. No hay lectura de cuenta, claves ni ejecución.
```
python pair_minutes.py source > xauusd_h1.csv  # incluir datos de octubre de 2026
python gold_transformer.py --csv xauusd_h1.csv --cutoff 2026-10-01
python gold_transformer.py --csv xauusd_h1.csv --cutoff 2026-10-01 --macro-dir macro
python -m unittest -v
```
El directorio macro puede contener los archivos de tabla FRED DFII10.txt y DTWEXBGS.txt. Se aplicó un retraso de siete días para evitar inferir disponibilidad inmediata; son series revisables y no constituyen una validación con las publicaciones originales de cada fecha. El calendario admite un CSV con event_utc y known_from_utc en segundos Unix, pero no se evaluó sin un archivo verificable. No se distribuyen datos del proveedor.
Resultado: Transformer 50,00%; fusión 53,60%; fusión con contexto macro 52,88%; regla mayoritaria 50,36%. Ningún modelo pasó la selección fuera del entrenamiento; no se emitieron señales en el bloque final. Los porcentajes son clasificación direccional forzada, no tasa de aciertos de operaciones ejecutadas.
