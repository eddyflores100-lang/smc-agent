export const names=['regime','ar','neural','blend','macro']
export const trialMin=48,windowSize=120,goal=.76
// Score both sides to penalize a one-way classifier. Sources are historical predictions, never refits.
export function compare(rows,key,id){
  let hits=0,refHits=0,yes=0,actual=0,squared=0,refSquared=0,n=0
  for(const r of rows){
    if(!r.p[id])continue
    const target=r.y[key],p=r.p[id][key],ref=r.p.v10[key]
    if(![0,1].includes(target)||![p,ref].every(q=>Number.isFinite(q)&&q>0&&q<1))throw Error('Bad audit row')
    n++;yes+=Number(p>=.5);actual+=target
    hits+=Number(Number(p>=.5)===target);refHits+=Number(Number(ref>=.5)===target)
    squared+=(p-target)**2;refSquared+=(ref-target)**2
  }
  const brier=n?squared/n:null,refBrier=n?refSquared/n:null
  return {n,hits,refHits,yes,actual,brier,refBrier}
}
export function pastOnly(t,history){
  const permitted=history.filter(r=>Number.isSafeInteger(r.slot)&&r.slot>=t-14*86400&&r.slot+2190<t).slice(-windowSize)
  if(permitted.some((r,i)=>r.slot%1800||(i&&r.slot<=permitted[i-1].slot)))throw Error('History order')
  return permitted
}
function state(s,key){
  if(s.n<trialMin)return 'waiting'
  if(s.hits<s.refHits||s.brier>=s.refBrier)return 'paused'
  if(key==='up'&&(s.hits<=Math.max(s.actual,s.n-s.actual)||Math.abs(s.yes-s.actual)>.25*s.n))return 'bias'
  return 'eligible'
}
export function judge(t,p,history){
  const past=pastOnly(t,history),result={}
  for(const key of ['up','win']){
    const status={}
    let leader=null,best=0
    for(const id of names){
      if(!p[id]){status[id]='unavailable';continue}
      const s=compare(past,key,id)
      status[id]=state(s,key)
      if(status[id]==='eligible'&&s.refBrier-s.brier>best){
        best=s.refBrier-s.brier;leader=id
      }
    }
    result[key]={leader,status}
  }
  // Continuous outcome for paired measurement, even on abstentions.
  // The fallback is not counted as an independent signal.
  const choice={up:p[result.up.leader??'v10'].up,win:p[result.win.leader??'v10'].win}
  return {...result,choice}
}
export function progress(s){
  if(!s.n)return {rate:null,low:null,missing:null,verified:false}
  const z=1.95996398454,q=z*z/s.n,rate=s.hits/s.n
  const low=(rate+q/2-z*Math.sqrt((rate*(1-rate)+q/4)/s.n))/(1+q)
  // Descriptive only. This flag has no route to an order or deployment.
  return {rate,low,missing:Math.max(0,Math.ceil(goal*s.n)-s.hits),
    verified:s.n>=100&&low>=goal&&s.hits>s.refHits&&s.hits>Math.max(s.actual,s.n-s.actual)&&s.brier<s.refBrier}
}
