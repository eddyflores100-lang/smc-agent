# Efectividad de AliceLabs SMC

La portada y el informe distinguen la probabilidad de subida en la hora actual, los aciertos direccionales registrados y la simulación histórica. Se puede descargar el JSON de cada informe.

## Registro en vivo

El Worker toma una observación por instrumento y hora al minuto seis. La recuperación de un ciclo omitido solo registra una previsión durante los primeros veinte minutos. La evaluación compara el cierre al final de la hora con el anterior, incluso si el precio ya se movió antes de registrar la previsión. Esto no simula un precio de ejecución.

- Se omiten en la tasa direccional los cierres planos, las probabilidades de 50 % exacto y las horas sin estimación. Supertrend usa los mismos casos.
- Se conservan las últimas 360 observaciones por activo. El porcentaje conjunto divide la suma de aciertos por la suma de casos, sin promediar porcentajes. Varias observaciones de una misma hora pueden estar correlacionadas.
- La evaluación binaria del Brier incluye probabilidades neutrales y considera los cierres planos como ausencia de subida. Calcula la media de (probabilidad − resultado)². Un resultado menor es mejor. La referencia constante al 50 % da 0,250.
- La comparación externa de Polymarket utiliza el cierre horario de Yahoo. El contrato puede usar otro mecanismo de liquidación.

## Aprendizaje y selección

El modelo base compara los retornos y la volatilidad con 36 episodios. El candidato combina esa probabilidad con señales de continuidad, reversión, hora UTC, regresión logística incremental y una referencia neutral. El sistema reduce el peso de los agentes con errores recientes más altos. La simulación recorre hasta 96 intervalos y calcula las predicciones antes de observar el desenlace. El ajuste adicional por el registro real se mide por separado.

Para cada mercado se comparan las previsiones originales del candidato y del modelo base desde la versión 3. La selección exige al menos 60 direcciones comunes, más aciertos que ambos referentes (base y Supertrend), más del 50 % de aciertos y un Brier menor que 0,250 y que el de la base por más de 0,001. Si deja de satisfacerlo se recupera la base. Esta regla no es una prueba de significación estadística. Los rangos de precio siguen siendo los de los episodios históricos.

El agente de contexto se evalúa aparte. Usa amplitud de los otros instrumentos y, en BTC, dos libros de órdenes recientes y las probabilidades de Polymarket disponibles al registrar la observación. Tras 24 cierres con datos empieza a publicar estimaciones de prueba. No rellena observaciones externas históricas. Las tasas EFFR aportan contexto a los comentarios. Los modelos de texto explican las señales sin controlar el bróker. Ante una respuesta incompleta o un fallo temporal, una visita posterior permite un único reintento de texto durante la misma hora, con un modelo gratuito de OpenRouter. Este proceso conserva los precios y las predicciones registradas.

## Verificación

Desde la raíz del repositorio, con Node.js 22 o posterior, se pueden ejecutar las comprobaciones locales sin claves ni operaciones externas.

```sh
node mesa/tests.mjs
node mesa/agent.tests.mjs
node mesa/mobile.tests.mjs
node mesa/build.mjs
```

Los campos de seguimiento están disponibles en [la comparación de BTCUSD](https://smc.utalabs.tech/mesa/compare?s=BTCUSD) y en [su informe JSON](https://smc.utalabs.tech/mesa/report?s=BTCUSD). Si no se puede acceder al registro, la interfaz indica el dato ausente.

© 2026 AliceLabs LLC. Véase [la licencia](../LICENSE).
