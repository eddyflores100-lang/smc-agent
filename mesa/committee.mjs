// Numerical parity with specialists.py. No account access, no order path.
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x))
const valid=Number.isFinite
const sum=a=>a.reduce((s,x)=>s+x,0)
const headOK=(h,n)=>Array.isArray(h)&&h.length===2&&Array.isArray(h[0])&&h[0].length===n&&h[0].every(valid)&&valid(h[1])
const unit=x=>valid(x)&&x>=0&&x<=1
const score=(x,[w,b])=>1/(1+Math.exp(-clamp(w.reduce((v,a,i)=>v+a*x[i],b),-28,28)))
export function specialist(model,x,fee){
  if(model?.v!==1||x?.length!==10||!x.every(valid)||!valid(fee)||fee<0)return null
  if(!Array.isArray(model.heads)||model.heads.length!==3||!model.heads.every(h=>headOK(h,18))||
    !headOK(model.meta,12)||!unit(model.cutoff))return null
  try{
    const sigma=1e4*Math.exp(Math.atanh(clamp(x[6],-.999,.999))-6)
    const cost=Math.min(4,fee/Math.max(.01,sigma))
    const trend=Math.abs(x[2])>=1.1&&x[1]*x[2]>0,shock=Math.abs(x[0])>=2.2||x[5]>=.65
    const z=[...x,Math.abs(x[0]),Math.abs(x[2]),x[1]*x[5],x[0]*x[7],x[0]*x[8],cost,+trend,+shock]
    const p=model.heads.map(h=>score(z,h)),den=sum(p)
    const [up,down,flat]=p.map(v=>v/den)
    const side=up>down?1:-1,regime=shock?2:trend?1:0
    const quality=score([Math.abs(up-down),flat,side,z[10],z[11],cost,+trend,+shock,side*x[0],side*x[2],x[7],x[8]],model.meta)
    const band=Math.max(fee,.35*sigma)
    if(![up,down,flat,quality,band,model.cutoff].every(valid)||Math.abs(up+down+flat-1)>1e-6)return null
    const lateral=flat>=Math.max(up,down)
    const candidate=quality>=model.cutoff&&!lateral&&!shock
    return {up,down,flat,quality,side,regime,band,candidate,lateral}
  }catch{return null}
}

// Chronological shadow ledger. No account state or write access.
function onTime(r,now){
  const g=r.gravity,c=g?.committee
  return c?.v===1&&g.v===1&&Number.isSafeInteger(r.at)&&r.at%3600===0&&g.recorded>=r.at&&
    g.recorded<r.at+1200&&g.recorded<=now&&g.model<=g.recorded&&Math.abs(c.side)===1&&
    valid(c.band)&&c.band>0&&valid(g.fee)&&g.fee>=0&&[c.up,c.down,c.flat,c.quality].every(unit)&&
    Math.abs(c.up+c.down+c.flat-1)<1e-5&&typeof c.accepted==='boolean'
}
const settled=(r,now)=>r.at+3600<=now&&valid(r.price)&&r.price>0&&valid(r.exit)&&r.exit>0&&
  Math.sign(r.exit-r.price)===r.result
const change=r=>1e4*(r.exit/r.price-1)

// One-sided Page-Hinkley on prequential direction errors. Pause only the paper filter.
export function errorShift(rows,now){
  const complete=rows.filter(r=>onTime(r,now)&&settled(r,now)&&r.result!==0).sort((a,b)=>a.at-b.at)
  let n=0,avg=0,cusum=0,last=null,remaining=0
  for(const r of complete){
    const wrong=Number(r.gravity.committee.side!==r.result)
    remaining=Math.max(0,remaining-1)
    avg+=(wrong-avg)/++n
    cusum=Math.max(0,.995*cusum+wrong-avg-.02)
    if(n>=60&&cusum>8){
      last=r.at+3600
      remaining=24
      avg=n=cusum=0
    }
  }
  return {n:complete.length,last,remaining}
}

export function shadow(model,x,rows,closed,now){
  if(!Number.isSafeInteger(model?.testEnd)||model.testEnd>closed||!Number.isSafeInteger(model.created)||
    model.created<model.testEnd||model.created>now||now<closed||now>=closed+1200)return null
  const c=specialist(model.committee,x,model.fee)
  if(!c)return null
  const shift=errorShift(rows,closed)
  const reason=c.regime===2?'shock':c.lateral?'range':!c.candidate?'cost':shift.remaining?'drift':'paper'
  return {v:1,...c,accepted:reason==='paper',reason,remaining:shift.remaining}
}

export function committeeStats(rows,now){
  const logged=rows.filter(r=>onTime(r,now)).sort((a,b)=>a.at-b.at)
  const done=logged.filter(r=>settled(r,now))
  const active=done.filter(r=>r.result!==0)
  const comparable=active.filter(r=>unit(r.gravity.p)&&r.gravity.p!==.5)
  const gated=done.filter(r=>r.gravity.committee.accepted)
  const signal=gated.filter(r=>r.result!==0)
  const hit=r=>r.gravity.committee.side===r.result
  const net=gated.map(r=>change(r)*r.gravity.committee.side-r.gravity.fee)
  const triple=done.filter(r=>{
    const c=r.gravity.committee
    const actual=Math.abs(change(r))<=c.band?0:r.result
    return actual===(c.lateral?0:c.side)
  })
  const last=logged.at(-1)
  return {logged:logged.length,pending:logged.length-done.length,closed:done.length,
    tripleHits:triple.length,n:active.length,hits:active.filter(hit).length,
    paired:{n:comparable.length,hits:comparable.filter(hit).length,
      control:comparable.filter(r=>Math.sign(r.gravity.p-.5)===r.result).length},
    signals:signal.length,correct:signal.filter(hit).length,trades:net.length,positive:net.filter(v=>v>0).length,
    meanBP:net.length?sum(net)/net.length:null,shift:errorShift(logged,now),
    last:last?{at:last.at,recorded:last.gravity.recorded,reason:last.gravity.committee.reason}:null}
}
