import {enter,settle,feedback,sessions} from './engine.mjs'
import {progress} from '../learn11/gate.mjs'
export function observe(slot,plan,y,ref,selected,path,minutes){
  const buy=settle(plan.R,1,path),sell=settle(plan.R,-1,path)
  const outcome=plan.side===1?buy:sell
  const reason=plan.reason==='candidate'?enter(plan,path[0],plan.side):plan.reason
  const take=reason==='ok'
  const stress=take?settle(plan.R,plan.side,path,2):null
  const fine=take&&minutes?settle(plan.R,plan.side,minutes):null
  const fixedStress=selected?settle(plan.R,1,path,2):null
  return {slot,plan,y,ref,selected,buy,sell,outcome,reason,take,stress,fine,fixedStress,
    lesson:feedback(slot,plan,y,buy,sell)}
}
function direction(rows,fn){
  let detected=0,down=0,yes=0,actual=0,ties=0,brier=0
  for(const r of rows){
    const p=fn(r),a=r.y.up
    if(!(p>0&&p<1)||![0,1].includes(a))throw Error('Unscorable forecast')
    detected+=+(p>=.5&&a===1);down+=+(p<.5&&a===0);yes+=+(p>=.5);actual+=a
    ties+=+(r.y.dir===0);brier+=(p-a)**2
  }
  const n=rows.length
  return {n,hits:detected+down,detected,down,yes,actual,ties,brier:n?brier/n:null,
    balanced:actual&&actual<n?.5*(detected/actual+down/(n-actual)):null}
}
// Reinvest 2x on a USD 100 paper account. Drawdowns below use closed positions only.
function capital(rows,get){
  let start=100,balance=start,peak=start,dd=0,wins=0,first=0,expiry=0,protect=0,stop=0,zero=0,prev=-Infinity
  for(const r of rows){
    const v=get(r)
    if(r.slot<prev+1800||!Number.isFinite(v.bp)||v.bp<=-4500)throw Error('Invalid simulated account')
    prev=r.slot;balance*=1+2*v.bp/10000
    peak=Math.max(peak,balance);dd=Math.max(dd,100*(1-balance/peak))
    wins+=+(v.bp>0);zero+=+(v.bp===0);first+=v.first??0
    expiry+=+(v.reason==='expiry');protect+=+(v.reason==='protect');stop+=+(v.reason==='stop')
  }
  return {n:rows.length,wins,zero,profit:balance-start,dd,first,expiry,stop,protect}
}
function calibration(rows,k){
  let hit=0,expected=0,error=0
  for(const r of rows){
    const p=r.plan.p[k],y=r[k].first
    hit+=y;expected+=p;error+=(p-y)**2
  }
  return {n:rows.length,hit,expected,brier:rows.length?error/rows.length:null}
}
export function summary(rows){
  const ref=direction(rows,r=>r.ref),test=direction(rows,r=>r.plan.p.up)
  const baseline=rows.filter(r=>r.selected),active=rows.filter(r=>r.take)
  const fixed=capital(baseline,r=>({bp:r.buy.fixed}))
  const scaled=capital(baseline,r=>r.buy)
  const trades=capital(active,r=>r.outcome),stress=capital(active,r=>r.stress)
  const fine=capital(active.filter(r=>r.fine),r=>r.fine)
  const side={}
  for(const s of [1,-1])side[s===1?'buy':'sell']=capital(active.filter(r=>r.plan.side===s),r=>r.outcome)
  const groups={}
  for(const s of sessions){
    const a=rows.filter(r=>r.plan.session===s)
    groups[s]={v10:direction(a,r=>r.ref),v12:direction(a,r=>r.plan.p.up),cash:capital(a.filter(r=>r.take),r=>r.outcome)}
  }
  const reasons={}
  for(const r of rows)reasons[r.reason]=(reasons[r.reason]??0)+1
  const goal=progress({...test,refHits:ref.hits,refBrier:ref.brier})
  const filtered=direction(active,r=>r.plan.p.up)
  const refStress=capital(baseline,r=>({bp:r.fixedStress.fixed}))
  const fixedTest=capital(active,r=>({bp:r.outcome.fixed}))
  const eligible=goal.verified&&test.balanced>=.7&&trades.n>=100&&trades.profit>Math.max(0,fixed.profit)&&
    trades.dd<=fixed.dd&&stress.profit>Math.max(0,refStress.profit)&&
    Object.values(side).every(a=>a.n>=20&&a.profit>0)
  return {ref,test,goal,filtered,fixed,scaled,trades,fixedTest,stress,refStress,fine,side,groups,reasons,eligible,
    barrier:{buy:calibration(rows,'buy'),sell:calibration(rows,'sell')}}
}
