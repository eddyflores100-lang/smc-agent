# Candidatos externos: evaluación de XAU/USD
- XAUBot: referencia metodológica de H1/M1 multiescala, árboles y tres clases. Se reimplementa la idea en Python propio, sin copiar código o pesos, ni cargar pickle, ni instalar MT5. Su 74,1% reportado no es un resultado de este repositorio.
- Chronos-2: adaptador opcional para la biblioteca oficial Apache-2.0 y un modelo local de confianza en formato safetensors. No se instalaron pesos ni se corrió inferencia real en este entorno; las pruebas ejercitan el contrato de integración con un doble. Sin fallback que se haga pasar por Chronos.
- DeepFlow: se aplicó la separación entre candidato y verificación determinista. El filtro exige cobertura, un mínimo de señales, resultado neto, superioridad sobre la regla simple en las mismas horas y un margen positivo al remuestrear por semanas. No se instaló un agente autónomo. Qlib/RD-Agent queda como posible orquestación de investigación, no parte del código ejecutado. MiroFish no participa en la señal.
- Datos: priorizar OANDA/Dukascopy bid/ask, observaciones ALFRED con disponibilidad histórica y calendario oficial BLS/Fed. Un modelo de lenguaje podría extraer eventos y guardar texto original, fuente y hora; no votar en la señal sin evaluación. No se añadieron claves ni proveedores de pago.
- Octubre 2026 (278 barras), ya examinado en otras pruebas, es un diagnóstico exploratorio, no un nuevo holdout. Árboles multiescala: 52,52% de dirección forzada frente a 50,36% del control. Ningún umbral fue rentable en validación; 0 señales. No promover a producción. Antes de promover, reservar otra muestra antes de ajustar y validar prospectivamente.

`python external_benchmark.py --csv xauusd_through_oct.csv --cutoff 2026-10-01`

Referencias: https://github.com/andywarui/xaubot ; https://github.com/amazon-science/chronos-forecasting ; https://github.com/saidwafiq/deepflow ; https://github.com/microsoft/qlib
