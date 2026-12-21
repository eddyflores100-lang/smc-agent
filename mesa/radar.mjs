import reviewModel from './review-weights.mjs'
import {researchInputs,reviewCall} from './research.mjs'
import {evaluateReview,reviewCSV} from './review-ledger.mjs'
import technical,{october} from './technical-weights.mjs'
import {factors as technicalFactors,rate,liveComparison} from './ratings.mjs'
import model from './radar-weights.mjs'
import {market,parseBBO,validTick,predict,scorecard,grade,clearSpread} from './radar-engine.mjs'
import {agenda,eventAt,eventNames} from './calendar.mjs'
import evidence from './evidence.mjs'
const feed='https://forex-data-feed.swissquote.com/public-quotes/bboquotes/instrument/XAU/USD'
const factors='https://raw.githubusercontent.com/eddyflores100-lang/smc-agent/market-models/radar/context.json'
const unix=()=>Math.floor(Date.now()/1000)
const day=86400
const version=model.version
// Pool counts, never percentages. The result remains separate from prospective calls.
const blocks={...technical.observed,october}
export const combined={n:0,strategies:{}}
for(const sample of Object.values(blocks)){
  combined.n+=sample.n
  for(const [k,record] of Object.entries(sample.strategies)){
    const dest=combined.strategies[k]??={}
    for(const [field,v] of Object.entries(record))dest[field]=(dest[field]??0)+v
  }
}
const query=async(url,cache=false)=>{
  const res=await fetch(url,{redirect:'manual',signal:AbortSignal.timeout(5500),
    cf:{cacheEverything:cache,cacheTtl:cache?600:0},headers:{Accept:'application/json'}})
  if(!res.ok)throw Error('HTTP '+res.status)
  return res.json()
}
const quote=async()=>parseBBO(await query(feed),unix())
const fullContext=c=>Array.isArray(c?.x)&&c.x.every(Number.isFinite)&&c.x.length===model.columns.length-model.core&&
  JSON.stringify(c.columns)===JSON.stringify(model.columns.slice(model.core))&&c.sources&&typeof c.sources==='object'&&
  ['USD','WTI','VIX','TNX','GPR','DFII10'].every(k=>Number.isFinite(c.sources[k]?.value))&&Number.isSafeInteger(c.created)&&c.day===new Date(c.created*1000).toISOString().slice(0,10)
export async function context(db,now,refresh=false){
  const saved=await db.prepare("SELECT payload FROM gravity_cache WHERE asset='h1-macro'").first()
  let c=JSON.parse(saved?.payload||'null')
  if(refresh&&(!fullContext(c)||now-c.created>5*3600)){
    try{
      const a=await query(factors,true)
      if(fullContext(a)&&a.created<=now&&a.created>now-48*3600&&(!fullContext(c)||a.created>c.created)){
        await db.prepare("INSERT INTO gravity_cache(asset,created,payload) VALUES('h1-macro',?,?) ON CONFLICT(asset) DO UPDATE SET created=excluded.created,payload=excluded.payload WHERE gravity_cache.created<excluded.created").bind(a.created,JSON.stringify(a)).run()
        c=a
      }
    }catch{/* Keep the last verified publication until its expiry. */}
  }
  return fullContext(c)&&c.created<=now&&c.created>=now-48*3600?c:null
}

export async function recordSpotHour(env,event){
  const db=env.HISTORY,slot=Math.floor(event.scheduledTime/300000)*300
  const start=unix()
  if(!Number.isSafeInteger(slot)||start<slot||start>slot+75)return
  const trading=market(slot)
  const hourly=slot%3600===0
  // During weekends only check the closing BBO and factor feed once per hour.
  if(trading==='weekend'&&!hourly&&(await db.prepare('SELECT checked FROM spot_h1_state WHERE id=1').first())?.checked>start-3600)return
  const [q,c]=await Promise.all([quote().catch(()=>null),
    hourly?context(db,start,true).catch(()=>null):null])
  const now=unix()
  const valid=trading!=='weekend'&&trading!=='break'&&validTick(q,slot,now)
  const status=trading==='weekend'||trading==='break'?trading:valid?'ok':q?'stale':'unavailable'
  const writes=[db.prepare('INSERT INTO spot_h1_state(id,checked,status,quote) VALUES(1,?,?,?) ON CONFLICT(id) DO UPDATE SET checked=excluded.checked,status=excluded.status,quote=CASE WHEN excluded.quote IS NULL THEN spot_h1_state.quote ELSE excluded.quote END WHERE excluded.checked>spot_h1_state.checked')
    .bind(now,status,q?JSON.stringify(q):null)]
  if(valid)writes.push(db.prepare('INSERT OR IGNORE INTO spot_h1_ticks(slot,stamp,received,bid,ask) VALUES(?,?,?,?,?)').bind(slot,q.stamp,now,q.bid,q.ask))
  await db.batch(writes)
  if(!hourly||trading!=='open'||now>slot+90)return
  const ticks=(await db.prepare('SELECT slot,stamp,bid,ask FROM spot_h1_ticks WHERE slot BETWEEN ? AND ? ORDER BY slot').bind(slot-day,slot).all()).results
  const current=ticks.at(-1)
  const byTime=new Map(ticks.map(t=>[t.slot,(t.ask+t.bid)/2]))
  const prices=model.offsets.map(min=>byTime.get(slot-min*60)??null)
  let reason='gap',result=null
  if(current?.slot===slot){
    if((current.ask-current.bid)/prices[0]*1e4>4)reason='spread'
    else if(!c)reason='context'
    else {
      // A column never trained on observations cannot become active due to a later data release.
      const inputs=c.x.map((v,i)=>model.columns[model.core+i].startsWith('T10Y2Y')?0:v)
      result=predict(model,slot,prices,inputs)
      reason=!result?'history':result.selected?'selected':'filter'
    }
  }
  // Retain alternative calls before learning the close. Missing points disable this comparison only.
  const tape=Array.from({length:49},(_,k)=>byTime.get(slot-(48-k)*300)??null)
  const benchmark=result?rate(technical,technicalFactors(slot,tape),result):null
  // Preserve independent proposals and rejections before observing either test price.
  const review=benchmark?reviewCall(reviewModel,researchInputs(slot,tape,(current.ask-current.bid)/prices[0]*1e4),benchmark.p):null
  const issued=unix()
  if(issued>slot+90)return
  const release=eventAt(slot)
  const detail=JSON.stringify({review,context:c?.created??null,values:c?.x??null,prices,...result,benchmark,benchmarkVersion:benchmark?technical.version:null,
    event:release?{at:release.at,category:release.category}:null})
  await db.prepare('INSERT OR IGNORE INTO spot_h1_calls(slot,issued,version,reason,side,selected,detail) VALUES(?,?,?,?,?,?,?)')
    .bind(slot,issued,version,reason,result?.side??null,Number(!!result?.selected),detail).run()
}

const historySql=`SELECT a.slot,a.issued,a.side,a.selected,a.reason,
    json_extract(a.detail,'$.event.category') category,json_extract(a.detail,'$.event.at') eventAt,
    CASE WHEN json_extract(a.detail,'$.benchmarkVersion')=? THEN json_extract(a.detail,'$.benchmark.sides') END alternatives,
    json_extract(a.detail,'$.review') review,
    i.stamp startStamp,i.bid startBid,i.ask startAsk,z.stamp finishStamp,z.bid finishBid,z.ask finishAsk,
    b.stamp,b.bid,b.ask,e.stamp endStamp,e.bid endBid,e.ask endAsk
    FROM spot_h1_calls a
    LEFT JOIN spot_h1_ticks b ON b.slot=a.slot
    LEFT JOIN spot_h1_ticks e ON e.slot=a.slot+3600
    LEFT JOIN spot_h1_ticks i ON i.slot=a.slot+300
    LEFT JOIN spot_h1_ticks z ON z.slot=a.slot+3900
    WHERE a.version=?`
const descending=' ORDER BY a.slot DESC'
// Quito observes UTC-5 during the entire life of this record. Days are selected
// by forecast origin, even when the closing quote falls in the next month.
export async function archive(db,month,now=unix(),reviewOnly=false){
  if(typeof month!=='string'||!/^20\d{2}-(0[1-9]|1[0-2])$/.test(month))return null
  const [year,m]=month.split('-').map(Number)
  const start=Date.UTC(year,m-1,1,5)/1000,stop=Date.UTC(year,m,1,5)/1000
  if(start>now)return null
  const query=historySql+' AND a.slot>=? AND a.slot<? AND a.issued<=?'+descending
  const {results}=await db.prepare(query).bind(technical.version,version,start,stop,now).all()
  if(reviewOnly)return reviewCSV(evaluateReview(results,now))
  const rows=results.map(({review,startStamp,startBid,startAsk,finishStamp,finishBid,finishAsk,...r})=>{
    const outcome=r.selected?grade(r,now):'skip'
    const closed=['hit','miss','flat'].includes(outcome)
    const alternatives=r.alternatives?JSON.parse(r.alternatives):null
    const signals=Object.fromEntries(['trained','duo','joint'].map(k=>[k,alternatives?.[k]??null]))
    return {...r,side:r.selected?r.side:null,alternatives:signals,outcome,
      cleared:closed?clearSpread(r):null}
  })
  return {version,benchmark:technical.version,month,now,rows}
}
const iso=t=>Number.isFinite(t)?new Date(t*1000).toISOString().replace('.000Z',''):''
const sideLabel=v=>v===1?'sube':v===-1?'baja':v===0?'sin_senal':''
const causes={filter:'filtro',selected:'seleccionada',gap:'sin_precio',spread:'diferencial',history:'faltan_datos',context:'sin_contexto'}
const outcomes={hit:'acierto',miss:'fallo',flat:'empate',missing:'sin_cierre',open:'pendiente',skip:'sin_senal'}
export function archiveCSV(data){
  const lines=['modelo,hora_utc,emitido_utc,direccion,motivo,resultado,inicio_utc,bid_inicial,ask_inicial,cierre_utc,bid_final,ask_final,cubrio_diferencial,evento,hora_evento_utc,version_tecnica,tecnico,doble_filtro,un_filtro']
  for(const r of data.rows){
    const c=r.alternatives
    lines.push([data.version,iso(r.slot),iso(r.issued),sideLabel(r.side),causes[r.reason]||'',outcomes[r.outcome],
      iso(r.stamp),r.bid,r.ask,iso(r.endStamp),r.endBid,r.endAsk,r.cleared==null?'':r.cleared?'si':'no',
      Object.hasOwn(eventNames,r.category)?r.category:'',iso(r.eventAt),data.benchmark,
      sideLabel(c.trained),sideLabel(c.duo),sideLabel(c.joint)].join(','))
  }
  return lines.join('\r\n')+'\r\n'
}
export async function livePanel(env,now=unix()){
  const db=env.HISTORY
  const [state,macro,days,points,calls,latest]=await Promise.all([
    db.prepare('SELECT checked,status,quote FROM spot_h1_state WHERE id=1').first(),
    context(db,now,true).catch(()=>null),
    db.prepare('SELECT day,price FROM spot_closes WHERE day+86400<=? ORDER BY day DESC LIMIT 60').bind(now).all(),
    db.prepare('SELECT slot,stamp,bid,ask FROM spot_h1_ticks WHERE slot>=? ORDER BY slot DESC LIMIT 576').bind(now-7*day).all(),
    db.prepare(historySql+descending).bind(technical.version,version).all(),
    db.prepare('SELECT slot,detail FROM spot_h1_calls WHERE version=? ORDER BY slot DESC LIMIT 1').bind(version).first()
  ])
  const marketState=market(now)
  const quotes=points.results.reverse()
  // A read can show the actual last closing quote before the first cron run. Never seed a call from a page view.
  let availability=state?.quote?'saved':'read'
  const bbo=state?.quote?JSON.parse(state.quote):await quote().catch(e=>{
    availability=/^HTTP [0-9]{3}$/.test(e.message)?e.message:e.name==='TimeoutError'?'timeout':e.name==='SyntaxError'?'format':'unavailable'
    return null
  })
  if(!bbo&&availability==='read')availability='invalid'

  const fresh=bbo&&bbo.stamp>=now-390&&bbo.stamp<=now+2&&state?.status==='ok'&&state.checked>=now-390
  const status=marketState!=='open'?marketState:!fresh?'stale':!macro?'context':'open'
  const last=latest?JSON.parse(latest.detail):null
  const {calls:details,...review}=evaluateReview(calls.results,now)
  const stats=scorecard(calls.results.map(({review,startStamp,startBid,startAsk,finishStamp,finishBid,finishAsk,...r})=>r),now)
  const comparisons={...blocks,combined,live:liveComparison(calls.results,now)}
  const current=stats.recent[0]
  const reason=status!=='open'?status:
    current?.slot===now-now%3600&&current.outcome==='open'&&current.selected?'selected':
    current?.slot===now-now%3600?current.reason:'collect'
  const sources=macro?Object.fromEntries(['USD','WTI','VIX','DFII10','TNX','T10Y2Y','GPR']
    .filter(k=>Number.isFinite(macro.sources[k]?.value)&&/^\d{4}-\d{2}-\d{2}$/.test(macro.sources[k]?.day))
    .map(k=>[k,{day:macro.sources[k].day,value:macro.sources[k].value}])):null
  return {version,review,now,availability,checked:state?.checked??null,status,reason,bbo,agenda:agenda(now),evidence,
    source:'Swissquote · AT Standard',fresh:!!fresh,
    daily:days.results.reverse(),ticks:quotes,stats,study:model.study,comparisons,
    latest:last?{slot:latest.slot,votes:last.votes,moves:last.moves,score:last.score,context:last.context,technical:last.benchmark??null}:null,
    macro:macro?{created:macro.created,sources}:null}
}
