import {createInterface} from 'node:readline'
import model from '../radar-weights.mjs'
import m from '../technical-weights.mjs'
import {predict} from '../radar-engine.mjs'
import {factors,rate} from '../ratings.mjs'
for await(const line of createInterface({input:process.stdin})){
  const [t,p,daily,macro]=JSON.parse(line)
  const ref=predict(model,t,model.offsets.map(n=>n===1440?daily:p[48-n/5]),macro)
  const r=rate(m,factors(t,p),ref)
  if(!r||!ref)throw Error('Incomplete observations')
  console.log(JSON.stringify({...r.sides,linear:ref.votes[0],session:ref.votes[1],neural:ref.votes[2],tree:ref.votes[3],primary:ref.votes.reduce((a,b)=>a+b,0)/4,technical:r.p}))
}
