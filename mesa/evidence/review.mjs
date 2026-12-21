import {createInterface} from 'node:readline'
import {readFileSync} from 'node:fs'
import {researchInputs,challengeInputs,reviewCall} from '../research.mjs'
import {factors,rate} from '../ratings.mjs'
import tech from '../technical-weights.mjs'
const model=process.argv[2]?JSON.parse(readFileSync(process.argv[2])):null
for await(const line of createInterface({input:process.stdin})){
  const [slot,tape,spread]=JSON.parse(line)
  const x=researchInputs(slot,tape,spread)
  if(!x){console.log('null');continue}
  // The technical probability is independent of the base model's selection.
  const {p}=rate(tech,factors(slot,tape),{selected:false,side:1})
  const flip=[.25,.75].map(prob=>challengeInputs(x,prob,p).slice(3))
  console.log(JSON.stringify(model?reviewCall(model,x,p):[p,x.proposal,...flip]))
}
