# Boty V11 · Seguimiento de errores en XAU/USD

[Panel](https://smc.utalabs.tech/mesa/spot/tuning#v11) · [Comparación de 575 entrenamientos diarios](https://github.com/eddyflores100-lang/smc-agent/actions/runs/52631788293) · [Extensión de diciembre](https://github.com/eddyflores100-lang/smc-agent/actions/runs/52631365409) · [Resultados agregados](results.mjs)

**Conclusión del 29 de diciembre de 2026.** Ninguna variante demostró el objetivo del 76 % ni una mejora consistente sobre V10. V11 se publica como experimento con datos nuevos. Las versiones anteriores continúan midiendo el mismo escenario. El módulo carece de interfaz de órdenes y de facultad para cambiar la cuenta o sustituir la referencia.

## Qué se corrigió

El primer seguimiento de Swissquote cubre 71 pronósticos válidos del 27 al 29 de diciembre. V10 predijo 64 subidas y ocurrieron 30. Acertó 31 veces. Después del calentamiento su ajuste cambió seis decisiones del modelo fijo, con tres aciertos recuperados y tres perdidos. No hubo compras simuladas de V9 elegibles para esa comparación. El nuevo panel separa el sesgo, el acierto de dirección, la cobertura y el resultado en dólares.

V11 conserva dos objetivos. El primero identifica si sube el precio medio entre los minutos 5 y 35 después de la señal. Un empate pertenece a la clase sin subida. El segundo estima si la compra al ask y la venta al bid superan el diferencial y los costes. El entrenamiento necesita las dos cotizaciones, sus marcas de tiempo válidas y un margen de 90 segundos tras la salida. Las últimas 49 observaciones de cinco minutos deben pasar las validaciones de V10. El ejemplo entra en el entrenamiento solo si han transcurrido más de 2.190 segundos desde su origen.

## Modelos y aprendizaje diario

Cada fecha UTC se ajustan desde cero los parámetros de V11 a un máximo de diez días anteriores. A los cinco minutos de cada hora el recolector comprueba si existe el ajuste del día. Si falta al llegar una ventana válida también intenta prepararlo. Una restricción de unicidad impide sobrescribir un ajuste ya almacenado. Fuera del día de entrenamiento no se reutilizan sus coeficientes. Con menos de 60 resultados no se generan predicciones de los modelos nuevos. La lectura de la página nunca crea un entrenamiento.

- El modelo por régimen distingue subida, caída y lateralidad con impulso a una hora, eficiencia de la trayectoria y posición frente a la media de Kaufman. A partir de 16 observaciones por régimen combina una regresión logística específica con otra común. El peso del especialista es n / (n + 60).
- La regresión con retardos usa los últimos doce retornos de cinco minutos en orden y cinco variables de contexto de precio y hora. La red neuronal de retardos comparte las entradas, entrena seis neuronas ocultas con activación tangente hiperbólica y estima dos probabilidades. Cada entrenamiento vuelve a ajustar tanto la capa oculta como las dos salidas.
- La combinación simple pondera por igual V10, el modelo por régimen, la regresión temporal y la red neuronal. V10 y sus pesos originales siguen intactos.
- El selector puntúa dirección y beneficio independientemente. Los candidatos continúan dejando constancia de sus pronósticos incluso cuando están suspendidos. Así puede medirse si se recuperan y se conservan las predicciones fallidas.
- El contexto utiliza el dólar y las tasas nominales y reales estadounidenses a diez años del radar, junto con el sentimiento de noticias de oro ya recopilado. Exige fechas de disponibilidad previas, indicadores de validez y límites de antigüedad. Para el dólar y la tasa nominal se aceptan retrasos de 2 a 4 días UTC y para la real de 4 a 6. Las noticias deben tener menos de 24 horas desde la agregación y al menos tres titulares. El contexto diario no se interpreta como cotización intradía.
- Cada factor debe acumular como mínimo cinco publicaciones anteriores distintas, con al menos tres cierres por publicación y variación suficiente. Cada publicación pesa una vez. La corrección se limita a tres puntos porcentuales. No se inventaron archivos retrospectivos de noticias. Este candidato solo podrá medirse en las parejas que se registren desde su activación.

## Cuándo se suspende una variante

Se consideran hasta 120 cierres previos de 14 días. Con menos de 48 parejas cada candidato espera. Se suspende si acierta menos que V10 o si no reduce el error medio cuadrático de las probabilidades (Brier). En dirección también tiene que superar la mejor dirección constante de la ventana y mantener la diferencia entre frecuencia prevista y observada dentro de 25 puntos. El selector usa la mayor reducción anterior de Brier entre los candidatos admisibles. Si todos quedan fuera, conserva V10 para la medición continua. La columna del selector incluye esos casos y el informe identifica las sustituciones.

El estado de la meta se calcula por separado. Exige al menos 100 pares prospectivos de los últimos 30 días, ventaja frente a V10 y la clase mayoritaria, un límite inferior de Wilson del 95 % de al menos el 76 %, y que la ventana reciente mantenga la ventaja tanto en acierto como en Brier sin empeorar el error de beneficio. Es un control descriptivo conservador. La dependencia temporal y la selección entre modelos impiden interpretar el límite como una garantía. Ninguna regla autoriza ejecución real.

El control independiente de abstención exige 48 antecedentes, ausencia de sesgo grave, mejor acierto que la clase mayoritaria, Brier inferior a 0,25 y confianza de al menos el 52 %. En la prueba larga aceptó solo 88 de 19.279 ventanas, con 48 aciertos. Se descartó para las compras. La cobertura, los descartes y las compras hipotéticas permanecen en los resultados.

## Comparación histórica

| Modelo | Ene. 2025 a 19 oct. 2026 | 1 nov. a 18 dic. 2026 | 19 a 27 dic. 2026 |
| --- | ---: | ---: | ---: |
| V10 | 9.984 / 19.279 | 646 / 1.248 | 75 / 138 |
| Especialistas por régimen | 9.739 / 19.279 | 657 / 1.248 | 72 / 138 |
| Secuencia lineal | 9.747 / 19.279 | 641 / 1.248 | 69 / 138 |
| Red neuronal | 9.809 / 19.279 | 654 / 1.248 | 67 / 138 |
| Combinación | 9.819 / 19.279 | 648 / 1.248 | 73 / 138 |
| Selector | 9.942 / 19.279 | 645 / 1.248 | 71 / 138 |

Los dos primeros periodos ya se conocían y corresponden a la referencia de V10. La última extensión usa semanas de Dukascopy verificadas por tamaño, número de filas e identificador del contenido. La semana 51 mantiene la revisión original. La 52 utiliza la [revisión adicional](https://github.com/Touhid-HZ/xauusd-tick-data-2026/tree/bfdbaf04f34d410b1458dbb5249a9af3f23d5623). El resultado de la extensión se volvió a calcular en la prueba combinada. Es una comprobación retrospectiva, con pocos días de negociación navideña. No es evidencia prospectiva.

En las 71 ventanas de Swissquote ya observadas, el modelo lineal alcanzó 37 aciertos y el selector 32, frente a 31 de V10. La red obtuvo 29. Estos ensayos reutilizan precios conocidos para diagnóstico. No se insertan pronósticos anteriores en V11.

La cuenta de evaluación parte de US$ 100 con exposición de 2× en cada periodo independiente. Solo se filtran las compras virtuales elegibles de V9 con el mismo umbral de beneficio de V10. Se descuenta el diferencial real de los precios observados, un punto básico adicional y financiación anual supuesta del 8 %. El estrés duplica estos dos cargos. El modelo por régimen obtuvo +US$ 12,90 frente a +US$ 12,19 en el tramo largo y +US$ 0,03 frente a +US$ 0,42 en el segundo. El selector dio +US$ 11,85 y +US$ 0,03. No hubo compras en la extensión. Los periodos no se suman. La simulación no reproduce lotes mínimos, deslizamiento ni condiciones concretas de un intermediario. Las trayectorias históricas son de un minuto y el registro nuevo de cinco. Una trayectoria incompleta bloquea la comparación monetaria.

## Reproducción

La [tarea completa](../../../.github/workflows/xau-regimes.yml) fija el entorno y reproduce el corte temporal, las referencias y los importes de V10. La [prueba adicional](../../../.github/workflows/xau-extra.yml) conserva solo el tramo final. En una copia limpia de `mesa/tuning` se puede ejecutar lo siguiente.

```sh
python timing/history.py --separate
python learn11/holdout.py --append
node learn10/dataset.mjs --temporal --expanded
node learn11/study.mjs --expanded
node --test test.mjs shadow.test.mjs followup/session.test.mjs leverage/*.test.mjs learn10/*.test.mjs learn11/*.test.mjs
python published.py --preview
```

El recolector usa las dos tablas aditivas de [shadow.sql](../shadow.sql). Las predicciones se relacionan con la emisión original de V10 dentro de su ventana de 90 segundos. El informe de la [API pública](https://smc.utalabs.tech/mesa/spot/tuning.json) se encuentra en `experiment`. No expone pesos del entrenamiento diario, precios individuales ni titulares. La reproducción privada con `node learn11/replay.mjs cotizaciones.jsonl pronosticos.json` utiliza las observaciones originales del recolector y las filas de V10 ordenadas, sin editar ninguna tabla.

Referencias sobre [evaluación cronológica](https://scikit-learn.org/stable/modules/generated/sklearn.model_selection.TimeSeriesSplit.html), [predicción progresiva con demora](https://github.com/online-ml/river/blob/main/river/evaluate/progressive_validation.py) y [medición del error de probabilidad](https://scikit-learn.org/stable/modules/calibration.html).
