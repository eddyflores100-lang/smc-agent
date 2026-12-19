# AliceLabs · Pruebas neuronales de una hora

[Simulador](https://smc.utalabs.tech/mesa/simulador.html?s=XAUUSD&estudio=SPOT1H) · [Cifras del 18 de diciembre de 2026, hora de Quito](./prueba-neuronal-2026-12-18.csv)

Los modelos nuevos funcionan en paralelo. La referencia reciente puede incluir horas anteriores a su lanzamiento. Solo la comparación simultánea exige un registro de ambos métodos para la misma hora. El módulo de ejecución de órdenes no consume sus predicciones. Los resultados de una simulación histórica no garantizan un resultado futuro.

## Oro al contado

[Entrenamiento y auditoría](https://github.com/eddyflores100-lang/smc-agent/actions/runs/50429529759) · [Métricas publicadas](https://github.com/eddyflores100-lang/smc-agent/blob/cd9fd2a98b428bff840fe7190ea66a717747dad1/fusion/neural.json)

El conjunto de entrada conserva 8.771.002 minutos emparejados de compra y venta de 2010 a septiembre de 2026. El origen está fijado en `mesa/spot/research.py`. Las 69.032 observaciones horarias se preparan con `mesa/hourly/gold.py`. El muestreo exige tres horas de datos continuos y usa horas de Nueva York de 00 a 15 en días de semana. Se descartan los huecos.

Cada red se entrena con los seis años previos. La red densa procesa la observación más reciente. La red convolucional temporal procesa hasta ocho observaciones, sin cruzar huecos. Los datos se normalizan con estadísticas de entrenamiento. Se combinan las dos redes con cinco expertos mediante una regresión logística entrenada sobre predicciones de años anteriores. Se actualiza anualmente y solo usa etiquetas ya resueltas. Los años anteriores de prueba pueden entrar en entrenamientos posteriores. Es una comparación retrospectiva sobre un periodo ya examinado en otros estudios.

| Prueba del 2 de enero de 2024 al 30 de septiembre de 2026 | Aciertos | Tasa |
| --- | ---: | ---: |
| Fusión anterior | 5.754 / 11.320 | 50,83 % |
| Con redes | 5.768 / 11.320 | 50,95 % |
| Siempre al alza | 5.860 / 11.320 | 51,77 % |
| Redes con su filtro | 140 / 280 | 50,00 % |
| Redes sobre el filtro anterior | 371 / 690 | 53,77 % |
| Fusión anterior sobre su filtro | 372 / 690 | 53,91 % |

El intervalo emparejado del 95 % de la mejora frente a la fusión anterior va de −0,72 a +0,98 puntos porcentuales. Se calcularon 2.000 muestras circulares con bloques de 320 casos. Los 26 empates no entran en el acierto. En las 286 operaciones simuladas del filtro neuronal, incluidos empates, se perdió una media de 3,98 puntos básicos con entrada al minuto siguiente, diferencial y un punto básico extra. No se superó el criterio de mejora del estudio.

Para reproducir, ejecutar el flujo `neural.yml` o instalar sus dependencias en Python 3.11 y ejecutar `python mesa/neural/walk.py`. El flujo publica el resumen en la rama `market-models` y conserva predicciones y pesos de auditoría durante 14 días. La vista histórica incorpora la instantánea verificada de esta ejecución. La actualización automática diaria corresponde al laboratorio de cinco activos.

## Cinco mercados con entrenamiento diario

[Flujo de entrenamiento](https://github.com/eddyflores100-lang/smc-agent/actions/runs/50430036367) · [Parámetros de esta ejecución](https://github.com/eddyflores100-lang/smc-agent/tree/cd9fd2a98b428bff840fe7190ea66a717747dad1/forecasts)

Los precios horarios de Yahoo Finance son BTC-USD, EURUSD=X, GBPUSD=X y los futuros GC=F y NQ=F. La pestaña XAUUSD de seguimiento mide futuros. Se mantiene separada de la serie de contado. Las fechas, la cantidad de observaciones y los resultados de este histórico cambian con cada descarga.

Se reserva el último 22 % aproximado para prueba. Del tramo anterior, el primer 75 % sirve para entrenar y el resto para calibrar. Se purgan los objetivos que tocan cada frontera. El flujo comprueba que alterar etiquetas o precios posteriores no cambia los parámetros ni las predicciones anteriores a los cambios. También reproduce en JavaScript los resultados de Python sobre cuatro secuencias por activo.

- Pool es la media histórica de XGBoost, LightGBM, CatBoost y LSTM.
- Dense y Conv son las nuevas redes. Logit y Session miden una regresión sobre rendimientos y la frecuencia suavizada por hora UTC.
- Blend combina los cuatro modelos nuevos para estimar una probabilidad. Balanced equilibra el peso de las clases y se evalúa solo como dirección.
- El acierto por clase promedia la sensibilidad a subidas y bajadas. Una predicción constante consigue el 50 % en esa métrica. El Brier mide el error cuadrático medio de una probabilidad y cuanto menor es, mejor.
- El filtro simulado exige un 55 % de probabilidad en una dirección. Ninguno de los cinco activos alcanzó ese umbral con Blend en esta ejecución.

## Registro prospectivo y límites

El Worker procesa cada hora. Guarda la estimación emitida dentro de los primeros 20 minutos en D1. El objetivo usa el cierre horario anterior a la emisión como referencia y el cierre al final de esa hora como resultado. El horizonte efectivo desde la emisión puede ser menor de una hora. Quedan fuera los empates, las respuestas neutrales y los registros tardíos. El informe consulta hasta 720 registros recientes del sistema por activo. El ajuste sobre la probabilidad comienza tras 24 resultados previos con dirección y se limita a ±2,5 puntos porcentuales. Las estimaciones viejas no se rellenan retrospectivamente.

`GET /mesa/neural?s=XAUUSD` devuelve métricas y el último registro, sin pesos ni credenciales. Los modelos numéricos funcionan con CPU. El comentario opcional usa una solicitud agrupada a OpenRouter Free por hora UTC y un máximo de 1.200 tokens de respuesta. Se registra el uso que devuelva el proveedor. Si se agota el cupo o falla el servicio, la explicación se marca como cálculo local.

Para verificar el servidor y la interfaz, ejecutar los comandos de `.github/workflows/markets-checks.yml`. Para repetir la prueba diaria, usar `.github/workflows/opengravity.yml`.
