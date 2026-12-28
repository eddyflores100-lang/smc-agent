# Boty V9 · Precio antes de la señal

[Comparación pública](https://smc.utalabs.tech/mesa/spot/tuning#v9) · [Prueba de espera](https://github.com/eddyflores100-lang/smc-agent/actions/runs/52203102056) · [Precios previos](https://github.com/eddyflores100-lang/smc-agent/actions/runs/52203403210) · [Comprobación de los grupos complementarios](https://github.com/eddyflores100-lang/smc-agent/actions/runs/52203554855)

**Uso experimental.** V7 conserva las entradas de referencia y V8 sigue en observación. V9 compara el precio medio del oro en el instante de la señal con el de cinco minutos antes. Conserva las compras aceptadas por V5 solo cuando el precio no subió en ese intervalo. La compra simulada se hace al precio vendedor cinco minutos después de la señal y la salida al comprador al minuto 35. Cada tramo parte de US$ 100 con 2× y capitalización. La medición usa diferencial, un punto básico adicional por operación y financiación hipotética anual del 8 % sobre el nominal. Con costes dobles se usan dos puntos y el 16 %.

| Prueba | Compras positivas | Neto | Neto con costes dobles | Sin la mejor compra | Caída máxima |
|---|---:|---:|---:|---:|---:|
| V7, enero 2025 a 19 oct. 2026 | 114/217 | +7,90 | +3,12 | +4,58 | 6,40 % |
| V9, mismo período | 59/108 | +11,87 | +9,38 | +8,43 | 2,57 % |
| V7, 1 nov. a 18 dic. 2026 | 6/15 | −0,71 | −1,02 | −1,33 | 1,98 % |
| V9, mismo período | 3/6 | +0,42 | +0,29 | −0,20 | 1,38 % |

El cambio mensual se calcula sobre el saldo al inicio de cada mes UTC. V9 tuvo 14 meses positivos de 22 completos y una mediana de +0,14 %, frente a 10 y −0,08 % para V7. Octubre y diciembre de 2026 se muestran aparte como parciales. El resultado medio por compra del tramo largo pasó de 3,64 a 10,99 centavos. La prueba sin la mejor compra retira su factor de capitalización sin volver a seleccionar operaciones. La caída incluye las posiciones abiertas con precios por minuto.

## Cómo se llegó al filtro

1. Se mantuvo la salida al minuto 35. Cinco alternativas entraron al minuto 10. Una conservó todas las señales. Las otras exigieron subida, ausencia de subida, movimiento de hasta 0,05 % o diferencial relativo no mayor al de la señal. La confirmación se observa al minuto 5. No se usa su cotización como precio de entrada.
2. Se seleccionó con 2025 exigiendo al menos 40 % de las operaciones, tantos meses positivos como V7 o más, mayor neto, caída no mayor y ganancias con costes dobles y sin la mejor compra. Solo la subida pasó esos criterios. No superó el neto de V7 en los dos tramos posteriores de 2026.
3. Se estudiaron movimientos de 5 y 30 minutos anteriores a la señal, con todas las entradas o solo la primera de cada día UTC. Después de observar pérdidas en las compras precedidas por una subida, se evaluaron los grupos complementarios. V9 procede de ese análisis exploratorio. Los dos tramos eran conocidos al elegirlo. **No constituyen validación independiente.** La prueba reciente contiene solo seis compras y es sensible a una sola operación.

## Seguimiento y reproducción

La comparación de Swissquote se reconstruye desde el 28 de diciembre de 2026 a las 02:00 UTC, 27 de diciembre a las 21:00 en Quito, en la ventana móvil de 120 días de la API `leverage.entry`. Las cuatro cuentas son V7, espera, confirmación tras subida y V9. El informe incluye los resultados de las señales omitidas en una cuenta separada. No se envían órdenes. Los valores pendientes se excluyen. Los datos incompletos o problemas de margen suspenden la comparación. La frecuencia de cinco minutos puede omitir extremos. El saldo vuelve a empezar al desplazarse la ventana.

La [tarea de reproducción](../../../.github/workflows/xau-entry.yml) comprueba los precios y reconstruye las señales. Ejecutar desde mesa/tuning con Node 22 o superior para verificar los módulos.

```sh
node --test test.mjs shadow.test.mjs followup/session.test.mjs leverage/*.test.mjs
```

---

# Boty V8 · Evaluación de compras repetidas

[Panel](https://smc.utalabs.tech/mesa/spot/tuning#v8) · [Reproducción de las compras](https://github.com/eddyflores100-lang/smc-agent/actions/runs/52159906658) · [Prueba anual](https://github.com/eddyflores100-lang/smc-agent/actions/runs/52159790944)

Se mantiene V7 como referencia. Cada cuenta simulada parte de US$ 100 con 2×. Los saldos y los datos empleados para aprender se reinician entre pruebas. En la prueba larga se usan datos desde enero de 2025 al 19 de octubre de 2026. La reciente abarca del 1 de noviembre al 18 de diciembre de 2026. Octubre y diciembre de 2026 no cuentan para los 22 meses completos.

| Regla | Meses positivos | Largo, neto | Mayor caída | Largo, costes dobles | Reciente, neto |
|---|---:|---:|---:|---:|---:|
| V7 | 10 | +7,90 | 6,40 % | +3,12 | −0,71 |
| Una diaria | 11 | +11,83 | 2,84 % | +7,88 | −1,32 |
| Tras pérdida | 12 | +10,31 | 6,26 % | +6,16 | −0,93 |
| Aprendizaje | 11 | +10,99 | 3,37 % | +5,52 | −1,32 |
| Tras ganancia | 9 | +9,26 | 4,45 % | +4,72 | −1,71 |

Las variantes aceptan la primera señal V5 del día UTC. Para las demás, las reglas condicionales comprueban el último resultado de referencia ya disponible del mismo día. Se considera liquidado después del minuto 35 más 90 segundos, incluso si se decidió omitir la entrada. Nunca se aumenta el múltiplo tras una pérdida. El aprendizaje requiere cinco oportunidades adicionales conocidas en 90 días y la media neta positiva tras limitar cada contribución a ±20 puntos básicos. El saldo conserva la variación completa. La prueba de costes dobles repite las decisiones de estas reglas con las comisiones y financiación superiores, conservando la lista de oportunidades de V5.

La variante tras pérdida acertó en 102 de 191 compras de la primera prueba y 5 de 13 de la segunda. En la primera el neto desciende a US$ 6,92 al eliminar su mejor operación sin volver a elegir señales. Las cifras son exploratorias porque se han evaluado varias reglas sobre los mismos períodos. Ninguna variante elevó el neto de ambas muestras. Las cantidades divisibles y los costes hipotéticos no se han validado con un bróker.

## Validación con datos posteriores

Las cuentas de referencia, aprendizaje y tras pérdida se reconstruyen al consultar `leverage.feedback` con las decisiones V5 del registro de Swissquote. Se comparan a partir del 28 de diciembre de 2026 UTC dentro de los últimos 120 días. El primer día de la ventana puede estar incompleto. La memoria y el saldo se reinician en ese extremo, por lo que los resultados de ventanas sucesivas no son acumulables. Ante datos incompletos o un evento de margen la comparación queda suspendida. La valoración usa precios cada cinco minutos frente a un minuto en el historial.

El panel indica que hay datos para revisión únicamente tras al menos 30 compras por cuenta, tres meses UTC completos con actividad y cinco señales omitidas por la variante. Requiere más meses positivos, neto positivo superior, una caída máxima no mayor y un neto positivo con costes dobles al menos igual al de referencia. Se trata de un criterio de seguimiento elegido para esta prueba. No demuestra significación estadística ni activa órdenes.

## Horarios y reproducibilidad

La [prueba de horarios](../../../.github/workflows/xau-timing.yml) se separó de V7. Se evalúa cada año de 2023 a 2026 tras entrenar en los tres años calendario anteriores, con precios verificados desde 2020. Se comparan intervalos de media hora de Nueva York, Londres y UTC con al menos 140 observaciones anuales. La nota combina por igual la media y el peor promedio anual de retornos netos limitados a ±25 puntos básicos. La opción mejor puntuada tuvo nota negativa en los cuatro ajustes. Exigir nota positiva no produjo compras. Forzar ese horario perdió US$ 31,21 en 520 compras de 2023 y 2024. La simulación larga omitió una oportunidad sin trayectoria de precios completa. No se incorporó ese modelo al seguimiento.

La [prueba de reentradas](../../../.github/workflows/xau-feedback.yml) verifica las decisiones y etiquetas de V5 antes de valorar las cinco reglas. La validación local se ejecuta desde mesa/tuning con `node --test test.mjs shadow.test.mjs followup/session.test.mjs leverage/*.test.mjs`. Solo se publican agregados.

---

# Boty · Resultados por mes

[Panel mensual](https://smc.utalabs.tech/mesa/spot/tuning#mensual) · [Primera prueba](https://github.com/eddyflores100-lang/smc-agent/actions/runs/52157225190) · [Comparación ampliada](https://github.com/eddyflores100-lang/smc-agent/actions/runs/52157411879)

A 2×, 10 de 22 meses completos fueron positivos y 12 negativos. La mediana de los cambios mensuales fue −0,08 %. El mejor mes fue abril de 2025 con +5,67 % y el peor noviembre de 2025 con −3,73 %. Octubre de 2026 termina el día 19 y diciembre el día 18. Estos meses parciales siguen visibles y se excluyen de esas estadísticas.

Para cada mes UTC se suman resultados liquidados y se dividen por el saldo al inicio del mes. Cada tramo comienza con US$ 100. No se reinicia la cuenta cada mes. Se conserva el diferencial, la financiación, el coste por operación y el ajuste de tamaño de V7. La cuenta histórica de noviembre y diciembre comienza de cero con sus propios US$ 100. El calendario de Swissquote en `leverage.paper.monthly` solo incluye meses con compras cerradas en la ventana de seguimiento, sin extrapolar los meses parciales. Se omite el desglose si faltan precios o hay un cierre por margen.

## Pruebas de regularidad

- Primera ronda. Se comparan por separado una pausa tras alcanzar +1 % mensual, otra al llegar a −1 %, una salida a los 15 minutos y un filtro de entrada de un punto básico de diferencial. Los límites se evalúan sobre resultados confirmados antes de la siguiente señal. No garantizan un precio ni una pérdida máxima.
- Segunda ronda exploratoria tras revisar la primera. Se compara una entrada por día UTC, una pausa por el resto del día después de perder, una pausa cuando se devuelve la mitad de una ganancia mensual que llegó al 1 % y un filtro del diferencial de entrada según la mediana de las 20 entradas anteriores. Se mantienen las señales de V5 y la exposición de 2×.
- Cada ensayo usa las mismas fechas y se repite con costes dobles. Los umbrales del mes y del día solo ven resultados con al menos 90 segundos de margen tras el cierre. El diferencial se observa en la entrada a los cinco minutos. La salida a 15 minutos usa la primera mitad de las cotizaciones y la mitad de la financiación.
- Reproducir con [la tarea mensual](../../../.github/workflows/xau-month.yml) o usar las instrucciones siguientes sustituyendo el programa final por `leverage/month-run.mjs`. Los resultados mensuales de referencia concuerdan con los saldos de V7. Ambas muestras ya se habían inspeccionado, por lo que no constituyen una validación independiente de la selección de reglas.

**Seguimiento en paralelo.** La primera compra apta de cada día UTC elevó el resultado de +US$ 7,90 a +US$ 11,83 en la primera muestra y redujo la caída máxima del 6,40 % al 2,84 %. En la segunda el resultado empeoró de −US$ 0,71 a −US$ 1,32. Hubo 11 meses positivos de 22, frente a 10. Por ello se conserva la referencia y se evalúa la variante en `leverage.paper.daily`. La primera señal elegible de cada día dentro de la ventana de 120 días ocupa ese día aunque todavía no tenga cierre. Los días en los extremos de la ventana pueden estar incompletos.

---

# Boty V7 · Cuenta simulada de US$ 100

[Panel](https://smc.utalabs.tech/mesa/spot/tuning#apalancamiento) · [Prueba histórica](https://github.com/eddyflores100-lang/smc-agent/actions/runs/52147702045) · [API](https://smc.utalabs.tech/mesa/spot/tuning.json)

El modo de simulación usa 2× de forma predeterminada. La primera posición equivale a US$ 200 y cada entrada posterior usa el doble del saldo tras el cierre anterior. El tamaño inicial es un parámetro de prueba. Se eligió por ser el menor múltiplo entero superior a 1× de la comparación. La estrategia conserva las compras de V5 y sus salidas a los 30 minutos, salvo cierre por margen. No hay permisos de negociación ni llamadas al bróker en este módulo.

| Muestra independiente | Compras | Aciertos netos a 2× | Saldo a 1× | Saldo a 2× | Caída a 2× | Saldo a 2× con gastos dobles |
|---|---:|---:|---:|---:|---:|---:|
| 2025 al 19 oct. 2026 | 217 | 114 | $103,94 | $107,90 | 6,40 % | $103,12 |
| 1 nov. al 18 dic. 2026 | 15 | 6 | $99,65 | $99,29 | 1,98 % | $98,98 |

El informe JSON expone la cuenta en `leverage.paper`. La sección anterior `leverage.scenarios` conserva sus importes de US$ 1.000 por compatibilidad. El panel expresa las comparaciones en US$ 100. Las cifras monetarias escalan linealmente bajo estas hipótesis de cantidades divisibles, gastos proporcionales y ausencia de lotes mínimos. La tarea verifica los múltiplos 1, 2, 5, 10 y 20 directamente con US$ 100 en los tres escenarios y ambos períodos. No se ha comprobado que una cuenta real admita estos tamaños.

Las señales pendientes muestran el múltiplo previsto antes de conocer precios posteriores. El panel reconstruye la ventana de 120 días al consultarlo. No guarda órdenes ni presupone que los precios pendientes sean ejecutables. Si falta una cotización al vencer, se suspende el saldo. El historial de un minuto y el seguimiento de cinco minutos pueden detectar extremos diferentes.

## Experimento con salidas anticipadas

La variante obtuvo −US$ 0,74 y −US$ 1,75. A 1× con esas mismas salidas se obtuvieron +US$ 0,11 y −US$ 0,64. Se mantiene como comparación. Los datos de ambos períodos ya se conocían al elegir la configuración. Hace falta validación prospectiva.

El experimento empieza en 2× y usa los últimos 24 resultados de hasta 90 días cuyo plazo de liquidación terminó antes de la señal. Tras perder al menos 0,75 % o dos veces consecutivas baja a 1×. Con ocho antecedentes compara el crecimiento logarítmico de las exposiciones con penalización cuadrática de retornos negativos. El techo sube a 3× si V5 acepta con puntuación positiva y a 5× con al menos 16 resultados y puntuación de 3 o más. La comparación estima el efecto del tamaño sobre las salidas observadas. No estima la trayectoria completa de cada política alternativa.

La distancia de salida por pérdida empieza en 40 puntos básicos. Luego usa el doble de la raíz media cuadrática del movimiento a 30 minutos entre 20 y 60 puntos básicos, con techo de 100 dividido por el múltiplo. El objetivo es el doble de la distancia. Se usa el primer precio observado que cruza cada umbral. Un salto puede causar una pérdida mayor. El control a 1× conserva esos umbrales.

Para reproducir la prueba, usar [el flujo V7](../../../.github/workflows/xau-native.yml) o sustituir `leverage/run.mjs` por `leverage/native-run.mjs` en las instrucciones siguientes. Para ejecutar todas las pruebas de margen usar `node --test leverage/*.test.mjs`.

---

## Boty V6 · Simulador de margen para compras de oro

27 de diciembre de 2026 · [Panel de pruebas](https://smc.utalabs.tech/mesa/spot/tuning#apalancamiento) · [Ejecución verificada](https://github.com/eddyflores100-lang/smc-agent/actions/runs/52143557054)

**Decisión.** Mantener V5 sin cambios. Las dos reglas de tamaño variable rindieron menos que 1× en ambos períodos. El módulo V6 lee señales de simulación, sin acceso a cuentas, depósitos ni órdenes.

## Resultados de referencia

Cada muestra comienza con US$ 1.000 virtuales y usa sus propios precios. El resultado es el cambio acumulado en dólares. La caída máxima se mide sobre el capital a precios de mercado desde el máximo anterior, incluida la posición abierta, usando observaciones de un minuto. La cifra porcentual y la mayor caída en dólares pueden corresponder a momentos distintos.

| Exposición | 2025 al 19 oct. 2026 | Caída máxima | 1 nov. al 18 dic. 2026 | Caída máxima |
|---|---:|---:|---:|---:|
| US$ 1.000 fijos | +39,32 | 3,12 % | −3,52 | 0,99 % |
| 1× | +39,43 | 3,21 % | −3,54 | 0,99 % |
| 2× | +79,02 | 6,40 % | −7,13 | 1,98 % |
| 3× | +118,69 | 9,55 % | −10,75 | 2,95 % |
| 5× | +197,86 | 15,75 % | −18,10 | 4,89 % |
| 10× | +389,96 | 30,64 % | −37,12 | 9,64 % |
| 20× | +701,32 | 57,26 % | −77,71 | 18,67 % |
| Dinámico | +31,40 | 3,17 % | −8,10 | 1,12 % |
| Tope 2× | +19,10 | 3,22 % | −4,86 | 1,06 % |

Las mismas 217 y 15 decisiones de V5 sirven de punto de partida para los nueve planes. Una posición fija sin financiación reproduce los saldos de V5, +US$ 40,31 y −US$ 3,46. Los múltiplos se calculan con el saldo actualizado en cada entrada. El plan dinámico omite tres entradas en el primer período y una en el segundo al esperar cierres pendientes.

## Supuestos

- Se compra al precio vendedor cinco minutos después de la señal y se valora al precio comprador desde la entrada hasta el minuto 35. Se cobra un punto básico adicional por operación y se prorratea un 8 % anual sobre el valor nominal por el tiempo abierto, incluso a 1×. Es un supuesto para comparar costes. No se ha consultado una cuenta de bróker.
- El margen inicial representa el 5 % del nominal. Si supera el saldo se rechaza la operación. Si el capital baja hasta la mitad del margen exigido o menos, se cierra al primer precio observado que lo indique. No se garantiza que se hayan detectado todos los extremos entre observaciones. Las reglas reales dependen del contrato y del instrumento. Véanse las [normas de margen de OANDA Global Markets](https://help.oanda.com/bvi/es/faqs/margin-rules-bvi.htm).
- Con costes dobles se mantienen las entradas de V5 y se cobran dos puntos básicos y un 16 % anual. A 20× el primer saldo acumulado baja a +US$ 80,79.
- En la prueba de salto se identifica a posteriori el peor precio comprador respecto de su entrada y se lo reduce un 0,5 % solo en ese minuto. Es una perturbación hipotética para evaluar el margen. En el primer período a 20× provoca un cierre forzoso y el saldo final es US$ 900,48. En el escenario base no se observaron cierres forzosos.
- Los resultados son exploratorios. La segunda regla se creó después de examinar la primera en ambos períodos. Los datos históricos no son una estimación de ingresos futuros.

## Tamaño variable

El plan dinámico usa 1× al inicio. Si el resultado previo no estuvo disponible al emitir, espera. Tras una pérdida utiliza 1× y tras dos o más utiliza 0,5×. Si V5 ya terminó el aprendizaje inicial, usa 2× con al menos 12 antecedentes y puntuación de 2 puntos básicos o más, y 3× con 20 antecedentes y puntuación de 4 o más. Los umbrales son experimentales.

El plan con tope de 2× espera ocho resultados antes de variar el tamaño. Usa hasta doce resultados cerrados, en puntos básicos, de las entradas de referencia con gastos y financiación. Divide 20 entre la raíz de la media de los cuadrados de esos resultados, con denominador mínimo de 1. Limita la exposición a 1× salvo puntuación positiva de V5 con historial suficiente y a 0,5× tras dos pérdidas. Ambos planes usan datos anteriores a la señal.

## Seguimiento y reproducción

El panel reconstruye los últimos 120 días de decisiones inmutables de V5 a partir de los precios de Swissquote cada cinco minutos. Si falta una observación de una compra ya vencida, se suspende el cálculo de los saldos de la ventana. Se separan las señales pendientes. El historial de Dukascopy nunca alimenta el saldo de Swissquote.

Desde mesa/tuning, con las dependencias de la [guía](../README.md), ejecutar cada bloque en una carpeta de trabajo limpia. La tarea de [GitHub Actions](../../../.github/workflows/xau-leverage.yml) lo hace en entornos separados. Se verifican los identificadores de los archivos originales y la coincidencia del resultado de V5 antes de comparar. Solo se publican agregados.

```sh
node --test leverage/engine.test.mjs
ROOT="$PWD"
for period in long extension
do
  (
    cd "$(mktemp -d)" || exit 1
    python3 "$ROOT/leverage/history.py" "$period"
    node "$ROOT/rows.mjs" quotes > train.csv
    node "$ROOT/adapt/replay.mjs" train.csv "$period" model
    node "$ROOT/leverage/run.mjs" "$period"
  )
done
```

Los agregados del panel se guardan en [evidence.mjs](evidence.mjs) con precisión de ocho decimales. Los precios completos y los resultados individuales permanecen en el entorno temporal.
