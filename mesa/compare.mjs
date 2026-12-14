import {forecast} from './model.mjs'
import {assets,marketOdds} from './feeds.mjs'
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
  const bars=data.candles.filter(b=>b.time+3600<=now&&[b.time,b.high,b.low,b.open,b.close].every(v=>Number.isFinite(v)&&v>0)&&b.high>=b.low)
  const trials=[]
  const m=forecast(bars,now,trial=>trials.push(trial))
  const live=m.closed===cutoff
  const line=supertrend(bars)
  const alignment=score(trials.map(t=>({...t,trend:line[t.i].dir})))
  return {bars,live,alignment,closed:m.closed,price:m.price,stats:m.stats,estimate:live?m.estimate:null,trend:line.at(-1),line:line.map((x,i)=>[bars[i].time,x?.line,x?.dir]).slice(-120)}
}
export function learn(old,obs,now,odds){
  const rows=old.map(row=>({...row}))
  for(const row of rows){
    if(row.result!==undefined||row.at+3600>now)continue
    const bar=obs.bars.find(b=>b.time===row.at)
    if(bar)row.result=bar.close>row.price?1:bar.close<row.price?-1:0
  }
  if(obs.live && obs.closed<=now && now-obs.closed<1200 && !rows.some(r=>r.at===obs.closed)){
    rows.push({at:obs.closed,recorded:now,price:obs.price,smc:obs.estimate?.p??null,trend:obs.trend.dir,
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
async function explain(env,obs,metrics,odds){
  const e=obs.estimate
  if(!e)return null
  const direction=obs.trend.dir>0?'alcista':'bajista'
  const same=e.p===.5?'empate de SMC':Math.sign(e.p-.5)===obs.trend.dir?'coinciden':'difieren'
  const brief='Supertrend es '+direction+' por la posición del cierre respecto a su banda de volatilidad. SMC busca episodios con retornos y volatilidad similares. '+e.up+' de 36 terminaron al alza, los demás sin subida. Relación: '+same+'. '+(metrics.leader?'En desacuerdos previos tuvo más aciertos '+metrics.leader+'.':'Aún no hay líder claro en desacuerdos.')+(odds?' Polymarket mide expectativas que cambian durante la hora y tiene su propia regla de liquidación.':'')
  try{
    const out=await env.AI.run('@cf/meta/llama-3.1-8b-instruct-fast',{messages:[
      {role:'system',content:'Eres analista. En español sencillo y en dos frases breves sin cifras, explica por qué los métodos coinciden o discrepan. Explica el contraste entre tendencia y analogías. No inventes causas, datos o noticias. Sin consejos financieros, garantías, títulos ni markdown.'},
      {role:'user',content:brief}],max_tokens:150,temperature:0.05})
    const answer=out.response?.trim()
    if(!answer||answer.length>430||answer.length<40||/[<>*#0-9]|compra|vende|venta|garant|recomiend|invertir|rentabilidad/i.test(answer))return null
    return answer
  }catch{return null}
}
export async function record(env,symbol){
  const [obs,previous,odds]=await Promise.all([observe(env,symbol),history(env,symbol),symbol==='BTCUSD'?marketOdds().catch(()=>null):null])
  const rows=learn(previous?.rows||[],obs,Math.floor(Date.now()/1000),odds)
  const note=obs.live?await explain(env,obs,score(rows),odds):null
  await save(env,symbol,{rows,note,closed:obs.closed,p:obs.estimate?.p,dir:obs.trend.dir,run:Date.now()})
}
export async function recordAll(env){
  const attempts=await Promise.allSettled(assets.map(s=>record(env,s)))
  if(attempts.some(r=>r.status==='rejected'))throw Error('Faltan observaciones')
}
export async function comparison(env,symbol){
  const [obs,stored,odds]=await Promise.all([observe(env,symbol),history(env,symbol).catch(()=>null),
    symbol==='BTCUSD'?marketOdds().catch(()=>null):null])

  const {bars,...snapshot}=obs
  const matched=stored&&stored.closed===obs.closed&&stored.p===obs.estimate?.p&&stored.dir===obs.trend.dir
  return {...snapshot,symbol,odds,note:matched?stored.note:null,run:stored?.run,score:score(stored?.rows||[])}
}
