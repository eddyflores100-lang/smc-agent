import {runPaper30,collectorSlot} from './paper30.mjs';
// Optional call after current five-minute collectors have settled. Default off.
export async function maybePaper30(env,event,both,run=runPaper30){
 const slot=collectorSlot(event?.scheduledTime);
 if(slot===null||env.PAPER30_ENABLED!=='YES'||event.cron!=='*/5 * * * *'||slot%1800!==0||both?.[0]?.status!=='fulfilled')return {state:'inactive'};
 try{return await run(env.HISTORY,event)}catch{return {state:'paper_unavailable'}}
}
