# Oro al contado a una hora

Corte del 26 de diciembre de 2026. La meta es **superar el 76 %** de aciertos de dirección. Sigue pendiente de validación en vivo.

- [Abrir la guía de Alicia](https://smc.utalabs.tech/mesa/spot?modo=dummy)
- [Comparar métodos](https://smc.utalabs.tech/mesa/spot?modo=pro#comparativa)
- [Consultar los datos publicados](https://smc.utalabs.tech/mesa/spot/datos)

## Pruebas del 26 de diciembre

[Abrir el seguimiento](https://smc.utalabs.tech/mesa/spot/tuning) · [Consultar el estudio reproducible y los controles](tuning/README.md)

Dos candidatos funcionan en simulación. El revisor horario conserva o descarta la propuesta técnica y mide desde el minuto 5 al 65. El de media hora estima la probabilidad de un movimiento lateral por separado. Los resultados históricos se muestran aparte del registro nuevo. El modelo principal sigue sin cambios.

## Revisión independiente del 21 de diciembre

[Abrir la revisión](https://smc.utalabs.tech/mesa/spot?modo=pro#revision) · [CSV de diciembre en UTC](https://smc.utalabs.tech/mesa/spot/revision.csv?mes=2026-12) · [Prueba reproducible](https://github.com/eddyflores100-lang/smc-agent/actions/runs/50741821228)

**Decisión.** El modelo principal sigue activo. El nuevo método acertó 278 de 553 señales evaluables (50,27 %). En esas mismas horas el técnico acertó 280 y elegir siempre la dirección más frecuente habría dado 294 aciertos. La referencia de dirección constante se calcula una vez conocidos los resultados. Estos datos aún no justifican cambiar el modelo.

### Dos agentes con funciones distintas

1. El agente de investigación usa 49 precios de cinco minutos. Estima la dirección con una regresión logística que considera movimientos, volatilidad, recorrido y hora de Nueva York. Se ajustó con 32.357 observaciones de 2016 a 2023 con desenlace conocido.
2. El revisor aprendió con 4.116 observaciones de 2024 a reconocer errores del primer agente. Considera la discrepancia con el modelo técnico, el diferencial y la volatilidad. El umbral de aceptación se fijó en el percentil 90 de sus puntuaciones para 4.069 observaciones de 2025. El revisor puede abstenerse. Una propuesta rechazada conserva su dirección para la auditoría.

El cálculo se hace al inicio de cada hora elegible. La medición comienza después del cálculo, en el minuto 5, y termina en el minuto 65. Las variables de entrada terminan en la hora en punto. El precio inicial de evaluación y el de cierre permanecen fuera del cálculo. Por eso los resultados del método original, que mide desde la hora en punto, no son una referencia directa. El modelo técnico se vuelve a calificar con los dos mismos precios para la comparación.

### Resultados históricos de 2026

| Período | Horas estudiadas | Aciertos tras revisión | Técnico en las mismas horas | Cubrieron el diferencial |
|---|---:|---:|---:|---:|
| Enero a septiembre | 3.047 | 224/439 | 222/439 | 214 |
| Octubre parcial a 4 de diciembre | 632 | 54/114 | 58/114 | 52 |
| Total | 3.679 | 278/553 | 280/553 | 266 |

Siete horas quedaron sin ambos precios y tres acabaron sin cambio. Sin filtrar hubo 1.857 aciertos en 3.669 horas con movimiento. El revisor aceptó 554 propuestas, una de ellas sin dirección evaluable. Hubo 28 discrepancias entre los métodos sobre las 553 señales puntuadas. La implementación del panel reprodujo las salidas calculadas en Python en las 3.679 horas. Parte del período ya se había estudiado en otros experimentos. La prueba es exploratoria.

### Comprobación del 7 al 18 de diciembre

El [control de archivos](https://github.com/eddyflores100-lang/smc-agent/actions/runs/50742504469) contrastó los [ticks de compra y venta](https://github.com/chijing83105-eng/gold-tick-data/tree/34d533644b1745b580bd01825ff04972811fb3f9) con [cierres de compra de un segundo archivo](https://github.com/BTKzeyrox/pro-trading-data/tree/1656826b28f21958f5509d3a17f4635876c62bc7). Ambos proceden de Dukascopy. Solo cuatro días superaron el control diario del 99,5 % y se exigían al menos cinco. El bloque completo queda sin validar.

En un diagnóstico separado se mantuvieron solo las ventanas con coincidencia de los precios de compra de los 49 puntos de entrada, con tolerancia de 0,0001 USD. Quedaron 76 ventanas del 7 al 11, dos sin desenlace verificado. La propuesta sin filtro acertó 27 de 74. El método revisado acertó 5 de 15 y el técnico 7 de 15 en las mismas horas. El precio de venta viene del primer archivo. La instantánea de control procede de una rama de datos con historial rotativo. Si la fuente deja de conservarla, las nuevas ejecuciones podrían quedar sin datos verificables. Las cifras quedan fuera de la muestra principal y del seguimiento en vivo.

### Seguimiento en vivo

La tarea horaria conserva la propuesta y el dictamen junto al registro de Swissquote. Los dos precios de prueba se consultan en capturas posteriores de la misma fuente. Las lecturas anteriores a la publicación carecen de dictamen y se excluyen. El CSV de revisión incluye propuestas descartadas y distingue entre su resultado bruto y el resultado después del filtro. Para otro mes se puede cambiar el parámetro `mes=AAAA-MM`. Un archivo con solo encabezados indica que el mes aún no tiene propuestas registradas.

La [prueba de la página publicada](https://github.com/eddyflores100-lang/smc-agent/actions/runs/50743331322) comprobó las cifras históricas, el CSV, los modos de lectura y cuatro tamaños de pantalla. La descarga del nuevo registro aún solo tenía encabezados. El modelo experimental no puede enviar órdenes ni sustituir la señal principal. Los aciertos son direccionales. Superar el diferencial excluye comisiones, latencia, tamaño negociable y deslizamiento.

## Resultados del modelo principal y sus filtros

En los tres períodos combinados, con 11.846 horas disponibles, el modelo principal acertó 1.057 de 2.085 señales (50,70 %) y el técnico acertó 750 de 1.399 (53,61 %). La comparación sobre las 452 horas que ambos seleccionaron da 259 aciertos para cada uno (57,30 %). La referencia de predecir siempre una subida acertó en 255 de esas horas. La cobertura conjunta se quedó en el 3,82 %. Solo 243 de los 452 movimientos cubrieron el diferencial.

La evaluación adicional de octubre de 2026 incluye 232 horas de 15 días con precios disponibles. Se usaron los mismos pesos. El modelo principal acertó 22 de 47 señales y el técnico, 17 de 29. El doble filtro acertó 3 de 7. El proveedor limitó la descarga de las fechas posteriores al 4 de diciembre. No se interpolaron intervalos ausentes.

Las dos columnas recogen aciertos sobre señales con movimiento entre los extremos de una hora. Cada método pudo abstenerse. La base común abarcó 11.218 horas entre enero de 2024 y septiembre de 2026 y otras 396 horas entre el 2 de noviembre y el 4 de diciembre de 2026. Las fechas de prueba quedan fuera del ajuste de los parámetros, pero ya se han analizado para comparar varias alternativas. La comprobación prospectiva usa un registro independiente.

| Regla | Ene. 2024 a sep. 2026 | 2 nov. a 4 dic. 2026 |
|---|---:|---:|
| Modelo principal | 973/1.929 · 50,44 % | 62/109 · 56,88 % |
| Modelo técnico | 695/1.306 · 53,22 % | 38/64 · 59,38 % |
| Ambos filtros y misma dirección | 239/419 · 57,04 % | 17/26 · 65,38 % |
| Un filtro como mínimo y misma dirección | 1.378/2.713 · 50,79 % | 80/135 · 59,26 % |
| Consenso de medias y osciladores | 4.039/8.266 · 48,86 % | 146/294 · 49,66 % |
| Ruptura en cinco y quince minutos | 904/1.845 · 49,00 % | 29/71 · 40,85 % |
| Tendencia de una y cuatro horas | 3.680/7.381 · 49,86 % | 131/261 · 50,19 % |
| Sentido contrario al consenso | 4.227/8.266 · 51,14 % | 148/294 · 50,34 % |
| Modelo técnico confirmado por consenso | Sin señales | Sin señales |
| Modelo principal confirmado por consenso | 43/95 · 45,26 % | 8/13 · 61,54 % |

La combinación con dos filtros cubrió solo el 3,74 % del período largo. En las mismas 419 horas, predecir siempre una subida habría acertado 238 veces. Los dos filtros acertaron 239. En el tramo corto las 26 observaciones con doble filtro ofrecen poca evidencia.

El nuevo modelo técnico no reemplaza al principal. En las 26 horas recientes en las que ambos emitieron una señal, los dos acertaron 17 veces. En el mismo tramo, 34 de las 64 señales del modelo técnico y 61 de las 109 del principal cubrieron el diferencial según los precios observados en los extremos de la hora. Acertar la dirección no equivale a obtener ganancias.

## Qué falta frente a otros servicios

El problema principal sigue siendo la capacidad de anticipar la dirección. En las mismas 2.085 señales, responder siempre «sube» habría dado 1.091 aciertos frente a 1.057 del modelo principal. El técnico pierde 13 aciertos frente a esa referencia en sus propias horas. El doble filtro suma cuatro y deja sin señal el 96,18 % de las horas. La referencia es descriptiva y se conoce al final del período.

El [desglose de errores](https://smc.utalabs.tech/mesa/spot?modo=pro#calidad) separa los años y las direcciones. La precisión equilibrada promedia la proporción de subidas detectadas y la proporción de bajadas detectadas entre las señales emitidas. El [error de Brier](https://scikit-learn.org/stable/modules/generated/sklearn.metrics.brier_score_loss.html) promedia el cuadrado de la diferencia entre la probabilidad de subida y el resultado binario. El modelo principal obtiene 0,25014 y el técnico 0,24881 en sus muestras respectivas. Asignar siempre el 50 % da 0,25. En el tramo en el que el principal mostró al menos el 60 % de confianza acertó 7 de 9. Siempre predijo subidas y la dirección constante también acertó esas siete.

### Dos fusiones nuevas

Combinamos las cuatro estimaciones del modelo principal y la estimación técnica mediante regresión logística. Los cinco predictores se entrenaron antes de 2022. Se ajustaron los pesos de la combinación y el umbral del percentil 90 de distancia al 50 % con 8.200 horas de 2022 y 2023. Las dos variantes son exploratorias. Los años de evaluación ya se han utilizado para contrastar otros métodos.

| Método | Acierto | Precisión equilibrada | Movimientos que cubrieron el diferencial |
|---|---:|---:|---:|
| Con término constante | 771/1.547 · 49,84 % | 50,00 % | 705 |
| Sin término constante | 712/1.345 · 52,94 % | 51,42 % | 670 |

La primera solo anticipó bajadas en las horas seleccionadas. La segunda acertó 240 de 444 señales compartidas con el modelo principal, frente a 241 del principal. Se mantienen como pruebas históricas. El modelo de producción y el umbral de validación permanecen iguales.

### Anuncios de EE. UU.

[Trading Central](https://www.tradingcentral.com/tc-products/tc-economic-calendar) ofrece contexto histórico de los anuncios económicos. El [calendario de AliceLabs](https://smc.utalabs.tech/mesa/spot?modo=dummy#agenda) muestra los próximos anuncios en hora de Quito y estima la magnitud del movimiento histórico. En las horas de noticias se incluyeron también intervalos con diferenciales altos para reducir el sesgo de selección. Se requieren precios observados en ambos extremos.

| Hora local de Nueva York | Anuncios con ambos extremos | Movimiento absoluto mediano | Referencia a la misma hora |
|---|---:|---:|---:|
| IPC de 08 a 09 h | 34 | 0,339 % | 0,168 % en 689 horas |
| Empleo de 08 a 09 h | 35 | 0,369 % | 0,168 % en 689 horas |
| Fed de 14 a 15 h | 22 | 0,586 % | 0,085 % en 730 horas |

Es una asociación horaria que incluye parte de la hora previa a los informes de las 08:30. La referencia incluye jornadas laborables sin esos tres tipos de anuncio en la misma hora. Las horas con información suficiente para el modelo fueron 34, 34 y 3 respectivamente. El principal solo emitió cinco señales en esas 71 horas y acertó una. Al excluir la hora del anuncio el acierto pasaría a 1.056/2.080 (50,77 %). Excluir además las dos horas contiguas produciría 1.034/2.020 (51,19 %). Los resultados respaldan un aviso de volatilidad. No activamos otro filtro direccional.

Se usaron los [horarios históricos](review/release-times.csv), los calendarios del [BLS](https://www.bls.gov/schedule/2027/01_sched_list.htm) y las [fechas tentativas de la Fed](https://www.federalreserve.gov/newsevents/pressreleases/monetary20250905a.htm). Las 32 entradas de 2027 se revisaron el 19 de diciembre de 2026. La hora prevista para el comunicado de la Fed es las 14 h de Nueva York. La descarga ICS es una copia. Si se cambia una fecha, hay que comprobarla en la fuente. Los avisos opcionales dependen del calendario que importa el archivo.

### Registro y prioridades

[FredSignals](https://fredsignals.com/signals) publica un archivo con demora y mensajes de seguimiento. Nuestro [registro mensual](https://smc.utalabs.tech/mesa/spot?modo=dummy#ledger) admite consultar un mes de Quito completo y exportar un CSV con marcas UTC, cotizaciones, señales, descartes y resultados. Las lecturas técnicas se guardan antes del cierre. Un campo en blanco corresponde a un dato ausente o no aplicable. Las señales descartadas no se puntúan como aciertos. El servidor conserva junto a la lectura el evento conocido a la hora de emisión.

1. Reunir suficientes cierres prospectivos del mismo proveedor y vigilar los datos perdidos. Comparar las alternativas ya registradas solo en las horas comunes y publicar la cobertura de cada una.
2. Comparar con pronósticos externos emitidos antes de las mismas horas y calificados sobre las mismas cotizaciones. Una cifra agregada de otro sitio no sirve para declarar un ganador.
3. Antes de hablar de rentabilidad, contar con costos y precios de ejecución verificables. El diferencial observado entre dos extremos solo responde a una parte de esa pregunta.

[Resultados reproducibles de esta revisión](https://github.com/eddyflores100-lang/smc-agent/actions/runs/50550521668) · [Programa de evaluación](evidence/audit.py) · [Datos publicados](evidence.mjs)

## Validación en vivo

El registro de oro al contado obtiene el precio de compra y de venta del mismo perfil de Swissquote. Las observaciones se identifican por intervalos de cinco minutos. En las horas de evaluación se guarda una sola lectura, durante los primeros 90 segundos. El resultado principal se determina con la observación de la hora siguiente. La revisión experimental se mide entre los minutos 5 y 65 y tiene su propio registro. No se crean señales retrospectivas. La serie diaria de Gold API sirve para el gráfico. Los resultados de futuros llevan su propio registro.

Al elegir una regla en el comparador se muestran sus señales, el acierto del modelo principal en las horas comunes, la cobertura, la referencia constante y el recuento de movimientos que superaron el diferencial. Para cubrir el diferencial al alza, el mejor precio comprador final debe superar el precio vendedor inicial. A la baja, el comprador inicial debe superar al vendedor final. No se simulan operaciones. La rentabilidad requeriría información adicional sobre comisiones y ejecución.

El indicador de objetivo corresponde al modelo principal. Requiere más del 76 % de aciertos, al menos 100 señales con cierre evaluable, ocho semanas con datos, un mínimo de 56 días entre la primera señal y el último cierre, al menos un 5 % de cobertura, ningún cierre perdido y más aciertos que la mejor dirección constante. Hay que considerar la dependencia entre las horas y los cambios del mercado. El umbral es un criterio de seguimiento y no garantiza el comportamiento futuro.

## Qué se tomó de otros servicios

- [XauCloud](https://xaucloud.io/gold-research) separa el acierto de dirección de otras condiciones de éxito. En la consulta del 21 de diciembre de 2026, el motor en vivo a 60 minutos mostraba 489 de 884 aciertos (55,3 %). La tabla de múltiples horizontes indicaba 393 de 797 (49,3 %) para 60 minutos. Las muestras son distintas. El proveedor publica esta cifra con sus propios datos. No se dispone aquí de su registro completo para emparejarlo con nuestras horas.
- [TradingView](https://www.tradingview.com/support/solutions/43000614331-technical-ratings/) separa medias y osciladores. Nuestra regla calcula un consenso propio a cinco y quince minutos, con muestras completas de las cuatro horas anteriores.
- [Autochartist](https://tradersupport.autochartist.com/en/knowledgebase/article/performance-statistics) permite examinar resultados por dirección y hora de detección. En el seguimiento se separan las subidas, las bajadas y tres franjas de Nueva York.

## Datos y reproducibilidad

Los pesos del modelo principal se ajustaron con datos de 2011 a 2020. El detector de errores usó 2021 y 2022 y el filtro se fijó con 2023. El modelo técnico aprendió con 44.102 casos hasta 2021 y fijó su umbral con otros 8.200 casos de 2022 y 2023. La comparación usa la misma función de cálculo en producción y durante las pruebas. Los dos criterios de acuerdo entre modelos se añadieron después de la primera comparación, por lo que se consideran exploratorios.

Los archivos de [Market Data Lab](https://github.com/kevingtlin/Market-Data-Lab/tree/9d19afba6e1a1c2f9c4fbe85cb2fcf2778584dc7) y [XAUUSD Tick Data](https://github.com/Touhid-HZ/xauusd-tick-data-2026/tree/6bef3b5f8f0860eaa41bc5f8a2b88a3ad2b1182c) suministran observaciones de Dukascopy con sus respectivas fechas. Los datos macroeconómicos se retrasan entre dos y diez días y pueden incorporar revisiones posteriores. El índice de riesgo geopolítico es una media de noticias de [Caldara e Iacoviello](https://www.matteoiacoviello.com/gpr.htm). Se aplica con diez días de retraso. La fuente de producción es distinta de la histórica.

- [Ajuste del modelo principal](https://github.com/eddyflores100-lang/smc-agent/actions/runs/50503176388)
- [Contraste de regresión, sesiones, árboles y reglas adaptativas](https://github.com/eddyflores100-lang/smc-agent/actions/runs/50504032666)
- [Comparación técnica y coincidencia de pronósticos](https://github.com/eddyflores100-lang/smc-agent/actions/runs/50537330249)
- [Pesos y datos de referencia congelados](https://github.com/eddyflores100-lang/smc-agent/tree/8fccadd21a5b4c27bf7273eb3fd671728281a773/benchmark)
- [Prueba de la aplicación publicada en cuatro tamaños](https://github.com/eddyflores100-lang/smc-agent/actions/runs/50537641884)
- [Fechas de octubre evaluadas sin modificar los modelos](https://github.com/eddyflores100-lang/smc-agent/actions/runs/50537754068)
