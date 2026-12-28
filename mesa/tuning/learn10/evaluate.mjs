import {specialist} from './specialist.mjs'
import {createReadStream,readFileSync,writeFileSync} from 'node:fs'
import {createInterface} from 'node:readline'
import assert from 'node:assert/strict'
import model from './weights.mjs'
import {forecast,frozen,residual,filters,strategies,memory} from './predict.mjs'
import {scores,metrics} from './metrics.mjs'
import {simulate} from '../leverage/engine.mjs'
import {defaults} from '../leverage/native.mjs'
import {prior} from '../leverage/entry-evidence.mjs'
const utc=(year,m=1,d=1)=>Date.UTC(year,m-1,d)/1000
const parity=new Map(readFileSync('parity.csv','utf8').trim().split('\n').map(l=>{const [t,...v]=l.split(',').map(Number);return [t,v]}))
const output={},evaluated=[],past=[],signals=[]
let error=0,checked=0,last=0,errors=0
const print=(label,body)=>console.log('STATS10',label,JSON.stringify(body,(_,v)=>typeof v==='number'?+v.toFixed(9):v))
for await(const line of createInterface({input:createReadStream('examples.jsonl')})){
  const {t,x,y,path}=JSON.parse(line)
  assert(t>last)
  last=t
  if(t<utc(2025)){
    if(!parity.has(t))continue
    const f=frozen(x),pred=[f.up.basic,f.up.fixed,f.win.basic,f.win.fixed]
    const delta=Math.max(...parity.get(t).map((v,i)=>Math.abs(v-pred[i])))
    error=Math.max(error,delta);checked++
    if(delta>1e-9)errors++
    continue
  }
  const f=forecast(t,x,past),allow=filters(x,f)
  const values={}
  for(const k of ['up','win'])values[k]={...f[k],constant:model[k].rate}
  if(path){
    const adjusted=specialist(t,values.win.online,signals)
    values.win.special=adjusted.p
    allow.special=adjusted.p>=model.win.p25
    signals.push({slot:t,win:y.win-values.win.online})
  }
  // Store residuals only after prediction. forecast also checks the full maturity lag.
  past.push(residual(t,f,y))
  if(past.length>memory+2)past.shift()
  if(t>=utc(2026,10,20)&&t<utc(2026,11))continue
  evaluated.push({t,y,path,allow,...values})
}
print('parity',{checked,error,errors})
assert.equal(checked,model.calibration);assert.equal(errors,0)
function summarize(list){
  const regular=simulate(list,'2',defaults)
  const stress=simulate(list,'2',{...defaults,costBP:2,annualRate:.16})
  const ret=list.map(v=>simulate([v],'2',defaults).profit)
  const full=new Map()
  for(const p of list){
    const m=new Date((p.slot+2100)*1000).toISOString().slice(0,7)
    if(!['2026-10','2026-12'].includes(m))full.set(m,[...(full.get(m)??[]),p])
  }
  const results=Array.from(full.values(),a=>simulate(a,'2',defaults).profit)
  const {trades,wins,profit,ddPct}=regular
  return {n:trades,wins,profit,dd:ddPct,stress:stress.profit,withoutBest:regular.balance/(1+Math.max(0,...ret)/100)-100,
    green:results.filter(x=>x>0).length,red:results.filter(x=>x<0).length}
}
// Resample complete weekly blocks with replacement. Negative means lower probability error.
function paired(rows,k,a,b){
  const groups=new Map()
  for(const r of rows){
    const w=Math.floor((r.t+3*86400)/604800)
    const g=groups.get(w)??[0,0]
    g[0]+=(r[k][a]-r.y[k])**2-(r[k][b]-r.y[k])**2;g[1]++;groups.set(w,g)
  }
  const g=[...groups.values()],diff=[]
  let seed=10771
  for(let i=0;i<2000;i++){
    let s=0,n=0
    for(let j=0;j<g.length;j++){
      seed=(Math.imul(1664525,seed)+1013904223)>>>0
      const u=g[Math.floor(seed/4294967296*g.length)]
      s+=u[0];n+=u[1]
    }
    diff.push(s/n)
  }
  diff.sort((a,b)=>a-b)
  return [diff[49],diff[1949]]
}
for(const [key,lo,hi] of [['fit',utc(2025),utc(2026)],['later',utc(2026),utc(2026,10,20)],['long',utc(2025),utc(2026,10,20)],['recent',utc(2026,11),utc(2026,12,19)]]){
  const rows=evaluated.filter(r=>r.t>=lo&&r.t<hi)
  const candidates=rows.filter(r=>r.path)
  const results=output[key]={}
  const all=scores(rows,['constant','basic','fixed','online'])
  for(const k of ['up','win']){
    const intervals={online:paired(rows,k,'online','basic'),fixed:paired(rows,k,'fixed','basic'),adapt:paired(rows,k,'online','fixed')}
    results[k]={...all[k],intervals}
    print(key+'_'+k,results[k])
  }
  results.v9scores=scores(candidates)
  results.v9scores.win.special=metrics(candidates,'win','special')
  print(key+'_v9scores',results.v9scores)
  const trades=results.trades=Object.fromEntries([...strategies,'special'].map(rule=>[rule,summarize(candidates.filter(v=>v.allow[rule]).map(v=>v.path))]))
  print(key+'_trades',trades)
  const ref=prior[key].flat5
  assert.equal(ref.n,trades.v9.n)
  assert.equal(ref.wins,trades.v9.wins)
  for(const k of ['dd','profit','stress'])assert(Math.abs(ref[k]-trades.v9[k])<1e-6,k)
}
writeFileSync('results10.json',JSON.stringify(output,null,2))
