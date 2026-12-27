// xau-buy-3. Only filter a prior, timestamped long session vote.
// Allow 0.5% relative spread variation for feeds with fixed nominal spreads.
// x[36] is the latest log return in units of 4h RMS, x[60] is spread / 49-quote average.
export function decision(vote,x){
  if(!vote?.selected||vote.side!==1||x?.length!==95||
     !Number.isFinite(x[36])||!Number.isFinite(x[60])||x[60]<=0)return null
  const drop=x[36]<=-.5,wide=x[60]>1.005
  return drop&&wide?'both':drop?'drop':wide?'wide':'keep'
}
// Chronological fixed notional, no reinvestment. Inputs are realized bid/ask returns in bp.
export function summary(rows){
  let n=0,wins=0,total=0,gain=0,loss=0,peak=0,drawdown=0,streak=0,worstStreak=0
  let best=-Infinity,worst=Infinity,pending=0,missing=0
  for(const r of rows){
    if(r==='pending'){pending++;continue}
    if(!Number.isFinite(r)){missing++;continue}
    n++
    if(r>0){wins++;gain+=r}else loss-=r
    streak=r<0?streak+1:0
    worstStreak=Math.max(worstStreak,streak)
    best=Math.max(best,r)
    worst=Math.min(worst,r)
    total+=r
    peak=Math.max(peak,total)
    drawdown=Math.max(drawdown,peak-total)
  }
  return {issued:rows.length,n,wins,missing,pending,meanBP:n?total/n:null,totalBP:total,
    factor:loss>0?gain/loss:null,stressBP:n?total/n-1:null,worstBP:n?worst:null,
    bestBP:n?best:null,withoutBestBP:n>1?(total-best)/(n-1):null,drawdownBP:drawdown,worstStreak}
}
