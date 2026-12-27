# Boty V5 · Aprendizaje de errores por horario

27 de diciembre de 2026 · [Panel](https://smc.utalabs.tech/mesa/spot/tuning#aprendizaje) · [Validación cronológica](https://github.com/eddyflores100-lang/smc-agent/actions/runs/52073264445)

**Estado.** Simulación paralela del filtro de compras a 30 minutos. El modelo principal sigue intacto y la versión de pausas V4 se conserva como comparación independiente. La evidencia sigue siendo insuficiente para operar con dinero real. La peor racha histórica aumentó de siete a nueve pérdidas.

## Cómo cambia cada decisión

V5 parte de las compras que acepta [V3](../profit/README.md), con los mismos filtros de caída y diferencial. Aprende una puntuación de rentabilidad para cuatro franjas de seis horas de Nueva York, con ajuste del horario de verano. Cada vez que llega una señal, recupera los resultados de los 90 días anteriores de la misma franja. Exige que hayan pasado 35 minutos más 90 segundos y que los dos precios se hayan registrado a tiempo. Excluye cierres ausentes y futuros. No reescribe decisiones.

Una señal equivale a US$ 1.000 sin reinversión. Se compra al precio vendedor del minuto 5 y se sale al comprador del minuto 35. El escenario principal resta otro US$ 0,10 por compra como supuesto de costes. La comisión real y el deslizamiento son desconocidos. Una operación descartada por V5 se sigue midiendo de forma hipotética para corregir las omisiones, sin sumar su resultado al saldo de V5.

Al reunir ocho cierres por franja, se omite una señal si la media ajustada es inferior a −US$ 0,20. Cada observación pesa como máximo ±US$ 2 en la media para limitar el efecto de valores extremos. El saldo publicado usa el resultado completo. El filtro vuelve a aceptar señales cuando la puntuación se recupera. Mientras falta historial, V5 reproduce V3. Este aprendizaje cambia la selección de entradas. Los pesos de los árboles se mantienen fijos.

El sábado desde las 09:00 de Quito, el colector guarda una revisión de los 90 días anteriores. Reintenta cada media hora ese día si no existe un registro. El control de duplicados impide reemplazar la primera revisión. El panel muestra la última revisión y el balance de 120 días. El JSON incluye las últimas 12 decisiones en learning.recent. El historial en vivo se construye con Swissquote, sin importar los ensayos de Dukascopy.

## Qué muestran las pruebas

| Tramo | Compras V3 → V5 | Saldo V3 → V5 en US$ | Caída máxima V3 → V5 en US$ |
|---|---:|---:|---:|
| [2025](long.json) | 147 → 103 | +8,72 → +19,93 | 24,76 → 21,06 |
| 2026 hasta el 19 de octubre | 130 → 114 | +18,53 → +20,38 | 21,04 → 13,85 |
| Ambos tramos | 277 → 217 | +27,25 → +40,31 | 24,76 → 21,06 |
| [1 nov. a 18 dic. de 2026](extension.json) | 16 → 15 | −4,28 → −3,46 | 7,59 → 7,59 |
| [Swissquote, 20 a 24 dic.](swiss.json) | 1 → 1 | −0,06 → −0,06 | 0,06 → 0,06 |
| [Diferencial fijo hipotético de US$ 0,69](stress.json) | 331 → 237 | −19,44 → −8,23 | 25,95 → 19,21 |

En los dos primeros tramos V5 evitó 33 pérdidas y dejó pasar 27 ganancias. 114 de 217 compras resultaron rentables. La media subió de US$ 0,098 a US$ 0,186. Las 217 compras equivalen al 1,13 % de las 19.284 ventanas de entrada disponibles. La muestra no cumple el objetivo de cobertura del 5 % ni el objetivo de 76 % de aciertos.

El bloque largo arranca en 2025 sin memoria y conserva el historial entre años. La [semilla](seed.json) recoge únicamente cierres de V3 de los 90 días previos al 20 de octubre. La ejecución semanal usa esa memoria, actualiza con las dos oportunidades del 20 al 31 de octubre y luego mide noviembre y diciembre. En ese último período se evitó una sola pérdida de US$ 0,82. Al reiniciar desde cero el 1 de noviembre, ambas versiones hicieron las mismas 16 compras y perdieron US$ 4,28.

Se exploraron más de cien combinaciones de horarios, impulso, volatilidad, similitud y ventanas temporales antes de elegir esta variante. Son datos exploratorios. El tramo posterior se procesó con la regla fijada, pero sus precios ya habían servido para otros experimentos. La [comprobación independiente en Python](check.json) obtuvo un intervalo descriptivo del 95 % de −US$ 0,027 a +US$ 0,211 para la diferencia de medias por compra mediante 10.000 remuestreos de 87 semanas con operaciones. Incluye cero y no corrige la selección entre variantes. Hace falta evidencia nueva.

## Reproducción

Desde mesa/tuning, con las variables y los datos de la [guía](../README.md) y el [escenario de diferencial fijo](../profit/README.md), ejecutar lo siguiente.

```sh
node adapt/replay.mjs "$WORK/model.csv" long "$WORK/long"
cmp "$WORK/long-seed.json" adapt/seed.json
node adapt/replay.mjs "$WORK/weeks.csv" extension "$WORK/extension"
node adapt/replay.mjs "$WORK/fixed.csv" stress "$WORK/stress"
python3 adapt/check.py "$WORK/long.csv" "$WORK/stress.csv"
node --test test.mjs shadow.test.mjs followup/session.test.mjs
```

Los resultados JSON bajo 0, 1 y 2 corresponden a distintos costes adicionales en puntos básicos. Cada escenario aprende con su propio coste. En otras instalaciones aplicar shadow.sql antes de activar XAU_SHADOW_ENABLED. Las tablas de V5 no se mezclan con las decisiones de V3 ni V4.
