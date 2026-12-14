import {bayesTrial} from './bayes.mjs'
import {learners,names} from './agents.mjs'
// Observations use timestamps at the START of an hourly candle.
export function forecast(raw, now = Date.now()/1000, onTrial) {
  const clean = new Map()
  for(const {time,close} of raw){
    if(Number.isInteger(time) && time>0 && time+3600<=now && Number.isFinite(close) && close>0)
      clean.set(time, close)
  }
  const bars = [...clean].sort((a,b)=>a[0]-b[0]).slice(-500)
  const n=bars.length, last=n-1
  if(n<100) throw Error('Faltan velas cerradas')
  const ret=bars.map((b,i)=>i?Math.log(b[1]/bars[i-1][1]):0)
  const continuous=i=>i>0 && bars[i][0]-bars[i-1][0]===3600
  // Require the full lookback to be intraday and continuous.
  const features=bars.map((_,i)=>{
    if(i<5 || bars[i][0]-bars[i-5][0]!==18000) return null
    const r=ret.slice(i-4,i+1)
    if(r.some((_,k)=>!continuous(i-4+k))) return null
    const vol=Math.sqrt(r.reduce((a,x)=>a+x*x,0)/5)
    if(vol<1e-8) return null
    return [ret[i]/vol, r.slice(-3).reduce((a,x)=>a+x,0)/vol/Math.sqrt(3),
      r.reduce((a,x)=>a+x,0)/vol/Math.sqrt(5), Math.log(vol)]
  })
  function estimate(i){
    const x=features[i], pool=[]
    if(!x) return null
    for(let j=8;j<i;j++){
      const y=features[j]
      if(!y || !continuous(j+1)) continue
      let d=0
      for(let k=0;k<4;k++) d+=(x[k]-y[k])**2
      pool.push({d,r:ret[j+1]})
    }
    if(pool.length<50) return null
    const sample=pool.sort((a,b)=>a.d-b.d).slice(0,36).map(t=>t.r).sort((a,b)=>a-b)
    const up=sample.filter(r=>r>0).length
    return {up,total:sample.length,p:up/sample.length,low:bars[i][1]*Math.exp(sample[3]),
      high:bars[i][1]*Math.exp(sample[32]),median:bars[i][1]*Math.exp((sample[17]+sample[18])/2)}
  }
  // Online shrinkage toward 50%. Each prediction only uses earlier resolved outcomes.
  let xy=.25,xx=1,rawBrier=0,coverage=0
  function adjust(e){
    if(!e)return null
    const weight=Math.max(.10,Math.min(1,xy/xx))
    return {...e,weight,raw:e.p,p:.5+weight*(e.p-.5)}
  }
  let hits=0,brier=0,count=0,positives=0
  const team=learners(),probabilities=bayesTrial(bars)
  let bayesHits=0,bayesError=0,bayesCount=0,weak=0
  for(let i=5;i<last;i++){
    if(!features[i]||!continuous(i+1))continue
    if(i<last-96){
      team.update(team.predict(features[i],bars[i][0],.5),Number(ret[i+1]>0),false)
      continue
    }
    const e=adjust(estimate(i))
    if(!e) continue
    const y=Number(ret[i+1]>0)
    const candidate=team.predict(features[i],bars[i][0],e.p)
    const bayes=probabilities[i]?.p
    if(Number.isFinite(bayes)){
      bayesCount++;bayesHits+=Number((bayes>.5)===Boolean(y));bayesError+=(bayes-y)**2
    }
    if(Math.abs(e.p-.5)<.05-1e-12)weak++
    if(onTrial)onTrial({bayes,raw:e.raw,candidate:candidate.p,at:bars[i][0]+3600,smc:e.p,result:Math.sign(ret[i+1]),i})
    team.update(candidate,y,true)
    xy+=(e.raw-.5)*(y-.5)
    xx+=(e.raw-.5)**2
    rawBrier+=(e.raw-y)**2
    coverage+=Number(bars[i+1][1]>=e.low&&bars[i+1][1]<=e.high)
    count++; positives+=y
    hits+=Number((e.p>0.5)===Boolean(y)); brier+=(e.p-y)**2
  }
  const closed=bars[last][0]+3600
  const stale=now-closed>=3600
  const prediction=stale?null:adjust(estimate(last))
  if(prediction){
    const next=team.predict(features[last],bars[last][0],prediction.p)
    prediction.agents=names.map((name,i)=>({name,p:next.votes[i],share:next.share[i]}))
    prediction.candidate=next.p
  }
  return {closed,stale,bayes:prediction?probabilities[last]:null,bayesTest:bayesCount?{count:bayesCount,hits:bayesHits,brier:bayesError/bayesCount}:null,weak,price:bars[last][1],history:bars.slice(-64),n,
    change:(bars[last][1]/bars[last-24][1]-1)*100,
    stats:count?{hits,count,brier:brier/count,rawBrier:rawBrier/count,coverage:coverage/count,positives}:null,
    estimate:prediction,experiment:team.summary()}
}
