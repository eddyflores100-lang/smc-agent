// Read previously timed decisions and the original quotes. No provider, brokerage or order calls.
import {confidence,direction} from './select.mjs'
import {inputs,target} from './features.mjs'
import {forecast,residual,filters,historyDays,strategies} from './predict.mjs'
import {pool,losses} from './pool.mjs'
import {specialist} from './specialist.mjs'
import {relative,cross} from './cross.mjs'
import {scores,metrics} from './metrics.mjs'
import model from './weights.mjs'
import {quoteOK} from '../features.mjs'
import {defaults} from '../leverage/native.mjs'
import {simulate} from '../leverage/engine.mjs'
const day=86400
const joined=`SELECT f.slot,f.issued,f.payload,f.v9,f.points,
 a.bid,a.ask,a.stamp,a.received,b.bid eb,b.ask ea,b.stamp es,b.received er
 FROM xau_forecast_v10 f
 LEFT JOIN spot_h1_ticks a ON a.slot=f.slot+300
 LEFT JOIN spot_h1_ticks b ON b.slot=f.slot+2100
 WHERE f.slot>=? AND f.slot<=? AND f.issued<=?`
const rows=async(db,sql,...params)=>(await db.prepare(sql).bind(...params).all()).results
export function settled(r,at){
  if(r.payload==null)return 'gap'
  if(r.slot+2190>at)return 'pending'
  const a={slot:r.slot+300,bid:r.bid,ask:r.ask,stamp:r.stamp,received:r.received}
  const b={slot:r.slot+2100,bid:r.eb,ask:r.ea,stamp:r.es,received:r.er}
  if(!quoteOK(a,a.slot,at)||!quoteOK(b,b.slot,at)||a.stamp<=r.issued||
      b.stamp<=r.issued||Math.abs(b.stamp-a.stamp-1800)>90)return 'missing'
  return target(a,b)
}
function feedback(raw,at){
  const past=[]
  for(const r of raw){
    const y=settled(r,at)
    if(typeof y==='string')continue
    const f=JSON.parse(r.payload)
    past.push({...residual(r.slot,f,y),loss:losses(f,y),change:f.cross.change,up:y.up-f.up.online,win:y.win-f.win.online})
  }
  return past.reverse()
}
async function assess(db,t,x,tape,known){
  const spec=' AND f.payload IS NOT NULL'
  const recent=await rows(db,joined+spec+' ORDER BY f.slot DESC LIMIT 1008',t-historyDays*day,t-2191,t)
  const signals=await rows(db,joined+spec+' AND f.v9=1 ORDER BY f.slot DESC LIMIT 180',t-365*day,t-2191,t)
  const past=feedback(recent,t),f=forecast(t,x,past)
  const mix=pool(t,f,past)
  const extra=specialist(t,f.win.online,feedback(signals,t))
  let change=null
  try{
    const pair=await rows(db,`SELECT slot,bid,ask,stamp,issued FROM flow_ticks
      WHERE version='kraken-usd-1' AND pair='PAXGUSD' AND slot IN (?,?) ORDER BY slot`,t-1800,t)
    change=relative(t,known,[tape[42],tape[48]],pair)
  }catch{ /* A missing secondary market never replaces or blocks a valid XAU observation. */ }
  return {...f,mix,special:extra,cross:cross(t,f,change,past),allow:{...filters(x,f),mix:mix.win.p>=model.win.p25,special:extra.p>=model.win.p25},
    indicators:{spreadBP:x[8],rsi14:x[11],macdHistVol:x[13],pctB:x[14],efficiency:x[16],costRisk:x[25]}}
}
export function consecutive(t,quotes,known){
  let n=0
  for(;n<49&&quoteOK(quotes.at(-n-1),t-n*300,known);n++){}
  return n
}
export async function record10(db,t,issued,tape,known,clock){
  if(known<t||issued<known||issued>t+90||t%1800)return
  const point=inputs(t,tape,known)
  const f=point?await assess(db,t,point.x,tape,known):null
  const flat=f&&tape[48].bid+tape[48].ask<=tape[47].bid+tape[47].ask
  const at=clock()
  if(!Number.isSafeInteger(at)||at<issued||at>t+90)return
  await db.prepare(`INSERT INTO xau_forecast_v10(slot,issued,points,v9,payload)
    SELECT ?,?,?,CASE WHEN ?=1 AND EXISTS(SELECT 1 FROM xau_adapt_v5 m
       JOIN xau_buy_v3 v ON v.slot=m.slot AND v.issued=m.issued
       WHERE m.slot=? AND m.issued=? AND m.action IN ('warmup','take') AND m.decided<=?
       AND v.verdict='keep') THEN 1 ELSE 0 END,?
    WHERE EXISTS(SELECT 1 FROM xau_shadow_v1 WHERE slot=? AND issued=? AND model='xau-shadow-1'
       AND (state='gap')=?)
    ON CONFLICT(slot) DO NOTHING`).bind(t,at,consecutive(t,tape,known),flat?1:0,t,issued,at,
      f?JSON.stringify(f):null,t,issued,Number(!f)).run()
}
const ruleNames=[...strategies,'special','mix']
async function portfolios(db,from,at){
  const raw=await rows(db,`SELECT f.slot origin,f.issued,f.payload,q.slot,q.bid,q.ask,q.stamp,q.received
    FROM xau_forecast_v10 f LEFT JOIN spot_h1_ticks q ON q.slot BETWEEN f.slot+300 AND f.slot+2100
    WHERE f.v9=1 AND f.slot BETWEEN ? AND ? AND f.issued<=? ORDER BY f.slot,q.slot`,from,at,at)
  const groups=new Map(),signals=[]
  for(const r of raw){
    if(!groups.has(r.origin))groups.set(r.origin,[])
    groups.get(r.origin).push(r)
  }
  let pending=0,missing=0
  for(const [slot,path] of groups){
    if(at<slot+2190){pending++;continue}
    if(path.length!==7||path.some((q,i)=>!quoteOK(q,slot+300*(1+i),at))||
        path[0].stamp<=path[0].issued||Math.abs(path[6].stamp-path[0].stamp-1800)>90){missing++;continue}
    signals.push({slot,action:'take',ask:path[0].ask,bids:path.map(q=>q.bid),allow:JSON.parse(path[0].payload).allow})
  }
  const info={from,selected:groups.size,pending,missing,closed:signals.length,accounts:null}
  if(!signals.length||missing)return info
  const accounts={}
  for(const name of ruleNames){
    const take=signals.filter(s=>s.allow[name])
    const {trades,wins,profit,ddPct,forced,denied}=simulate(take,'2',defaults)
    if(forced||denied)return {...info,halted:true}
    accounts[name]={trades,wins,profit,ddPct,mean:trades?profit/trades:null}
  }
  return {...info,accounts}
}
export async function report10(db,at){
  const from=at-30*day
  const raw=await rows(db,joined+' ORDER BY f.slot DESC LIMIT 1441',from,at,at)
  const tape=await rows(db,'SELECT slot,stamp,received,bid,ask FROM spot_h1_ticks WHERE slot BETWEEN ? AND ? AND received<=? ORDER BY slot',at-15000,at,at)
  const last=tape.at(-1)?.slot??null,head=raw[0]
  const record=head?.payload?JSON.parse(head.payload):null
  const live={last,points:last!==null&&at-last<=390?consecutive(last,tape,at):0,
    latest:head?.slot??null,issued:head?.issued??null,valid:!!record,v9:!!head?.v9,
    current:!!record&&last!==null&&at-last<=390&&at-head.slot<1800,forecast:record?{n:record.n,select55:direction(record.up.online),mix:record.mix,up:record.up.online,win:record.win.online,
      special:head.v9?record.special:null,indicators:record.indicators,netFilter:!!head.v9&&record.allow.probability,committee:!!head.v9&&record.allow.committee}:null}
  const counts={gap:0,pending:0,missing:0},closed=[],both=[],selected=[]
  for(const r of raw){
    const y=settled(r,at)
    if(typeof y==='string'){counts[y]++;continue}
    const f=JSON.parse(r.payload)
    const result={up:{...f.up,mix:f.mix.up.p},win:{...f.win,mix:f.mix.win.p},y}
    closed.push(result)
    if(r.v9){
      result.win.special=f.special.p
      selected.push(result)
    }
    if(f.cross.active){
      result.up.cross=f.cross.up;result.win.cross=f.cross.win
      both.push(result)
    }
  }
  return {mode:'paper',version:model.version,from,at,live,checked:raw.length,closed:closed.length,...counts,
    confidence:confidence(closed),scores:scores(closed,['basic','fixed','online','mix']),paired:scores(both,['online','cross']),
    signals:{online:metrics(selected,'win','online'),special:metrics(selected,'win','special')},
    purchases:await portfolios(db,at-120*day,at)}
}
