import {createInterface} from 'node:readline'
import {readFileSync} from 'node:fs'
import model from '../radar-weights.mjs'
import {predict} from '../radar-engine.mjs'
import {factors,rate} from '../ratings.mjs'
const m=process.argv[2]?JSON.parse(readFileSync(process.argv[2])):null
for await(const line of createInterface({input:process.stdin})){
  const [t,p,daily,macro]=JSON.parse(line)
  const panel=factors(t,p)
  const ref=predict(model,t,model.offsets.map(n=>n===1440?daily:p[48-n/5]),macro)
  if(!panel||!ref)throw Error('Incomplete causal inputs')
  console.log(JSON.stringify(m?rate(m,panel,ref):panel.features))
}
