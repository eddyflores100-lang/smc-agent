// Predetermined cutoffs. Neither direction nor confidence can place an order.
export const cutoffs=[.50,.52,.55,.575,.60]
export function direction(p,cut=.55){
  if(!Number.isFinite(p)||p<0||p>1||!cutoffs.includes(cut))throw Error('Invalid confidence')
  if(p>=cut)return 1
  if(p<=1-cut+1e-14)return 0
  return null
}
export function confidence(rows){
  return cutoffs.map(cut=>{
    let n=0,hits=0,basic=0,up=0,yes=0,correctYes=0,mean=0
    for(const r of rows){
      const p=r.up.online,y=r.y.up
      const side=direction(p,cut)
      if(side===null)continue
      n++;hits+=Number(side===y);basic+=Number(Number(r.up.basic>=.5)===y)
      up+=y;yes+=side;correctYes+=side*y;mean+=Math.max(p,1-p)
    }
    return {cut,n,hits,basic,constant:Math.max(up,n-up),yes,correctYes,mean:n?mean/n:null,coverage:rows.length?n/rows.length:null}
  })
}
