import {readFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
import {infer,regime,features} from '../inference.mjs'
const read=async file=>JSON.parse(await readFile(file,'utf8'))
for(const symbol of ['BTCUSD','EURUSD','GBPUSD','XAUUSD','NAS100']){
  const m=await read('output/'+symbol+'.json')
  let maxError=0
  for(const {x,pred,bars} of await read('probe-'+symbol+'.json')){
    const data=bars?features(bars):x
    const actual=infer(m,data)
    for(const key of Object.keys(pred)){
      const error=Math.abs(pred[key]-actual[key])
      assert(error<.00002,symbol+' '+key+' error '+error)
      maxError=Math.max(maxError,error)
    }
    const v=regime(m.hmm,x)
    assert(v>=0&&v<=1)
  }
  console.log(symbol,'max absolute difference',maxError)
}
