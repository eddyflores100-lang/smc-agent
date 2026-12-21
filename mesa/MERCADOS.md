# Mercados 24/7

[Abrir el panel](https://smc.utalabs.tech/mesa/spot/mercados) · [Capturas de las últimas 24 horas](https://smc.utalabs.tech/mesa/spot/muestras.csv) · [Solo BTC](https://smc.utalabs.tech/mesa/spot/muestras.csv?par=BTC) · [Lectura de ETH en JSON](https://smc.utalabs.tech/mesa/spot/pulso?par=ETH)

**Resultado de la revisión del 19 de diciembre de 2026.** El modelo que compara los seis mercados acertó 2.246 de 4.196 direcciones filtradas entre enero y noviembre. En las mismas horas, el modelo que analizaba cada activo por separado acertó 2.247. El resultado no justifica sustituir el modelo de producción. La meta superior al 76 % sigue sin demostrarse.

## Actualización del 21 de diciembre de 2026

[Abrir la comparación por activo](https://smc.utalabs.tech/mesa/spot/mercados?par=BTC#redes) · [Descargar observaciones](https://smc.utalabs.tech/mesa/spot/muestras.csv)

### Corrección del precio de partida

Revisamos 180 registros horarios de seis activos, entre las 20:00 del 19 de diciembre y la 01:00 del 21 en Quito. En cinco, la última transacción de la muestra tenía una marca temporal posterior a la cotización usada como punto de partida. Dos generaron una señal de flujo. Las fechas HTTP tienen una resolución de un segundo. La diferencia impide establecer con certeza el orden dentro de ese segundo.

El protocolo `kraken_5_65_v2` separa la medición de la decisión. Para el pronóstico de las 10:00, el sistema espera una cotización de las 10:05 y otra de las 11:05. Ambas deben ser del mismo par en el mismo mercado, con una separación de una hora y una tolerancia de 90 segundos. Si falta una observación, se marca la ausencia. El precio de la decisión sigue disponible como contexto. El CSV identifica las columnas `entrada_utc`, `bid_entrada`, `ask_entrada`, `cierre_utc`, `bid_final` y `ask_final`. Los recuentos de la versión 2 solo admiten pronósticos emitidos bajo este protocolo.

Como diagnóstico, al cambiar los dos extremos de la ventana en los registros anteriores, el flujo pasó de 21 a 20 aciertos en 51 observaciones resueltas. Cambió la dirección de cinco movimientos. El modelo de precios conservó 5 aciertos en 9 casos, con dos cambios de dirección. La ventana distinta puede alterar el resultado incluso si los datos iniciales estaban sincronizados. Esta reconstrucción no se suma al registro de la versión 2.

La [prueba de la aplicación publicada](https://github.com/eddyflores100-lang/smc-agent/actions/runs/50743602979) verificó el cambio entre activos, las cifras de cada red y las descargas con 320, 360, 412 y 1.440 píxeles de ancho. El CSV conjunto contenía 1.728 capturas de los seis activos y el individual 288 de PAXG. Aún no había señales cerradas de la versión 2. La prueba de cierres, ausencias y precios anteriores a la emisión se ejecutó aparte en [SQLite](https://github.com/eddyflores100-lang/smc-agent/actions/runs/50743175366).

### Redes neuronales en seis activos

La [prueba temporal](https://github.com/eddyflores100-lang/smc-agent/actions/runs/50741358624) verificó 390 archivos. Cada modelo analizó ventanas continuas de 12 horas. Las redes aprendieron con 2023 y 2024. El filtro de la combinación aprendió con el primer semestre de 2025. Los umbrales se fijaron con el segundo semestre de ese año. Cada fila se compara con una regresión sobre precios y hora en sus propias observaciones.

| Modelo | Enero a noviembre de 2026 | Referencia | 1 al 18 de diciembre | Referencia |
|---|---:|---:|---:|---:|
| Convolucional | 2.316/4.322 | 2.291/4.322 | 184/356 | 183/356 |
| Transformer | 1.924/3.578 | 1.935/3.578 | 135/273 | 134/273 |
| Combinación con filtro | 2.044/3.828 | 2.045/3.828 | 170/343 | 169/343 |

En BTC/USDT, la red convolucional registró 444 de 774 frente a 427 de 774 entre enero y noviembre. En diciembre, 29 de 62 frente a 28 de 62. El panel permite cambiar de activo y separar fines de semana. La ventaja agregada de 25 aciertos entre enero y noviembre se redujo a uno en diciembre. La prueba no basta para promover el modelo.

### Derivados y liquidaciones

- [Binance](https://github.com/eddyflores100-lang/smc-agent/actions/runs/50741358712). Se verificaron 280 archivos mensuales de BTC y ETH, de 2024 a noviembre de 2026. Se midió el contado entre los minutos 5 y 65. Incorporar la prima, la financiación ya publicada y el flujo de futuros produjo las mismas 1.392 direcciones filtradas que el control al contado. Ambos acertaron 748. Sin filtro, el modelo ampliado acertó 8.319 y el control 8.242 en 15.929 horas con movimiento.
- [Kraken](https://github.com/eddyflores100-lang/smc-agent/actions/runs/50741358641). Se evaluaron contratos perpetuos con información retrasada una hora. Se reservaron los últimos 21 días completos hasta el 20 de diciembre en UTC. En los casos filtrados BTC empató a 79 de 148, ETH obtuvo 88 frente a 91 de 163 y SOL empató a 49 de 96. En conjunto fueron 216 de 407 frente a 219 del control de precios. Los contratos y el contado mantienen estadísticas independientes.

## Primeros resultados del registro anterior

Entre las 19:40 del 19 de diciembre y las 00:00 del 20 de diciembre de 2026, hora de Quito, se guardaron 318 capturas del libro de Kraken en 53 intervalos de cinco minutos. Se obtuvo una muestra de operaciones en 317 capturas y una serie completa de cierres en 296. Las 22 series incompletas correspondieron a PAXG. Los datos de contratos perpetuos comenzaron en el corte de las 23:50, con 18 observaciones al llegar a medianoche.

De las 30 observaciones a la hora en punto, el modelo de precios se abstuvo en 29 y falló una señal. La regla del libro y operaciones produjo cinco señales resueltas y una pendiente. Acertó dos y una de esas dos cubrió el diferencial. Las muestras todavía son demasiado pequeñas para estimar una efectividad estable.

| Inicio en Quito | Par | Método | Dirección | Medio inicial (USD) | Medio tras 1 h (USD) | Resultado |
|---|---|---|---|---:|---:|---|
| 19 dic. 20:00 | ETH/USD | Flujo | Alza | 1.562,715 | 1.560,57 | Fallo |
| 19 dic. 20:00 | PAXG/USD | Precios | Alza | 3.633,86 | 3.633,80 | Fallo |
| 19 dic. 20:00 | BTC/USD | Flujo | Alza | 46.951,25 | 46.931,05 | Fallo |
| 19 dic. 22:00 | BTC/USD | Flujo | Baja | 46.603,95 | 46.441,15 | Acierto, cubrió el diferencial |
| 19 dic. 22:00 | XRP/USD | Flujo | Baja | 0,78137 | 0,78155 | Fallo |
| 19 dic. 23:00 | PAXG/USD | Flujo | Baja | 3.628,80 | 3.628,535 | Acierto, insuficiente para cubrir el diferencial |

Para PAXG a las 23:00, la mejor compra inicial fue de 3.628,41 USD y la mejor venta al cierre, de 3.628,76 USD. Aunque el precio medio cayó, la diferencia entre esos dos precios fue desfavorable en 0,35 USD por unidad antes de comisiones. La señal pendiente de BNB se excluyó de las seis filas. Los registros de este ejemplo quedan en la serie anterior.

## Cómo leer los datos actuales

- En el panel, pulsa **Comparar movimientos** para ordenar por cambio absoluto a 15 minutos o una hora. Pulsa una fila para ver sus cierres, volumen, libro y operaciones. El precio al contado corresponde al punto medio entre la mejor compra y la mejor venta. El diferencial se muestra en puntos básicos.
- El navegador consulta cada 30 segundos mientras la página está visible. Cada cinco minutos, el servidor guarda una observación de cada activo disponible, incluso con la página cerrada. Los horarios del panel corresponden a Quito. El CSV usa UTC.
- El libro de [Kraken](https://docs.kraken.com/api-reference/market-data/get-order-book) incluye diez niveles por lado. Las [operaciones](https://docs.kraken.com/api-reference/market-data/get-recent-trades) incluyen hasta las 500 últimas de la hora anterior a la consulta. Se mide la fracción del importe iniciado por compradores. Las muestras se pueden solapar y no deben sumarse. En el comparador, el porcentaje se oculta si la última transacción tiene más de dos minutos.
- La curva usa 25 [cierres horarios](https://docs.kraken.com/api-reference/market-data/get-ohlc-data) consecutivos. Si falta una hora, se omite la curva. La variación y el volumen de las últimas 24 horas completas terminan en el cierre indicado.
- La referencia de contratos perpetuos procede de [Hyperliquid](https://hyperliquid.gitbook.io/hyperliquid-docs/for-developers/api/info-endpoint/perpetuals). Se identifica la hora de respuesta del servidor, el precio de marca, la referencia del oráculo, el interés abierto y la financiación. Sus [contratos](https://hyperliquid.gitbook.io/hyperliquid-docs/trading/contract-specifications) se muestran en USDT para estos activos. El interés abierto solo se compara entre capturas del mismo contrato, mercado y moneda. Un campo vacío indica que falta una observación válida.
- BTC, ETH, SOL, XRP, BNB y PAXG tienen registros independientes en USD. PAXG es un token distinto de XAU/USD al contado y de los futuros GC. Los contratos perpetuos aportan contexto. Ningún precio en USDT se utiliza para resolver una señal de Kraken en USD.

## Contratos de fin de semana

La sección [Índices, materias primas y acciones](https://smc.utalabs.tech/mesa/spot/mercados#global) consulta los instrumentos disponibles del mercado `xyz` en Hyperliquid. Incluye divisas. Se activa al abrirla y ofrece su propio CSV. Una operación en esos contratos no indica que haya abierto la bolsa o el mercado al contado de referencia.

Entre las 23:50 y las 23:55 del sábado 19 de diciembre de 2026 en Quito se observaron 681 transacciones en 13 de los 15 contratos revisados. El petróleo CL y el gas natural habían registrado operaciones antes en la hora. Las cifras de la última columna corresponden al último intervalo con transacciones, en las unidades de cada contrato.

| Contrato | Operaciones en 5 min | Observadas en 1 h | Intervalos con operaciones | Último cierre (Quito) | Precio |
|---|---:|---:|---:|---:|---:|
| Euro (`xyz:EUR`) | 206 | 245 | 11/12 | 23:55 | 1,0661 |
| XYZ100 (`xyz:XYZ100`) | 158 | 1393 | 12/12 | 23:55 | 27850 |
| SP500 (`xyz:SP500`) | 108 | 877 | 12/12 | 23:55 | 7307,9 |
| Alphabet (`xyz:GOOGL`) | 88 | 1021 | 12/12 | 23:55 | 285,49 |
| NVIDIA (`xyz:NVDA`) | 51 | 1077 | 12/12 | 23:55 | 140,2 |
| Tesla (`xyz:TSLA`) | 29 | 159 | 12/12 | 23:55 | 392,45 |
| Oro (`xyz:GOLD`) | 13 | 201 | 12/12 | 23:55 | 3653,2 |
| Apple (`xyz:AAPL`) | 12 | 62 | 11/12 | 23:55 | 339,67 |
| Amazon (`xyz:AMZN`) | 9 | 127 | 12/12 | 23:55 | 265,78 |
| Cobre (`xyz:COPPER`) | 3 | 25 | 8/12 | 23:55 | 5,4751 |
| Yen (`xyz:JPY`) | 2 | 41 | 12/12 | 23:55 | 161,86 |
| Plata (`xyz:SILVER`) | 1 | 66 | 12/12 | 23:55 | 42,851 |
| Microsoft (`xyz:MSFT`) | 1 | 24 | 5/12 | 23:55 | 453,68 |
| Petróleo CL (`xyz:CL`) | 0 | 44 | 9/12 | 23:40 | 80,987 |
| Gas natural (`xyz:NATGAS`) | 0 | 4 | 3/12 | 23:25 | 3,1231 |

La [verificación pública](https://github.com/eddyflores100-lang/smc-agent/actions/runs/50583519536) comprueba las [velas de cinco minutos](https://hyperliquid.gitbook.io/hyperliquid-docs/for-developers/api/info-endpoint) cerradas y los recuentos de operaciones. Se excluyen velas abiertas, períodos sin transacciones y símbolos diferentes. Las variaciones de 15 y 60 minutos requieren ambos extremos. Los recuentos no son señales ni se añaden al historial de predicción.

## Consulta de 20 pares al contado

El 19 de diciembre de 2026, a las 23:56 de Quito, la API pública de Binance confirmó 19 pares en estado `TRADING` de los 20 consultados. De ellos, 16 bajaban y tres subían en 24 horas. TON/USDT figuraba en `BREAK` en la consulta de instrumentos y se omitió del ranking. Esta lista es un corte puntual. El panel actualiza los seis pares de Kraken estudiados en profundidad.

| Par | Último precio en USDT | Variación de 24 h | Hora de Quito |
|---|---:|---:|---:|
| UNI/USDT | 4,467 | +0,949 % | 23:56:22 |
| TRX/USDT | 0,2829 | +0,248 % | 23:56:15 |
| DOGE/USDT | 0,04942 | +0,142 % | 23:56:20 |
| HYPE/USDT | 65,99 | -0,166 % | 23:56:22 |
| PAXG/USDT | 3631,38 | -0,182 % | 23:56:17 |
| DOT/USDT | 0,592 | -0,504 % | 23:56:21 |
| SOL/USDT | 59,32 | -0,670 % | 23:56:18 |
| BNB/USDT | 449,7 | -0,685 % | 23:56:18 |
| ETH/USDT | 1544,16 | -0,895 % | 23:56:20 |
| LTC/USDT | 42,47 | -1,048 % | 23:56:22 |
| BTC/USDT | 46391,78 | -1,141 % | 23:56:19 |
| XRP/USDT | 0,7817 | -1,163 % | 23:56:17 |
| BCH/USDT | 183,2 | -1,452 % | 23:56:21 |
| LINK/USDT | 7,843 | -1,593 % | 23:56:20 |
| AVAX/USDT | 6,024 | -1,793 % | 23:56:21 |
| SUI/USDT | 0,5955 | -2,281 % | 23:56:22 |
| XLM/USDT | 0,1179 | -2,320 % | 23:56:21 |
| ADA/USDT | 0,1313 | -2,596 % | 23:56:17 |
| NEAR/USDT | 2,371 | -2,628 % | 23:56:21 |

Los precios de esta tabla se obtuvieron del campo `lastPrice` de `/api/v3/ticker/24hr`, con el filtro de estado de negociación habilitado. El horario proviene de `closeTime`. El estado de TON/USDT se comprobó mediante `/api/v3/exchangeInfo`.

## Qué se califica en vivo desde la versión 2

A la hora en punto se abre una ventana máxima de 90 segundos. El registro conserva la hora prevista, la hora del libro y el momento de guardado. Se acepta una sola captura por versión, activo e intervalo. La medición utiliza las capturas programadas a los 5 y 65 minutos, con la tolerancia descrita arriba. No se reconstruyen decisiones omitidas.

| Método | Condiciones definidas antes del resultado |
|---|---|
| Modelo de precios | Busca episodios similares en hasta 500 cierres. La estimación de subida debe separarse del 50 % al menos cinco puntos porcentuales. |
| Libro y operaciones | Compras de al menos el 55 % en ambos indicadores, o ventas de al menos el 55 % en ambos. Exige 20 transacciones y una en los últimos dos minutos. |

Una señal acierta si coincide con el signo de la diferencia de los precios medios. Para una subida, el mejor comprador final tiene que superar al mejor vendedor inicial para cubrir el diferencial. Para una bajada, el mejor vendedor final tiene que quedar por debajo del mejor comprador inicial. Se omiten comisiones, tamaño ejecutable, latencia y deslizamiento. El panel no envía órdenes.

Las abstenciones, las horas sin cálculo, los empates, los cierres ausentes y los resultados pendientes quedan fuera del denominador de aciertos. El CSV conserva los estados y los precios necesarios para repetir la cuenta. La pestaña de meta usa el registro completo de la versión 2 para cada método y par. El resumen agrupado de 24 horas es descriptivo porque varios mercados pueden reaccionar al mismo evento.

Para considerar alcanzada la meta se exigen más de 76 aciertos por cada 100 señales evaluadas, al menos 100 señales, ocho semanas con resultados, 56 días entre la primera señal evaluada y el último cierre, una cobertura mínima del 5 % de los registros, cero cierres perdidos y ventaja frente a la mejor dirección constante en las mismas horas. La cobertura mide horas con señal sobre horas registradas. La dirección constante es una referencia calculada después de conocer la muestra.

## Evaluación histórica por activo

Los seis pares de [Binance](https://github.com/binance/binance-public-data) cotizan en USDT. Se verificaron las sumas de comprobación de 282 archivos mensuales y 108 diarios. El entrenamiento utiliza 2023 y 2024. En 2025 se fijó por activo el percentil 90 de la distancia de la estimación al 50 %. Los dos experimentos aplican filtros propios. Las celdas indican aciertos sobre señales evaluables.

| Activo | Regresión, ene–nov 2026 | Regresión, 1–18 dic. | Árboles con otros activos, ene–nov | Árboles con otros activos, 1–18 dic. |
|---|---:|---:|---:|---:|
| BTC | 367/661 | 32/78 | 459/821 | 36/82 |
| ETH | 273/545 | 32/62 | 363/692 | 31/56 |
| SOL | 270/486 | 16/29 | 273/526 | 17/31 |
| XRP | 277/533 | 22/47 | 298/547 | 17/30 |
| BNB | 347/683 | 37/79 | 404/753 | 34/67 |
| PAXG | 581/1.092 | 35/72 | 449/857 | 15/29 |
| **Total** | **2.115/4.000** | **174/367** | **2.246/4.196** | **150/295** |

El horizonte es una hora. Se excluyen empates, huecos y resultados que cruzan el final de cada ventana. Las 47.899 horas con movimiento de enero a noviembre se cuentan por activo. En la regresión, la cobertura fue del 8,35 %. Añadir volumen y compras no cambió ninguna dirección seleccionada respecto al modelo de precios en esas mismas horas.

### ¿Qué aportan los demás mercados?

El experimento adicional usa árboles con refuerzo de gradiente. Compara la evolución propia con la mediana, la dispersión y el porcentaje de subidas de los otros cinco activos. La selección de datos simultáneos solo exige información de los demás activos disponible al emitir el pronóstico. El cierre futuro de otro activo nunca condiciona la inclusión de una hora.

| Muestra | Con otros activos | Mismo tipo de modelo, solo el activo | Mejor dirección constante |
|---|---:|---:|---:|
| Enero–noviembre | 2.246/4.196 (53,53 %) | 2.247/4.196 | 2.187/4.196 |
| Sábados y domingos UTC de enero–noviembre | 549/1.014 (54,14 %) | 549/1.014 | 554/1.014 |
| 1–18 de diciembre | 150/295 (50,85 %) | 150/295 | 152/295 |

Sin el filtro, hubo 24.763 aciertos frente a 24.779 en enero–noviembre y 1.340 frente a 1.314 en diciembre. La segunda prueba se diseñó cuando ya se conocían resultados agregados de la regresión. Se considera exploratoria. El período de diciembre se mantuvo fuera del entrenamiento y de la elección del umbral. Los resultados históricos no predicen la rentabilidad futura.

## Otros instrumentos y referencias

La sección [Otros mercados](https://smc.utalabs.tech/mesa/spot/mercados#other) conserva por separado las predicciones de la mesa anterior en BTC/USD, EUR/USD, GBP/USD y futuros NQ y GC. Se consideran hasta 90 días, sujetos a retención. Se verifican la emisión en los primeros 20 minutos, ambos precios y el sentido del cierre. Cada método se compara con el principal en las mismas horas. Las cotizaciones de Swissquote y las posiciones semanales de la CFTC sirven de contexto.

| Registro previo al 20 dic. | Aciertos verificados | Porcentaje | Mejor dirección constante |
|---|---:|---:|---:|
| BTC/USD | 56/108 | 51,85 % | 54/108 |
| EUR/USD | 40/80 | 50,00 % | 44/80 |
| GBP/USD | 33/76 | 43,42 % | 39/76 |
| Nasdaq, futuros NQ | 40/64 | 62,50 % | 40/64 |
| Oro, futuros GC | 26/53 | 49,06 % | 29/53 |

El 62,50 % del Nasdaq empata con anticipar una subida en cada observación. En EUR/USD, sobre las 60 horas que compartieron el modelo de contexto y el principal, acertaron 37 y 30 respectivamente. La dirección constante acertó 35. Esta ventaja de dos aciertos sobre la referencia requiere comprobación en nuevas horas.

Tomamos como referencias de producto la ordenación y la descarga de [TradingView](https://www.tradingview.com/support/solutions/43000718742-crypto-coins-screener-discover-hidden-gems/), el [interés abierto](https://www.coinglass.com/open-interest) y la [financiación](https://www.coinglass.com/FundingRate) de CoinGlass, y los controles para evitar información futura de [Freqtrade](https://www.freqtrade.io/en/stable/lookahead-analysis/). La comparación evalúa funciones. No disponemos de un registro de pronósticos de esos servicios con las mismas fechas, activos y reglas de calificación.

## Comprobación

- [Ajuste y evaluación inicial](https://github.com/eddyflores100-lang/smc-agent/actions/runs/50559825538), [diciembre con pesos fijos](https://github.com/eddyflores100-lang/smc-agent/actions/runs/50560011812) y [comparación simultánea de los seis activos](https://github.com/eddyflores100-lang/smc-agent/actions/runs/50582361843).
- La [prueba de datos](../.github/workflows/market-flow.yml) reproduce las descargas y el ajuste desde las series originales. [Las pruebas del panel](../.github/workflows/market-live.yml) abren la página publicada, revisan los relojes, cambian de activo, prueban cuatro tamaños de pantalla, comprueban la descarga y vuelven a calcular las direcciones de los cierres.
- Para las pruebas locales de cálculo y rutas, usar Node.js 22.13 o posterior desde la raíz del repositorio. Ejecutar `node mesa/build.mjs` y después `node mesa/flow.tests.mjs`. La prueba local usa casos controlados. Las cifras del estudio y del registro público proceden de los mercados.
