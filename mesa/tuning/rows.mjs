// Build benchmark data with exactly the same feature source as the small JS predictor.
import {readFileSync,readdirSync,writeSync} from 'node:fs'
import {features,eligible,quoteOK} from './features.mjs'
import {factors,rate} from '../ratings.mjs'
import tech from '../technical-weights.mjs'
import {makeForecast,evaluate} from '../paper30.mjs'

const input=process.argv[2]
const feed=new Map()
function add(q){
  if(!Number.isSafeInteger(q.slot)||q.slot%300||feed.has(q.slot)||!quoteOK(q,q.slot,q.slot+75))throw Error('invalid grid '+q.slot)
  feed.set(q.slot,q)
}
if(input.endsWith('.json')){
  for(const q of JSON.parse(readFileSync(input)))add(q)
}else{
  for(const file of readdirSync(input).filter(x=>/^20\d\d-\d\d\.csv$/.test(x)).sort()){
    const text=readFileSync(input+'/'+file,'utf8').trim().split('\n')
    if(text.shift().trim()!=='slot,bid,ask')throw Error('Invalid fields')
    for(const line of text){
      const [slot,bid,ask]=line.split(',').map(Number)
      add({slot,bid,ask,stamp:slot,received:slot})
    }
  }
}
const mid=v=>(v.ask+v.bid)/2
const move=(a,b)=>(mid(b)/mid(a)-1)*10000
const ok30=q=>q&&(q.ask-q.bid)/mid(q)*1e4<=4
const history=[]
let pending=null,buf=''
const start=[...feed.keys()].sort((a,b)=>a-b)
for(const t of start){
  if(t%1800)continue
  const q=feed.get(t)
  if(pending){
    const settled=evaluate(pending,feed.get(pending.target),t+75)
    if(settled?.state==='resolved')history.push({...pending,...settled})
    if(history.length>1200)history.shift()
  }
  const fc=makeForecast(t,t+75,q,feed.get(t-1800),history).forecast
  pending=fc
  const tape=Array.from({length:49},(_,i)=>feed.get(t+(i-48)*300))
  const x=features(t,tape,t+75)
  if(!x)continue
  for(const h of [30,60]){
    if(!eligible(t,h)||(h===30&&!fc))continue
    const techP=h===60?rate(tech,factors(t,tape.map(mid)),{side:0,selected:false}).p:null
    const p=h===30?fc.p_up:techP
    const side=h===30?fc.direction:Math.sign(techP-.5)
    // Build labels only after all model and benchmark inputs have been frozen.
    const b=feed.get(t+h*60),i=feed.get(t+300),e=feed.get(t+h*60+300)
    const ret=b&&(h===60||ok30(b))?move(q,b):null
    const later=i&&e&&i.stamp>t+90&&Math.abs(e.stamp-i.stamp-h*60)<=90
    const dir=later?Math.sign(Math.round((e.bid+e.ask)*1e6)-Math.round((i.bid+i.ask)*1e6)):null
    const long=later?(e.bid/i.ask-1)*1e4:null,short=later?(1-e.ask/i.bid)*1e4:null
    buf+=[t,h,p,side,ret,dir,long,short,...x].join(',')+'\n'
    if(buf.length>60000){writeSync(1,buf);buf=''}
  }
}
if(buf)writeSync(1,buf)
