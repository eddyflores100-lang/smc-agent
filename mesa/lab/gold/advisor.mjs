const root='https://github.com/eddyflores100-lang/smc-agent/blob/research/xauusd-transformer/mesa/lab/gold/';
const sources={
 smc:['Prueba reproducible de noviembre',root+'NOVEMBER_TRANSFER_2026.md'],
 rules:['Protocolo de validación',root+'VALIDATION_70.md'],
 tv:['TradingView · alcance declarado','https://www.tradingview.com/about/'],
 rates:['TradingView · método de 26 indicadores','https://www.tradingview.com/support/solutions/43000614331-technical-ratings/'],
 auto:['Autochartist · API y métrica de patrones','https://www.autochartist.com/developer-apis/'],
 fx:['FXStreet · consenso de XAU/USD','https://www.fxstreet.com/rates-charts/XAUUSD/forecast'],
 tc:['Trading Central · escenarios técnicos','https://investor.tradingcentral.com/technical-views'],
 aurum:['Aurum · resultados reproducibles','https://github.com/zero-was-here/tradingbot/blob/main/docs/RESULTS.md'],
 kronos:['Kronos · código y pesos','https://github.com/shiyu-coder/Kronos'],
 gold:['Gold API · velas diarias','https://gold-api.com/docs']
};
const pct=(s)=>s.toLocaleString('es-EC',{maximumFractionDigits:2,minimumFractionDigits:2})+' %';
const price=(s)=>s.toLocaleString('es-EC',{maximumFractionDigits:2,minimumFractionDigits:2});
const fmt=(t)=>new Date(t).toLocaleString('es-EC',{timeZone:'America/Guayaquil',dateStyle:'medium',timeStyle:'short'});
export function advise(question,{bars=[],radar=null,quote=null,now=Date.now()}={}){
 const q=String(question??'').trim().slice(0,220).normalize('NFD').replace(/\p{M}/gu,'').toLowerCase();
 const result={title:'XAU/USD · Asistente Oro',sections:[],sources:[],operational:false};
 const put=(title,text,keys=[])=>{result.sections.push({title,text});for(const k of keys){const a=sources[k];if(a&&!result.sources.some(x=>x[1]===a[1]))result.sources.push(a);}};
 if(/compet|tradingview|autochartist|fxstreet|trading central|quien.*mejor|mercado.*mejor|aurum|kronos/.test(q)){
  put('Alcance','TradingView destaca por alcance declarado: más de 100 millones de usuarios. Sus 26 indicadores son una lectura técnica, no una tasa de acierto.', ['tv','rates']);
  put('Qué mide cada uno','Autochartist mide cuántos patrones alcanzan una zona objetivo. Trading Central presenta escenarios técnicos; FXStreet recoge previsiones de expertos. No encontré un ranking comparable de XAU/USD a 1 h y 4 h con los mismos costes.', ['auto','tc','fx']);
  put('Qué se puede probar','Aurum publica un método reproducible, no demuestra el mismo acierto. Kronos es un candidato abierto para una futura prueba bajo las mismas reglas, no un ganador validado.', ['aurum','kronos']);
 }else if(/aciert|rendim|70|90|probab|confiab|fiabil|valid|modelo|pronost|cost/.test(q)){
  put('Prueba histórica, no en vivo','Noviembre: H1, 198 casos y ninguna señal seleccionada. H4, 16 de 27 aciertos (59,26 %), igual que la regla base en esas mismas 27 señales. No demuestra una ventaja.', ['smc']);
  put('Qué falta para habilitarlo','El 70 % no está validado. Hace falta medir datos nuevos con precios de compra y venta, suficiente cobertura y mejora neta frente a la misma referencia.', ['rules']);
 }else if(/radar|notic|fed|inflaci|macro|empleo|dolar|sec|fondos/.test(q)){
  const t=Date.parse(radar?.checked_at);
  if(!Number.isFinite(t)||t>now+60000){
   put('Radar no disponible','No hay una captura oficial con fecha válida. No voy a inferir noticias actuales.');
  }else{
   put('Fuentes oficiales','Última captura: '+fmt(t)+' Quito'+(now-t>7200000?' · desactualizada':'')+'. No son señales de precio.');
   for(const v of (Array.isArray(radar.sources)?radar.sources:[]).slice(0,6)){
    if(typeof v?.id!=='string')continue;
    const row=Array.isArray(v.rows)?v.rows[0]:null;
    put(v.id,typeof row?.title==='string'?row.title.slice(0,180)+(row.date?' · '+String(row.date).slice(0,10):''):'Sin publicación en la captura.');
    try{const u=new URL(row?.url??v.url);if(u.protocol==='https:'&&['www.bls.gov','www.sec.gov','api.frankfurter.dev','www.federalreserve.gov'].includes(u.host)&&!u.username&&!u.password)result.sources.push([v.id,u.href]);}catch{}
   }
  }
 }else if(/precio|cierre|velas|tecnic|rango|media|indicador/.test(q)){
  if(quote&&Number.isFinite(quote.price)&&Number.isFinite(quote.at)&&quote.at<=now+60000)
   put('Última cotización indicativa',price(quote.price)+' USD/onza · '+fmt(quote.at)+' Quito'+(now-quote.at>900000?' · posible retraso':'')+'. No es precio de ejecución.',['gold']);
  const c=bars.at(-1),p=bars.at(-2);
  if(c&&p&&[c.time,c.close,c.high,c.low,p.close].every(Number.isFinite)&&p.close>0)
   put('Última vela diaria cerrada',new Date(c.time*1000).toISOString().slice(0,10)+' UTC: cierre '+price(c.close)+' USD; cambio frente al cierre previo '+pct(100*(c.close/p.close-1))+'; rango '+price(c.high-c.low)+' USD. Muestra: '+bars.length+' velas.',['gold']);
  else put('Velas diarias','No hay dos velas verificadas disponibles para calcular el cambio.');
 }else if(/compr|vend|inviert|posicion|orden|entrada|short|long/.test(q)){
  put('Sin señal operativa','SMC no puede justificar una entrada con la evidencia disponible. No emite instrucciones de compra o venta ni ejecuta operaciones.', ['smc','rules']);
 }else{
  put('Qué puedes consultar','Pregunta por el precio y el rango diario, el radar oficial, la fiabilidad de SMC o la competencia. Las respuestas se basan en datos verificables, no en una predicción generada por chat.');
 }
 return result;
}
