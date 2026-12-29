import {safeguard} from './bias.mjs'
import {features11,train,candidates,epoch,history} from './models.mjs'
import {judge,compare,progress,names} from './gate.mjs'
import {forecast,residual,memory} from '../learn10/predict.mjs'
import weights from '../learn10/weights.mjs'
import {simulate} from '../leverage/engine.mjs'
import {defaults} from '../leverage/native.mjs'
import {research} from '../learn10/evidence.mjs'
import {createReadStream,writeFileSync} from 'node:fs'
import {createInterface} from 'node:readline'
import assert from 'node:assert/strict'
const utc=(y,m=1,d=1)=>Date.UTC(y,m-1,d)/1000
const expanded=process.argv.includes('--expanded')
const later=process.argv.includes("--later")
const start=later?utc(2026,10,20):utc(2025),buffer=[],out=[],recent=[],prior=[]
let model,previous=0,days=0
for await(const line of createInterface({input:createReadStream('examples.jsonl')})){
  const {t,x,y,path,changes}=JSON.parse(line)
  if(t<start-history)continue
  assert(t>previous);previous=t
  const z=features11(x,changes)
  if(t>=start){
    const day=epoch(t)
    if(model?.day!==day){
      while(buffer.length&&buffer[0].slot<day-history)buffer.shift()
      model=train(day,buffer);days++
      assert(!model.last||model.last+2190<day)
    }
    const f=forecast(t,x,prior)
    const p=candidates(t,model,z,f)
    const guard=judge(t,p,recent)
    p.control=guard.choice
    const row={slot:t,y,path,p,shield:safeguard(t,recent,p.v10).eligible,leader:guard.up.leader,mode:z.regime,net:guard.win.leader}
    recent.push(row);prior.push(residual(t,f,y))
    if(recent.length>125)recent.shift()
    if(prior.length>memory+2)prior.shift()
    out.push(row)
  }
  buffer.push({slot:t,z,y})
}
function cash(rows){
  const run=simulate(rows,'2',defaults)
  assert(!run.forced&&!run.denied)
  const stress=simulate(rows,'2',{...defaults,costBP:2,annualRate:.16})
  const byMonth={}
  for(const v of rows){
    const id=new Date((v.slot+2100)*1000).toISOString().slice(0,7)
    if(['2026-10','2026-12'].includes(id))continue
    ;(byMonth[id]??=[]).push(v)
  }
  const net=Object.values(byMonth).map(a=>simulate(a,'2',defaults).profit)
  return {n:run.trades,wins:run.wins,profit:run.profit,stress:stress.profit,dd:run.ddPct,green:net.filter(v=>v>0).length}
}
const result={days}
const log=(key,data)=>console.log('REPORT11',key,JSON.stringify(data,(_,v)=>typeof v==='number'?+v.toFixed(9):v))
log('info',{days})
for(const [id,a,b] of later?[['december',utc(2026,12,19),utc(2026,12,28)]]:[['long',start,utc(2026,10,20)],['recent',utc(2026,11),utc(2026,12,19)],...(expanded?[['december',utc(2026,12,19),utc(2026,12,28)]]:[]),['year25',start,utc(2026)],['year26',utc(2026),utc(2026,10,20)]]){
  const rows=out.filter(v=>v.slot>=a&&v.slot<b),signals=rows.filter(v=>v.path)
  const cashRows=signals.map(v=>v.path)
  const part=result[id]={}
  for(const key of ['up','win']){
    const stats=part[key]={}
    for(const name of ['v10',...names.filter(k=>k!=='macro'),'control']){
      stats[name]=compare(rows,key,name)
    }
    stats.active=compare(rows.filter(r=>r[key==='up'?'leader':'net']),key,'control')
    if(research[id+'_'+key]){
      const ref=research[id+'_'+key].online
      assert.equal(stats.v10.hits,ref.hits)
      assert.equal(stats.v10.n,ref.n)
      assert(Math.abs(stats.v10.brier-ref.brier)<1e-7)
    }
    log(id+'_'+key,stats)
  }
  const segments=part.segments={}
  for(const mode of ['bull','bear','range'])segments[mode]=compare(rows.filter(r=>r.mode===mode),'up','control')
  log(id+'_segments',segments)
  const account=part.cash={v9:cash(cashRows)}
  for(const name of ['v10','regime','ar','neural','blend','control']){
    const accepted=signals.filter(r=>(r.p[name]??r.p.v10).win>=weights.win.p25)
    account[name]=cash(accepted.map(v=>v.path))
  }
  if(research[id+'_trades']){
    const ref=research[id+'_trades'].probability
    assert.equal(account.v10.n,ref.n);assert(Math.abs(account.v10.profit-ref.profit)<1e-7)
  }
  log(id+'_cash',account)
  part.guard={accepted:compare(rows.filter(v=>v.shield),'up','v10'),
    abstained:compare(rows.filter(v=>!v.shield),'up','v10'),
    cash:cash(signals.filter(v=>v.shield&&v.p.v10.win>=weights.win.p25).map(v=>v.path))}
  log(id+'_guard',part.guard)
}
writeFileSync('out11.json',JSON.stringify(result))
