# Boty · Filtro por sesión de XAU/USD

26 de diciembre de 2026 · [Panel](https://smc.utalabs.tech/mesa/spot/tuning#sesiones) · [Prueba de noviembre y diciembre](https://github.com/eddyflores100-lang/smc-agent/actions/runs/52031509128)

**Decisión.** Mantener el modelo principal. Registrar el filtro por sesión de media hora solo en simulación. La mejora inicial se invierte en el segundo archivo. Ninguno de los dos filtros supera el 76 % ni cubre el diferencial en promedio en los dos bloques de Dukascopy.

## Comparación con entrada cinco minutos después de la señal

| Precios | Árboles | Por sesión | Media de árboles | Media por sesión |
|---|---:|---:|---:|---:|
| [2025](long.json) | 673/1.282 · 52,50 % | 519/950 · 54,63 % | −1,83 pb | −0,26 pb |
| 2026 hasta el 19 de octubre | 594/1.157 · 51,34 % | 460/838 · 54,89 % | −2,52 pb | −1,75 pb |
| Ambos períodos | 1.267/2.439 · 51,95 % | 979/1.788 · 54,75 % | −2,15 pb | −0,96 pb |
| [1 nov. a 18 dic. 2026](extension.json) | 104/184 · 56,52 % | 49/95 · 51,58 % | −1,68 pb | −0,94 pb |
| [Swissquote, 20 a 24 dic. 2026](swiss.json) | 15/22 · 68,18 % | 7/10 · 70,00 % | +2,62 pb | +1,19 pb |

Se compara el punto medio entre los minutos 5 y 35. Los empates se excluyen del acierto direccional y pagan diferencial en la media. En una compra se entra al precio vendedor y se sale al comprador. En una venta se hace lo inverso. Un punto básico equivale al 0,01 %. Faltan comisiones, deslizamiento y ejecución real. Los resultados son reconstrucciones. La [prueba inmediata anterior](../README.md) mide del minuto 0 al 30 con una categoría lateral y otros requisitos de cierre.

## Qué falló

- El filtro selecciona otras ventanas. Cuando los dos aceptan una señal, la dirección es idéntica por diseño. En 19.284 ventanas, la cobertura bajó del 12,65 % al 9,28 %. Hubo 657 decisiones comunes con dirección evaluable y 341 aciertos. En las 1.131 nuevas hubo 638 aciertos. Solo 887 de las 1.789 señales del filtro por sesión superaron el diferencial. Un punto básico adicional de coste dejaría la media en −1,96 pb.
- En noviembre y diciembre hubo 24 aciertos de 38 en común y solo 25 de 57 entre las incorporadas. Predecir siempre subida habría acertado 55 de las 95. El acuerdo con los árboles tampoco fue estable. La regresión sola obtuvo 66/122 y una media cercana a cero. Sería arriesgado volver a elegir el filtro mirando este mismo período.
- Swissquote tiene 10 señales del filtro nuevo y 7 subidas. Acertó tanto como elegir siempre subida. Aún faltan datos futuros para medir si se mantiene.
- En una hora, después de reservar 800 observaciones iniciales, sustituir el umbral fijo por el percentil 90 de las 800 puntuaciones anteriores aumentó el número de cierres de 287 a 637, pero redujo el acierto del 58,89 % al 52,90 % y la media de +0,18 a −2,01 pb. Se conserva el umbral fijo.

## Método y límites

El ajuste Ridge usa 42.698 etiquetas resueltas de 2020 a 2023, regularización de 30.000 y un objetivo acotado que reduce la influencia de casos extremos. Usa medias horas de UTC, Londres y Nueva York con cambios de horario, día de semana, variaciones, volatilidad, diferencial e interacciones. El percentil 90 de la magnitud de la puntuación se fija con 11.188 observaciones de 2024. La puntuación es una estimación continua, no una probabilidad de acierto. El filtro requiere acuerdo con la dirección de los árboles antes del umbral original.

Se verificaron 19.284 puntuaciones de Python frente a JavaScript con tolerancia de 10⁻¹¹. Reescribir las etiquetas posteriores a 2024 deja los parámetros intactos. Los años 2025 y 2026 se consultaron al explorar variantes. El [intervalo descriptivo del 95 %](difference.json) para la diferencia de acierto es de +0,25 a +5,33 puntos porcentuales con 10.000 remuestreos emparejados de 95 semanas. No corrige por la búsqueda de variantes. El segundo archivo se evaluó con pesos congelados, pero esos meses ya se habían examinado con los modelos anteriores.

La siguiente prueba registra cada decisión durante los primeros 90 segundos, separa huecos, empates y cierres pendientes y compara ambos filtros en las mismas horas disponibles. El registro excluye señales sin las dos decisiones originales. Ningún resultado reconstruido cuenta en vivo. Conviene comprobar en semanas nuevas si las señales añadidas cubren los costes y si el acierto supera la dirección constante. Sin esas dos condiciones no hay fundamento para promover el filtro.

## Reproducción

Desde la carpeta superior, con el entorno, la variable WORK y los datos de la [guía](../README.md), ejecutar lo siguiente. El ajuste escribe una copia de los parámetros en la carpeta temporal. El comparador usa los pesos publicados y verifica la equivalencia de las predicciones.

```sh
python3 followup/train.py "$WORK/model.csv" "$WORK"
node followup/compare.mjs "$WORK/model.csv" "$WORK/long.csv" long "$WORK/parity.csv"
python3 followup/audit.py "$WORK/long.csv"
python3 followup/difference.py "$WORK/long.csv"
node followup/compare.mjs "$WORK/weeks.csv" "$WORK/extra.csv" extension
python3 followup/audit.py "$WORK/extra.csv"
node --test test.mjs shadow.test.mjs followup/session.test.mjs
```

En una instalación existente, aplicar de nuevo el esquema aditivo de [shadow.sql](../shadow.sql) antes de publicar. El filtro comparte el indicador XAU_SHADOW_ENABLED. Sus registros se guardan aparte en xau_session_v2. El panel usa únicamente consultas de lectura.
