# Oro spot: replay mensual y contexto de mercado, 2023–2026

Alcance: XAU/USD contado de Dukascopy vía espejo de investigación. 22.448 barras H1 limpias preparadas; solo se puntúan retornos H4 con cobertura suficiente. 40 meses de junio de 2023 a septiembre de 2026, 1.703 pronósticos evaluables. Octubre parcial no participa en el replay mensual. Se guardó localmente la traza por fecha (pronóstico, cierre real, modelo y costes); no se redistribuyen cotizaciones.

Antes de cada mes el programa selecciona la variante por MAE en los 75 días cerrados anteriores, vuelve a ajustar sólo con resultados ya conocidos y puntúa el mes siguiente. Compara precio, sesión/volatilidad, spread y anuncios oficiales; el grupo con datos reconstruidos de tasas/dólar/geopolítica se informa aparte y no compite para el despliegue. El estudio por separado de volatilidad compara magnitud del movimiento, no dirección.

| Tramo | Casos | Acierto direccional adaptativo | Error medio USD/oz adaptativo | Sin cambio: error medio USD/oz | Neto simulado adaptativo, puntos básicos agregados |
|---|---:|---:|---:|---:|---:|
| 2023 jun–dic | 297 | 54,88% | 5,836 | 5,733 | −496,89 |
| 2024 | 513 | 49,12% | 7,961 | 7,831 | −207,74 |
| 2025 | 511 | 48,14% | 13,925 | 13,821 | −2062,89 |
| 2026 ene–sep | 382 | 52,88% | 26,643 | 26,340 | −167,10 |

Ejemplos simulados, no pronósticos publicados en 2023:
- 1 jun 2023, salida 12:00 UTC: 1.967,915 USD/oz conocido, pronóstico 1.969,150, cierre H4 1.982,190. Acertó dirección y subestimó magnitud.
- 3 jul 2023, salida 12:00 UTC: 1.912,620 USD/oz conocido, pronóstico 1.911,945, cierre H4 1.926,617. Falló dirección.

## Publicaciones y movimiento asociado

Se reunieron 120 registros oficiales hasta el 19 oct 2026 de [BLS](https://www.bls.gov/schedule/) y [Fed](https://www.federalreserve.gov/monetarypolicy/fomccalendars.htm). Se midió desde el primer minuto completo **después** de cada publicación, con el mismo día de semana y hora local en semanas cercanas sin otro anuncio como control. Se excluyen ventanas incompletas. No es una estimación causal ni mide respuesta de los primeros segundos.

| Primera hora | Muestra | Subió/bajó | Mediana de movimiento absoluto | Control emparejado |
|---|---:|---:|---:|---:|
| Empleo | 43 | 22/21 | 40,53 pb | 17,85 pb |
| Fed | 30 | 16/14 | 36,12 pb | 9,94 pb |
| IPC | 45 | 16/29 | 24,59 pb | 16,78 pb |

Primer aprendizaje: sesión y volatilidad redujeron error de magnitud frente a usar sólo precios en los cuatro tramos. El spread también redujo ese error frente a precios solos, pero no siempre supera a sesión/volatilidad. No confundir mayor movimiento después de una publicación con dirección predecible.

## Bloques de datos reconstruidos
Tasas reales [FRED DFII10](https://fred.stlouisfed.org/series/DFII10) y dólar amplio [FRED DTWEXBGS](https://fred.stlouisfed.org/series/DTWEXBGS) con un rezago de siete días, y [AI-GPR de Iacoviello y Tong](https://www.matteoiacoviello.com/ai_gpr.html) con rezago de tres días y componentes de amenazas, actos y energía. Son datos reconstruidos actuales, no capturas archivadas de la información disponible aquel día. Los rezagos no corrigen revisiones; aislar del modelo candidato. El agregado geopolítico no redujo el error de magnitud frente al bloque de mercado en ninguno de los cuatro tramos. El siguiente experimento necesita noticias agrupadas por tema con primera detección, vintages de ALFRED, expectativas publicadas antes del dato y sorpresa al publicarse. No imputar faltantes con noticias actuales.

## Cómo repetir
En el laboratorio, ejecutar historical_replay.py (con sus argumentos de calendario, tres series opcionales y velas H1 privadas), volatility_replay.py y release_event_study.py (archivos M1 privados). El calendario oficial está versionado. Las métricas se guardan por cohorte y sirven para formular hipótesis para el siguiente corte, no para retocar el mismo examen. Sin órdenes ni aprendizaje autónomo en producción.
