import {balance,safeguard} from './bias.mjs'
import {epoch,history,features11,lags,candidates,minTrain,DAY} from './models.mjs'
import {refit,label} from './training.mjs'
import {contextModel,snapshot} from './context.mjs'
import {compare,progress,judge,names,pastOnly,trialMin} from './gate.mjs'
import {inputs} from '../learn10/features.mjs'
import {quoteOK} from '../features.mjs'
import weights from '../learn10/weights.mjs'
import {simulate} from '../leverage/engine.mjs'
import {defaults} from '../leverage/native.mjs'
const rows=async(db,q,...args)=>(await db.prepare(q).bind(...args).all()).results
const first=async(db,q,...args)=>(await rows(db,q,...args))[0]
const fitQuery='SELECT day,trained,n,last,body FROM xau_model_v11 WHERE day=?'
export async function ensureFit(db,t,clock){
  const day=epoch(t),old=await first(db,fitQuery,day)
  if(old)return old
  const data=await rows(db,'SELECT slot,stamp,received,bid,ask FROM spot_h1_ticks WHERE slot>=? AND slot<? AND received<? ORDER BY slot',day-history-14400,day,day)
  const fit=refit(day,data),trained=clock()
  if(!Number.isSafeInteger(trained)||trained<t||epoch(trained)!==day)return null
  await db.prepare(`INSERT INTO xau_model_v11(day,trained,n,last,body) VALUES(?,?,?,?,?)
    ON CONFLICT(day) DO NOTHING`).bind(day,trained,fit.n,fit.last,JSON.stringify(fit)).run()
  return first(db,fitQuery,day)
}
async function currentContext(db,at){
  const map={}
  try{
    const cache=await rows(db,"SELECT asset,created,payload FROM gravity_cache WHERE asset IN ('h1-macro','context') AND created<=?",at)
    for(const r of cache){
      const item=JSON.parse(r.payload)
      if(r.created===item.created)map[r.asset]=item
    }
  }catch{ /* A context outage cannot generate substitute prices or block the price models. */ }
  return snapshot(at,map['h1-macro'],map.context)
}
// All pairs are keyed by the original prediction timestamp, not the time of this query.
const joined=`SELECT v.slot,v.issued,v.v9,
   json_extract(v.payload,'$.up.online') as rise,json_extract(v.payload,'$.win.online') as net,
   h.issued newAt,h.mode,h.payload,
   a.bid,a.ask,a.stamp,a.received,b.bid eb,b.ask ea,b.stamp es,b.received er
   FROM xau_forecast_v10 v
   LEFT JOIN xau_forecast_v11 h ON h.slot=v.slot AND h.base_issued=v.issued AND h.issued<=?
   LEFT JOIN spot_h1_ticks a ON a.slot=v.slot+300
   LEFT JOIN spot_h1_ticks b ON b.slot=v.slot+2100
   WHERE v.slot BETWEEN ? AND ? AND v.issued<=? AND v.payload IS NOT NULL
   ORDER BY v.slot`
export async function ledger(db,at,training=false){
  const end=training?at-2191:at
  const raw=await rows(db,joined,at,at-30*DAY,end,at)
  const all=[],paired=[]
  let pending=0,missing=0,newCount=0,last=null
  for(const r of raw){
    const rec=r.payload?JSON.parse(r.payload):null
    if(rec){newCount++;last={slot:r.slot,issued:r.newAt,mode:r.mode,...rec}}
    const a={slot:r.slot+300,bid:r.bid,ask:r.ask,stamp:r.stamp,received:r.received}
    const b={slot:r.slot+2100,bid:r.eb,ask:r.ea,stamp:r.es,received:r.er}
    const y=label(r.slot,r.newAt??r.issued,a,b,at)
    if(typeof y==='string'){
      if(rec){if(y==='pending')pending++;else missing++}
      continue
    }
    const z={slot:r.slot,mode:r.mode,v9:r.v9,y,ctx:rec?.ctx,p:{...rec?.p,v10:{up:r.rise,win:r.net}},leader:rec?.leader,shield:rec?.shield}
    all.push(z)
    if(rec)paired.push(z)
  }
  return {all,paired,pending,missing,newCount,last}
}
// A forward-only readiness check, independent from the exploratory ranking.
// It never switches the primary model or sends a broker order.
export function readiness(t,pairs){
  const recent=pastOnly(t,pairs)
  const stats=compare(pairs,'up','control')
  const window=compare(recent,'up','control')
  const reason=balance(window)
  const net=compare(recent,'win','control')
  const ok=progress(stats).verified&&reason==='tracking'&&window.hits>window.refHits&&
    window.brier<window.refBrier&&net.brier<=net.refBrier&&window.hits/window.n>=.76
  return {ok,reason,stats,window,goal:progress(stats)}
}
export async function record11(db,t,issued,tape,known,clock){
  const start=clock()
  if(!Number.isSafeInteger(t)||t%1800||start<issued||start>t+90||issued<known)return
  const base=await first(db,`SELECT v.issued,v.payload FROM xau_forecast_v10 v
      JOIN xau_shadow_v1 h ON v.slot=h.slot AND h.model='xau-shadow-1' AND h.issued=?
      WHERE v.slot=? AND v.issued BETWEEN ? AND ? AND v.payload IS NOT NULL`,issued,t,issued,start)
  if(!base)return
  const point=inputs(t,tape,known)
  if(!point)return
  const fit=await ensureFit(db,t,clock)
  if(!fit||fit.n<minTrain||fit.trained>t+90)return
  const model=JSON.parse(fit.body),z=features11(point.x,lags(tape))
  if(model.n!==fit.n||model.last!==fit.last)throw Error('Fit metadata')
  const p=candidates(t,model,z,JSON.parse(base.payload))
  const {all,paired}=await ledger(db,t,true)
  const ctx=await currentContext(db,known)
  const macro=contextModel(t,ctx,p.v10,paired)
  if(macro.forecast)p.macro=macro.forecast
  const gate=judge(t,p,paired)
  p.control=gate.choice
  const shield=safeguard(t,all,p.v10),prior=shield.state
  const eligible=readiness(t,paired).ok
  const payload={p,ctx,shield:shield.eligible,used:macro.used,leader:{up:gate.up.leader,win:gate.win.leader},
    state:{up:gate.up.status,win:gate.win.status},prior,eligible}
  const at=clock()
  if(!Number.isSafeInteger(at)||at<start||at<fit.trained||at>t+90)return
  await db.prepare(`INSERT INTO xau_forecast_v11(slot,issued,base_issued,day,mode,payload)
     VALUES(?,?,?,?,?,?) ON CONFLICT(slot) DO NOTHING`)
    .bind(t,at,base.issued,fit.day,z.regime,JSON.stringify(payload)).run()
}
async function accounts(db,paired,at){
  const selected=paired.filter(v=>v.v9)
  if(!selected.length)return {selected:0,paths:null}
  const raw=await rows(db,`SELECT h.slot origin,h.issued,q.slot,q.bid,q.ask,q.stamp,q.received
    FROM xau_forecast_v11 h JOIN xau_forecast_v10 f ON f.slot=h.slot AND f.issued=h.base_issued
    JOIN spot_h1_ticks q ON q.slot BETWEEN h.slot+300 AND h.slot+2100
    WHERE f.v9=1 AND h.slot>=? AND h.slot<=? ORDER BY h.slot,q.slot`,at-30*DAY,at-2190)
  const data=[]
  for(const s of selected){
    const path=raw.filter(q=>q.origin===s.slot)
    if(path.length!==7||path.some((v,i)=>!quoteOK(v,s.slot+300*(i+1),at))||
        path[0].stamp<=path[0].issued||Math.abs(path[6].stamp-path[0].stamp-1800)>90)
      return {selected:selected.length,paths:null,missing:true}
    data.push({slot:s.slot,action:'take',ask:path[0].ask,bids:path.map(v=>v.bid),p:s.p})
  }
  const paths={}
  for(const k of ['v10','control']){
    const a=simulate(data.filter(v=>v.p[k].win>=weights.win.p25),'2',defaults)
    if(a.forced||a.denied)return {selected:selected.length,paths:null,halted:true}
    paths[k]={n:a.trades,wins:a.wins,profit:a.profit,dd:a.ddPct}
  }
  return {selected:selected.length,paths}
}
export async function report11(db,at){
  const {all,paired,last,pending,missing,newCount}=await ledger(db,at)
  const s=compare(all.slice(-120),'up','v10')
  const model=await first(db,'SELECT day,trained,n,last FROM xau_model_v11 WHERE trained<=? ORDER BY day DESC LIMIT 1',at)
  const scores={}
  for(const k of ['v10',...names,'control'])scores[k]={up:compare(paired,'up',k),win:compare(paired,'win',k)}
  const view=last?{slot:last.slot,mode:last.mode,issued:last.issued,state:last.state,leader:last.leader,used:last.used,
     context:last.ctx,prior:last.prior,eligible:last.eligible}:null
  return {version:'xau-11',mode:'paper',at,from:at-30*DAY,model:model??null,fresh:!!model&&model.day===epoch(at),
    last:view,pending,missing,checked:newCount,closed:paired.length,scores,
    reference:{...s,state:balance(s)},readiness:readiness(at,paired),
    filtered:compare(paired.filter(v=>v.shield),'up','v10'),
    switched:compare(paired.filter(v=>v.leader?.up),'up','control'),
    context:await currentContext(db,at),accounts:missing?null:await accounts(db,paired,at)}
}
