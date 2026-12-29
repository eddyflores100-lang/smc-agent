// Fully refit all V11 price-model weights on a trailing window every UTC day.
// Neither the V10 model nor any broker state is writable here.
const clip=(x,m=2)=>Math.max(-m,Math.min(m,x))
const sigmoid=z=>1/(1+Math.exp(-clip(z,12)))
const dot=(w,x)=>{let s=w[0];for(let i=0;i<x.length;i++)s+=w[i+1]*x[i];return s}
const zeros=n=>new Array(n).fill(0)
export const DAY=86400, history=10*DAY, minTrain=60
export const epoch=t=>Math.floor(t/DAY)*DAY
export function lags(q){
  if(q?.length!==49)throw Error('Grid')
  const p=q.slice(-13).map(v=>v.ask+v.bid)
  return p.slice(1).map((v,i)=>Math.log(v/p[i])*1e4)
}
export function features11(x,changes){
  if(x?.length!==32||changes?.length!==12||![...x,...changes].every(Number.isFinite)||x[9]<=0)throw Error('Bad features')
  // Only name a trend when direction, adaptive average and path efficiency agree.
  const regime=x[16]>=.25&&x[6]>=.4&&x[17]>0?'bull':
               x[16]>=.25&&x[6]<=-.4&&x[17]<0?'bear':'range'
  const phase=x[0]*Math.PI/24
  const core=[x[4],x[5],x[6],x[7],(x[11]-50)/22,x[13],x[16]-.3,x[19]-.5,
    Math.log(x[9]/4),x[25]-.5,x[21]-1,Math.sin(phase),Math.cos(phase)].map(v=>clip(v))
  // Ordered 5-minute lags of mid-price returns ending at the signal, no interpolation.
  const seq=changes.map(r=>clip(r/x[9])).concat(core.slice(8))
  return {regime,core,seq}
}
function init(size,hidden){
  const layer=Array.from({length:hidden},(_,j)=>Array.from({length:size+1},(_,k)=>
    .12*Math.sin(1.731*(j+1)*(k+1)+.16*k)))
  const top=()=>hidden?[0,...Array.from({length:hidden},(_,j)=>.09*Math.cos(1.78*j))]:zeros(size+1)
  return {layer,up:top(),win:top()}
}
function logistic(net,x){
  const h=net.layer.length?net.layer.map(w=>Math.tanh(dot(w,x))):x
  return {h,up:sigmoid(dot(net.up,h)),win:sigmoid(dot(net.win,h))}
}
// Two Bernoulli targets. Regularized full-batch gradient updates, deterministic initial weights.
// TDNN uses a learned nonlinear hidden layer. ARX is its linear time-lag control.
function fit(rows,kind,hidden=0){
  const size=rows[0].z[kind].length,net=init(size,hidden)
  const epochs=hidden?12:9
  for(let it=0;it<epochs;it++){
    const du=zeros(net.up.length),dw=zeros(net.win.length)
    const dl=net.layer.map(w=>zeros(w.length))
    for(const r of rows){
      const x=r.z[kind],s=logistic(net,x)
      const a=r.y.up-s.up,b=r.y.win-s.win
      du[0]+=a;dw[0]+=b
      for(let j=0;j<s.h.length;j++){
        const h=s.h[j]
        du[j+1]+=a*h;dw[j+1]+=b*h
        if(hidden){
          const delta=(1-h*h)*(a*net.up[j+1]+b*net.win[j+1])
          dl[j][0]+=delta
          for(let k=0;k<size;k++)dl[j][k+1]+=delta*x[k]
        }
      }
    }
    const update=(w,g)=>{for(let j=0;j<w.length;j++)w[j]+=.46*(g[j]/rows.length-(j ? .13 : .04)*w[j])}
    update(net.up,du);update(net.win,dw)
    net.layer.forEach((w,i)=>update(w,dl[i]))
  }
  return net
}
export function train(day,historyRows){
  if(!Number.isSafeInteger(day)||epoch(day)!==day)throw Error('Training boundary')
  const rows=historyRows.filter(r=>r.slot>=day-history&&r.slot+2190<day)
  let previous=-Infinity
  for(const r of rows){
    if(!Number.isSafeInteger(r.slot)||r.slot%1800||r.slot<=previous||![0,1].includes(r.y.up)||![0,1].includes(r.y.win)||
       r.z.core.length!==13||r.z.seq.length!==17||![...r.z.core,...r.z.seq].every(Number.isFinite))throw Error('Bad training sample')
    previous=r.slot
  }
  const status={day,n:rows.length,last:rows.at(-1)?.slot??null,first:rows[0]?.slot??null,groups:{}}
  if(rows.length<minTrain)return status
  for(const regime of ['bull','bear','range']){
    const g=rows.filter(r=>r.z.regime===regime)
    status.groups[regime]={n:g.length,model:g.length>=16?fit(g,'core'):null}
  }
  return {...status,ar:fit(rows,'seq'),neural:fit(rows,'seq',6),pooled:fit(rows,'core')}
}
const combine=(a,b,w)=>({up:a.up*(1-w)+b.up*w,win:a.win*(1-w)+b.win*w})
const heads=({up,win})=>({up,win})
export function candidates(t,model,z,base){
  if(!Number.isSafeInteger(t)||t%1800||model.day!==epoch(t)||model.last!=null&&model.last+2190>=model.day)throw Error('Expired or future fit')
  const out={v10:{up:base.up.online,win:base.win.online}}
  if(model.n<minTrain)return out
  const group=model.groups[z.regime],pooled=logistic(model.pooled,z.core)
  const local=group.model?logistic(group.model,z.core):pooled
  out.regime=combine(pooled,local,group.n/(group.n+60))
  out.ar=heads(logistic(model.ar,z.seq))
  out.neural=heads(logistic(model.neural,z.seq))
  out.blend=combine(combine(out.regime,out.ar,.5),combine(out.neural,out.v10,.5),.5)
  for(const v of Object.values(out))if(![v.up,v.win].every(q=>q>0&&q<1))throw Error('Invalid probabilities')
  return out
}
