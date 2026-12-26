// Local audit candidate. No fetch(), broker, orders, AI, subscriptions or external requests.
export const VERSION='paper30-v3';
export const PERIOD=1800;
export function collectorSlot(ms){return Number.isSafeInteger(ms)&&ms>=0?Math.floor(ms/300000)*300:null;}
export const MIN_TRAIN=30;
export const MAX_TRAIN=120;
const DEAD_BPS=0.5,MAX_SPREAD_BPS=4,MAX_FEATURE_BPS=200,MAX_TARGET_BPS=1000,MAX_PRED_BPS=100;
const direction=b=>b>DEAD_BPS?1:b< -DEAD_BPS?-1:0;
const finite=n=>typeof n==='number'&&Number.isFinite(n);
const bps=(a,b)=>(a/b-1)*10000;
const fmt=new Intl.DateTimeFormat('en-US',{timeZone:'America/New_York',weekday:'short',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
export function marketOpen(slot){
 const v=Object.fromEntries(fmt.formatToParts(new Date(slot*1000)).map(p=>[p.type,p.value]));
 const hour=Number(v.hour),minute=Number(v.minute);
 const t=hour*60+minute;
 if(v.weekday==='Sat')return false;
 if(v.weekday==='Sun')return t>=18*60;
 if(v.weekday==='Fri')return t<17*60;
 return t<17*60||t>=18*60;
}
export function vettedTick(row,slot,knownAt){
 if(!row||row.slot!==slot||!finite(row.stamp)||!finite(row.received)||!finite(row.bid)||!finite(row.ask)||
 row.bid<=0||row.ask<=row.bid||row.stamp<slot-35||row.stamp>slot+60||
 row.received<slot||row.received>slot+75||row.received>knownAt||row.stamp>row.received+2)return null;
 const mid=(row.bid+row.ask)/2,spread=(row.ask-row.bid)/mid*10000;
 if(!finite(mid)||!finite(spread)||spread>MAX_SPREAD_BPS)return null;
 return {mid,spread};
}
export function feature(current,prior){
 if(!current||!prior)return {reason:'missing_or_stale_quote'};
 const momentum=bps(current.mid,prior.mid);
 if(!finite(momentum)||Math.abs(momentum)>MAX_FEATURE_BPS)return {reason:'feature_outlier'};
 return {bucket:momentum>2?'up':momentum< -2?'down':'flat',momentum};
}
export function fitPast(samples,{slot,issued,bucket}){
 // Bounded online update uses only mature, immutable results; no current-slot target label, no lookahead.
 const eligible=samples.filter(x=>x.version===VERSION&&x.feature_bucket===bucket&&x.state==='resolved'&&
   finite(x.target)&&x.target<slot&&finite(x.evaluated)&&x.evaluated>=x.target&&x.evaluated<=issued&&
   finite(x.return_bps)&&Math.abs(x.return_bps)<=MAX_TARGET_BPS).sort((a,b)=>b.target-a.target);
 const seen=new Set();const kept=eligible.filter(x=>{if(seen.has(x.target))return false;seen.add(x.target);return true}).slice(0,MAX_TRAIN);
 const n=kept.length;
 if(n<MIN_TRAIN)return {n,p:null,delta:null,state:'warmup'};
 const up=kept.filter(x=>x.return_bps>DEAD_BPS).length;
 // Smoothed probability of >0.5bps rise; predict mean historical bps, fixed clipping rules.
 const p=(up+1)/(n+2);
 const mean=kept.reduce((s,x)=>s+x.return_bps,0)/n;
 const delta=Math.max(-MAX_PRED_BPS,Math.min(MAX_PRED_BPS,mean));
 return {n,p,delta,state:p>=0.60||p<=0.40?'candidate':'uncertain'};
}
export function makeForecast(slot,issued,current,prior,samples){
 const base={slot,issued,target:slot+PERIOD,version:VERSION};
 if(!Number.isSafeInteger(slot)||slot%PERIOD!==0||!Number.isSafeInteger(issued)||issued<slot||issued>slot+90)return {audit:{...base,state:'skipped',reason:'missed_issue_window'}};
 if(!marketOpen(slot)||!marketOpen(slot+PERIOD))return {audit:{...base,state:'skipped',reason:'market_session_closed_or_break'}};
 const q=vettedTick(current,slot,issued),prev=vettedTick(prior,slot-PERIOD,issued);
 const f=feature(q,prev);
 if(f.reason)return {audit:{...base,state:'skipped',reason:f.reason}};
 const m=fitPast(samples,{slot,issued,bucket:f.bucket});
 const predicted=m.delta===null?null:q.mid*(1+m.delta/10000);
 return {audit:{...base,state:'recorded',reason:m.state},forecast:{...base,feature_bucket:f.bucket,base:q.mid,spread_bps:q.spread,momentum30_bps:f.momentum,trained_n:m.n,predicted,p_up:m.p,direction:m.delta===null?null:direction(m.delta),state:m.state}};
}
export function evaluate(fc,tick,now){
 if(!fc||!finite(now)||now<fc.target)return null;
 const q=vettedTick(tick,fc.target,now);
 const excluded=reason=>({slot:fc.slot,target:fc.target,evaluated:now,state:'excluded',reason,actual:null,return_bps:null,actual_direction:null,actual_up:null,absolute_error:null,baseline_absolute_error:null,directional_error:null,brier:null});
 if(!q)return now>fc.target+90?excluded('missing_or_invalid_target_quote'):null;
 if(!finite(fc.issued)||fc.issued>=fc.target||fc.issued>q.received||!finite(fc.base)||fc.base<=0)return excluded('timing_or_base_invalid');
 const ret=bps(q.mid,fc.base);
 if(!finite(ret)||Math.abs(ret)>MAX_TARGET_BPS)return excluded('target_outlier');
 const actualDir=direction(ret),up=Number(ret>DEAD_BPS);
 return {slot:fc.slot,target:fc.target,evaluated:now,state:'resolved',reason:'exact_future_slot',actual:q.mid,return_bps:ret,actual_direction:actualDir,actual_up:up,
   absolute_error:finite(fc.predicted)?Math.abs(fc.predicted-q.mid):null,baseline_absolute_error:Math.abs(fc.base-q.mid),
   directional_error:finite(fc.direction)?Number(fc.direction!==actualDir):null,brier:finite(fc.p_up)?(fc.p_up-up)**2:null};
}
const stmt=(db,sql,...values)=>db.prepare(sql).bind(...values);
const fields=(o,keys)=>keys.map(k=>o[k]??null);
const A=['slot','issued','version','state','reason'];
const F=['slot','issued','target','version','feature_bucket','base','spread_bps','momentum30_bps','trained_n','predicted','p_up','direction','state'];
const R=['slot','target','evaluated','state','reason','actual','return_bps','actual_direction','actual_up','absolute_error','baseline_absolute_error','directional_error','brier'];
const insert=(db,table,keys,o)=>stmt(db,`INSERT OR IGNORE INTO ${table} (${keys.join(',')}) VALUES (${keys.map(()=>'?').join(',')})`,...fields(o,keys));
async function readTick(db,slot){return stmt(db,'SELECT slot,stamp,received,bid,ask FROM spot_h1_ticks WHERE slot=?',slot).first()}
export async function runPaper30(db,event,clock=()=>Math.floor(Date.now()/1000)){
 // Called only after the existing five-minute spot collector; no additional quote retrieval.
 const slot=collectorSlot(event.scheduledTime);
 if(!Number.isSafeInteger(slot)||slot%PERIOD!==0)return {state:'not_due'};
 const now=clock();if(now<slot)return {state:'clock_before_slot'};
 // Mature only exact-target observations and record (never replace) excluded gaps.
 const pending=(await stmt(db,'SELECT f.* FROM paper30_pending p JOIN paper30_forecasts f ON f.slot=p.slot WHERE p.target<=? ORDER BY p.target LIMIT 4',slot).all()).results;
 const evaluations=[];
 for(const fc of pending){const result=evaluate(fc,await readTick(db,fc.target),now);if(result)evaluations.push(insert(db,'paper30_results',R,result))}
 if(evaluations.length)await db.batch(evaluations);
 if(await stmt(db,'SELECT state FROM paper30_audit WHERE slot=?',slot).first())return {state:'already_logged'};
 // No market/inference claim if original data are stale. Late invocations cannot backfill predictions.
 if(now>slot+90){await insert(db,'paper30_audit',A,{slot,issued:now,version:VERSION,state:'skipped',reason:'missed_issue_window'}).run();return {state:'skipped',reason:'missed_issue_window'}}
 const [current,prior]=await Promise.all([readTick(db,slot),readTick(db,slot-PERIOD)]);
 const input=feature(vettedTick(current,slot,now),vettedTick(prior,slot-PERIOD,now));
 const samples=input.bucket?(await stmt(db,`WITH recent AS MATERIALIZED (SELECT slot,version,feature_bucket,target FROM paper30_forecasts WHERE version=? AND feature_bucket=? AND target<? ORDER BY target DESC LIMIT ?)
 SELECT f.version,f.feature_bucket,f.target,r.evaluated,r.state,r.return_bps FROM recent f JOIN paper30_results r ON r.slot=f.slot
 WHERE r.evaluated<=? AND r.state='resolved' ORDER BY f.target DESC`,VERSION,input.bucket,slot,MAX_TRAIN,now).all()).results:[];
 // Recheck clock after reads; never issue retrospectively.
 const issued=clock(),result=makeForecast(slot,issued,current,prior,samples);
 const batch=[insert(db,'paper30_audit',A,result.audit)];
 if(result.forecast){const f=result.forecast;batch.push(stmt(db,`INSERT OR IGNORE INTO paper30_forecasts (${F.join(',')}) SELECT ${F.map(()=>'?').join(',')} WHERE EXISTS(SELECT 1 FROM paper30_audit WHERE slot=? AND issued=? AND state='recorded' AND version=?)`,...fields(f,F),f.slot,f.issued,f.version));}
 await db.batch(batch);
 return {state:result.audit.state,reason:result.audit.reason,version:VERSION};
}
export async function readMetrics(db,from,to){
 // Compare candidate vs baseline only over identical resolved rows with a real candidate prediction.
 return (await stmt(db,`SELECT COUNT(*) AS n, SUM(r.absolute_error) AS candidate_abs_sum,
 SUM(r.baseline_absolute_error) AS baseline_abs_sum, SUM(r.directional_error) AS directional_errors,
 SUM(r.brier) AS brier_sum, SUM(CASE WHEN r.actual_direction<>0 THEN 1 ELSE 0 END) AS baseline_directional_errors, SUM(0.25) AS baseline_brier_sum FROM paper30_forecasts f JOIN paper30_results r ON r.slot=f.slot
 WHERE f.version=? AND f.slot>=? AND f.slot<? AND r.state='resolved'
 AND f.predicted IS NOT NULL AND r.absolute_error IS NOT NULL`,VERSION,from,to).first());
}
