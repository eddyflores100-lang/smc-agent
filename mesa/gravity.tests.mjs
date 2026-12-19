import assert from 'node:assert/strict'
import {features} from './inference.mjs'
import {assess,liveStats} from './gravity.mjs'
import {tape,replayData} from './streams.mjs'
import {peers} from './cross.mjs'
import {labPanel} from './labview.js'
const bars=Array.from({length:64},(_,i)=>({close:100+i*.01+Math.cos(i),time:i*3600,high:103,low:98,open:100}))
const closed=64*3600
assert.equal(features(bars).length,8)
assert.equal(features(bars.slice(0,-1).concat({...bars.at(-1),time:closed})).length,0)
assert.throws(()=>tape(Array.from({length:30},()=>({time:0,usd:1e6,side:1})),closed))
assert.equal(tape(Array.from({length:30},()=>({time:closed-5,usd:1e6,side:-1})),closed).flow,-1)
const obs={bars,live:true,closed,price:bars.at(-1).close,estimate:{p:.6}}
assert.equal(peers({symbol:'A',obs},[{symbol:'B',obs}])[0].r,1)
assert.equal(peers({symbol:'A',obs},[{symbol:'B',obs:{...obs,closed:0}}]).length,0)
const pool={n:200,hits:124,brier:.232,selected:100,netReturn:-.01}
const m={created:0,up:105,fee:4,xgb:[.4],lgb:[.4],cat:[1,.4,[]],
  lstm:[Array(4).fill(Array(10).fill(0)),Array(4).fill([0]),Array(4).fill(0),Array(4).fill(0),[[0]],[.4]],
  results:{pool},hmm:{start:[.5,.5],trans:[[.5,.5],[.5,.5]],means:[[0],[0]],variance:[[1],[1]],quiet:0}}
const g=assess('XAUUSD',obs,[],m,{},closed+60)
assert.ok(g.p>.5 && g.filters.includes('Simulación neta negativa'))
assert.equal(g.signal,0)
assert.equal(assess('XAUUSD',{...obs,live:false},[],m,{},closed).record,undefined)
const row={at:closed,gravity:g.record,result:1,price:100,exit:101,smc:.55}
assert.equal(liveStats([row]).hits,1)
assert.equal(liveStats([{...row,gravity:{...g.record,recorded:closed+1200}}]).logged,0)
assert.equal(assess('XAUUSD',obs,[row],m,{},closed).earlier,0)
const env={HISTORY:{prepare:()=>({bind:()=>({first:async()=>({payload:JSON.stringify({schema:1,created:closed,asset:'XAUUSD',forward:[],end:'1970-01-03'})})})})}}
assert.equal((await replayData(env,'XAUUSD',closed)).fresh,true)
assert.equal(await replayData(env,'BTCUSD',closed),null)
assert.ok(labPanel({reason:'<offline>'}).includes('&#60;offline&#62;'))
console.log('Market sampling, abstention, timing, retention and escaping passed')

import {spotTrial} from './spot.mjs'
const history=Array.from({length:6},(_,i)=>({day:i*86400,price:2100+i}))
const prices={bias:1,mean:Array(6).fill(0),scale:Array(6).fill(1),coef:Array(6).fill(.1)}
const trial=spotTrial(prices,history,[],[.1])
assert.ok(trial.prediction>2105)
assert.equal(spotTrial(prices,history.slice(1),[],[.1]),null)
const prior={status:'resolved',target:4*86400,issued:3*86400,actual:2050,raw:2100,prediction:2100,base:2100,context:'{"vector":[0.1]}'}
assert.ok(spotTrial(prices,history,[prior],[.1]).prediction<trial.prediction)
assert.equal(spotTrial(prices,history,[{...prior,target:6*86400}],[.1]).prediction,trial.prediction)

import {adaptTrial,trialStats} from './gravity.mjs'
import {inferTrial} from './inference.mjs'
const mockTrial={Blend:.45,Dense:.49,Conv:.47,Balanced:.52}
const sample=adaptTrial(mockTrial,[],closed)
assert.equal(sample.p,.45)
assert.equal(sample.balanced,1)
assert.equal(inferTrial({v:1},features(bars),closed),null)
assert.equal(inferTrial(null,features(bars),closed),null)
const ready=Array.from({length:25},(_,i)=>({at:i*3600,exit:110,result:1,
  gravity:{p:.60,recorded:i*3600+20,trial:sample}}))
assert.equal(adaptTrial(mockTrial,ready,23*3600).p,.45)
assert.equal(adaptTrial(mockTrial,ready,24*3600).p,.475)
assert.equal(adaptTrial(mockTrial,ready,24*3600).n,24)
assert.equal(adaptTrial(mockTrial,ready.map(r=>({...r,result:0})),closed).n,0)
const valid=trialStats(ready,24*3600+200)
assert.equal(valid.n,24)
assert.equal(valid.pending,1)
assert.equal(valid.latest.result,null)
assert.equal(valid.adjusted.hits,0)
assert.equal(valid.equal.hits,24)
assert.equal(valid.incumbent.hits,24)
assert.equal(trialStats([{...ready[0],result:0}],closed).ties,1)
assert.equal(trialStats([{...ready[0],gravity:{...ready[0].gravity,recorded:1200}}],closed).logged,0)
assert.equal(trialStats([{...ready[0],gravity:{...ready[0].gravity,p:.5}}],closed).n,0)
assert.equal(trialStats([],closed).adjusted.brier,null)
assert.equal(assess('XAUUSD',obs,ready,{...m,trial:{v:1},testEnd:closed}, {},closed+30).signal,g.signal)

const previousOnly=trialStats([{at:0,gravity:{v:1,recorded:360,p:.59},result:1,exit:103}],closed)
assert.deepEqual(previousOnly.recentControl,{n:1,hits:1,up:1})
assert.equal(previousOnly.logged,0)
assert.equal(previousOnly.n,0)
assert.equal(trialStats([{at:0,gravity:{v:1,recorded:360,p:.59},result:-1,exit:102}],2700).recentControl.n,0)
