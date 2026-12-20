import {replayData} from './streams.mjs'
import {peers} from './cross.mjs'
import {loadLab,liveStats} from './gravity.mjs'
import {sources} from './streams.mjs'
import {bayesRecord} from './bayes.mjs'
import {adaptive,track,contextAgent} from './agents.mjs'
import {reservedNotes,inputs,localReading} from './providers.mjs'
import {forecast} from './model.mjs'
import {assets,marketOdds,depth,effr} from './feeds.mjs'
// Supertrend using Wilder ATR. Only completed observations feed the comparison.
export function supertrend(bars,n=10,factor=3){
  let atr=0,upper,lower,dir=-1
  return bars.map(({high,low,close},i)=>{
    const prior=i?bars[i-1].close:close
    const tr=Math.max(high-low,Math.abs(high-prior),Math.abs(low-prior))
    atr=i<n?atr+tr/n:(atr*(n-1)+tr)/n
    if(i<n-1)return null
    const mid=(high+low)/2,hi=mid+factor*atr,lo=mid-factor*atr
    upper=upper===undefined||hi<upper||prior>upper?hi:upper
    lower=lower===undefined||lo>lower||prior<lower?lo:lower
    if(dir===-1&&close>upper)dir=1
    else if(dir===1&&close<lower)dir=-1
    return {dir,line:dir===1?lower:upper}
  })
}
export async function observe(env,symbol){
  const response=await env.SMC.fetch('https://smc.utalabs.tech/api/analyze?symbol='+symbol+'&tf=1h',{signal:AbortSignal.timeout(10000)})
  if(!response.ok)throw Error()
  const data=await response.json()
  if(data.source!=='yahoo'||data.symbol!==symbol)throw Error()
  const now=Date.now()/1000, cutoff=Math.floor(now/3600)*3600
  const clean=data.candles.filter(b=>b.time+3600<=now&&[b.time,b.high,b.low,b.open,b.close].every(v=>Number.isFinite(v)&&v>0)&&b.high>=b.low)
  const bars=[...new Map(clean.map(b=>[b.time,b])).values()].sort((a,b)=>a.time-b.time).slice(-500)
  const trials=[]
  const m=forecast(bars,now,trial=>trials.push(trial))
  const live=m.closed===cutoff
  const line=supertrend(bars)
  const alignment=score(trials.map(t=>({...t,trend:line[t.i].dir})))
  return {bars,live,bayes:live?m.bayes:null,bayesTest:m.bayesTest,weak:m.weak,experiment:m.experiment,alignment,closed:m.closed,price:m.price,stats:m.stats,estimate:live?m.estimate:null,trend:line.at(-1),line:line.map((x,i)=>[bars[i].time,x?.line,x?.dir]).slice(-120)}
}
export function learn(old,obs,now,odds){
  const rows=old.map(row=>({...row}))
  for(const row of rows){
    if(row.result!==undefined||row.at+3600>now)continue
    const bar=obs.bars.find(b=>b.time===row.at)
    if(bar){row.result=bar.close>row.price?1:bar.close<row.price?-1:0;row.exit=bar.close}
  }
  adaptive(obs,rows)
  if(obs.live && obs.closed<=now && now-obs.closed<1200 && !rows.some(r=>r.at===obs.closed)){
    const e=obs.estimate
    rows.push({v:3,...(Number.isFinite(obs.bayes?.p)&&Number.isFinite(e?.p)?{bayesV:1,bayes:obs.bayes.p}:{}),base:e?.base??null,candidate:e?.candidate??null,active:e?.active??false,votes:e?.agents?.map(a=>a.p),at:obs.closed,recorded:now,price:obs.price,smc:obs.estimate?.p??null,trend:obs.trend.dir,
      external:odds?.start===obs.closed?odds.probability:null})
  }
  return rows.slice(-360)
}
export function score(rows){
  const paired=rows.filter(r=>r.result!==undefined&&r.result!==0&&r.smc!==null&&r.smc!==.5)
  const count=paired.length,smc=paired.filter(r=>Math.sign(r.smc-.5)===r.result).length
  const ref=paired.filter(r=>r.trend===r.result).length
  const ext=rows.filter(r=>r.result&&r.external!=null&&r.external!==.5)
  const dis=paired.filter(r=>Math.sign(r.smc-.5)!==r.trend)
  const advantage=dis.filter(r=>Math.sign(r.smc-.5)===r.result).length
  return {count,smc,ref,logged:rows.length,external:ext.length,
    extHits:ext.filter(r=>Math.sign(r.external-.5)===r.result).length,
    conflicts:dis.length,advantage,leader:dis.length<30||Math.abs(2*advantage-dis.length)/dis.length<.1?null:advantage*2>dis.length?'SMC':'Supertrend'}
}
async function history(env,symbol){
  const r=await env.HISTORY.prepare("SELECT payload FROM evaluations WHERE symbol=?").bind(symbol).first()
  return r?JSON.parse(r.payload):null
}
async function save(env,symbol,snapshot){
  await env.HISTORY.prepare("INSERT INTO evaluations(symbol,payload) VALUES(?,?) ON CONFLICT(symbol) DO UPDATE SET payload=excluded.payload").bind(symbol,JSON.stringify(snapshot)).run()
}

// One global batch per UTC hour. A delayed request can fill a missed cron slot,
// with fixed inputs. One retry is allowed after 90 seconds if the job died.
export const hourKey=ms=>'hour:'+Math.floor(ms/3600000)
export async function recordAll(env,ms=Date.now()){
  const key=hourKey(ms)
  const lock=await env.HISTORY.prepare("INSERT INTO ai_runs(slot,started,status) VALUES(?,?,'started') ON CONFLICT(slot) DO UPDATE SET status='retrying',started=excluded.started WHERE ai_runs.status='started' AND ai_runs.started<excluded.started-90000").bind(key,ms).run()
  if(!lock.meta.changes)return
  const context=sources(env,true,Math.floor(ms/1000)).catch(()=>({}))
  const [odds,cb,kr,rate]=await Promise.all([marketOdds(),depth('cb'),depth('kr'),effr()].map(p=>p.catch(()=>null)))
  const batch=await Promise.allSettled(assets.map(async symbol=>{
    const [obs,previous]=await Promise.all([observe(env,symbol),history(env,symbol)])
    const rows=learn(previous?.rows||[],obs,Math.floor(Date.now()/1000),symbol==='BTCUSD'?odds:null)
    const snapshot={rows,version:3,note:null,closed:obs.closed,p:obs.estimate?.p,dir:obs.trend.dir,run:ms}
    return {symbol,obs,snapshot}
  }))
  const entries=batch.filter(r=>r.status==='fulfilled').map(r=>r.value)
  for(const entry of entries){
    contextAgent(entry,entries,[cb,kr])
    entry.obs.peers=peers(entry,entries)
    if(rate&&ms-Date.parse(rate.date)<5*86400000)entry.obs.rate=rate.change
  }
  await Promise.all(entries.map(async entry=>{
    const {symbol,obs,snapshot}=entry
    const row=snapshot.rows.find(r=>r.at===obs.closed)
    const lab=await loadLab(env,symbol,obs,snapshot.rows,context)
    if(row&&!row.gravity&&lab.record&&lab.record.recorded<row.at+1200&&lab.record.recorded>=row.at){
      row.gravity=lab.record
      snapshot.gravity={...lab,live:liveStats(snapshot.rows),replay:undefined,record:undefined}
    }
    obs.gravity=lab
    await save(env,symbol,snapshot)
  }))
  try{
    await env.HISTORY.prepare(`INSERT INTO prediction_history(symbol,at,snapshot,outcome,exit_price)
SELECT symbol,json_extract(j.value,'$.at'),json_remove(j.value,'$.result','$.exit'),json_extract(j.value,'$.result'),json_extract(j.value,'$.exit')
FROM evaluations,json_each(payload,'$.rows') j
WHERE json_extract(j.value,'$.at') IS NOT NULL
ON CONFLICT(symbol,at) DO UPDATE SET outcome=excluded.outcome,exit_price=excluded.exit_price
WHERE prediction_history.outcome IS NULL AND excluded.outcome IS NOT NULL`).run()
  }catch{console.error('Could not extend prediction_history')}
  const prompts=inputs(entries)
  const {notes,attempts}=await reservedNotes(env,prompts,ms)
  for(const {symbol,snapshot,obs} of entries){
    if(obs.live&&hourKey(Date.now())===key)await save(env,symbol,{...snapshot,...(notes[symbol]??localReading(obs))})
  }
  const delayedBTC=!entries.some(e=>e.symbol==='BTCUSD'&&e.obs.live)
  const status=!entries.length?'no_data':!prompts.length?(delayedBTC?'delayed':'closed'):
    Object.keys(notes).length===prompts.length?'ok':Object.keys(notes).length?'partial':'statistical'
  const details=JSON.stringify({mode:'reserve',delayedBTC,observed:entries.length,gravity:entries.filter(e=>e.snapshot.gravity).length,context:entries.filter(e=>e.obs.context).length,books:Number(!!cb)+Number(!!kr),effr:!!rate,attempts})
  await env.HISTORY.prepare('UPDATE ai_runs SET status=?,details=? WHERE slot=?').bind(status,details,key).run()
  await env.HISTORY.prepare("DELETE FROM ai_runs WHERE (slot LIKE 'hour:%' OR slot LIKE 'text:%') AND started<?").bind(ms-30*86400000).run()
}
// A single text-only retry on a later visit. Never overwrite market observations.
export async function retryNotes(env,ms,job){
  if(!env.OPENROUTER_API_KEY||!['statistical','partial'].includes(job?.status)||ms-job.started<90000)return
  const key=hourKey(ms)
  const details=JSON.parse(job.details||'{}')
  if(details.mode==='reserve'||details.retry||details.attempts?.some(a=>a.provider==='OpenRouter'&&[401,402,403,429].includes(a.status)))return
  const lock=await env.HISTORY.prepare("UPDATE ai_runs SET details=json_set(details,'$.retry','pending') WHERE slot=? AND started=? AND json_extract(details,'$.retry') IS NULL AND status IN ('statistical','partial')").bind(key,job.started).run()
  if(!lock.meta.changes)return
  const {results}=await env.HISTORY.prepare('SELECT symbol,payload FROM evaluations').all()
  const batch=results.filter(r=>assets.includes(r.symbol)).map(({symbol,payload})=>{
    const s=JSON.parse(payload)
    const r=s.rows.find(x=>x.at===s.closed)
    if(s.note||s.run!==job.started||s.closed!==Math.floor(ms/3600000)*3600||!r)return null
    return {simbolo:symbol,tendencia:s.dir>0?'alcista':'bajista',estimacionAjustada:s.p??null,
      relacion:s.p==null?'sin estimación':s.p===.5?'empate':Math.sign(s.p-.5)===s.dir?'coinciden':'difieren',
      modelo:r.active?'adaptativo':'analogías',contexto:r.context?{balanceOtrosMercados:r.context.breadth,librosBTC:r.context.depth,polymarket:r.context.odds}:null}
  }).filter(Boolean)
  const {notes,attempts}=await reservedNotes(env,batch,ms)
  let added=0
  if(hourKey(Date.now())===key)for(const [symbol,item] of Object.entries(notes)){
    const r=await env.HISTORY.prepare("UPDATE evaluations SET payload=json_patch(payload,?) WHERE symbol=? AND json_extract(payload,'$.run')=? AND json_extract(payload,'$.note') IS NULL").bind(JSON.stringify({...item,generated:Date.now()}),symbol,job.started).run()
    added+=r.meta.changes
  }
  const status=added&&added===batch.length?'ok':added?'partial':job.status
  await env.HISTORY.prepare("UPDATE ai_runs SET status=?,details=? WHERE slot=? AND started=?").bind(status,JSON.stringify({...details,retry:{attempts,added}}),key,job.started).run()
}
export async function ensureHour(env){
  const ms=Date.now()
  if(ms%3600000<7*60000)return
  const exists=await env.HISTORY.prepare('SELECT status,started,details FROM ai_runs WHERE slot=?').bind(hourKey(ms)).first()
  if(!exists||(exists.status==='started'&&ms-exists.started>90000))await recordAll(env,ms)
  else if(exists)await retryNotes(env,ms,exists)
}
function reading(stored,closed,p,raw){
  if(!stored?.note||closed!==stored.closed||stored.p!==(stored.version>=2?p:raw)||closed!==Math.floor(Date.now()/3600000)*3600)return null
  return {note:stored.note,provider:stored.provider,model:stored.model,generated:stored.generated??stored.run}
}
export async function attachReading(env,report){
  const stored=await history(env,report.symbol).catch(()=>null)
  if(report.model){
    adaptive(report.model,stored?.rows)
    report.model.context=stored?.rows.find(r=>r.at===report.model.closed)?.context
    const obs={...report.model,bars:report.model.candles,live:report.model.closed===Math.floor(Date.now()/3600000)*3600}
    delete report.model.candles
    report.model.gravity=await labView(env,report.symbol,obs,stored)
  }
  report.performance=await scoreboard(env,report.symbol,stored)
  report.ai=reading(stored,report.model?.closed,report.model?.estimate?.p,report.model?.estimate?.raw)
  return report
}
export async function comparison(env,symbol){
  const [obs,stored,odds]=await Promise.all([observe(env,symbol),history(env,symbol).catch(()=>null),
    symbol==='BTCUSD'?marketOdds().catch(()=>null):null])
  adaptive(obs,stored?.rows)
  const performance=await scoreboard(env,symbol,stored)
  obs.context=stored?.rows.find(r=>r.at===obs.closed)?.context
  obs.gravity=await labView(env,symbol,obs,stored)
  const {bars,...snapshot}=obs
  const ai=stored?.dir===obs.trend.dir?reading(stored,obs.closed,obs.estimate?.p,obs.estimate?.raw):null
  return {...snapshot,symbol,performance,odds,ai,note:ai?.note??null,run:stored?.run,score:score(stored?.rows||[])}
}

async function scoreboard(env,symbol,stored){
  if(!stored)return null
  const local={...track(stored.rows),bayes:bayesRecord(stored.rows)}
  try{
    const {results}=await env.HISTORY.prepare('SELECT symbol,payload FROM evaluations').all()
    const markets=results.filter(r=>assets.includes(r.symbol)).map(r=>{
      const {rows}=r.symbol===symbol?stored:JSON.parse(r.payload)
      return {symbol:r.symbol,...track(rows)}
    }).sort((a,b)=>assets.indexOf(a.symbol)-assets.indexOf(b.symbol))
    const total={}
    for(const field of ['count','hits','ref','pending','excluded','logged'])total[field]=markets.reduce((sum,r)=>sum+r[field],0)
    return {total,markets,local}
  }catch{return {local}}
}

async function labView(env,s,obs,stored){
  if(stored?.gravity?.p!=null&&stored.closed===obs.closed&&obs.live){
    const row=stored.rows.find(r=>r.at===obs.closed)
    if(row?.gravity&&row.price===obs.price)return {...stored.gravity,live:liveStats(stored.rows),replay:await replayData(env,s,Math.floor(Date.now()/1000)),loggedAt:row.gravity.recorded}
  }
  const lab=await loadLab(env,s,obs,stored?.rows||[])
  delete lab.record
  return lab
}
