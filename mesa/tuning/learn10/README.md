# Boty V10 · Dos pronósticos para el oro

[Panel](https://smc.utalabs.tech/mesa/spot/tuning#v10) · [Resultados completos](evidence.mjs) · [Entrenamiento verificado](https://github.com/eddyflores100-lang/smc-agent/actions/runs/52206147245) · [Prueba de cobertura](https://github.com/eddyflores100-lang/smc-agent/actions/runs/52207144596)

V10 observa XAU/USD en paralelo con V9. No envía órdenes, no cambia el apalancamiento de una cuenta ni sustituye los filtros vigentes. Todas las cifras son simuladas. La meta de acierto del 76 % sigue sin demostrarse.

## Qué se mide

Para cada media hora admisible se exigen 49 cotizaciones bid/ask válidas de cinco minutos, hasta la hora de decisión inclusive. El cálculo finaliza dentro de los 90 segundos siguientes. Se separan dos preguntas.

1. ¿El precio medio a los 35 minutos será mayor que el precio medio a los 5 minutos? Un empate se registra como ausencia de subida. La exactitud binaria usa el corte de 0,5. Esta métrica difiere del antiguo clasificador de tres direcciones.
2. ¿Una compra hipotética al ask a los 5 minutos y una salida al bid a los 35 minutos cubrirían el diferencial, un punto básico adicional y la financiación anual simple del 8 %? El resultado nulo tampoco cuenta como acierto de compra.

La probabilidad de ganar no determina por sí sola el beneficio esperado. Se registran por separado el tamaño de cada ganancia y pérdida en las simulaciones de cartera. Los 100 dólares iniciales y la exposición de 2× se aplican de la misma manera a todas las variantes. Cada operación usa el saldo compuesto. La prueba de estrés duplica el cargo y el tipo de financiación. No reproduce las condiciones de un bróker específico, sus mínimos de lote, posibles rechazos ni el deslizamiento real. Con apalancamiento aumentan tanto las ganancias como las pérdidas.

## Prueba cronológica

| Ventanas | Periodo UTC | Uso |
| ---: | --- | --- |
| 42.773 | 2020–2023 | Ajuste de escalas, regresiones y árboles |
| 11.188 | 2024 | Calibración y umbrales, sin reajustar los árboles |
| 19.279 | Enero de 2025 al 19 de octubre de 2026 | Comparación histórica larga |
| 1.248 | 1 de noviembre al 18 de diciembre de 2026 | Comprobación histórica reciente |

El archivo mensual proviene de [Market-Data-Lab](https://github.com/kevingtlin/Market-Data-Lab/tree/9d19afba6e1a1c2f9c4fbe85cb2fcf2778584dc7), y el semanal de [xauusd-tick-data-2026](https://github.com/Touhid-HZ/xauusd-tick-data-2026/tree/c840da4b91ae299c9a687e10875c0d3cfa781e89). Se validan las revisiones, los identificadores de contenido, la cronología y el solapamiento de referencia. Se asigna cada cierre de minuto al final de su minuto. Las observaciones disponibles entre los periodos alimentan la memoria cuando maduran y no suman resultados a ninguno de los dos. Los archivos de precios y las decisiones individuales no se publican.

La elección de V9 y el análisis de variantes ya utilizaron estos periodos. Las pruebas históricas son exploratorias. La comprobación prospectiva comienza con la primera fila escrita a tiempo en la tabla de V10. El registro empieza vacío y no reconstruye señales viejas. Las probabilidades se puntúan en ventanas válidas aunque no haya compra. Las carteras solo comparan las señales V9 captadas conjuntamente con V10.

## Qué cambió

- Hay diez variables básicas de horario, impulso, volatilidad y diferencial. Se añaden 22 variables distribuidas entre RSI 6/14, MACD 12/26/9, bandas de Bollinger, eficiencia y media de Kaufman con ajuste lineal, volatilidad y saltos, presión del diferencial y dependencia temporal. Se calculan sobre precios observados y con la misma inicialización finita en el histórico y en el registro en vivo. No se inventan máximos, mínimos ni volúmenes.
- Cada objetivo tiene una regresión logística básica, otra con las 32 variables y 40 árboles de profundidad dos. Otra regresión combina sus puntuaciones con la muestra de calibración. Las cuatro salidas fijas de JavaScript coinciden con Python en las 11.188 filas de calibración con tolerancia de 10⁻⁹.
- Cada pronóstico original se conserva. Solo se usa su error si han pasado más de 2.190 segundos desde la decisión y llegan precios verificables. La corrección local empieza tras 30 resultados, utiliza hasta 360 en 21 días, pondera similitud y antigüedad y se limita a cinco puntos porcentuales. La estimación específica de V9 admite hasta 60 casos de un año y se evalúa por separado.
- Una variante de pesos variables aprende de la pérdida logarítmica de los modelos básico, combinado fijo y corregido. Mantiene un historial diferente de errores para cada objetivo. Su peso baja si su error aumenta. Los parámetros de los árboles permanecen congelados.
- La variación relativa de PAXG/USD en Kraken se comprueba sobre pares sincronizados y se deja fuera de todos los filtros. En una reproducción de 1.094 cotizaciones del registro de Swissquote hubo 137 ventanas cerradas, una incompleta y 37 descartadas. El modelo básico y el corregido acertaron 72 de 137. Tras disponer de 60 cierres emparejados, PAXG dio 39 aciertos de 76 frente a 40 sin PAXG.
- La pantalla distingue el porcentaje de aciertos de la fracción de ventanas que superan los cortes de 50, 52, 55, 57,5 y 60 %. En la variante del 55 % se comunica abstención entre 45 y 55 %. La etiqueta es experimental y no abre posiciones. En las 137 evaluaciones reproducibles de Swissquote, el umbral del 52 % conservó 45 casos con 20 aciertos, y el del 55 % descartó los 137. Su utilidad depende de la cobertura.

## Conclusiones y límites

Al exigir el 55 % de confianza en el tramo largo, quedaron 487 de 19.279 ventanas (2,53 % de cobertura). V10 acertó 275 y el modelo básico 273 en esas mismas ventanas. En el reciente quedaron solo 5 de 1.248. El umbral del 60 % no produjo pronósticos en ninguno de los periodos.

La dirección pasó de 9.873 a 9.984 aciertos entre 19.279 en el periodo largo y de 608 a 646 entre 1.248 en el tramo reciente. En ambos casos, el intervalo del cambio de error de Brier de la corrección local frente al básico incluye cero. Para beneficio neto, el cambio largo fue de 0,243370 a 0,242692, con intervalo aproximado del 95 % de la diferencia entre −0,001157 y −0,000255. En el tramo reciente la diferencia incluye cero. Se usaron 2.000 remuestreos pareados por semanas. No se corrigieron comparaciones múltiples. El Brier mide el error de las probabilidades y no aísla la calibración ni pronostica rentabilidad.

| Simulación | Ganadas en el periodo largo | Neto largo | Por operación | Neto reciente | Meses positivos completos |
| --- | ---: | ---: | ---: | ---: | ---: |
| V9 | 59/108 | +$11,87 | +$0,110 | +$0,42 | 14/22 |
| Filtro de beneficio neto | 59/106 | +$12,19 | +$0,115 | +$0,42 | 14/22 |
| Votación | 54/95 | +$12,94 | +$0,136 | +$0,19 | 13/22 |

El filtro neto aplica el primer cuartil de las probabilidades fijas de 2024 como mínimo sobre el pronóstico corregido. Evitó dos pérdidas largas y conservó las seis compras recientes. La votación requiere al menos tres criterios favorables entre dirección, beneficio tras costes, diferencial en relación con volatilidad y ausencia de caída eficiente bajo la media adaptativa. Elegir solo por el mayor neto largo habría empeorado la regularidad mensual. La mediana de los 22 meses completos del filtro neto fue +0,137 % y el peor mes fue −1,085 %. Octubre y diciembre de 2026 se excluyen únicamente del recuento mensual. Cada tramo comienza con US$ 100 independientes y sus ganancias no se suman como si fueran una sola cuenta.

Los resultados en vivo se agregan durante 30 días para pronósticos y 120 días para carteras. Un hueco entre los siete precios de una compra detiene la estimación de saldo. Los archivos históricos observan el trayecto cada minuto y la simulación nueva cada cinco minutos, por lo que pueden pasar inadvertidos movimientos intermedios. Las comisiones efectivas, la selección de variantes, los cambios de proveedor y la escasez de compras limitan la comparación. La activación de una variante como referencia requeriría otra evaluación prospectiva.

## Reproducir

El [flujo de entrenamiento](../../../.github/workflows/xau-learn.yml) fija las dependencias y crea solo agregados y pesos. Desde `mesa/tuning` en una copia limpia, con las versiones de Python y Node de ese flujo, ejecutar los siguientes comandos.

```sh
python timing/history.py --separate
node learn10/dataset.mjs
node learn10/coverage.mjs
python learn10/fit.py
node learn10/evaluate.mjs
python learn10/audit.py
node --test test.mjs shadow.test.mjs followup/session.test.mjs leverage/*.test.mjs learn10/*.test.mjs
python published.py --preview
```

El entrenamiento escribe pesos localmente. Las diferencias numéricas entre procesadores pueden afectar decimales finales. El archivo de cobertura usa los pesos versionados antes de regenerarlos. La prueba de interfaz usa Playwright y Chrome. Para una reproducción privada de las cotizaciones, `node learn10/local-replay.mjs ruta.jsonl` acepta filas en orden con slot, bid, ask, stamp, received y los campos opcionales fb, fa, fs y fi de Kraken. No se exportan muestras desde el panel. El registro necesita la tabla adicional de [shadow.sql](../shadow.sql) y el recolector de simulación ya existente.

Más información sobre [evaluación progresiva con demora](https://github.com/online-ml/river/blob/main/river/evaluate/progressive_validation.py), [evaluación de probabilidades](https://scikit-learn.org/stable/modules/calibration.html) y [media adaptativa de Kaufman](https://chartschool.stockcharts.com/table-of-contents/technical-indicators-and-overlays/technical-overlays/kaufmans-adaptive-moving-average-kama).
