# SMC Oro: protocolo previo a resultados
Fecha: 2026-12-14. Investigación, sin órdenes ni cambio de producción.

## Mercado y datos
XAU/USD spot, no futuros ni equivalentes. Mantener separado el proveedor y preservar instante original y UTC. Usar bid/ask real; no derivarlo de un precio único. Los datos crudos no se suben a este repositorio. La prueba privada de transferencia usa solo los modelos, calibración y umbrales aprendidos en enero–octubre, y evalúa noviembre sin reentrenar en esa ventana. No es una prueba en vivo. Congelar y reportar por separado cada horizonte, sin escoger el ganador a posteriori.

## Objetivo y evaluación
- H1 y H4 por separado; evaluar decisiones congeladas según el instante en que se habrían conocido. Precio medio para acierto direccional; compra/venta reales y 1 bp de deslizamiento total como escenario base, además de mayor fricción como sensibilidad.
- Reportar aciertos, señales, todas las ventanas elegibles, cobertura, abstenciones e intervalo de incertidumbre; comparar con la clase mayoritaria aprendida sin el examen y puntuarla también exactamente en los mismos instantes. Reportar retorno simulado neto y dispersión por semana, no solo acierto.
- Puerta de promoción: al menos 70% observado, 100 señales, al menos 5% de cobertura, señales repartidas en al menos 8 semanas y mejora sobre referencia comparable después de costes. Esto no garantiza un 70% futuro. Estimar incertidumbre también por bloques de tiempo si hay muestra suficiente. No afirmar eficacia con una ventana breve aunque supere 70%.
- Un periodo nuevo se conserva para una prueba prospectiva. Registrar versión, instante, resultado y abstenciones antes del cierre, con trazabilidad independiente de la etiqueta final. Si no hay cotizaciones autorizadas suficientes, no rellenar con futuros ni rebajar los filtros.
