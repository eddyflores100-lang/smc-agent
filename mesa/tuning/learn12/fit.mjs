import {createReadStream,createWriteStream} from 'node:fs'
import {createInterface} from 'node:readline'
import {once} from 'node:events'
import {describe,settle} from './engine.mjs'
const out=createWriteStream('train12.jsonl')
const start=Date.UTC(2025,0,1)/1000
let missing=0,n=0
for await(const line of createInterface({input:createReadStream('examples.jsonl')})){
  const {t,x,past,future,y}=JSON.parse(line)
  if(t+2190>=start)break
  const ctx=describe(t,past.map(([bid,ask])=>({bid,ask})),x)
  const q=future.filter((_,i)=>i%5===0)
  if(q.includes(null)){missing++;continue}
  const path=q.map(([bid,ask])=>({bid,ask}))
  const buy=settle(ctx.R,1,path),sell=settle(ctx.R,-1,path)
  const labels=[y.up,buy.first,sell.first,buy.bp/ctx.R,sell.bp/ctx.R]
  if(!out.write(JSON.stringify([t,ctx.z,labels])+'\n'))await once(out,'drain')
  n++
}
out.end()
console.log('Training cases, incomplete paths',n,missing)
