// Predict-then-update. Each market has its own state and its own ledger.
const clamp=(x,lo,hi)=>Math.max(lo,Math.min(hi,x))
const dot=(x,w)=>x.reduce((s,v,i)=>s+v*w[i],0)
const sigmoid=x=>1/(1+Math.exp(-x))
export const names=['Analogías','Impulso','Reversión','Sesión','Regresión','Neutral']
export function learners(){
  const weights=Array(8).fill(0),loss=names.map(()=>0)
  const byHour=Array.from({length:24},()=>[0,0])
  let trials=0,correct=0,err=0
  function predict(feature,time,analog){
    const [one,three,five,vol]=feature
    const hour=(Math.floor(time/3600)+1)%24
    const angle=hour*Math.PI/12
    const x=[1,Math.tanh(one),Math.tanh(three),Math.tanh(five),Math.sin(angle),Math.cos(angle),Math.tanh(vol+6),Math.tanh(one*three)]
    const [up,n]=byHour[hour]
    const votes=[analog,.5+.09*Math.tanh(five),.5-.09*Math.tanh(one),(up+18)/(n+36),clamp(sigmoid(dot(x,weights)),.28,.72),.5]
    const w=loss.map(v=>Math.exp(clamp(-1.5*v,-4,4)))
    const share=w.map(v=>v/w.reduce((a,b)=>a+b,0))
    return {p:dot(votes,share),votes,share,hour,x}
  }
  function update(out,y,test){
    const {x,hour,votes,p}=out
    const pair=byHour[hour]
    pair[0]+=y;pair[1]++
    const residual=y-sigmoid(dot(x,weights))
    for(let k=0;k<x.length;k++)weights[k]=weights[k]*.989+.036*x[k]*residual
    if(!test)return
    trials++;correct+=Number((p>.5)===Boolean(y));err+=(p-y)**2
    for(let j=0;j<votes.length;j++)loss[j]=.982*loss[j]+(votes[j]-y)**2-.25
  }
  const summary=()=>trials?{count:trials,hits:correct,brier:err/trials}:null
  return {predict,update,summary}
}

// Live residuals are only used for subsequent hours. No retroactive filling.
export function adaptive(model,rows=[]){
  const e=model.estimate
  if(!e?.agents)return
  const previous=rows.filter(r=>r.at+3600<=model.closed&&r.recorded>=r.at&&r.recorded<r.at+1200&&Number.isFinite(r.result)&&r.v===3)
  const tested=previous.filter(r=>Number.isFinite(r.base)&&Number.isFinite(r.candidate))
  let base=0,alt=0,count=0,wins=0,oldWins=0,refWins=0
  const residuals=names.map(()=>0)
  for(const row of tested){
    const y=Number(row.result>0)
    base+=(row.base-y)**2
    alt+=(row.candidate-y)**2
    if(row.result!==0&&row.base!==.5&&row.candidate!==.5){
      count++;refWins+=Number(row.trend===row.result);wins+=Number((row.candidate>.5)===Boolean(y));oldWins+=Number((row.base>.5)===Boolean(y))
    }
    if(row.votes?.length===names.length&&row.votes.every(Number.isFinite))
      for(let i=0;i<names.length;i++)residuals[i]=.97*residuals[i]+(row.votes[i]-y)**2-.25
  }
  const n=tested.length
  const w=e.agents.map((a,i)=>a.share*Math.exp(clamp(-.65*residuals[i],-1.5,1.5)))
  const norm=w.reduce((a,b)=>a+b,0)
  const agents=e.agents.map((a,i)=>({...a,share:w[i]/norm}))
  const candidate=agents.reduce((s,a)=>s+a.share*a.p,0)
  const promoted=count>=60&&wins>oldWins&&wins>refWins&&alt/n<.25&&alt/n+.001<base/n&&wins/count>.5
  const current=rows.find(r=>r.at===model.closed&&r.v===3&&r.base===e.p&&r.price===model.price)
  const active=current?current.active:promoted
  model.estimate={...e,agents,base:e.p,candidate:current?.candidate??candidate,active,p:current?.smc??(active?candidate:e.p)}
  model.duel={n,count,wins,oldWins,refWins,brier:n?alt/n:null,baseline:n?base/n:null,active}
}
export function track(rows=[]){
  const logged=rows.filter(r=>r.recorded>=r.at&&r.recorded<r.at+1200)
  const done=logged.filter(r=>Number.isFinite(r.result))
  const valid=done.filter(r=>Number.isFinite(r.smc)&&r.smc!==.5&&r.result!==0)
  const count=valid.length
  const hits=valid.filter(r=>Math.sign(r.smc-.5)===r.result).length
  const ref=valid.filter(r=>r.trend===r.result).length
  const prob=done.filter(r=>Number.isFinite(r.smc))
  const brier=prob.length?prob.reduce((s,r)=>s+(r.smc-Number(r.result>0))**2,0)/prob.length:null
  return {count,hits,ref,brier,prob:prob.length,logged:logged.length,pending:logged.length-done.length,excluded:done.length-count,
    last:valid.at(-1)?.at??null,recent:valid.slice(-12).map(r=>[r.at,Math.sign(r.smc-.5)===r.result])}
}

// Context agent. Only features sampled by the scheduler are eligible.
// Yahoo closes, contract odds and order book snapshots have different timestamps.
export function contextAgent(entry,entries,books){
  const {symbol,obs,snapshot}=entry
  const rows=snapshot.rows,row=rows.find(r=>r.at===obs.closed)
  if(!row||row.v!==3||!obs.live||row.context||!Number.isFinite(row.base))return
  const peerReturns=entries.filter(t=>t.symbol!==symbol&&t.obs.live&&t.obs.closed===row.at)
    .map(t=>t.obs.bars.slice(-2)).filter(pair=>pair.length===2&&pair[1].time-pair[0].time===3600)
    .map(([a,b])=>Math.sign(b.close-a.close))
  const breadth=peerReturns.length>=2?peerReturns.reduce((a,b)=>a+b,0)/peerReturns.length:null
  const fresh=symbol==='BTCUSD'?books.filter(b=>b&&Math.abs(Date.parse(b.date)/1000-row.recorded)<=120&&Math.abs(b.mid/row.price-1)<.05):[]
  const depth=fresh.length===2&&Math.abs(fresh[0].mid/fresh[1].mid-1)<.003?(fresh[0].imbalance+fresh[1].imbalance)/2:null
  const odds=Number.isFinite(row.external)?row.external:null
  const x=[clamp((row.base-.5)*6,-1,1),row.trend,breadth??0,depth??0,odds===null?0:2*odds-1]
  const beta=x.map(()=>0)
  let n=0,hits=0,count=0,error=0,scored=0
  for(const past of rows){
    const c=past.context
    if(!c||c.x?.length!==x.length||!c.x.every(Number.isFinite)||past.at+3600>row.at||
       !Number.isFinite(past.result)||past.recorded<past.at||past.recorded>=past.at+1200)continue
    const y=Number(past.result>0)
    const delta=y-sigmoid(dot(c.x,beta))
    for(let j=0;j<x.length;j++)beta[j]=.985*beta[j]+.05*delta*c.x[j]
    n++
    if(Number.isFinite(c.p)){
      scored++;error+=(c.p-y)**2
      if(past.result&&c.p!==.5){count++;hits+=Number(Math.sign(c.p-.5)===past.result)}
    }
  }
  const p=n>=24?clamp(sigmoid(dot(x,beta)),.3,.7):null
  row.context={x,n,p,breadth,depth,odds,peers:peerReturns.length,hits,count,brier:scored?error/scored:null}
  obs.context=row.context
}
