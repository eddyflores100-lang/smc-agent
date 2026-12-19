import {readFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
import {infer,regime,features,inferTrial} from '../inference.mjs'
const read=async file=>JSON.parse(await readFile(file,'utf8'))
for(const symbol of ['BTCUSD','EURUSD','GBPUSD','XAUUSD','NAS100']){
  const m=await read('output/'+symbol+'.json')
  let maxError=0
  for(const {x,pred,bars,trial} of await read('probe-'+symbol+'.json')){
    const data=bars?features(bars):x
    const actual=infer(m,data)
    for(const key of Object.keys(pred)){
      const error=Math.abs(pred[key]-actual[key])
      assert(error<.00002,symbol+' '+key+' error '+error)
      maxError=Math.max(maxError,error)
    }
    const next=inferTrial(m.trial,data,bars.at(-1).time+3600)
    assert(next&&trial&&Object.keys(trial).length===6)
    for(const key of Object.keys(trial)){
      const error=Math.abs(next[key]-trial[key])
      assert(error<.00002,symbol+' trial '+key+' error '+error)
      maxError=Math.max(maxError,error)
    }
    assert.equal(m.trial.test.Blend.n,m.results.pool.n-m.flat)
    assert.equal(m.trial.test.Pool.hits,m.dirHits)
    for(const c of Object.values(m.trial.test)){
      assert.equal(c.hits,c.correctUp+c.correctDown)
      assert.equal(c.upCalls,c.correctUp+c.n-c.up-c.correctDown)
      assert(Math.abs(c.balanced-(c.correctUp/c.up+c.correctDown/(c.n-c.up))/2)<1e-8)
    }
    const v=regime(m.hmm,x)
    assert(v>=0&&v<=1)
  }
  console.log(symbol,'max absolute difference',maxError)
}
