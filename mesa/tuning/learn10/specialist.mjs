// V9 candidates are a selected population. Learn a separate, slower correction only on those outcomes.
// Keep every missed opportunity in this evidence, including signals rejected by a V10 filter.
export function specialist(t,p,history){
  let weight=0,delta=0,n=0,last=t
  for(let i=history.length-1;i>=0&&n<60;i--){
    const h=history[i]
    if(h.slot+2190>=t||h.slot<t-365*86400)continue
    if(!Number.isSafeInteger(h.slot)||h.slot>=last||!Number.isFinite(h.win)||Math.abs(h.win)>1)
      throw Error('Invalid specialist outcome')
    const w=2**(-n/30)
    delta+=w*h.win
    weight+=w
    n++;last=h.slot
  }
  return {n,p:Math.min(.99,Math.max(.01,p+Math.max(-.12,Math.min(.12,delta/(weight+20)))))}
}
