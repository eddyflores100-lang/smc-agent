# Boty · Control de pérdidas en compras de XAU/USD

27 de diciembre de 2026 · [Panel de controles](https://smc.utalabs.tech/mesa/spot/tuning#controles) · [Registro JSON](https://smc.utalabs.tech/mesa/spot/tuning.json)

**Decisión.** Mantener la versión 4 en simulación separada. En los precios originales, las pausas y el límite de diferencial redujeron el saldo y no redujeron la caída máxima del período completo. El modelo principal y el filtro 3 siguen intactos. Ninguna cartera experimental tiene acceso a órdenes.

## Qué se controla

1. Se conserva la [regla de compra anterior](../profit/README.md). Filtra las caídas de los cinco minutos previos y los diferenciales superiores al 100,5 % de la media de 49 cotizaciones.
2. El nuevo control añade un máximo absoluto de 2 puntos básicos al emitir la señal. Un diferencial de 2 puntos equivale al 0,02 % del precio medio. El precio de entrada cinco minutos después puede tener otro diferencial.
3. Boty espera a conocer el resultado de la compra simulada anterior. Si falta un precio de cierre o de entrada, bloquea nuevas compras mientras esa operación siga dentro de la ventana de siete días.
4. Tres o más cierres negativos consecutivos en la ventana móvil de siete días activan una pausa de 24 horas desde la última pérdida. Una nueva pérdida puede reactivar la pausa. Puede haber más de tres pérdidas seguidas si pasan más de 24 horas entre señales.
5. Cuando el saldo de cierres de los últimos siete días cae US$ 10 o más desde su máximo en esa ventana, se suspenden nuevas compras hasta que la caída móvil vuelva a ser inferior a US$ 10. La ventana avanza aunque no se compre. Esto no limita la pérdida individual ni la caída del período completo.

Solo las compras aceptadas afectan al estado. La decisión usa datos disponibles al inicio del intervalo. Se guarda durante los primeros 90 segundos. Una señal descartada puede mostrar un resultado hipotético posterior, siempre fuera del saldo. La interfaz muestra las 12 últimas decisiones y el JSON incluye el registro de 120 días bajo controls.ledger. Los códigos drop, wide y both proceden del primer filtro. Los códigos spread, streak, drawdown, pending y missing corresponden a los controles nuevos.

## Comparación en dólares

Cada compra representa US$ 1.000 fijos. Se entra al precio vendedor en el minuto 5 y se sale al comprador en el minuto 35. Se añade un coste supuesto de US$ 0,10 por compra cerrada en ambas columnas, equivalente a un punto básico. No se reinvierte ni se usa apalancamiento. La comisión real y el deslizamiento se desconocen. El informe anterior solo descontaba el diferencial.

| Datos | Compras sin y con controles | Saldo sin y con controles | Caída máxima sin y con controles |
|---|---:|---:|---:|
| [2025 al 19 oct. de 2026](long.json) | 277 → 230 | +27,25 → +9,27 | 24,76 → 24,97 |
| [1 nov. al 18 dic. de 2026](extension.json) | 16 → 15 | −4,28 → −7,41 | 7,59 → 9,37 |
| [20 al 24 dic. de 2026 en Swissquote](swiss.json) | 1 → 1 | −0,06 → −0,06 | 0,06 → 0,06 |
| [Escenario hipotético con diferencial fijo de US$ 0,69 por onza](stress.json) | 331 → 176 | −19,44 → −4,28 | 25,95 → 21,58 |

En el primer tramo los controles adicionales descartaron 35 señales por diferencial, 5 por racha, 4 por caída acumulada y 3 por cierres pendientes. La ganancia media bajó de US$ 0,098 a US$ 0,040. La peor racha pasó de siete a nueve. En el segundo tramo la única operación que se omitió habría ganado US$ 3,13. La mejora relativa del escenario artificial no alcanza para acreditar rentabilidad.

Se comprobó también una [versión sin límite absoluto](pause-long.json) con pausas. Su saldo fue +US$ 18,81 y la caída máxima US$ 28,76. Véanse los [datos semanales](pause-extension.json), [Swissquote](pause-swiss.json) y [diferencial fijo](pause-stress.json). Las dos ejecuciones semanales están documentadas en [prueba de pausas](https://github.com/eddyflores100-lang/smc-agent/actions/runs/52071905033) y [prueba completa](https://github.com/eddyflores100-lang/smc-agent/actions/runs/52072014061).

Todos estos resultados son exploratorios. Los períodos ya se habían consultado. Cada archivo comienza con una cartera vacía, sin arrastrar posiciones entre muestras discontinuas. Los cortes anuales del archivo largo conservan las decisiones calculadas de forma continua. Cada escenario de coste vuelve a simular las decisiones y los bloqueos.

## Reproducir

Desde mesa/tuning, usar el entorno y los archivos de la [guía](../README.md) y el [escenario de diferencial fijo](../profit/README.md). La primera versión de pausas está en la ejecución indicada antes.

```sh
node guard/replay.mjs "$WORK/model.csv" long "$WORK/risk"
node guard/replay.mjs "$WORK/weeks.csv" extension "$WORK/second"
node guard/replay.mjs "$WORK/fixed.csv" long "$WORK/fixed-risk"
node --test test.mjs shadow.test.mjs followup/session.test.mjs
```

El modo swiss admite el archivo de filas de Swissquote. En instalaciones existentes aplicar de nuevo shadow.sql para añadir xau_guard_v4. Su clave por intervalo impide reemplazar decisiones. El registro usa XAU_SHADOW_ENABLED y no modifica las operaciones del agente principal.
