# Boty V6 · Simulador de margen para compras de oro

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
