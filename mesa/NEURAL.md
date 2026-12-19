# AliceLabs · Pruebas neuronales de una hora

[Simulador](https://smc.utalabs.tech/mesa/simulador.html?s=XAUUSD&estudio=SPOT1H) · [Cifras del 18 de diciembre de 2026, hora de Quito](./prueba-neuronal-2026-12-18.csv)

Los modelos nuevos funcionan en paralelo. La referencia reciente puede incluir horas anteriores a su lanzamiento. Solo la comparación simultánea exige un registro de ambos métodos para la misma hora. El módulo de ejecución de órdenes no consume sus predicciones. Los resultados de una simulación histórica no garantizan un resultado futuro.

## Evaluación del 19 de diciembre de 2026

[Comparar en el simulador](https://smc.utalabs.tech/mesa/simulador.html?s=XAUUSD&estudio=SPOT1H&periodo=forward) · [CSV con recuentos y costes](./comparacion-horaria.csv) · [Informe reproducible](https://github.com/eddyflores100-lang/smc-agent/blob/02d5f16a44d23970324a86fc2f1518f7eae5343a/fusion/paired.json) · [Entrenamiento](https://github.com/eddyflores100-lang/smc-agent/actions/runs/50494404556) · [Prueba de navegador](https://github.com/eddyflores100-lang/smc-agent/actions/runs/50495040705)

**El 70 % de acierto direccional sigue sin demostrarse.** Se conserva la combinación anterior como referencia. Los ensayos del oro al contado se calculan en el laboratorio. La evaluación paralela en el servidor utiliza otras series y mantiene intacto el cálculo de la señal del sistema principal.

| Oro al contado · una hora | Horas con dirección | Combinación previa | Adaptativo | Corregido | Mixto exploratorio |
| --- | ---: | ---: | ---: | ---: | ---: |
| 2 ene 2024 – 30 sep 2026 | 11.320 | 5.802 (51,25 %) | 5.777 (51,03 %) | 5.884 (51,98 %) | 5.889 (52,02 %) |
| Mismo tramo, filtro original | 690 | 372 (53,91 %) | 368 (53,33 %) | 367 (53,19 %) | 372 (53,91 %) |
| 1 – 19 oct 2026 | 201 | 99 (49,25 %) | 99 (49,25 %) | 101 (50,25 %) | 105 (52,24 %) |
| 2 nov – 4 dic 2026 | 396 | 182 (45,96 %) | 184 (46,46 %) | 207 (52,27 %) | 216 (54,55 %) |
| Mismo tramo, filtro original | 81 | 42 (51,85 %) | 42 (51,85 %) | 33 (40,74 %) | 42 (51,85 %) |

El corregido añadió 82 aciertos al histórico completo. El intervalo del 95 % de la diferencia frente a la combinación, remuestreando 2.000 veces por semanas, va de −0,04 a +1,57 puntos porcentuales. Incluye cero. En las 396 horas posteriores, el corregido detectó 26 de 180 subidas y 181 de 216 bajadas. Su acierto equilibrado fue del 49,12 %. En las 81 señales del filtro original la combinación siempre pronosticó una subida.

**Costes.** La simulación entra al minuto siguiente, aplica el diferencial y descuenta otro punto básico. Se excluyen los empates al medir dirección y se conservan al calcular saldos. El corregido perdió 1,70 puntos básicos de media en las 396 horas posteriores y 8,62 en las 81 filtradas. El mixto, diseñado después de ver los resultados, conserva la combinación en el filtro original y usa el corregido en las demás horas. Igualó el acierto de pronosticar siempre una bajada en ese tramo. Su media de +0,77 puntos básicos baja a −0,23 al añadir un punto básico de coste. En las 11.346 operaciones históricas su media fue de −2,61 puntos básicos. Ninguno de estos cálculos acredita beneficios reales.

### Método y controles

- El adaptativo pondera seis estimaciones por su pérdida logarítmica acumulada con descuento. Solo actualiza los pesos cuando ya pasó el horizonte de cada predicción. Incluye señales de sesión, tendencia, dos redes neuronales y dos modelos que estiman si cada dirección cubriría los costes. La probabilidad de una operación positiva y el acierto direccional se miden por separado.
- El corregido compensa el error de probabilidad acumulado en las últimas 320 y 1.600 observaciones con un ajuste máximo de 3,5 puntos porcentuales. Los parámetros, los pesos y la corrección para los tramos posteriores se congelan con resultados previos al 1 de octubre. Las variables de cada hora se calculan con cotizaciones conocidas hasta esa hora.
- La comparación principal conserva las horas del filtro original. El filtro móvil alternativo exige el percentil 85 de probabilidad de cubrir costes y al menos la mediana de intensidad de la señal en las últimas 1.000 observaciones. En las 396 horas posteriores eligió 19, acertó 11 y perdió 0,31 puntos básicos por operación. Su cobertura de 4,80 % y su muestra de cinco semanas como máximo son insuficientes.
- Para marcar una prueba como candidata se exige un 70 % observado, al menos 100 señales con dirección, cobertura mínima del 5 %, ocho semanas, más aciertos y mejor saldo medio que la combinación y la mayoría estimada en entrenamiento. El saldo debe ser positivo y el límite inferior de la diferencia emparejada frente a la combinación debe superar cero. Ningún resultado activa una orden.
- Los resultados de noviembre y diciembre son históricos. La muestra ya se examinó durante el desarrollo. Hace falta otro periodo para evaluar el mixto sin reutilizar datos.

### Cotizaciones y reproducción

El [archivo inicial](https://github.com/kevingtlin/Market-Data-Lab/tree/9d19afba6e1a1c2f9c4fbe85cb2fcf2778584dc7/xauusd) llega al 19 de octubre. El [segundo archivo de Dukascopy](https://github.com/Touhid-HZ/xauusd-tick-data-2026/tree/6bef3b5f8f0860eaa41bc5f8a2b88a3ad2b1182c) conserva cada cambio de precio. Se comprobaron la revisión, los tamaños, el identificador Git y el total de filas por semana. En los 6.900 minutos de control del 10 al 16 de septiembre coincidieron tanto el precio de compra como el de venta dentro de 0,0001. Las dos copias tienen el mismo origen de mercado.

Se usó la última cotización de cada minuto sin rellenar huecos. Del segundo archivo se incorporaron 34.215 minutos con ambos precios, con 25 días laborables disponibles. El 20–31 de octubre y las fechas posteriores al 4 de diciembre quedan fuera. El [calendario de anuncios](./review/release-times.csv) incluye horas de publicación verificadas hasta el 4 de diciembre.

Para reproducir los resultados, ejecutar el flujo [review.yml](../.github/workflows/review.yml) y descargar el archivo de resultados. Desde la raíz, ejecutar `node mesa/export-review.mjs output/paired.json` con el informe extraído en esa ruta. El exportador comprueba fechas, denominadores y aciertos. Calcula el mixto por diferencia de recuentos y sumas netas sobre subconjuntos idénticos. Las cotizaciones originales quedan fuera del informe. El flujo [markets-checks.yml](../.github/workflows/markets-checks.yml) comprueba el simulador y Alicia con anchos de 320, 360, 412 y 1.365 píxeles.

### Especialistas y seguimiento en vivo

Los especialistas de alza, baja y rango usan la serie horaria de cada activo. Para el oro, esta prueba usa **futuros GC=F**. En el [entrenamiento del 19 de diciembre](https://github.com/eddyflores100-lang/smc-agent/actions/runs/50454817902) acertaron 122 de 248 señales de futuros tras el filtro (49,19 %). Solo 104 superaron el coste de cuatro puntos básicos, con una media de −3,89 puntos básicos. Estas cifras se actualizan cada día.

Cada estimación nueva se guarda junto con la versión y la hora de emisión. Los especialistas excluyen los saltos bruscos y los movimientos laterales del filtro. El detector Page-Hinkley observa errores de dirección ya resueltos. Tras un aumento sostenido detiene la selección simulada durante 24 cierres con dirección. Los pronósticos siguen registrándose para evitar ocultar errores. El servidor separa los empates, los registros pendientes y las horas comparables. La prueba prospectiva no rellena el historial con predicciones reconstruidas.

## Comparación inicial de una hora con el filtro original

[Guía de Alicia](https://smc.utalabs.tech/mesa/inicio?s=XAUUSD&guia=1) · [Ejercicio de práctica](https://smc.utalabs.tech/mesa/simulador.html?s=XAUUSD&guia=practica) · [Comparación en CSV](./comparacion-oro.csv) · [Prueba completa](https://github.com/eddyflores100-lang/smc-agent/actions/runs/50432584856) · [Segunda ejecución](https://github.com/eddyflores100-lang/smc-agent/actions/runs/50432842562)

Las cuatro variantes se puntúan sobre los mismos cierres de oro al contado entre el 2 de enero de 2024 y el 30 de septiembre de 2026. La columna de señales utiliza exclusivamente el filtro original en todos los casos. Se excluyen del acierto 26 empates en la muestra completa y 17 dentro del filtro. El corte horario sigue el horario de Nueva York y la interfaz convierte cada ejemplo a la hora de Quito.

| Método | 11.320 horas con dirección | 690 señales del filtro original |
| --- | ---: | ---: |
| Original | 5.754 · 50,83 % | 372 · 53,91 % |
| Primera fusión neuronal | 5.768 · 50,95 % | 371 · 53,77 % |
| Ajuste mensual | 5.798 · 51,22 % | 368 · 53,33 % |
| Combinación | 5.802 · 51,25 % | 372 · 53,91 % |
| Siempre al alza | 5.860 · 51,77 % | 366 · 53,04 % |

El 48,99 % que aparece en la prueba de futuros GC=F del 18 de diciembre de 2026 corresponde a la media anterior de cuatro modelos sobre 1.735 intervalos, con 850 aciertos. Es una muestra distinta. El [estudio de transferencia de noviembre](https://github.com/eddyflores100-lang/smc-agent/blob/6f0d3aca18aa7883f7c9a80cf790eb68738ffda3/mesa/lab/gold/NOVEMBER_TRANSFER_2026.md) analizó otro periodo y otro proveedor.

**Método.** Cada mes se estima una regresión logística regularizada usando los últimos cuatro años de predicciones previas ya resueltas. El peso de los datos se reduce a la mitad cada dos años. Se añaden volatilidad, relación entre diferencial y rango, sesión, impulso y presencia de anuncios ya emitidos. El [calendario original](https://github.com/eddyflores100-lang/smc-agent/blob/6f0d3aca18aa7883f7c9a80cf790eb68738ffda3/mesa/lab/gold/official_releases_2023_2026.csv) incluye las horas de publicación del BLS y la Reserva Federal. Se usa la hora de publicación, sin cifras revisadas. La probabilidad mensual recibe el 60 % y la fusión anual el 40 %. Cuando se activa el filtro original, se conserva su predicción íntegra.

**Límites de la prueba.** Esta regla se definió tras inspeccionar esos periodos. La mejora de 48 aciertos equivale a 0,42 puntos porcentuales. El intervalo emparejado del 95 % va de −0,55 a +1,34 puntos. En las 707 operaciones simuladas del filtro original se perdieron en promedio 1,65 puntos básicos después del diferencial y un punto básico de coste. El 6,10 % de cobertura se calcula sobre los cambios con dirección. El segundo tramo, del 1 al 19 de octubre de 2026, dio 99 aciertos en 201 cambios y 14 en las 30 señales filtradas. También se había inspeccionado al diseñar la combinación. Las dos ejecuciones reprodujeron los recuentos. En la versión del 18 de diciembre, la fuente directa impidió validar noviembre y diciembre. La revisión del día siguiente añadió un archivo de cotizaciones verificado por separado.

**Reproducción.** El flujo `review.yml` compara los recuentos con el filtro original, verifica que alterar las etiquetas posteriores no cambie las previsiones anteriores y archiva el informe en `market-models/fusion/paired.json`. El simulador conserva las probabilidades en millonésimas y los resultados de dirección de las 690 señales originales. Los ejercicios funcionan sin enviar órdenes.

**Guía fácil.** Alicia tiene seis pasos para cada pantalla. Utiliza respuestas locales a preguntas frecuentes. Guarda el número del paso en este dispositivo. Para consultar aciertos solicita únicamente las métricas públicas del símbolo. El texto de las preguntas no se transmite. Los ejercicios usan las mismas 690 señales del histórico.

## Oro al contado · primera fusión neuronal

[Entrenamiento y auditoría](https://github.com/eddyflores100-lang/smc-agent/actions/runs/50429529759) · [Métricas publicadas](https://github.com/eddyflores100-lang/smc-agent/blob/cd9fd2a98b428bff840fe7190ea66a717747dad1/fusion/neural.json)

El conjunto de entrada conserva 8.771.002 minutos emparejados de compra y venta de 2010 a septiembre de 2026. El origen está fijado en `mesa/spot/research.py`. Las 69.032 observaciones horarias se preparan con `mesa/hourly/gold.py`. El muestreo exige tres horas de datos continuos y usa horas de Nueva York de 00 a 15 en días de semana. Se descartan los huecos.

Cada red se entrena con los seis años previos. La red densa procesa la observación más reciente. La red convolucional temporal procesa hasta ocho observaciones, sin cruzar huecos. Los datos se normalizan con estadísticas de entrenamiento. Se combinan las dos redes con cinco expertos mediante una regresión logística entrenada sobre predicciones de años anteriores. Se actualiza anualmente y solo usa etiquetas ya resueltas. Los años anteriores de prueba pueden entrar en entrenamientos posteriores. Es una comparación retrospectiva sobre un periodo ya examinado en otros estudios.

| Prueba del 2 de enero de 2024 al 30 de septiembre de 2026 | Aciertos | Tasa |
| --- | ---: | ---: |
| Fusión anterior | 5.754 / 11.320 | 50,83 % |
| Con redes | 5.768 / 11.320 | 50,95 % |
| Siempre al alza | 5.860 / 11.320 | 51,77 % |
| Redes con su filtro | 140 / 280 | 50,00 % |
| Redes sobre el filtro anterior | 371 / 690 | 53,77 % |
| Fusión anterior sobre su filtro | 372 / 690 | 53,91 % |

El intervalo emparejado del 95 % de la mejora frente a la fusión anterior va de −0,72 a +0,98 puntos porcentuales. Se calcularon 2.000 muestras circulares con bloques de 320 casos. Los 26 empates no entran en el acierto. En las 286 operaciones simuladas del filtro neuronal, incluidos empates, se perdió una media de 3,98 puntos básicos con entrada al minuto siguiente, diferencial y un punto básico extra. No se superó el criterio de mejora del estudio.

Para reproducir, ejecutar el flujo `neural.yml` o instalar sus dependencias en Python 3.11 y ejecutar `python mesa/neural/walk.py`. El flujo publica el resumen en la rama `market-models` y conserva predicciones y pesos de auditoría durante 14 días. La vista histórica incorpora la instantánea verificada de esta ejecución. La actualización automática diaria corresponde al laboratorio de cinco activos.

## Cinco mercados con entrenamiento diario

[Flujo de entrenamiento](https://github.com/eddyflores100-lang/smc-agent/actions/runs/50430036367) · [Parámetros de esta ejecución](https://github.com/eddyflores100-lang/smc-agent/tree/cd9fd2a98b428bff840fe7190ea66a717747dad1/forecasts)

Los precios horarios de Yahoo Finance son BTC-USD, EURUSD=X, GBPUSD=X y los futuros GC=F y NQ=F. La pestaña XAUUSD de seguimiento mide futuros. Se mantiene separada de la serie de contado. Las fechas, la cantidad de observaciones y los resultados de este histórico cambian con cada descarga.

Se reserva el último 22 % aproximado para prueba. Del tramo anterior, el primer 75 % sirve para entrenar y el resto para calibrar. Se purgan los objetivos que tocan cada frontera. El flujo comprueba que alterar etiquetas o precios posteriores no cambia los parámetros ni las predicciones anteriores a los cambios. También reproduce en JavaScript los resultados de Python sobre cuatro secuencias por activo.

- Pool es la media histórica de XGBoost, LightGBM, CatBoost y LSTM.
- Dense y Conv son las nuevas redes. Logit y Session miden una regresión sobre rendimientos y la frecuencia suavizada por hora UTC.
- Blend combina los cuatro modelos nuevos para estimar una probabilidad. Balanced equilibra el peso de las clases y se evalúa solo como dirección.
- El acierto por clase promedia la sensibilidad a subidas y bajadas. Una predicción constante consigue el 50 % en esa métrica. El Brier mide el error cuadrático medio de una probabilidad y cuanto menor es, mejor.
- El filtro simulado exige un 55 % de probabilidad en una dirección. Ninguno de los cinco activos alcanzó ese umbral con Blend en esta ejecución.

## Registro prospectivo y límites

El Worker procesa cada hora. Guarda la estimación emitida dentro de los primeros 20 minutos en D1. El objetivo usa el cierre horario anterior a la emisión como referencia y el cierre al final de esa hora como resultado. El horizonte efectivo desde la emisión puede ser menor de una hora. Quedan fuera los empates, las respuestas neutrales y los registros tardíos. El informe consulta hasta 720 registros recientes del sistema por activo. El ajuste sobre la probabilidad comienza tras 24 resultados previos con dirección y se limita a ±2,5 puntos porcentuales. Las estimaciones viejas no se rellenan retrospectivamente.

`GET /mesa/neural?s=XAUUSD` devuelve métricas y el último registro, sin pesos ni credenciales. Los modelos numéricos funcionan con CPU. El comentario opcional usa una solicitud agrupada a OpenRouter Free por hora UTC y un máximo de 1.200 tokens de respuesta. Se registra el uso que devuelva el proveedor. Si se agota el cupo o falla el servicio, la explicación se marca como cálculo local.

Para verificar el servidor y la interfaz, ejecutar los comandos de `.github/workflows/markets-checks.yml`. Para repetir la prueba diaria, usar `.github/workflows/opengravity.yml`.
