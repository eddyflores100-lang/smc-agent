// Numeric inference only. Serialized models contain data, never executable code.
const sum=a=>a.reduce((s,v)=>s+v,0)
const dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0)
const sigmoid=x=>1/(1+Math.exp(-x))
export function features(bars){
  if(bars.length<32)return []
  const z=bars.slice(-32)
  if(z.at(-1).time-z.at(-7).time!==21600||!z.every(b=>b.close>0&&Number.isFinite(b.close)))return []
  const out=[]
  for(let i=24;i<32;i++){
    const r=z.slice(i-23,i+1).map((b,k)=>Math.log(b.close)-Math.log(z[i-24+k].close))
    const rms=m=>Math.sqrt(sum(r.slice(-m).map(x=>x*x))/m)
    const v=Math.max(1e-7,rms(24)),phi=(Math.floor(z[i].time/3600)+1)*Math.PI/12
    const x=[...[1,3,6,12,24].map(n=>sum(r.slice(-n))/v/Math.sqrt(n)),rms(4)/v-1,
      Math.tanh(Math.log(v)+6),Math.sin(phi),Math.cos(phi),Math.sign(r.at(-1))*Math.sign(r.at(-2))]
    out.push(x.map(v=>Math.max(-4,Math.min(4,v))))
  }
  return out
}
function tree(node,x,strict){
  while(Array.isArray(node)){
    const [k,t,low,high]=node
    node=(strict?Math.fround(x[k])<Math.fround(t):x[k]<=t)?low:high
  }
  return node
}
function sequence(weights,seq){
  const [a,b,c,d,w,bias]=weights,n=w[0].length
  let h=Array(n).fill(0),cell=h.slice()
  for(const x of seq){
    const g=a.map((row,i)=>dot(row,x)+dot(b[i],h)+c[i]+d[i])
    cell=cell.map((v,i)=>sigmoid(g[n+i])*v+sigmoid(g[i])*Math.tanh(g[2*n+i]))
    h=cell.map((v,i)=>sigmoid(g[3*n+i])*Math.tanh(v))
  }
  return sigmoid(dot(w[0],h)+bias[0])
}
export function infer(model,seq){
  const x=seq.at(-1)
  const [scale,bias,trees]=model.cat
  const data={XGBoost:sigmoid(sum(model.xgb.map(t=>tree(t,x,true)))),
    LightGBM:sigmoid(sum(model.lgb.map(t=>tree(t,x,false)))),
    CatBoost:sigmoid(bias+scale*sum(trees.map(([splits,leaves])=>{
      const idx=splits.reduce((j,[k,v],i)=>j+(Math.fround(x[k])>Math.fround(v)?1<<i:0),0)
      return leaves[idx]
    }))),LSTM:sequence(model.lstm,seq)}
  data.pool=sum(Object.values(data))/4
  if(!Object.values(data).every(v=>Number.isFinite(v)&&v>=0&&v<=1))throw Error('Invalid model')
  return data
}
export function regime(hmm,seq){
  let p=hmm.start
  for(let i=0;i<seq.length;i++){
    const row=seq[i]
    const log=hmm.means.map((m,j)=>{
      const prior=i?sum(p.map((v,k)=>v*hmm.trans[k][j])):p[j]
      return Math.log(Math.max(1e-20,prior))-.5*sum(m.map((mu,k)=>{
        const v=Math.max(hmm.variance[j][k],1e-7)
        return Math.log(v)+(row[5+k]-mu)**2/v
      }))
    })
    const z=log.map(t=>Math.exp(t-Math.max(...log)))
    p=z.map(v=>v/sum(z))
  }
  return 1-p[hmm.quiet]
}

// Independent challenger. Reject malformed exports without affecting the incumbent.
export function inferTrial(trial,seq,closed){
  if(trial?.v!==1||!Number.isSafeInteger(closed)||closed%3600||seq?.length!==8)return null
  const layer=(a,b,x)=>a.map((row,i)=>dot(row,x)+b[i])
  const tanh=(a,b,x)=>layer(a,b,x).map(Math.tanh)
  const prob=(weights,bias,x)=>sigmoid(dot(weights,x)+bias)
  try{
    const {Dense,Conv,Logit,Session,Blend}=trial.params
    const x=seq.at(-1)
    const h=tanh(Dense[0],Dense[1],x)
    const dense=prob(Dense[4][0],Dense[5][0],tanh(Dense[2],Dense[3],h))
    const windows=seq.slice(1,6).map((_,i)=>tanh(Conv[0],Conv[1],seq.slice(i+1,i+4).flat()))
    const avg=windows[0].map((_,j)=>sum(windows.map(v=>v[j]))/5)
    const conv=prob(Conv[2][0],Conv[3][0],avg.concat(windows.at(-1)))
    const q={Dense:dense,Conv:conv,Logit:prob(Logit[0],Logit[1],x),Session:Session[(closed/3600)%24]}
    const centered=Object.values(q).map(p=>p-.5)
    q.Blend=prob(Blend[0],Blend[1],centered)
    const balanced=trial.params.Balanced
    if(balanced)q.Balanced=prob(balanced[0],balanced[1],centered)
    return Object.values(q).every(v=>Number.isFinite(v)&&v>=0&&v<=1)?q:null
  }catch{return null}
}
