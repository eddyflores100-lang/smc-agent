# Boty · Rentabilidad de compras de XAU/USD

[Seguimiento de compras](https://smc.utalabs.tech/mesa/spot/tuning#compras) · [Prueba semanal con reglas fijas](https://github.com/eddyflores100-lang/smc-agent/actions/runs/52039056256)

**Decisión del 26 de diciembre de 2026.** Dejar el filtro en simulación y conservar el agente principal. La mejora en el histórico largo no se sostuvo en la segunda muestra. No se abrieron posiciones.

## Resultados con US$ 1.000 fijos por compra

La comparación parte de las compras elegidas por el [filtro por sesión](../followup/README.md). Se utiliza el precio vendedor cinco minutos después de la señal y el comprador al minuto 35. El resultado incluye el diferencial. Se excluyen comisiones, deslizamiento, financiación, apalancamiento y reinversión. El acumulado suma los resultados en dólares. No representa un rendimiento anual ni una cuenta real.

| Período | Compras antes y después | Media anterior | Media con filtro | Saldo anterior | Saldo con filtro |
|---|---:|---:|---:|---:|---:|
| [2025](long.json) | 630 → 147 | −0,028 | +0,159 | −17,54 | +23,42 |
| 2026 al 19 de octubre | 565 → 130 | −0,300 | +0,243 | −169,32 | +31,53 |
| Ambos períodos | 1.195 → 277 | −0,156 | +0,198 | −186,86 | +54,95 |
| [1 nov. a 18 dic. 2026](extension.json) | 55 → 16 | +0,237 | −0,167 | +13,02 | −2,68 |
| [20 a 24 dic. 2026, Swissquote](swiss.json) | 6 → 1 | +0,200 | +0,036 | +1,20 | +0,04 |

Los dos primeros bloques usan precios de Dukascopy. Los archivos omiten los períodos entre cortes. Se eligieron las reglas tras explorar datos de 2024 a octubre de 2026, incluidos horarios de salida, cierres anticipados, amplitud del diferencial y movimientos recientes. Los resultados de la segunda muestra para este filtro se consultaron después de fijar los parámetros. Esos meses ya se habían usado para otras comparaciones. Los tres bloques son históricos. El registro prospectivo comienza vacío.

## Regla y riesgo

El filtro solo considera compras del modelo por sesión. Rechaza una compra cuando el retorno logarítmico de los últimos cinco minutos es igual o inferior a menos la mitad de la raíz de la media de los cuadrados de los últimos 48 retornos. También la rechaza si el diferencial relativo al precio supera en más del 0,5 % su media de las últimas 49 cotizaciones. Ambas condiciones usan únicamente datos conocidos antes de emitir la señal. El umbral de 0,5 % es relativo a la media del diferencial.

- Quedaron 277 de 1.195 compras, el 1,44 % de las 19.284 ventanas elegibles, por debajo del objetivo de cobertura del 5 %. Ganaron 146 de las 277. El cociente de ganancias brutas entre pérdidas brutas subió de 0,83 a 1,31. La mayor caída acumulada entre un máximo y un mínimo posterior pasó de US$ 226,28 a US$ 19,46. Se mide al cerrar cada compra. La racha máxima bajó de nueve pérdidas a siete.
- Solo 10 de 22 meses cerraron con saldo positivo, con octubre parcial. El intervalo descriptivo del 95 % de la media va de −0,78 a +5,00 puntos básicos. El cálculo usa [10.000 remuestreos de semanas](uncertainty.json) y no corrige la selección de variantes. Sin la mejor operación la media queda en +1,41 puntos básicos.
- Cada punto básico equivale a US$ 0,10 por US$ 1.000. Un coste adicional de un punto básico por operación deja US$ 27,25 acumulados. Con dos puntos el saldo es −US$ 0,45. La segunda muestra pierde incluso sin ese coste adicional.
- La [primera versión](strict-long.json) exigía que el diferencial no excediera la media. Descartó las [seis compras de Swissquote](strict-swiss.json) y [perdió US$ 3,04](strict-extension.json) en la segunda muestra. Las 1.060 cotizaciones de Swissquote tenían el mismo diferencial nominal de US$ 0,69 por onza. Con un diferencial nominal fijo, el relativo también cambia cuando cambia el precio.
- Para evaluar esa sensibilidad se mantuvo cada punto medio de Dukascopy y se reconstruyeron las dos cotizaciones con un diferencial fijo de US$ 0,69. Se recalcularon las señales desde cero. En 2025 y 2026 hasta el corte, la [regla estricta](strict-stress.json) retuvo 45 compras y perdió US$ 0,19. La [tolerancia elegida](stress.json) retuvo 331 y ganó US$ 13,66, solo US$ 0,041 por compra. Con US$ 0,10 adicionales por compra perdería US$ 19,44. Se probaron varias tolerancias. Este escenario hipotético no sustituye al historial de Swissquote.

## Reproducir

Usar el entorno y las variables de la [guía](../README.md) desde la carpeta superior. El archivo de diciembre de 2024 solo se usa como contexto inicial en la prueba de diferencial fijo. Las cifras de 2024 se excluyen de los totales. El código inicial de umbral estricto se conserva en la [primera ejecución](https://github.com/eddyflores100-lang/smc-agent/actions/runs/52038933009).

```sh
node profit/replay.mjs "$WORK/model.csv" long "$WORK/buy"
node profit/replay.mjs "$WORK/weeks.csv" extension "$WORK/weekly"
python3 profit/stress.py fixed "$WORK/months" "$WORK/fixed"
node rows.mjs "$WORK/fixed" > "$WORK/fixed.csv"
node profit/replay.mjs "$WORK/fixed.csv" long "$WORK/stress"
python3 profit/stress.py "$WORK/buy.csv" "$WORK/stress.csv"
node --test test.mjs shadow.test.mjs followup/session.test.mjs
```

Se puede reproducir Swissquote usando las entradas indicadas en la guía y el modo swiss de replay.mjs. En nuevas instalaciones aplicar shadow.sql antes de activar XAU_SHADOW_ENABLED. Cada veredicto se vincula a la primera decisión de sesión por hora y segundo de emisión, sin completar fechas anteriores. Las señales sin pareja, los precios pendientes y los cierres perdidos se informan aparte. El panel solo lee estos datos. No hay promoción automática ni órdenes.
