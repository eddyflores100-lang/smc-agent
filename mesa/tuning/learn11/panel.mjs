import {study as data} from './results.mjs'
const number=n=>n.toLocaleString('es-EC')
const decimal=(n,k=2)=>n.toFixed(k).replace('.',',').replace('-','−')
const percent=(a,b)=>b?decimal(100*a/b)+' %':'—'
const rate=x=>percent(x.hits,x.n)
const dollars=v=>(v<0?'−':v>0?'+':'')+'$'+decimal(Math.abs(v))
const stamp=t=>new Intl.DateTimeFormat('es-EC',{timeZone:'America/Guayaquil',day:'numeric',month:'short',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(t*1000)
const label={v10:'V10',regime:'Por tendencia',ar:'Secuencia lineal',neural:'Red neuronal',blend:'Combinación',control:'Selector',macro:'Contexto'}
const state={waiting:'En espera',unavailable:'Sin datos',paused:'En pausa',bias:'Sesgo detectado',eligible:'En evaluación',tracking:'En seguimiento'}
const list=['v10','regime','ar','neural','blend','control']
const box=(a,b,c)=>`<div><small>${a}</small><strong>${b}</strong><small>${c}</small></div>`
const row=(...cells)=>`<div class="el-row">${cells.map(v=>'<span>'+v+'</span>').join('')}</div>`
const header=(...cells)=>'<div class="el-head">'+row(...cells)+'</div>'
export const css11=`
#v11{margin-top:24px;scroll-margin:12px}#v11 h2{margin:0;font-size:22px}#v11 h3{font-size:17px;margin:12px 0 7px}
#v11 .el-boxes,#v11 .el-row{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px}
#v11 .el-boxes{margin:15px 0}#v11 .el-boxes>div{background:#09181b;border:1px solid #294347;border-radius:11px;padding:13px}
#v11 .el-boxes strong{display:block;color:#f6d28f;font-size:25px;line-height:1.5}#v11 small{display:block;line-height:1.4}
#v11 .el-alert{border-left:3px solid #f5cd7a;background:#1b2e30;border-radius:0 8px 8px 0;padding:12px 14px;color:#e3edec}
#v11 details{border-top:1px solid #365155}#v11 summary{padding:12px 0;color:#f5cd7a;font-weight:600;cursor:pointer;font-size:15px}
#v11 summary:focus-visible{outline:2px solid #67dfb5;outline-offset:2px}#v11 .el-row{grid-template-columns:1.2fr 1fr 1fr 1fr;align-items:center;text-align:right;font-size:14px;padding:9px 0;border-top:1px solid #293f42}
#v11 .el-row span:first-child{text-align:left}#v11 .el-head .el-row{border:0;color:#abc3c1;font-size:13px}#v11 p{margin:9px 0 13px}
#v11 .el-track{background:#355053;height:6px;margin:12px 0 18px;position:relative;border-radius:4px}
#v11 .el-track i{display:block;background:#76d9b8;height:100%;border-radius:4px}
#v11 .el-track:after{content:"";position:absolute;left:76%;width:2px;top:-4px;height:14px;background:#f6d28f}
@media(max-width:665px){#v11 .el-boxes{grid-template-columns:1fr;gap:6px}#v11 .el-boxes>div{display:grid;grid-template-columns:1fr auto;align-items:center;gap:2px 7px;padding:10px}
#v11 .el-boxes strong{grid-area:1/2/3/3;font-size:19px}#v11 .el-row,#v11 .el-head .el-row{font-size:12px;gap:4px}#v11 .el-row span{overflow-wrap:anywhere}}
@media(max-width:359px){#v11 .el-row,#v11 .el-head .el-row{font-size:11px;gap:3px}}
`
function live(r){
  if(!r)return '<p class="el-alert">No se pudo leer el registro. Los resultados históricos permanecen separados.</p>'
  const s=r.reference,fit=r.model,g=r.readiness
  const left=Math.max(0,Math.ceil(.76*s.n)-s.hits)
  const desc=s.state==='bias'?'Hay una diferencia de más de 25 puntos entre las subidas previstas y las observadas.':s.state==='paused'?'El acierto o la calidad de las probabilidades resultan insuficientes.':'Se compara cada pronóstico con el movimiento posterior del oro.'
  return `<div class="el-boxes">
    ${box('Dirección de V10',rate(s),s.n?s.hits+' de '+s.n+' aciertos':'Sin cierres')}
    ${box('Subidas previstas',s.yes+' / '+s.n,s.actual+' subidas observadas')}
    ${box('Objetivo de acierto','76 %',left?left+' aciertos de diferencia con esa muestra':'Se exige evidencia adicional')}
    </div>
    <div class="el-track" aria-hidden="true"><i style="width:${s.n?100*s.hits/s.n:0}%"></i></div>
    <p class="el-alert"><strong>${state[s.state]} · V10</strong> · ${desc} Se muestran hasta 120 cierres recientes. Las variantes de V11 siguen en simulación.</p>
    <p>${fit?(r.fresh?'Último entrenamiento':'Entrenamiento anterior')+' del '+stamp(fit.trained)+' (Quito) con '+fit.n+' ejemplos'+(fit.n<60?' · muestra insuficiente':'')+'.':'En espera del primer entrenamiento diario.'} ${r.closed} comparaciones nuevas, ${r.pending} pendientes y ${r.missing} sin cierre verificable.</p>
    <details><summary>Qué está aprendiendo V11</summary>
      <p>Se ajustan los modelos cada día con los diez días anteriores. Boty distingue subidas, caídas y periodos laterales. El modelo lineal y la red neuronal analizan los últimos doce cambios de cinco minutos.</p>
      ${header('30 días','Aciertos','Tasa','Estado')}
      ${[...list,'macro'].map(k=>{
        const m=r.scores[k].up
        const status=k==='v10'?'Base':k==='control'?'Prueba':state[r.last?.state?.up?.[k]]??'En espera'
        return row(label[k],m.n?m.hits+' / '+m.n:'—',rate(m),status)
      }).join('')}
      <p>El selector compara los aciertos y el error de las probabilidades tras 48 cierres por variante. Excluye las que empeoran y sigue midiendo su recuperación. Cuando ninguna supera el control, conserva la estimación de V10.</p>
      <p>${r.switched.n} ventanas en las que el selector usó otra variante para estimar la dirección. El filtro de sesgo dejó pasar ${r.filtered.n} de ${r.closed} ventanas.</p>
      <p>Meta del selector · ${g.ok?'Cumple el control estadístico en simulación.':'Sin confirmar.'} Se exigen al menos 100 cierres, una ventaja sobre V10, un límite inferior de Wilson del 95 % de al menos 76 % y control del error reciente. Las observaciones pueden estar correlacionadas.</p>
      ${purchases(r.accounts)}
    </details>
    ${context(r)}`
}
function purchases(a){
  if(!a||a.missing||a.halted)return '<p>Comparación monetaria suspendida por datos incompletos o margen insuficiente.</p>'
  if(!a.paths)return '<p>Sin compras de V9 cerradas en paralelo con V11. No hay rentabilidad nueva que evaluar.</p>'
  return '<h3>Compras simuladas · US$ 100 a 2×</h3>'+header('Modelo','Ganadas','Neto','Caída máx.')+['v10','control'].map(k=>{
    const v=a.paths[k]
    return row(label[k],v.wins+' / '+v.n,dollars(v.profit),decimal(v.dd)+' %')
  }).join('')
}
function context(r){
  const src=r.context
  return `<details><summary>Dólar, bonos y noticias del oro</summary>
    <p>El control de fechas descarta datos futuros, antiguos o sin fecha verificable. Una actualización de la caché no rejuvenece los datos. Las fechas de tipos y dólar están en UTC.</p>
    ${Object.entries({usd:'Dólar',ten:'Bono 10 años',real:'Tasa real',news:'Noticias'}).map(([k,v])=>{
      const ok=src[k]!=null
      const time=ok?new Date(src.dates[k]*1000).toISOString().slice(0,10):''
      return '<p><strong>'+v+'</strong> · '+(ok?time+(k==='news'?' · '+src.stories+' titulares':''):'Excluido por fecha o falta de datos')+'</p>'
    }).join('')}
    <p>Cada factor necesita al menos cinco publicaciones previas distintas con tres resultados cerrados por publicación. En la última evaluación se utilizaron ${r.last?.used?.length??0} de los cuatro factores. La corrección máxima es de tres puntos porcentuales.</p>
  </details>`
}
function historic(){
  const s=data.replay.up
  return `<details><summary>Pruebas históricas y resultado por modelo</summary>
    <p>Pruebas de dirección con datos disponibles antes de cada decisión. El primer periodo va de enero de 2025 al 19 de octubre de 2026. El segundo va del 1 de noviembre al 18 de diciembre. El último cubre del 19 al 27 de diciembre.</p>
    ${header('Modelo','19.279 casos','1.248 casos','138 casos')}
    ${list.map(k=>row(label[k],...['long','recent','december'].map(id=>rate(data[id+'_up'][k])))).join('')}
    <p>En las últimas 138 ventanas hubo 75 aciertos de V10 y 71 del selector. En la prueba larga, el filtro de sesgo aceptó solo 88 ventanas y acertó 48. No hay una mejora consistente.</p>
    <h3>Beneficio tras costes · US$ 100 a 2×</h3>
    ${header('Filtro','Largo','Reciente','Cargos ×2¹')}
    ${list.map(k=>row(label[k],dollars(data.long_cash[k].profit),dollars(data.recent_cash[k].profit),dollars(data.long_cash[k].stress))).join('')}
    <p>¹ Periodo largo con el doble de comisión y financiación supuestas. Cada periodo parte de US$ 100. No hubo compras en el tramo del 19 al 27. Dólares simulados, sin proyección mensual.</p>
    <p>Repetición retrospectiva de 71 casos de Swissquote ya conocidos · V10 ${s.v10.hits} aciertos, secuencia lineal ${s.ar.hits}, red neuronal ${s.neural.hits}, selector ${s.control.hits}. Estos resultados no se incorporan al registro nuevo.</p>
    <p><a href="https://github.com/eddyflores100-lang/smc-agent/tree/main/mesa/tuning/learn11">Método y pruebas</a> · <a href="https://github.com/eddyflores100-lang/smc-agent/actions/runs/${data.run}">Comprobar el histórico</a></p>
  </details>`
}
export function panel11(r){
  return `<section class="study" id="v11" aria-labelledby="el-title">
    <div class="split"><h2 id="el-title">V11 · Control de errores</h2><span class="pill">Simulación · 30 min</span></div>
    ${live(r)}${historic()}
  </section>`
}
