// Losses are evaluated on the same revealed windows, even when all buy rules abstain.
// A model can recover when its earlier errors expire. Targets get independent weights.
export const experts=['basic','fixed','online']
export function losses(f,y){
  return ['up','win'].map(k=>experts.map(m=>{
    const p=f[k][m]
    if(!(p>0&&p<1&&[0,1].includes(y[k])))throw Error('Invalid model feedback')
    return y[k]?-Math.log(p):-Math.log1p(-p)
  }))
}
export function pool(t,f,past){
  const score=[[0,0,0],[0,0,0]]
  let n=0,prev=t
  for(let i=past.length-1;i>=0&&n<360;i--){
    const h=past[i]
    if(h.slot+2190>=t||h.slot<t-21*86400)continue
    if(!Number.isSafeInteger(h.slot)||h.slot>=prev)throw Error('Unordered feedback')
    const discount=.5*2**(-n/144)
    for(let j=0;j<2;j++)for(let m=0;m<3;m++){
      const loss=h.loss?.[j]?.[m]
      if(!Number.isFinite(loss)||loss<0)throw Error('Invalid loss')
      score[j][m]-=discount*loss
    }
    prev=h.slot;n++
  }
  const out={n}
  for(const [j,key] of ['up','win'].entries()){
    const values=score[j].map(x=>Math.exp(x-Math.max(...score[j])))
    const total=values.reduce((s,x)=>s+x,0)
    const weights=values.map(x=>x/total)
    const p=weights.reduce((s,w,m)=>s+w*f[key][experts[m]],0)
    out[key]={p,weights}
  }
  return out
}
