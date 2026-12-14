import {readFile} from 'node:fs/promises'
import {scores,replay,dayInterval} from './replay.mjs'
if(!process.argv[2])throw Error('Uso: node mesa/validate.mjs precios.json')
const data=JSON.parse(await readFile(process.argv[2],'utf8'))
const all=[],byMarket={}
for(const s of ['BTCUSD','EURUSD','GBPUSD','XAUUSD','NAS100']){
  const input=data[s]
  if(!Array.isArray(input)||input.length<250||input.some((b,i)=>!Number.isInteger(b.time)||b.time%3600||b.time<=0||!Number.isFinite(b.close)||b.close<=0||i&&b.time<=input[i-1].time))throw Error('Serie no válida: '+s)
  const trials=replay(input)
  if(!trials.length)throw Error('Sin intervalos evaluables: '+s)
  all.push(...trials)
  byMarket[s]={bars:input.length,firstTest:new Date(trials[0].at*1000).toISOString(),lastTest:new Date(trials.at(-1).at*1000).toISOString(),...scores(trials)}
}
console.log(JSON.stringify({total:scores(all),deltaPoints:dayInterval(all),byMarket},null,2))
