import {hour,vector} from '../flow-features.mjs'
import {createInterface} from 'node:readline'
let buf=[],last=0
for await(const line of createInterface({input:process.stdin})){
  const b=hour(line.split(','))
  if(!b)continue
  if(b.at<=last)throw Error('Unordered market data')
  if(b.at!==last+3600)buf=[]
  last=b.at
  buf.push(b)
  if(buf.length>25)buf.shift()
  const f=vector(buf)
  if(f)console.log(JSON.stringify([b.at+3600,b.close,...f]))
}
