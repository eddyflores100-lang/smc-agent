// Alicia runs on this device. She reads public scorecards, never account inputs.
export const markets = {BTCUSD:'Bitcoin',XAUUSD:'Oro',EURUSD:'Euro / dólar',GBPUSD:'Libra / dólar',NAS100:'Nasdaq'}
export const percent = v => Number.isFinite(v) ? (v*100).toLocaleString('es-EC',{minimumFractionDigits:2,maximumFractionDigits:2})+' %' : '—'
export const localTime = t => new Date(t*1000).toLocaleString('es-EC',{timeZone:'America/Guayaquil',day:'numeric',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit',hour12:false})
export function lesson(page,symbol){
  const gold=symbol==='XAUUSD'
  const name=markets[symbol]||'el mercado'
  const practice={title:'Prueba con un cierre real',body:'Este ejemplo es de oro al contado. Elige cómo crees que terminó la hora. Después verás el resultado registrado y qué predijo cada modelo.',quiz:true}
  const done={title:'Ya puedes explorar',body:'Recuerda comprobar el activo, el plazo y cuántos casos respaldan la cifra. Un acierto de dirección puede terminar en pérdida después de los costes. Puedes volver a la guía cuando quieras.'}
  if(page==='sim')return [
    {title:'Empieza por el mercado',body:'Estás viendo '+name+'. Usa las pestañas superiores para cambiar de activo. '+(gold?'En oro, la primera prueba mide el contado. El seguimiento neuronal usa futuros y aparece más abajo.':'Los datos diarios y las pruebas de una hora aparecen por separado.'),target:'markets',action:'Ver mercados'},
    {title:'Compara las mismas horas',body:gold?'En «Contado · 1 h» elige Histórico, Octubre o Nov. y dic. La primera columna mide todas las horas con movimiento. La segunda usa solo las señales que pasaron el mismo filtro.':'En la prueba histórica compara la dirección equilibrada con la media anterior. Comprueba cuántos casos corresponden a subidas y a bajadas.',target:gold?'fusion':'neural',action:'Ver la comparación'},
    {title:'Separa prueba y realidad',body:'El seguimiento en vivo solo puntúa pronósticos guardados antes del cierre. «Pendiente» significa que todavía falta el resultado. La prueba histórica reconstruye lo que habría ocurrido.',target:'neural',action:'Ver el registro'},
    practice,
    {title:'Busca otro ejemplo',body:'Elige una fecha en el simulador anterior. Revisa la proyección y el cierre real del mismo instrumento. Si falta esa fecha, prueba un día anterior con datos.',target:'original',action:'Consultar por fecha'},
    done]
  if(page==='report')return [
    {title:'Elige un informe',body:'El informe actual es de '+name+'. Cambia de activo en la fila de mercados. No necesitas conectar una cuenta.',target:'symbols',action:'Ver activos'},
    {title:'Comprueba la fuente',body:'Revisa la hora del último dato. Si ves un aviso de fuente pendiente, no interpretes la ausencia de precio como una caída.',target:'content',action:'Ver el informe'},
    {title:'Qué significa el porcentaje',body:'La probabilidad describe un pronóstico. La efectividad cuenta cuántas predicciones previas acertaron. Busca el número de observaciones de cada prueba.',target:'content',action:'Ver las mediciones'},
    practice,
    {title:'Conserva el informe',body:'Usa Imprimir / PDF para guardar el informe legible o JSON para analizar los datos. Al actualizar, la información puede cambiar.',target:'pdf',action:'Mostrar los controles'},
    done]
  return [
    {title:'Elige un mercado',body:'Ahora ves '+name+'. Toca otro activo para cambiar el gráfico. En el celular puedes deslizar la fila de mercados. Puedes practicar sin depositar dinero ni conectar una cuenta.',target:'activos',action:'Ver los mercados'},
    {title:'Lee la última vela',body:'Pulsa 1 h para ver una hora por vela. El cuerpo une la apertura y el cierre. Las líneas finas marcan el mínimo y el máximo. La última vela puede seguir cambiando.',target:'grafico',action:'Mostrar el gráfico'},
    {title:'Entiende el pronóstico',body:gold?'El gráfico de oro al contado y el registro neuronal de futuros (GC=F) usan fuentes distintas. Abre «Modo Dummy» para ver el registro del contado. Si dice «Sin pronóstico operativo», las cifras que ves son pruebas del pasado. No indican qué hará la siguiente vela.':'Busca el plazo y la probabilidad. Un 55 % de subida describe la estimación de ese momento. No significa que el sistema haya acertado 55 de las últimas 100 veces.',target:'forecast',action:'Ver el pronóstico'},
    practice,
    {title:'Compara las señales',body:'Supertrend sigue la tendencia reciente. SMC compara situaciones anteriores. Pueden discrepar. Mira la cantidad de aciertos y el intervalo antes de comparar porcentajes.',target:'comparar',action:'Ver la comparación'},
    done]
}

export function verdict(example,choice){
  if(!Array.isArray(example)||example.length<5||![0,1].includes(choice)||![0,1].includes(example[4]))return null
  return {hit:choice===example[4],actual:example[4]?'subió':'bajó',
    forecasts:example.slice(1,4).map(v=>({up:v>500000,hit:Number(v>500000)===example[4],p:v/1e6}))}
}

export function answer(text,{symbol='XAUUSD',control=null}={}){
  const q=String(text).slice(0,200).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'')
  if(/clave|token|contrasen|sk-|gsk_|api.key|contraseña/.test(q))return 'No escribas claves ni datos de acceso aquí. Esta guía funciona sin credenciales.'
  if(/compra|vend|invert|apalanc|operar|orden|\bentro\b|entrar|recomiend/.test(q))return 'La guía permite practicar sin dinero. No envía órdenes ni recomienda compras o ventas. Mira primero la fuente, el plazo y los resultados después de costes.'
  if(/mixt[oa]|54[,.]55/.test(q))return 'El modelo mixto mantuvo el pronóstico original en las señales filtradas. En las otras horas aplicó el ajuste de sesgo. Acertó 216 de 396 cambios recientes (54,55 %), igual que pronosticar siempre una bajada. La regla se eligió tras revisar esa muestra y requiere nuevos datos.'
  if(/noviem|diciem|nov\.|dic\.|ultim[oa] (prueba|tramo)|81 senales|396 horas|datos nuevos/.test(q))return 'Del 2 de noviembre al 4 de diciembre de 2026 la combinación acertó 182 de 396 horas de oro al contado (45,96 %). Con el filtro acertó 42 de 81 (51,85 %). En las 81 eligió subida. El corregido acertó 207 de 396 horas, pero solo 33 de las 81 filtradas. Diciembre solo incluye cuatro días.'
  if(/especialista|tres escenarios|lateral|pausa|deriva|hinkley/.test(q))return 'Los especialistas separan subida, bajada y movimiento lateral. El filtro estima si el movimiento cubriría los costes. Si se detecta un aumento de errores, la simulación se pausa durante 24 cierres con cambio de precio. La prueba no envía órdenes.'
  if(/sesgo|siempre|misma direccion/.test(q))return 'Un modelo puede acertar más de la mitad de las veces repitiendo una sola dirección. En el simulador abre «Sesgo y fiabilidad» y compara las subidas y bajadas que detectó con las que ocurrieron.'
  if(/adaptativ|corregid|filtro (movil|de cost)/.test(q))return 'El adaptativo da más peso a los modelos con menos errores recientes. El corregido ajusta la tendencia a elegir una sola dirección. Compara las mismas horas y revisa el saldo después de costes. El filtro móvil se evalúa por separado porque selecciona otras horas.'
  if(/51([,.]25)?\s*%|51[,.]25|11[. ]?320|combinacion/.test(q))return 'En el histórico del oro al contado, la combinación acertó 5.802 de 11.320 horas con cambio de precio (51,25 %). Son 48 más que el original. Predecir siempre una subida acertó 5.860 veces. El 53,91 % mide solo las 690 señales seleccionadas.'
  if(/76\s*%|70\s*%|100\s*%|garant|seguro que|no perder/.test(q))return 'No se ha demostrado una tasa superior al 76 % en vivo. Para el oro de una hora, la combinación llegó al 51,25 % en todas las horas con movimiento y al 53,91 % con el filtro. Después de costes, la simulación del filtro perdió dinero.'
  if(/(53|48|54|51|70|76|100)\s*([.,%]|por)?|bajo|empeor|danast/.test(q))return 'En oro al contado, el modelo original acertó 372 de 690 señales filtradas (53,91 %) y la primera fusión neuronal acertó 371 (53,77 %). El 48,99 % era una prueba de futuros con 1.735 horas. En esas 690 señales la combinación mantiene el 53,91 %. El objetivo de superar el 76 % sigue pendiente.'
  if(/efectiv|aciert|acert|ahora|hoy|en vivo|rendim|fiable|precision/.test(q)){
    const label=symbol==='XAUUSD'?'Futuros de oro':markets[symbol]||'Este activo'
    return control?.n?label+' · El sistema actual acertó '+control.hits+' de '+control.n+' cierres recientes con dirección ('+percent(control.hits/control.n)+'). Son pronósticos registrados antes del cierre. El historial de las redes nuevas se mide aparte.':'Busca «Prueba en vivo» en el simulador. Si no se han verificado cierres, la tasa queda pendiente. El histórico se calcula por separado.'
  }
  if(/cuenta|deposit|dinero|pagar|oanda|broker|segur/.test(q))return 'Puedes usar la guía, revisar los gráficos y practicar sin conectar una cuenta. En la cuenta real, las acciones confirmadas pueden afectar tu dinero. La guía no accede a ese panel.'
  if(/vela|grafico|linea|color|temporal|1h|1 h|intervalo/.test(q))return 'Cada vela resume un intervalo. Con 1 h ves apertura, máximo, mínimo y cierre de una hora. Comprueba que la vela haya terminado. Cambiar la vista del gráfico no cambia el plazo del modelo.'
  if(/spot|contado|futuro|xau|oro|gc=/.test(q))return 'XAU/USD representa el oro al contado. GC=F corresponde a futuros de oro. Los precios y los horarios pueden diferir. Compara siempre dentro del mismo instrumento y del mismo plazo.'
  if(/filtro|cobertura|selecc|abst|pausa|sin senal|no hay senal|sin pronost/.test(q))return 'El filtro deja pasar solo ciertos casos. En la prueba del oro de una hora pasaron 690 de 11.320 cambios. Cuando no se cumplen las condiciones, el sistema puede quedarse sin señal.'
  if(/riesgo|comision|cost|spread|perd|ganan|rentab|diferencial|punto basico/.test(q))return 'El diferencial es la distancia entre el precio de compra y el de venta. También puede haber comisiones. Si el movimiento es menor que esos costes, puedes acertar la dirección y aun así perder dinero.'
  if(/neur|entren|modelo|equilibr|aprend|algorit/.test(q))return 'Las redes aprenden patrones de cierres anteriores. La variante equilibrada da la misma importancia a detectar subidas y bajadas. Una predicción guardada no se cambia después de conocer el cierre.'
  if(/proba|porcen|%|brier|confianz|tasa/.test(q))return 'Una probabilidad estima un caso. La tasa de acierto cuenta resultados pasados. El indicador Brier mide el error de las probabilidades. Cuanto menor sea, mejor.'
  if(/indicador|supertrend|smc|compet|rsi|macd/.test(q))return 'Supertrend resume la tendencia, el RSI mide impulso y el MACD compara medias. Pueden discrepar con SMC porque usan información y plazos diferentes.'
  if(/practic|simul|ejempl|histori|fecha/.test(q))return 'En el paso 4 puedes elegir alza o baja y descubrir el resultado de una hora histórica. El simulador permite revisar más fechas sin usar una cuenta.'
  if(/hola|empez|funciona|ayuda|princip|dummy|primer|como uso/.test(q))return 'Empieza por elegir el mercado y luego revisa el plazo. Pulsa Siguiente para avanzar. Puedes cerrar y volver a la guía en el mismo paso.'
  return 'Puedo explicarte lo que ves en la app. Prueba «¿cuánto acertó?», «¿qué es una vela?» o «¿por qué no hay señal?».'
}
