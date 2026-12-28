import {test} from 'node:test'
import assert from 'node:assert/strict'
import {decide,selected,assess,terms9,nominate,screen,modes} from './entry.mjs'
import {simulate} from './engine.mjs'
const path=(slot=1800000000)=>({slot,action:'take',signal:{bid:99.99,ask:100},check:{bid:100.99,ask:101},ask:101,
  later:102,bids:[100.99,101.99,102,102,102,102,103]})
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-7)
test('confirmation is known at +5 but cannot fill at that quote',()=>{
  const s=path(),r=assess([s],'confirm')
  near(r.finance,200*.08*25/(365*1440))
  near(r.profit,200*(103/102-1)-r.fees-r.finance)
  assert.equal(assess([s],'dip').trades,0)
  assert.equal(assess([s],'quiet').trades,0)
  assert.equal(assess([s],'delay').profit,r.profit)
  assert.ok(assess([s],'base').profit>r.profit)
  assert.equal(assess([s],'cost').trades,1)
})
test('future marks, including a sharp loss, cannot change the decision',()=>{
  const s=path()
  const a=modes.map(m=>selected([s],m).length)
  s.later=110;s.bids[6]=10
  assert.deepEqual(modes.map(m=>selected([s],m).length),a)
  const r=assess([s],'delay')
  assert.equal(r.forced,1)
  near(r.finance,200*.08*25/(365*1440))
})
test('minute grid and five minute grid charge identical financing, missing data rejected',()=>{
  const a=path(),b=path()
  b.bids=Array.from({length:31},(_,i)=>a.bids[Math.floor(i/5)])
  near(assess([a],'delay',true).profit,assess([b],'delay',true).profit)
  assert.throws(()=>simulate([a],'2',terms9('delay')))
  assert.throws(()=>decide(null,b.check,'cost'))
  assert.throws(()=>assess([{...a,later:NaN}],'delay'))
})
test('nomination uses only first-year evidence, keeps baseline on a weak fit',()=>{
  const fit=Object.fromEntries(modes.map(m=>[m,{n:100,profit:1,dd:2,stress:1,noBest:1,green:5}]))
  assert.equal(nominate(fit),null)
  fit.quiet={...fit.quiet,profit:2,n:40}
  fit.dip={...fit.dip,profit:10,n:39}
  assert.equal(nominate(fit),'quiet')
  const recent={...fit,quiet:{...fit.quiet,profit:-1}}
  assert.deepEqual(screen({fit,later:fit,recent}),{candidate:'quiet',later:true,recent:false})
})
import {entries} from './entry-evidence.mjs'
import {entryReport,start9} from './entry-live.mjs'
import {priorSubset} from './prior.mjs'
test('calendar ties to equity and outcomes stay separate from the 2025 screen',()=>{
  assert.deepEqual(screen(entries),{candidate:'confirm',later:false,recent:false})
  for(const g of Object.values(entries)){
    assert.equal(g.base.n,g.confirm.n+g.dip.n)
    for(const r of Object.values(g)){
      const final=r.calendar.reduce((v,p)=>v*(1+p/100),100)
      assert.ok(Math.abs(final-r.profit-100)<.00001)
    }
  }
})
const t=start9
const make=()=>Array.from({length:7},(_,i)=>{
  const slot=t+300+i*300
  return {slot,stamp:slot,received:slot+1,issued:t+2,decided:t+3,action:'take',
    uBid:100.02,uAsk:100.03,uStamp:t-300,uReceived:t-299,sBid:100,sAsk:100.01,sStamp:t,sReceived:t+1,bid:101+i,ask:101.01+i}
})
const get=(qs,delta)=>entryReport(new Map([[t,qs]]),t-100,t+delta)
test('pending price cannot count as a trade and checking never exposes future results',()=>{
  const q=make()
  assert.equal(get(q,-1).state,'scheduled')
  assert.equal(get(q,389).pending[0].state,'checking')
  assert.equal(get(q,390).pending[0].state,'accepted')
  assert.deepEqual(get(q,390),get(q.slice(0,1),390))
  assert.equal(get(q,2189).accounts.confirm.trades,0)
  const r=get(q,2190)
  assert.equal(r.closed,1)
  near(r.accounts.confirm.profit,200*(107/102.01-1)-.02-200*.08*25/(365*1440))
  near(r.accounts.confirm.monthly[0].net,r.accounts.confirm.profit)
  assert.equal(JSON.stringify(r).includes('sBid'),false)
})
test('late, misplaced and missing observations block the paired comparison',()=>{
  const q=make()
  q[0].sReceived=t+4
  assert.equal(get(q,2190).state,'missing')
  assert.equal(get(make().slice(1),2190).accounts,null)
  assert.equal(get(make().slice(0,6),2190).accounts,null)
  const skipped=make()
  skipped[0].sBid=102;skipped[0].sAsk=102.01
  const r=get(skipped,2190)
  assert.equal(r.accounts.confirm.trades,0)
  assert.equal(r.accounts.base.trades,1)
})
test('prior filters decide before a later price exists and first means first eligible signal',()=>{
  const a={...path(t),prev5:{bid:101,ask:102},prev30:{bid:97,ask:98}}
  const b={...a,slot:t+3600,prev5:a.prev30}
  assert.deepEqual(priorSubset([a,b],'first5'),[])
  assert.deepEqual(priorSubset([a,b],'first30'),[a])
  assert.deepEqual(priorSubset([a,b],'rise5'),[b])
  assert.throws(()=>priorSubset([path(t)],'rise5'))
})
test('pre-signal comparison is fixed before the +5 price and cannot see a favorable future',()=>{
  const q=make()
  assert.equal(get(q,4).pending[0].flat5,true)
  assert.equal(get(q,2190).accounts.flat5.profit,get(q,2190).accounts.base.profit)
  q[0].uBid=99;q[0].uAsk=99.01
  assert.equal(get(q,4).pending[0].flat5,false)
  assert.equal(get(q,2190).accounts.flat5.trades,0)
  q[0].uReceived=t+300
  assert.equal(get(q,2190).state,'missing')
})
import {prior} from './entry-evidence.mjs'
import {leveragePanel} from './panel.mjs'
test('complementary trades reconcile V7 counts, compounding and both fee levels',()=>{
  for(const [name,g] of Object.entries(prior)){
    for(const n of ['5','30']){
      const up=g['rise'+n],down=g['flat'+n]
      assert.equal(g.base.n,up.n+down.n)
      assert.equal(g.base.wins,up.wins+down.wins)
      for(const k of ['profit','stress'])assert.ok(Math.abs((1+up[k]/100)*(100+down[k])-100-g.base[k])<1e-5)
      g.base.calendar.forEach((r,i)=>assert.ok(Math.abs((1+up.calendar[i]/100)*(100+down.calendar[i])-100-r)<1e-5))
    }
    assert.deepEqual(g.base,entries[name].base)
  }
})
test('all reported months count once, skip time before launch, omitted results isolated',()=>{
  const full=[...prior.long.flat5.calendar.slice(0,-1),prior.recent.flat5.calendar[0]].sort((a,b)=>a-b)
  assert.equal(full.length,22)
  assert.equal(full.filter(v=>v>0).length,14)
  assert.equal(((full[10]+full[11])/2).toFixed(2),'0.14')
  const q=make()
  q[0].uBid=99;q[0].uAsk=99.01
  const r=entryReport(new Map([[t-3600,[]],[t,q]]),t-7200,t+2190)
  assert.equal(r.omitted.total,1)
  assert.equal(r.omitted.profitable,1)
  assert.equal(r.accounts.flat5.profit,0)
  near(r.omitted.net,r.accounts.base.profit)
  const html=leveragePanel({entry:r})
  assert.ok(html.includes('14 de 22')&&html.includes('V9 omitió 1'))
  assert.equal(html.match(/class="v8-grid paired"/g).length,24)
})
