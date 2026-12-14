// AliceLabs LLC · SMC. Causal indicators, including the current candle only for display.
export function ema(values,n){
  let avg=values[0]
  return values.map((x,i)=>{
    avg+=2*(x-avg)/(n+1)
    return i+1<n?null:avg
  })
}
export function indicators(bars){
  const closes=bars.map(b=>b.close),fast=ema(closes,12),slow=ema(closes,26)
  const macd=slow.map((v,i)=>v===null?null:fast[i]-v)
  const signal=ema(macd.slice(25),9)
  const rsi=[],upper=[],lower=[],sma=[],atr=[],hist=[],stoch=[],roc=[]
  let gains=0,losses=0,range=0
  bars.forEach(({close,high,low},i)=>{
    const prev=i?closes[i-1]:close
    const tr=Math.max(high-low,Math.abs(high-prev),Math.abs(low-prev))
    range=i<14?range+tr/14:(range*13+tr)/14
    atr.push(i<13?null:range)
    const gain=Math.max(0,close-prev),loss=Math.max(0,prev-close)
    gains=i<=14?gains+gain/14:(gains*13+gain)/14
    losses=i<=14?losses+loss/14:(losses*13+loss)/14
    rsi.push(i<14?null:gains+losses===0?50:100*gains/(gains+losses))
    const window=closes.slice(Math.max(0,i-19),i+1)
    const mean=window.reduce((a,v)=>a+v,0)/window.length
    const deviation=Math.sqrt(window.reduce((a,v)=>a+(v-mean)**2,0)/window.length)
    upper.push(i>=19?mean+2*deviation:null);lower.push(i>=19?mean-2*deviation:null);sma.push(i>=19?mean:null)
    hist.push(i>=33?macd[i]-signal[i-25]:null)
    const recent=bars.slice(Math.max(i-13,0),i+1)
    const min=Math.min(...recent.map(b=>b.low)),max=Math.max(...recent.map(b=>b.high))
    stoch.push(i<13?null:max===min?50:100*(close-min)/(max-min))
    roc.push(i>=12?100*(close/closes[i-12]-1):null)
  })
  return {ema20:ema(closes,20),ema50:ema(closes,50),ema200:ema(closes,200),rsi,upper,lower,sma,atr,macd,hist,stoch,roc,volume:bars.map(b=>Math.max(0,Number(b.volume)||0))}
}
export function summarize(bars){
  const v=indicators(bars)
  const tail=Object.fromEntries(Object.entries(v).map(([key,values])=>[key,values.at(-1)]))
  const window=bars.slice(-24)
  const close=window.at(-1).close
  return {...tail,close,high:Math.max(...window.map(b=>b.high)),low:Math.min(...window.map(b=>b.low)),
    bias:tail.ema50==null?'Sin datos':close>tail.ema20&&tail.ema20>tail.ema50?'Alcista':close<tail.ema20&&tail.ema20<tail.ema50?'Bajista':'Mixto'}
}
