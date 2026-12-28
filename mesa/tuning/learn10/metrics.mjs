// Outcomes are binary. A tie is a non-rise. A flat net result is not a win.
export function metrics(rows,key,source){
  const n=rows.length
  if(!n)return {n:0,hits:0,brier:null,loss:null,mean:null,frequency:null}
  let brier=0,loss=0,hits=0,mean=0,frequency=0
  for(const r of rows){
    const p=r[key][source],y=r.y[key]
    if(!Number.isFinite(p)||p<=0||p>=1||![0,1].includes(y))throw Error('Invalid score')
    brier+=(p-y)**2;loss-=y?Math.log(p):Math.log1p(-p)
    hits+=Number(+(p>=.5)===y);mean+=p;frequency+=y
  }
  return {n,hits,brier:brier/n,loss:loss/n,mean:mean/n,frequency:frequency/n}
}
export function scores(rows,models=['basic','fixed','online']){
  return Object.fromEntries(['up','win'].map(key=>[key,Object.fromEntries(models.map(m=>[m,metrics(rows,key,m)]))]))
}
