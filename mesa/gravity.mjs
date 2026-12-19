import {shadow,committeeStats} from './committee.mjs'
import {infer,regime,features,inferTrial} from './inference.mjs'
import {modelData,sources,focus,replayData} from './streams.mjs'
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x))
const dir=p=>Math.sign(p-.5)
const sum=values=>values.reduce((a,b)=>a+b,0)
const round=x=>Math.round(x*1e6)/1e6
const mean=a=>sum(a)/a.length
const finite=Number.isFinite
const engines=['XGBoost','LightGBM','CatBoost','LSTM']
function simulate(bars,fee){
  // Draw only four-hour blocks with no intervening close or missing candle.
  const blocks=[]
  for(let i=4;i<bars.length;i++){
    if(bars[i].time-bars[i-4].time!==14400)continue
    blocks.push([bars[i-3].close/bars[i-4].close-1,bars[i].close/bars[i-4].close-1])
  }
  if(blocks.length<24)return null
  let state=bars.at(-1).time>>>0
  const draws=[]
  for(let i=0;i<1024;i++){
    state=(Math.imul(state,1664525)+1013904223)>>>0
    draws.push(blocks[Math.floor(state/4294967296*blocks.length)])
  }
  const returns=draws.map(a=>a[1]).sort((a,b)=>a-b)
  return {samples:blocks.length,p10:returns[102],median:returns[512],p90:returns[921],
    above:draws.filter(a=>a[0]*1e4>fee).length/1024,below:draws.filter(a=>a[0]*1e4< -fee).length/1024}
}
function structure(bars){
  const b=bars.at(-1),prev=bars.slice(-21,-1)
  if(![b,...prev].every(t=>finite(t.high)&&finite(t.low)))return null
  const hi=Math.max(...prev.map(t=>t.high)),lo=Math.min(...prev.map(t=>t.low))
  const volumes=prev.filter(t=>t.volume>0).map(t=>t.volume)
  const sweep=b.high>hi&&b.close<=hi?-1:b.low<lo&&b.close>=lo?1:0
  const gap=b.time-bars.at(-3).time===7200?(b.low>bars.at(-3).high?1:b.high<bars.at(-3).low?-1:0):0
  const impulse=b.close>hi?1:b.close<lo?-1:0
  const block=impulse?prev.slice().reverse().find(t=>Math.sign(t.close-t.open)===-impulse):null
  return {sweep,gap,impulse,block:block?[block.low,block.high]:null,
    volume:volumes.length>=12&&b.volume>0?b.volume/mean(volumes):null}
}
export function liveStats(rows){
  const captured=rows.filter(r=>r.gravity?.v===1&&r.gravity.recorded>=r.at&&r.gravity.recorded<r.at+1200)
  const settled=captured.filter(r=>finite(r.result)&&finite(r.exit))
  const common=settled.filter(r=>r.result!==0&&r.smc!==.5&&finite(r.smc)&&r.gravity.p!==.5)
  const hits=fn=>common.filter(r=>fn(r)===r.result).length
  const signals=settled.filter(r=>r.gravity.signal)
  let balance=1,peak=1,dd=0,wins=0
  for(const r of signals){
    const net=r.gravity.signal*(r.exit/r.price-1)-r.gravity.fee/10000
    balance*=1+net;peak=Math.max(peak,balance);dd=Math.max(dd,1-balance/peak)
    wins+=Number(net>0)
  }
  return {logged:captured.length,settled:settled.length,count:common.length,hits:hits(r=>dir(r.gravity.p)),
    smc:hits(r=>dir(r.smc)),trend:hits(r=>r.trend),always:hits(()=>-1),signals:signals.length,wins,
    net:balance-1,drawdown:dd}
}
// Online intercept adjustment. No incomplete outcomes, no feedback into the incumbent.
export function adaptTrial(pred,rows,closed){
  if(!pred||!finite(pred.Blend))return null
  const past=rows.filter(r=>r.at+3600<=closed&&Math.abs(r.result)===1&&r.gravity?.trial?.v===1&&
    r.gravity.recorded>=r.at&&r.gravity.recorded<r.at+1200&&finite(r.gravity.trial.raw))
    .sort((a,b)=>a.at-b.at)
  let errors=0,weight=0
  for(const row of past){
    errors=.985*errors+Number(row.result>0)-row.gravity.trial.raw
    weight=.985*weight+1
  }
  const delta=past.length<24?0:clamp(errors/(weight+180),-.025,.025)
  return {v:1,raw:round(pred.Blend),p:round(clamp(pred.Blend+delta,.001,.999)),
    balanced:finite(pred.Balanced)?dir(pred.Balanced):null,correction:round(delta),n:past.length,dense:round(pred.Dense),conv:round(pred.Conv)}
}
export function trialStats(rows,now){
  const recent=rows.filter(r=>r.gravity?.v===1&&r.at+3600<=now&&Math.abs(r.result)===1&&
    finite(r.exit)&&r.exit>0&&finite(r.gravity.p)&&r.gravity.p>=0&&r.gravity.p<=1&&r.gravity.p!==.5&&
    r.gravity.recorded>=r.at&&r.gravity.recorded<r.at+1200)
  const recentControl={n:recent.length,hits:recent.filter(r=>dir(r.gravity.p)===r.result).length,
    up:recent.filter(r=>r.result>0).length}
  const captured=rows.filter(r=>r.at<=now&&r.gravity?.trial?.v===1&&
    r.gravity.recorded>=r.at&&r.gravity.recorded<r.at+1200&&r.gravity.recorded<=now&&
    [r.gravity.p,r.gravity.trial.p,r.gravity.trial.raw].every(v=>finite(v)&&v>=0&&v<=1))
  const closed=captured.filter(r=>r.at+3600<=now&&finite(r.exit)&&r.exit>0&&[-1,0,1].includes(r.result))
  const active=closed.filter(r=>r.result!==0&&r.gravity.p!==.5&&r.gravity.trial.p!==.5&&r.gravity.trial.raw!==.5)
  const metric=fn=>({hits:active.filter(r=>dir(fn(r))===r.result).length,
    brier:active.length?mean(active.map(r=>(fn(r)-Number(r.result>0))**2)):null})
  const equal=active.filter(r=>Math.abs(r.gravity.trial.balanced)===1)
  const latest=captured.slice().sort((a,b)=>b.at-a.at)[0]
  return {recentControl,logged:captured.length,pending:captured.length-closed.length,n:active.length,
    ties:closed.filter(r=>r.result===0).length,neutral:closed.filter(r=>r.result!==0).length-active.length,
    incumbent:metric(r=>r.gravity.p),blend:metric(r=>r.gravity.trial.raw),adjusted:metric(r=>r.gravity.trial.p),
    equal:{n:equal.length,hits:equal.filter(r=>r.gravity.trial.balanced===r.result).length},
    up:active.filter(r=>r.result>0).length,
    latest:latest?{at:latest.at,recorded:latest.gravity.recorded,...latest.gravity.trial,
      incumbent:latest.gravity.p,result:closed.includes(latest)?latest.result:null}:null}
}
export async function trialReport(env,s,now){
  const [model,data]=await Promise.all([modelData(s,now,env),
    env.HISTORY.prepare(`SELECT at,outcome AS result,exit_price AS exit,json_extract(snapshot,'$.price') AS price,json_extract(snapshot,'$.gravity') AS entry
    FROM prediction_history WHERE symbol=? AND json_extract(snapshot,'$.gravity.v')=1
    ORDER BY at DESC LIMIT 720`).bind(s).all()])
  const rows=data.results.map(r=>({...r,gravity:JSON.parse(r.entry)}))
  const live=trialStats(rows,now)
  live.committee=committeeStats(rows,now)
  if(model?.trial?.v!==1)return {live}
  const {test,fit,calibration,selected,netBP}=model.trial
  return {live,created:model.created,first:model.testStart,last:model.testEnd,flat:model.flat,fee:model.fee,
    test,fit,calibration,selected,netBP,committee:model.committee?.v===1?model.committee.summary:null}
}
export function assess(s,obs,rows,model,external,at,replay=null){
  const market=focus(external,s,at)
  const live=liveStats(rows)
  if(!model)return {live,market,reason:'Parámetros en espera'}
  const {results,daily,bars,created,fee,training,testStart,testEnd,start}=model
  const reference=model.alwaysUp?model.up:results.pool.n-model.up
  const summary={live,market,peers:obs?.peers??[],flat:model.flat,dirHits:model.dirHits,results,daily,bars,created,fee,training,testStart,testEnd,start,reference,down:results.pool.n-model.up}
  if(!obs?.live||!obs.estimate)return {...summary,reason:'Falta un cierre horario reciente y continuo'}
  const recent=obs.bars.slice(-64)
  const x=features(recent)
  if(x.length!==8||recent.at(-1).time+3600!==obs.closed)return {...summary,reason:'Se necesitan seis horas consecutivas'}
  const prediction=infer(model,x),stress=regime(model.hmm,x),technical=structure(recent),mc=simulate(recent,fee)
  const committee=shadow(model,x.at(-1),rows,obs.closed,at)
  const trial=model.testEnd<=obs.closed?adaptTrial(inferTrial(model.trial,x,obs.closed),rows,obs.closed):null
  const earlier=rows.filter(r=>r.gravity?.v===1&&r.at+3600<=obs.closed&&finite(r.result))
  const errors=engines.map((name,i)=>earlier.reduce((e,r)=>{
    const v=r.gravity.votes[i]
    return .97*e+(v-Number(r.result>0))**2-.25
  },0))
  const w=errors.map(e=>Math.exp(clamp(-2*e,-2,2))),weights=w.map(v=>v/sum(w))
  const pooled=sum(engines.map((k,i)=>prediction[k]*weights[i]))
  const bayes=obs.bayes?.p??.5
  const technicalVote=technical?(technical.sweep+technical.gap+technical.impulse)/3:0
  const funding=[market.bybit,market.binance].filter(Boolean).map(v=>v.funding)
  if(!funding.length&&market.krakenFutures)funding.push(market.krakenFutures.funding)
  const directional=[pooled,obs.estimate.p,bayes,obs.context?.p].filter(finite)
  const breadth=obs.context?.breadth??0,depth=obs.context?.depth??0
  const news=market.news
  // An online logistic correction learns context signs separately for each symbol.
  const vector=[technicalVote,breadth,depth,news?.sentiment??0,market.cot?.net??0,
    clamp((market.fred?.value??0)/3,-1,1),funding.length?clamp(mean(funding)*1000,-1,1):0,
    (daily?.p??.5)*2-1,(stress-.5)*2,clamp((market.dvol??60)/100-.6,-1,1),
    obs.context?.odds==null?0:obs.context.odds*2-1,clamp((technical?.volume??1)-1,-1,1),
    news?.trends?1:0,news?.n?news.geopolitics/news.n:0,market.tape?.flow??0,
    market.vix?clamp((market.vix.value-20)/20,-1,1):0,
    market.cme&&Math.abs(market.cme.at-obs.closed)<3600?clamp((market.cme.value/obs.price-1)*50,-1,1):0,
    obs.peers?.length?mean(obs.peers.map(a=>a.r*a.move)):0,
    finite(obs.rate)?clamp(obs.rate/25,-1,1):0,
    replay?.fresh&&replay.recent?.binary?.brier<.25&&replay.all?.binary?.brier<.25?clamp((replay.next.pUp-.5)*4,-1,1):0,
    replay?.fresh&&replay.recent.mae<replay.recent.baseline&&replay.all.mae<replay.all.baseline?clamp((replay.next.price/replay.next.base-1)*250,-1,1):0]
  const coef=vector.map(()=>0)
  for(const r of earlier){
    const g=r.gravity
    if(!Array.isArray(g.vector))continue
    const delta=Number(r.result>0)-g.p
    for(let j=0;j<Math.min(coef.length,g.vector.length);j++)coef[j]=.97*coef[j]+.012*delta*g.vector[j]
  }
  const correction=earlier.length>=24?clamp(sum(coef.map((v,j)=>v*vector[j])),-.16,.16):0
  const raw=.65*pooled+.35*mean(directional.slice(1))
  const p=round(1/(1+Math.exp(-Math.log(raw/(1-raw))-correction)))
  const votes=engines.map(k=>prediction[k]),agreement=votes.filter(v=>dir(v)===dir(p)).length
  const filters=[]
  if(Math.abs(p-.5)<.05)filters.push('Probabilidad cerca del 50 %')
  if(agreement<3)filters.push('Sin acuerdo de tres modelos')
  if(stress>.85||market.dvol>100)filters.push('Volatilidad alta')
  if(news?.n>=4&&news.geopolitics/news.n>=.4)filters.push('Riesgo geopolítico')
  if(results.pool.selected<60)filters.push('Pocas observaciones con señal')
  if(results.pool.netReturn<=0)filters.push('Simulación neta negativa')
  if(results.pool.hits<=Math.max(reference,summary.down)||results.pool.brier>=.25)filters.push('Sin ventaja frente a las referencias')
  if(!mc||!finite(p))filters.push('Datos insuficientes')
  const signal=filters.length?0:dir(p)
  const evidence={base:obs.estimate.p,bayes:obs.bayes?.p??null,trend:obs.trend?.dir??null,
    competition:obs.context?.odds??null,breadth:obs.context?.breadth??null,depth:obs.context?.depth??null,
    rate:obs.rate??null,pooled}
  return {...summary,trial,technical,mc,stress,prediction,weights,agreement,filters,signal,p,evidence,earlier:earlier.length,correction,
    record:{v:1,recorded:at,model:created,...(trial?{trial}:{}),...(committee?{committee}:{}),replay:replay?.fresh?replay.created:null,p,signal,fee,votes:votes.map(round),vector:vector.map(round)}}
}
export async function loadLab(env,s,obs,rows,shared){
  const now=Math.floor(Date.now()/1000)
  try{
    const [model,replay,external]=await Promise.all([modelData(s,now,env),replayData(env,s,now),shared??sources(env,s==='BTCUSD',now)])
    return {...assess(s,obs,rows,model,external,Math.floor(Date.now()/1000),replay),replay}
  }catch{return {live:liveStats(rows),reason:'Datos externos en revisión'}}
}
