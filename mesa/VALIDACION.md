# ¿Puede SMC llegar al 70 % de aciertos?

**Corte del 14 de diciembre de 2026, 09:00 de Quito.** En 6.430 pruebas horarias, Bayes–Markov aportó 24 aciertos adicionales al compararlo con la base. Es una diferencia de 0,37 puntos porcentuales. El resultado no demuestra que la mejora se mantenga. El modelo se evalúa en paralelo y no ejecuta órdenes.

| Serie de Yahoo Finance | Casos | Base SMC | Bayes–Markov |
|---|---:|---:|---:|
| BTC-USD | 2.016 | 50,89 % | 52,03 % |
| EURUSD=X | 1.272 | 54,64 % | 56,21 % |
| GBPUSD=X | 1.272 | 49,69 % | 50,79 % |
| GC=F, futuros de oro | 941 | 51,12 % | 51,33 % |
| NQ=F, futuros del Nasdaq | 929 | 52,21 % | 48,44 % |
| **Conjunto** | **6.430** | **51,62 %** | **51,99 %** |

## Cómo interpretar los porcentajes

- En la prueba binaria se compara subida frente a ausencia de subida. Una probabilidad del 50 % se clasifica como ausencia de subida. Hubo 784 empates de probabilidad en la base y 114 precios sin cambio.
- Con las reglas direccionales del registro en vivo, que excluyen empates de cualquiera de los dos modelos y precios planos, quedan 5.539 casos históricos comunes. La base acertó 2.826 (51,02 %) y Bayes–Markov 2.844 (51,35 %).
- El error Brier bajó de 0,250213 a 0,249745. La referencia que asigna siempre 50 % obtiene 0,250. Cuanto menor es el error, mejor.
- Un remuestreo exploratorio de 5.000 muestras por día UTC, agrupando los mercados de cada fecha, da una banda del 95 % de −0,81 a +1,59 puntos para la diferencia binaria. Incluye cero. Los 85 días pueden estar correlacionados entre sí. No es una garantía sobre nuevos mercados u horas.
- Si se seleccionan solo las estimaciones de Bayes–Markov de al menos 55 % en una dirección, acertó 233 de 420 (55,48 %). Solo cubrió el 6,53 % de la muestra. Este subconjunto es distinto de las 420 pruebas recientes.

## Por qué el porcentaje ronda el 50 %

La base busca 36 episodios parecidos. La frecuencia sin ajuste tuvo un Brier de 0,255221. El ajuste estadístico redujo los extremos, pero al mantener el signo respecto del 50 % dejó intactos los 3.319 aciertos. Los modelos de lenguaje explican la estimación, sin votar en ella. Añadir proveedores de texto no cambia por sí solo la tasa de acierto.

En la ventana reciente de la app, la base acertó 211 de 420 casos (50,24 %), Bayes–Markov 206 (49,05 %) y el adaptativo 180 (42,86 %). En 412 de 420 casos la base quedó a menos de cinco puntos del 50 %. Esta muestra se solapa con la de tres meses. El registro futuro se contabiliza desde el primer ciclo posterior al despliegue, sin reconstruir supuestas señales en vivo.

## Métodos de AliceLabs considerados

- [OpenGravity](https://github.com/eddyflores100-lang/OpenGravity/blob/2e4531d9dd6f715c5aa57d9de7aebf1c6b083943/scoring.py) usa una función logística con factores económicos de empresas. El modelo nuevo usa la escala logística para combinar probabilidades, sin los coeficientes empresariales.
- [Lottery Predictor](https://github.com/eddyflores100-lang/lottery-predictor/tree/ea9951345c17ca895b60801a06d3a75fc5c891a7/scripts/lottery_predictor/engines) contiene actualización beta y transiciones de Markov. Aquí se implementan de nuevo para subidas y cierres sin subida. No se usan sorteos, datos de empresas ni código Python.
- El tercer estado combina la última dirección con la posición de EMA 9 frente a EMA 21. Se usó el par de medias del probador de estrategias de AliceLabs, sin transferir reglas de ejecución.

## Método reproducible

Se solicitaron tres meses de velas de una hora por activo. Se excluyeron velas abiertas, incompletas y fuera de hora. El primer tramo sirve para inicializar el modelo. Los bloques de evaluación contienen hasta 96 velas, sin repetir fechas dentro de cada activo. Se construyen desde el final hacia atrás con hasta 350 cierres por bloque y un mínimo de 250. Cada predicción usa solo datos ya cerrados. Se omiten saltos temporales y casos en que la base no puede emitir una estimación. El horizonte es de cierre a cierre, sin simulación de comisiones ni precios de ejecución. El histórico puede incluir revisiones posteriores del proveedor.

Bayes–Markov usa tres recuentos de transiciones, una distribución inicial Beta(5,5) y una media de logaritmos de razones de probabilidades. Las muestras se solapan y no se multiplican como si fueran independientes. La distancia al 50 % se ajusta con los errores anteriores. Los dos modelos se miden sobre las mismas horas.

Los [resultados agregados](./validation.json) incluyen la cobertura de cada método. Para repetir la evaluación con una copia propia de los cierres, usa `node mesa/validate.mjs precios.json` con un mapa de símbolos de la app a listas de objetos con `time` en segundos Unix y `close` positivo. La copia debe mantener los intervalos de mercado sin rellenar huecos. Las revisiones o cambios de ventana pueden modificar las cifras. Las pruebas deterministas están en `node mesa/bayes.tests.mjs`.

© 2026 AliceLabs LLC. [Licencia](../LICENSE).
