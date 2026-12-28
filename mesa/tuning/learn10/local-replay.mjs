// Read-only replay of independent paired live-collector data, not future predictions.
import {readFileSync} from 'node:fs'
import {inputs,target} from './features.mjs'
import {quoteOK} from '../features.mjs'
import {relative,cross} from './cross.mjs'
import {confidence} from './select.mjs'
import {scores} from './metrics.mjs'
import {forecast,residual} from './predict.mjs'
const rows=readFileSync(process.argv[2],'utf8').trim().split('\n').map(line=>JSON.parse(line))
const m=new Map(rows.map(r=>[r.slot,r]))
const pax=q=>q&&({slot:q.slot,bid:q.fb,ask:q.fa,stamp:q.fs,issued:q.fi})
const past=[],results=[]
let gaps=0,pending=0
const asof=rows.at(-1).received
for(const row of rows){
  const t=row.slot
  if(t%1800)continue
  const q=Array.from({length:49},(_,i)=>m.get(t+(i-48)*300))
  const z=inputs(t,q,t+90)
  if(!z)continue
  const f=forecast(t,z.x,past)
  const pair=[q[42],q[48]],d=relative(t,t+90,pair,pair.map(pax))
  const other=cross(t,f,d,past)
  if(t+2190>asof){pending++;continue}
  const a=m.get(t+300),b=m.get(t+2100)
  if(!quoteOK(a,t+300,asof)||!quoteOK(b,t+2100,asof)||a.stamp<=t+90||Math.abs(b.stamp-a.stamp-1800)>90){gaps++;continue}
  const y=target(a,b)
  past.push({...residual(t,f,y),change:d,up:y.up-f.up.online,win:y.win-f.win.online})
  const r={t,y,up:{...f.up},win:{...f.win},active:other.active,paired:d!=null}
  if(other.active){r.up.cross=other.up;r.win.cross=other.win}
  results.push(r)
}
const extra=results.filter(v=>v.active)
console.log(JSON.stringify({from:rows[0].slot,to:rows.at(-1).slot,raw:rows.length,checked:results.length,paired:results.filter(v=>v.paired).length,
  gaps,pending,confidence:confidence(results),all:scores(results),cross:scores(extra,['online','cross'])},null,2))
