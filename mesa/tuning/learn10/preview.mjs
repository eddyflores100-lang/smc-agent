// Synthetic UI states for layout checks only. Nothing is uploaded to the live collector.
import {DatabaseSync} from 'node:sqlite'
import {readFileSync} from 'node:fs'
import {capture,reportShadow} from '../shadow.mjs'
import {html} from '../page.mjs'
const s=new DatabaseSync(':memory:')
for(const path of ['../../schema.sql','../shadow.sql','../paper30.sql'])
  s.exec(readFileSync(new URL(path,import.meta.url),'utf8'))
const db={prepare:q=>({bind:(...b)=>({all:()=>({results:s.prepare(q).all(...b)}),run:()=>s.prepare(q).run(...b),q})}),
  batch:a=>a.map(q=>q.q.startsWith('SELECT')?q.all():q.run())}
const t=Date.parse('2026-12-21T13:00:00Z')/1000
const screens=[html(await reportShadow(db,t-10))]
for(let i=-48;i<=12;i++){
  const slot=t+i*300,bid=3010-i*.105+.15*Math.sin(i*.13)
  s.prepare('INSERT INTO spot_h1_ticks VALUES(?,?,?,?,?)').run(slot,slot+.125,slot+1,bid,bid+.2)
  if(i%6===0)await capture(db,{scheduledTime:slot*1000,cron:'*/5 * * * *'},()=>slot+4)
  if(i===-6||i===12)screens.push(html(await reportShadow(db,slot+10)))
}
process.stdout.write(JSON.stringify(screens))
