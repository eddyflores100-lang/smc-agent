# SMC Oro · prueba de transferencia de noviembre de 2026
Prueba histórica en simulación, no en vivo. No se cambió el modelo de producción.

- Entrenamiento, calibración y elección de umbral: datos del proveedor histórico previo, hasta el 19 de octubre de 2026.
- Evaluación: XAU/USD spot de HistData, archivo ASCII de ticks con bid y ask (EST fijo, convertido a UTC), noviembre 1–13. 5.142.425 ticks, 230 H1 completos; se excluyeron horas incompletas y los primeros 24 H1 del proveedor se reservaron para generar variables previas.
- Corte fijado antes de observar resultados. No se entrenó ni se ajustaron umbrales con noviembre. El periodo puntuado fue 3–13 de noviembre.
- H1: 198 ventanas, el Transformer acertó 53,54% en bruto frente a 52,02% de referencia; 0 señales tras el filtro. H4: la combinación seleccionó 27 de 45 y acertó 16 (59,26%, IC Wilson 40,73–75,49%), exactamente igual a la referencia en esas 27 ventanas. Simulación H4: +393,06 bps agregados, igual a la referencia, después del spread y 1 bp de deslizamiento parametrizado. No son rendimientos realizados.
- Por separado, en datos de desarrollo anteriores a noviembre, se probaron una regresión y un árbol por regímenes de sesión, tendencia, volatilidad y spread. H1: ambos se abstuvieron. El árbol H4 acertó 59,52% de 42 señales, pero perdió 455,65 bps simulados. No se promueve.
- Conclusión: ninguno cumple la puerta predefinida. No sustituir los datos por precios medios, futuros ni velas del widget. El siguiente periodo no debe usarse a la vez para ajustar y examinar el modelo.

Fuente: [Especificación HistData](https://www.histdata.com/f-a-q/data-files-detailed-specification/). Los datos crudos no están incluidos.
