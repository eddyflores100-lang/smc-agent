import {priorSubset} from './prior.mjs'
// Read only. All entry decisions use the signal quote and at most its +5 minute observation.
import {quoteOK} from '../features.mjs'
import {month} from './month.mjs'
import {decide,selected,terms9} from './entry.mjs'
import {simulate} from './engine.mjs'
export const start9=Date.UTC(2026,11,28,2)/1000
function account(paths,mode){
  const filter=mode==='flat5'
  const chosen=filter?priorSubset(paths,mode):selected(paths,mode)
  const method=filter?'base':mode
  const normal=simulate(chosen,'2',terms9(method)),high=simulate(chosen,'2',terms9(method,true))
  if(normal.forced||high.forced||normal.denied||high.denied)return null
  const {trades,wins,profit,balance,ddPct}=normal
  const rows=[]
  let current=100,best=0
  for(const s of chosen){
    const key=month(s.slot+2100)
    if(rows.at(-1)?.month!==key)rows.push({month:key,start:current,net:0,trades:0})
    const r=simulate([s],'2',{...terms9(method),initial:current})
    rows.at(-1).net+=r.profit
    rows.at(-1).trades++
    best=Math.max(best,r.profit/current)
    current=r.balance
  }
  return {trades,wins,profit,balance,ddPct,noBest:trades?balance/(1+best)-100:null,mean:trades?profit/trades:null,stress:high.profit,
    monthly:rows.map(r=>({...r,pct:r.net/r.start*100}))}
}
export function entryReport(groups,start,at){
  const from=Math.max(start,start9)
  const info={version:'xau-entry-9',mode:'paper',from,at,closed:0,pending:[],missing:0,accounts:null}
  if(at<from)return {...info,state:'scheduled'}
  const paths=[]
  for(const [slot,quotes] of groups){
    if(slot<from||slot>at)continue
    const r=quotes[0]
    const signal={slot,stamp:r.sStamp,received:r.sReceived,bid:r.sBid,ask:r.sAsk}
    const prev5={slot:slot-300,stamp:r.uStamp,received:r.uReceived,bid:r.uBid,ask:r.uAsk}
    if(!quoteOK(prev5,slot-300,r.issued)||!quoteOK(signal,slot,r.issued)||r.issued>r.decided||r.decided>slot+90){
      info.missing++;continue
    }
    const flat5=priorSubset([{slot,prev5,signal}],'flat5').length===1
    if(at<slot+390){
      info.pending.push({slot,flat5,state:'checking'});continue
    }
    if(!quoteOK(r,slot+300,at)||r.stamp<=r.decided){info.missing++;continue}
    const take=decide(signal,r,'confirm')
    if(at<slot+2190){
      info.pending.push({slot,flat5,state:take?'accepted':'skipped',entry:take?slot+600:null});continue
    }
    if(quotes.length!==7||quotes.some((q,i)=>!quoteOK(q,slot+300+i*300,at))||
        Math.abs(quotes[6].stamp-r.stamp-1800)>90||Math.abs(quotes[6].stamp-quotes[1].stamp-1500)>90||
        quotes[1].stamp<=r.received){
      info.missing++;continue
    }
    paths.push({slot,action:r.action,prev5,signal,check:r,ask:r.ask,later:quotes[1].ask,bids:quotes.map(q=>q.bid)})
  }
  info.closed=paths.length
  if(info.missing)return {...info,state:'missing'}
  const accounts={}
  for(const rule of ['base','delay','confirm','flat5']){
    accounts[rule]=account(paths,rule)
    if(!accounts[rule])return {...info,state:'halted'}
  }
  const ignored=priorSubset(paths,'rise5')
  const skipped=account(ignored,'base')
  if(!skipped)return {...info,state:'halted'}
  const omitted={total:skipped.trades,profitable:skipped.wins,net:skipped.profit}
  return {...info,accounts,omitted,state:paths.length?'tracking':info.pending.length?'pending':'waiting'}
}
