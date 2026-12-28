// Replay the checked-in weights before any regeneration on this runner.
import {createReadStream,writeFileSync} from 'node:fs'
import {createInterface} from 'node:readline'
import assert from 'node:assert/strict'
import {forecast,residual,memory} from './predict.mjs'
import {confidence} from './select.mjs'
import {research} from './evidence.mjs'
const rows=[],past=[]
const utc=(year,m=1,d=1)=>Date.UTC(year,m-1,d)/1000
for await(const line of createInterface({input:createReadStream('examples.jsonl')})){
  const {t,x,y}=JSON.parse(line)
  if(t<utc(2025))continue
  const f=forecast(t,x,past)
  past.push(residual(t,f,y))
  if(past.length>memory+2)past.shift()
  rows.push({t,y,up:f.up})
}
const output={}
for(const [id,lo,hi] of [['y2025',utc(2025),utc(2026)],['y2026',utc(2026),utc(2026,10,20)],['long',utc(2025),utc(2026,10,20)],['recent',utc(2026,11),utc(2026,12,19)]]){
  const sample=rows.filter(r=>r.t>=lo&&r.t<hi)
  const metrics=output[id]=confidence(sample)
  if(research[id+'_up']){
    const b=research[id+'_up'].online
    assert.equal(metrics[0].hits,b.hits)
    assert.equal(metrics[0].n,b.n)
  }
  console.log('STATS10','coverage_'+id,JSON.stringify({values:metrics}))
}
writeFileSync('coverage10.json',JSON.stringify(output,null,2))

