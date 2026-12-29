import {readFileSync,createReadStream,createWriteStream} from 'node:fs'
import {createInterface} from 'node:readline'
import {once} from 'node:events'
import assert from 'node:assert/strict'
import {inputs,target} from './features.mjs'
import {predict} from '../adapt/model.mjs'
import {decision} from '../profit/buy.mjs'
import {session} from '../followup/session.mjs'
const expanded=process.argv.includes("--expanded")
const later=process.argv.includes("--later")
const outcomes=process.argv.includes('--outcomes')
const temporal=process.argv.includes("--temporal")
const utc=(year,m=1,d=1)=>Date.UTC(year,m-1,d)/1000
const split=utc(2026,10,20),start=utc(2025)
const out=createWriteStream('examples.jsonl')
async function read(file,extra){
  const seed=extra?JSON.parse(readFileSync(new URL('../adapt/seed.json',import.meta.url))):[]
  const lo=extra?split:utc(2020),hi=extra?utc(2026,12,later||expanded?28:19):split
  const m=new Map()
  let t,previous=-Infinity,count=0,gaps=0,total=0
  for await(const line of createInterface({input:createReadStream(file)})){
    const [slot,bid,ask]=line.split(',').map(Number)
    assert(slot>previous&&ask>bid&&bid>0)
    previous=slot
    m.set(slot,{slot,bid,ask,stamp:slot,received:slot})
    t??=Math.ceil(slot/1800)*1800
    while(t+2100<=slot){
      for(const k of m.keys()){if(k>=t-14400)break;m.delete(k)}
      const at=t;t+=1800
      if(at<lo||at+2190>=hi)continue
      const tape=Array.from({length:49},(_,i)=>m.get(at-14400+i*300))
      const row=inputs(at,tape,at+75)
      if(!row)continue
      const {x,original}=row
      const buy=at>=start&&decision(session(at,original),original)==='keep'
      const p=buy?predict(seed,at):null
      const v9=buy&&p.action!=='skip'&&tape[48].bid+tape[48].ask<=tape[47].bid+tape[47].ask
      const entry=m.get(at+300),exit=m.get(at+2100)
      const y=target(entry,exit)
      if(buy)seed.push({slot:at,bp:y?.gross??null})
      total++
      if(!y){gaps++;continue}
      let path
      if(v9){
        const bids=Array.from({length:31},(_,i)=>m.get(at+300+i*60)?.bid)
        assert(bids.every(Number.isFinite))
        path={slot:at,action:'take',ask:entry.ask,bids}
        count++
      }
      const changes=temporal?tape.slice(37).map((q,i)=>Math.log((q.ask+q.bid)/(tape[36+i].ask+tape[36+i].bid))*1e4):undefined
      const quotePair=q=>q?[q.bid,q.ask]:null
      const past=outcomes?tape.map(quotePair):undefined
      const future=outcomes?Array.from({length:31},(_,i)=>quotePair(m.get(at+300+60*i))):undefined
      if(!out.write(JSON.stringify({t:at,x,y,path,changes,past,future})+'\n'))await once(out,'drain')
    }
  }
  console.log('Windows',file,total,'missing labels',gaps,'eligible V9',count)
}
if(!later)await read('main.csv',false)
await read('more.csv',true)
out.end()
