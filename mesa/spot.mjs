// Spot data only. A cross-vendor, prospective challenger never called by the broker.
const ok=Number.isFinite
const clamp=(v,h)=>Math.max(-h,Math.min(h,v))
const day=86400
export function spotTrial(m,closes,prior,vector){
  const p=closes.slice(-6)
  if(p.length<6||p.some((r,i)=>!ok(r.price)||r.price<=0||(i&&(!(r.day>p[i-1].day)||r.day-p[i-1].day>day*5))))return null
  const returns=p.slice(1).map((r,i)=>1e4*(r.price/p[i].price-1)).reverse()
  const mean=returns.reduce((a,b)=>a+b,0)/5
  const sd=Math.sqrt(returns.reduce((a,b)=>a+(b-mean)**2,0)/4)
  const x=[...returns,sd]
  const forecast=m.bias+x.reduce((a,v,i)=>a+(v-m.mean[i])/m.scale[i]*m.coef[i],0)
  if(!ok(forecast)||Math.abs(forecast)>300)return null
  const last=p.at(-1)
  let bias=0
  const beta=vector.map(()=>0)
  const settled=prior.filter(r=>r.status==='resolved'&&r.target<=last.day&&r.issued<r.target+day*.2&&r.actual>0)
  for(const r of settled){
    const err=clamp((r.actual-r.raw)/r.base*1e4,150)
    bias=.95*bias+.05*err
    const v=JSON.parse(r.context).vector
    if(v?.length===beta.length)for(let j=0;j<v.length;j++)beta[j]=.98*beta[j]+.01*clamp((r.actual-r.prediction)/r.base*1e4,100)*v[j]
  }
  const correction=clamp(.2*bias,12)
  const context=settled.length>=60?clamp(vector.reduce((a,v,j)=>a+v*beta[j],0),10):0
  return {origin:last.day,base:last.price,raw:last.price*(1+forecast/1e4),prediction:last.price*(1+(forecast+correction+context)/1e4),
    x,vector,context,correction,observations:settled.length}
}
async function observations(env){
  const r=await env.HISTORY.prepare("SELECT * FROM spot_memory ORDER BY origin DESC LIMIT 504").all()
  return r.results.reverse()
}
export async function spotRecord(env,now=Math.floor(Date.now()/1000)){
  const db=env.HISTORY
  const [prices,news]=await Promise.all(['current_gold_candles','current_radar'].map(table=>
    env.GOLD_CONTEXT.prepare('SELECT checked_at,snapshot FROM '+table+' WHERE id=1').first()))
  const bars=JSON.parse(prices.snapshot)
  const seen=Math.floor(Date.parse(prices.checked_at)/1000)
  if(!ok(seen)||seen>now+60||bars.asset!=='XAU/USD'||bars.interval!=='1d'||bars.provider!=='Gold API')return
  const ops=bars.bars.filter(b=>ok(b.time)&&b.time%day===0&&b.time+day<=seen&&ok(b.close)&&b.close>0).map(b=>
    db.prepare('INSERT OR IGNORE INTO spot_closes(day,price,seen) VALUES(?,?,?)').bind(b.time,b.close,seen))
  if(news?.snapshot)ops.push(db.prepare('INSERT OR IGNORE INTO spot_sources(stamp,snapshot) VALUES(?,?)').bind(news.checked_at,news.snapshot))
  if(ops.length)await db.batch(ops)
  const closes=(await db.prepare('SELECT day,price FROM spot_closes ORDER BY day DESC LIMIT 30').all()).results.reverse()
  for(const item of await observations(env)){
    if(item.status!=='pending')continue
    const target=closes.find(c=>c.day>item.origin)
    if(!target)continue
    const status=target.day-item.origin<=5*day&&item.issued<target.day+4*3600?'resolved':'excluded'
    await db.prepare("UPDATE spot_memory SET target=?,actual=?,status=? WHERE origin=? AND status='pending'").bind(target.day,target.price,status,item.origin).run()
  }
  const midnight=now-now%day
  if(now-midnight>=4*3600||now-seen>day||!closes.length||midnight-closes.at(-1).day>4*day)return
  const get=async key=>JSON.parse((await db.prepare('SELECT payload FROM gravity_cache WHERE asset=?').bind(key).first())?.payload||'null')
  const study=await get('spot-study')
  if(!study)return
  const ctx=await get('context')
  const active=ctx?.created<=now&&now-ctx.created<36*3600?ctx:null
  const gold=active?.markets?.XAUUSD
  const v=[gold?.sentiment??0,gold?.n?gold.geopolitics/gold.n:0,active?.cot?.XAUUSD?.net??0,clamp((active?.fred?.value??0)/3,1),clamp(((active?.vix?.value??20)-20)/20,1)]
  const result=spotTrial(study.portable,closes,await observations(env),v)
  if(!result)return
  const evidence={...result,source:prices.checked_at,radar:news?.checked_at,contextAt:active?.created,revision:study.revision}
  await db.prepare('INSERT OR IGNORE INTO spot_memory(origin,issued,base,prediction,raw,context) VALUES(?,?,?,?,?,?)')
    .bind(result.origin,now,result.base,result.prediction,result.raw,JSON.stringify(evidence)).run()
}
export async function spotStats(env){
  const items=await observations(env)
  const done=items.filter(r=>r.status==='resolved')
  const last=items.at(-1)
  return {n:done.length,mae:done.length?done.reduce((a,r)=>a+Math.abs(r.prediction-r.actual),0)/done.length:null,
    reference:done.length?done.reduce((a,r)=>a+Math.abs(r.base-r.actual),0)/done.length:null,
    pending:last?.status==='pending'?{issued:last.issued,origin:last.origin,price:last.prediction}:null}
}
