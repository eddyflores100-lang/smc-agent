# AliceLabs · fusión de modelos

[Comparar resultados en el simulador](https://smc.utalabs.tech/mesa/simulador.html?s=XAUUSD) · [Flujo de evaluación](../.github/workflows/fusion.yml) · [Informes agregados](https://github.com/eddyflores100-lang/smc-agent/tree/market-models/fusion)

## Pregunta

¿Una combinación que aprende del error direccional anterior supera al estimador de precio de AliceLabs y a pronosticar siempre una subida en las mismas sesiones? La prueba de cuatro horas se compara con la dirección alcista y la frecuencia histórica. El estudio de cuatro horas de Dot empleó otros horarios y observaciones, por lo que sus porcentajes no se restan de los actuales.

[Descargar tabla de resultados](resultados-fusion.csv) · [Prueba principal](https://github.com/eddyflores100-lang/smc-agent/actions/runs/49381606541) · [Prueba de una hora](https://github.com/eddyflores100-lang/smc-agent/actions/runs/49383271185)

## Componentes utilizados

| Implementación | Licencia | Función en esta prueba |
|---|---|---|
| [aeon, MiniRocket](https://github.com/aeon-toolkit/aeon/tree/v1.1.0/aeon/transformations/collection/convolution_based) | BSD-3-Clause | Transformación de 32 rendimientos normalizados con 336 características y regresión logística |
| [CatBoost](https://github.com/catboost/catboost) | Apache-2.0 | Clasificación con árboles potenciados de profundidad cuatro |
| [scikit-learn](https://github.com/scikit-learn/scikit-learn) | BSD-3-Clause | ExtraTrees, logística regularizada, 123 vecinos y combinación de predicciones previas |
| [River, ADWIN](https://github.com/online-ml/river/tree/0.22.0/river/drift) | BSD-3-Clause | Detección de cambios en el error cuadrático y reducción de la memoria de pérdidas |

Las dependencias se instalan desde sus distribuciones de Python. [Chronos](https://github.com/amazon-science/chronos-forecasting) también se revisó. Quedó fuera para poder rastrear los datos de ajuste de cada componente por fecha. No se usaron pesos preentrenados de terceros ni claves de pago para este experimento.

## Diseño de la fusión

1. La sexta señal es la fracción alcista del entrenamiento con un ajuste hacia 0,5. Las otras cinco se obtienen de CatBoost, MiniRocket, ExtraTrees, regresión logística y vecinos cercanos.
2. Cada trimestre se reentrena desde cero. La etiqueta más reciente que se admite debe haber cerrado antes de empezar el trimestre evaluado. Se usan hasta 3.200 ejemplos diarios o 6.000 intervalos de cuatro horas. Los escaladores y umbrales de las convoluciones se ajustan en ese tramo.
3. Desde 2020 se generan probabilidades sin usar el resultado correspondiente. Cada vez que se conoce el cierre se actualiza la pérdida cuadrática de cada experto. El ponderador mezcla un 60 % del error acumulado general y un 40 % del error en el régimen actual. El régimen depende de la volatilidad reciente frente a su mediana histórica.
4. Un segundo combinador logístico aprende de probabilidades históricas fuera de la muestra de ajuste y sus interacciones con el régimen. Actualiza sus coeficientes cada 42 observaciones con hasta 1.500 resultados resueltos. ADWIN puede adelantar la actualización al detectar un cambio.
5. La probabilidad final reserva un 55 % a la mezcla ponderada por pérdida y un 45 % al segundo combinador. El cambio de precio previsto multiplica el margen de dirección, dos veces la probabilidad menos uno, por la mediana de la magnitud de las últimas 252 variaciones. Es una estimación experimental del precio, independiente del porcentaje de aciertos.
6. El filtro exige al menos cinco votos de seis y una distancia a 0,5 de al menos el percentil 80 de las distancias de 2021–2023, con un suelo de 0,025. Un caso filtrado sigue en la evaluación general. No se eliminan fallos después de conocer el resultado.

## Medición

- El periodo común incluye cierres del 1 de enero de 2024 al 30 de septiembre de 2026. El código de esta fusión se fijó antes de ejecutar su prueba. Ya se habían observado resultados agregados del modelo previo en esos años. Es un ejercicio histórico con actualización cronológica, no una prueba prospectiva independiente.
- Cada predicción se emite con la información disponible en la serie hasta ese punto. Las series macroeconómicas de la [reconstrucción](REPLAY.md) conservan los rezagos de investigación. Pueden existir revisiones y desfases de publicación. GPR procede de [Caldara e Iacoviello (2022)](https://www.matteoiacoviello.com/gpr.htm), bajo CC BY, con descarga el 14 de diciembre de 2026. Las fechas de conflictos son explicativas. El ajuste no utiliza etiquetas sobre guerras conocidas posteriormente.
- El oro al contado usa [minutos de compra y venta de Dukascopy](https://github.com/kevingtlin/Market-Data-Lab/tree/9d19afba6e1a1c2f9c4fbe85cb2fcf2778584dc7). El cierre diario y sus filtros son los del estudio anterior. En cuatro horas se prueban inicios de 00, 04, 08 y 12 según el reloj de Nueva York, de lunes a viernes. Se requieren 240 minutos continuos, movimiento suficiente en la hora previa y diferencial positivo. Se descartan ventanas cruzadas entre archivos mensuales sin cobertura completa. La información diaria entra al día siguiente.
- Para la dirección de cuatro horas se compara el punto medio de entrada y salida de cada intervalo. La simulación de coste compra al precio vendedor o vende al comprador un minuto después, sale cuatro horas después del origen en el lado opuesto y resta un punto básico adicional. No se incluye financiación, deslizamiento variable ni una simulación de cartera. No se aplica este cálculo a las predicciones diarias.
- Se excluyen empates de dirección y se incluyen en el error de precio. El intervalo aproximado al 95 % usa 1.500 remuestreos circulares de bloques de 20 cambios diarios u 80 cambios de cuatro horas. El intervalo de la diferencia se calcula sobre observaciones emparejadas con la regla alcista. Los mercados, intervalos y subgrupos no son independientes.
- El Brier mide el error cuadrático de la probabilidad de subida. Una probabilidad constante de 0,5 obtiene 0,25. La confianza de un pronóstico y la proporción observada de aciertos son métricas distintas.
- El simulador muestra una instantánea vinculada a la ejecución. La publicación de un nuevo informe no sustituye modelos operativos. La investigación no ejecuta órdenes, no se conecta al broker ni altera los registros de predicción anteriores.

## Reproducción

La ejecución de GitHub Actions usa Python 3.11, un hilo por biblioteca numérica y dependencias versionadas. Se puede repetir a mano desde el flujo de trabajo, o con estos comandos en un entorno aislado desde la raíz del proyecto.

```sh
python -m pip install -r mesa/fusion/requirements.txt
python mesa/fusion/test_fusion.py
python mesa/fusion/study.py daily
python mesa/fusion/study.py spot
node mesa/fusion-ui.tests.mjs
```

Solo se archivan resultados agregados, una muestra por instrumento diario y la huella SHA-256 de cada trayectoria. Las consultas externas pueden devolver revisiones. Los controles comprueban invariancia ante cambios de datos futuros, la cronología del entrenamiento, los denominadores y la coherencia de los años.

## Experimento adicional de una hora

[Evaluación de oro al contado](../.github/workflows/gold-hour.yml). Se añadió después de conocer los resultados diarios y de cuatro horas. Usa la misma fuente y fechas. Es otro horizonte y no una réplica independiente. Usa los precios observados y los diferenciales, sin factores externos.

- Inicios en las horas enteras de 00 a 15 de Nueva York, lunes a viernes. Se requieren las tres horas anteriores sin huecos, diferencial positivo y al menos 20 cambios durante la última hora. No se rellenan huecos entre archivos mensuales. Cada estimación se construye al cierre del minuto indicado. El coste simulado emplea el lado ejecutable un minuto después y el cierre del intervalo, más un punto básico adicional.
- Cinco expertos se entrenan anualmente con los seis años previos. Se combinan CatBoost general, CatBoost especializado por tramo de cuatro horas, ExtraTrees, regresión logística y una frecuencia por hora suavizada. Sus datos describen el recorrido, presión, volatilidad, cambios de precio y diferencial de los últimos 5 a 180 minutos.
- La combinación usa 65 % de logística entrenada con predicciones cronológicas de 2017–2019 y 35 % de media de los cinco modelos. Un segundo CatBoost aprende entre 2020 y 2022 qué caracteriza a un acierto. En 2023 se fija el umbral de calidad en el percentil 90, con suelo de 0,025. La puntuación promedia la probabilidad de acierto menos 0,5 y la distancia de la predicción a 0,5. Se exigen al menos cuatro votos. El error de precio utiliza la mediana de magnitudes de una ventana de 504 observaciones anteriores con un mínimo de 400 válidas. El remuestreo usa bloques de 320 observaciones.
- No se compara directamente con la prueba inicial de Dot de 278 casos. Los horarios, reglas y periodos difieren. No se comparten cotizaciones originales ni se abren operaciones.

## Interpretación

El cuadro por fecha del modelo anterior y las proyecciones de la fusión son ejercicios distintos. Un grupo filtrado pequeño es muy sensible a un único error. En GBP/USD la primera ventana produjo 13 aciertos de 18 casos, mientras que de octubre al último cierre disponible de diciembre de 2026 hubo dos de cuatro. En conjunto son 15 de 22. No hay evidencia de un 70 % sostenido. El intervalo de remuestreo del panel corresponde a todos los cambios de precio del tramo principal.

La prueba de una hora corrige un problema detectado en un primer cálculo de la magnitud del error. Una ventana con un hueco hacía que faltasen proyecciones de precio aun cuando ya había muchos ejemplos anteriores disponibles. Los errores de ambos métodos se comparan en los mismos cierres. La prueba rechaza ausencias en los precios previstos y comprueba los promedios anuales ponderados antes de publicar.
