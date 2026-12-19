// Numerical parity with specialists.py. No account access, no order path.
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x))
const valid=Number.isFinite
const sum=a=>a.reduce((s,x)=>s+x,0)
const score=(x,[w,b])=>1/(1+Math.exp(-clamp(w.reduce((v,a,i)=>v+a*x[i],b),-28,28)))
export function specialist(model,x,fee){
  if(model?.v!==1||x?.length!==10||!x.every(valid)||!valid(fee)||fee<0)return null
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
