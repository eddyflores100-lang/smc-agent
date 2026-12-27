# Boty · Pruebas de oro al contado

[Panel de seguimiento](https://smc.utalabs.tech/mesa/spot/tuning) · [Contadores en JSON](https://smc.utalabs.tech/mesa/spot/tuning.json) · [Registro principal](https://smc.utalabs.tech/mesa/spot?modo=pro)

Corte del 27 de diciembre de 2026. El modelo principal conserva sus parámetros y sus señales. Las variantes se evalúan sobre precios observados a partir de la activación. Ninguna puede cursar órdenes. La meta superior al 76 % sigue pendiente.

## Qué cambió

- [Simulador de margen V6](leverage/README.md). Compara saldos, caídas con posiciones abiertas y cierres forzosos sin modificar la selección de V5.

- [Aprendizaje de compras por horario](adapt/README.md). La simulación V5 compara señales del filtro V3, incorpora cierres posteriores y resume los resultados los sábados.

- [Controles de pérdidas](guard/README.md). Una cartera simulada aparte prueba pausas, un límite de diferencial y el resultado individual de compras aceptadas y descartadas.

- [Rentabilidad por compra](profit/README.md). El panel compara las compras del modelo por sesión con un filtro de caída reciente y diferencial. Solo se registran simulaciones.

- **[Segunda ronda de pruebas](followup/README.md)**. Un filtro adicional de 30 minutos se compara con los árboles usando la misma entrada diferida. El seguimiento prospectivo registra ambas decisiones antes de medir los resultados.

- **Una hora.** Un revisor estima en qué circunstancias acierta el modelo técnico. Utiliza la hora, la volatilidad, el diferencial relativo, el impulso y la dirección propuesta. Solo conserva o rechaza la dirección. La medición va del minuto 5 al 65. La comparación en vivo aplica esos mismos extremos al modelo principal en sus ventanas comunes. El contador original del principal sigue midiendo de 0 a 60 minutos.
- **Media hora.** Árboles de decisión estiman la dirección de un movimiento. Una regresión estima por separado la probabilidad de un cierre lateral. El modelo anterior usaba el promedio del retorno para asignar dirección y una frecuencia para asignar probabilidad. Una media cercana a cero producía muchos pronósticos laterales. En ambos métodos el intervalo lateral va de −0,5 a +0,5 puntos básicos, inclusive. El nuevo filtro utiliza la distancia entre las probabilidades de subida y bajada.
- **Seguimiento.** Cada media hora se reutilizan las últimas 49 capturas del oro. La hora completa añade el revisor. El registro distingue entre datos insuficientes, pronóstico descartado y señal seleccionada. La clave por modelo y hora impide reemplazar una decisión. Cada cierre requiere su precio exacto. Las consultas al panel solo leen el registro. El panel muestra los últimos 120 días.

## Evidencia

| Prueba con filtros | 1 h, revisor | 30 min, árboles |
|---|---:|---:|
| [Enero de 2025 a 19 de octubre de 2026](results/2025-2026.json) | 211/366 · 57,65 % | 1.238/2.415 · 51,26 % |
| Mejor dirección constante en esas ventanas | 188/366 | 1.217/2.415 |
| Cobertura de ventanas elegibles | 368/7.319 · 5,03 % | 2.440/19.284 · 12,65 % |
| Intervalo del 95 % por bloques semanales | 52,53–62,57 % | 49,23–53,37 % |
| [1 de noviembre a 18 de diciembre de 2026](results/nov-dec.json) | 7/11 · 63,64 % | 102/184 · 55,43 % |
| Cobertura en el segundo bloque | 11/558 · 1,97 % | 184/1.251 · 14,71 % |
| [Reconstrucción de Swissquote del 20 al 24 de diciembre](results/swiss-replay.json) | 1/4 | 11/22 |

En el primer bloque, dos empates horarios quedaron fuera de los aciertos de dirección. En media hora faltaron 25 cierres válidos. La cobertura de las pruebas históricas usa las ventanas con entradas suficientes. La cobertura del registro futuro incluye también las revisiones sin datos. El revisor horario solo seleccionó 86 de 3.250 horas en 2026 hasta el 19 de octubre. Esa cobertura del 2,65 % está por debajo del 5 % exigido.

**Control de media hora.** En el bloque largo, Paper30 acertó 895 de 2.415. En las 1.765 ventanas donde Paper30 eligió subida o bajada, el candidato acertó 905 frente a 871. En noviembre y diciembre fueron 102 frente a 63 en las 184 ventanas y 72 frente a 63 en las 135 con dirección del control. El error de Brier sobre las 2.415 bajó de 0,25149 a 0,24896. Un valor menor corresponde a probabilidades más cercanas al desenlace. En la reconstrucción de diciembre, con solo 17 ventanas filtradas y comunes, fueron 8 frente a 7.

**Otras pruebas.** La variante horaria directa acertó 318 de 607 frente a 330 del técnico en las mismas ventanas. El ajuste al retraso de cinco minutos conservó la dirección técnica y acertó 522 de 1.004. Ambas variantes quedan en el laboratorio. El revisor horario usa la misma dirección técnica en todas sus observaciones, de modo que el beneficio que se ensaya es la selección de horas. Los informes denominan a las cuatro pruebas `60`, `Lag`, `Risk` y `30`. Las comparaciones históricas horarias usan el técnico como referencia. El indicador conservador `historicalScreen` exige además una mejora en aciertos sobre la referencia emparejada, imposible para un filtro puro que conserva la dirección.

**Costos.** El cálculo secundario retrasa la entrada y el cierre cinco minutos y usa la punta compradora y vendedora según el sentido. Se aplica solo cuando hay movimiento entre estos dos extremos. El revisor horario promedió +0,02 puntos básicos por caso en el bloque largo y −0,98 al restar un punto básico adicional. El modelo de media hora promedió −2,15 puntos básicos en 2.439 casos con desplazamiento de cinco minutos y −1,68 en el bloque adicional. El denominador de este cálculo puede diferir del de aciertos. El diferencial no incluye comisiones ni ejecución real.

## Separación temporal

Los precios por minuto proceden del [archivo de Dukascopy](https://github.com/kevingtlin/Market-Data-Lab/tree/9d19afba6e1a1c2f9c4fbe85cb2fcf2778584dc7/xauusd). Se cotejaron 82 meses de compra y venta y se conservaron 705.899 pares al cierre de cada cinco minutos. El entrenamiento inicial usa 2020–2021. Los pronósticos de 2022 y 2023 usan únicamente años anteriores y sirven para ponderar tres regresiones, una red neuronal y árboles. La mezcla admite un peso de reserva para el 50 %. El ajuste final de esas familias llega hasta 2023. El revisor usa las propuestas técnicas de 2022 y 2023 con etiquetas ya resueltas. En 2024 se fijó el percentil 90 de cada puntuación. Los modelos descartan etiquetas que aún podían estar pendientes al inicio de cada corte.

Los años de prueba ya habían servido para otros estudios y la elección entre variantes es exploratoria. El [contraste posterior](https://github.com/eddyflores100-lang/smc-agent/actions/runs/52007431077) mantuvo parámetros fijos y utilizó [otro archivo del mismo proveedor](https://github.com/Touhid-HZ/xauusd-tick-data-2026/tree/c840da4b91ae299c9a687e10875c0d3cfa781e89). Las 6.900 observaciones de control de septiembre coincidieron en ambos lados. La reconstrucción con las 1.060 cotizaciones de Swissquote se hizo aparte. Los precios y las señales anteriores a la activación se excluyen del contador prospectivo.

La validación en vivo exige más del 76 %, al menos 100 señales resueltas, 8 semanas, 56 días, cobertura del 5 %, ningún cierre perdido y más aciertos que la mejor dirección constante. El sistema nunca promueve automáticamente a un candidato.

## Reproducir

Usar Python 3.12, Node 22 o superior y un entorno virtual. Desde esta carpeta, las siguientes instrucciones crean una carpeta de trabajo separada. Los archivos grandes se mantienen fuera de Git.

```sh
python3 -m pip install -r requirements.txt
export OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=1
WORK=$(mktemp -d)
mkdir -p "$WORK/scores" "$WORK/extra"
python3 archive.py months "$WORK/months"
node rows.mjs "$WORK/months" > "$WORK/model.csv"
python3 fit.py "$WORK/model.csv" "$WORK/scores"
python3 delay.py "$WORK/model.csv" "$WORK/scores"
python3 reviewer.py "$WORK/model.csv" "$WORK/scores"
python3 score.py "$WORK/scores"
node check.mjs "$WORK/model.csv" "$WORK/scores" parity
node --test test.mjs shadow.test.mjs
python3 archive.py weeks "$WORK/weeks"
node rows.mjs "$WORK/weeks" > "$WORK/weeks.csv"
node check.mjs "$WORK/weeks.csv" "$WORK/extra" extension
python3 extension.py "$WORK/extra"
```

Los parámetros de JavaScript deben reproducir las probabilidades de Python con tolerancia de 10⁻¹¹ y las mismas decisiones. Para la reconstrucción de Swissquote se puede entregar a `rows.mjs` un archivo JSON con las columnas `slot, stamp, received, bid, ask` de `spot_h1_ticks`. Usar como límite el 24 de diciembre de 2026 en Quito y excluir cualquier observación posterior. El registro en vivo nunca importa estos archivos.

## Operación

En una instalación nueva, aplicar el esquema de la mesa y luego `paper30.sql` y `shadow.sql` en la base de evaluación antes de activar los indicadores. El despliegue existente conserva Paper30 v3. El indicador `XAU_SHADOW_ENABLED` solo activa los nuevos registros si su valor es `YES`. Puede desactivarse sin cambiar la captura, los resultados previos ni la cuenta. La página de pruebas y su JSON son de solo lectura.
