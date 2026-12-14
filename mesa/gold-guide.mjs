export const answerGoldGuide=q=>{
  const s=q.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'')
  if(/notici|fuente|macro|fred|sec|edgar|indicador|coingecko/.test(s))
    return 'FRED/ALFRED: dólar y tasa real. BLS y Fed: datos y calendario. CFTC: posiciones en futuros. EDGAR: documentos de GLD e IAU. Frankfurter: referencia diaria EUR/USD. No representan el bid/ask del oro. Esta vista no actualiza noticias en vivo.'
  if(/histor|spread|vela|dukascopy/.test(s))
    return 'El laboratorio privado analizó 6.210 horas de XAU/USD, del 1 de enero al 19 de octubre de 2026 (13:00 UTC), con un spread mediano de 1,672 puntos básicos. Son datos históricos, no precios actuales; el conjunto no se distribuye con esta vista.'
  if(/modelo|fiabil|90|70|opina|precio|oper|compr|vend|probab|hoy|predec|pronost/.test(s))
    return 'No hay una señal validada. Reproducción histórica de octubre de 2026: H1, 52,16% de acierto direccional de la combinación frente a 50,36% de la referencia (278 casos, 0 señales elegibles). H4, 50,79% frente a 50,79% (63 casos, resultado neto simulado negativo). Esto no demuestra un 90% de fiabilidad.'
  return 'Solo tengo evidencia verificable sobre el histórico de XAU/USD, las fuentes del radar y la evaluación del modelo. No voy a inventar una respuesta fuera de esa evidencia.'
}
if(typeof document!=='undefined'){
  const form=document.getElementById('ask')
  form.addEventListener('submit',e=>{e.preventDefault();document.getElementById('answer').textContent=answerGoldGuide(document.getElementById('question').value)})
}
