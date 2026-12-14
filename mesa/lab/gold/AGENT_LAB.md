# SMC Oro · puesto de consulta experimental

Interfaz local de solo lectura y con evidencia. Las respuestas distinguen fuentes
oficiales, noticias de terceros, cotizaciones históricas, informes de ETFs y
pronóstico evaluado. El modo local analiza la pregunta sin enviar nada a un
proveedor. El resumen opcional de DeerFlow permanece aislado; su salida no se
convierte en una señal. No tiene acceso libre a las credenciales, no abre enlaces
de noticias, no llama brokers ni publica órdenes.

## Reproducir y consultar

En este directorio, con las velas bid/ask autorizadas fuera del repositorio:

    python forward_eval.py --csv HISTORICO_H1.csv --cutoff 2026-10-01 > informe.json
    python gold_radar.py --fred-cache RADAR_PRIVADO --market-context --edgar > radar.json
    python smc_agent.py --prices HISTORICO_H1.csv --report informe.json --radar radar.json --serve 8765

Abrir http://127.0.0.1:8765 desde la misma máquina. También admite
`--ask "¿Qué fiabilidad tiene el modelo?"` en vez de `--serve`.
Con `--search`, el radar llama una vez por proveedor configurado; revisar cuota
antes de usar. No añadir listados masivos de APIs: solo fuentes con valor
medible, permisos mínimos, licencia, coste definido y timestamps verificables.

## Aprendizaje medible, no automático a producción

`forecast_ledger.py` registra candidatos prospectivos antes del momento a
pronosticar y liquida después del cierre de cada ventana. Mantener un hash de
cabeza en almacenamiento separado mejora la detección de truncado. Comparar
por horizonte y versión: acierto, cobertura, calibración, n.º de pronósticos y
coste. No reentrenar con una ventana destinada a prueba y no promover un modelo
hasta superar la referencia y los costes en datos nuevos. No hay todavía un flujo
bid/ask en vivo ni una prueba prospectiva que sostenga un 90%. No se publican los
datos de mercado privados ni los resultados que comprometan sus derechos.
