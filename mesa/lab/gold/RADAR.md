# Radar de contexto de SMC Oro
Ejecutar `python gold_radar.py --pretty` (Python 3.11+). No abre cuentas ni manda órdenes. Es una herramienta de la rama de investigación, no una función desplegada en el sitio público.
- Inflación, nóminas, calendario y publicaciones BLS: sin cuenta. Las series muestran datos vigentes; no son una reconstrucción de publicaciones históricas.
- Calendario FOMC: sin cuenta; guarda la fecha final de la reunión, no infiere hora de la decisión.
- CFTC: posición neta del grupo Managed Money sobre futuros de oro, no cotizaciones XAU/USD. La fecha del informe no equivale a la fecha de publicación.
- FRED: tablas públicas para dólar amplio y tasa real. La opción `--fred-cache <dir>` lee DFII10.txt/DTWEXBGS.txt descargados del sitio oficial y marca claramente copia, fecha de archivo y fecha observada; no suplanta una lectura nueva.
- ALFRED: proporcionar `FRED_API_KEY` como secreto del entorno. Se consulta el día anterior en Nueva York para no tratar publicaciones del día completo como si se conocieran a primera hora. No se registran claves ni URLs firmadas. El acceso autenticado no se probó sin credencial.
- GDELT: busca cobertura de oro y deduplica titulares. Registra cuándo lo observó GDELT, no una supuesta hora de publicación. Un fallo aparece como no disponible. Los titulares oficiales de BLS son una fuente independiente, no un reemplazo silencioso de GDELT.
- Dukascopy: usar `pair_minutes.py` con el histórico bid/ask autorizado. No se confunde con precios en vivo. OANDA Global Markets no proporciona la API v20 según OANDA; no se abre cuenta como atajo.
Ningún dato alimenta las señales por defecto. El radar no acredita alcanzar 70%.
