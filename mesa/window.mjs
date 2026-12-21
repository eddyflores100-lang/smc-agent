// Independent observations at the 5 and 65 minute collection slots, in UTC seconds.
export const ENTRY=300, EXIT=3900
const validPrice=(bid,ask)=>Number.isFinite(bid)&&bid>0&&Number.isFinite(ask)&&ask>bid
export function delayedResult(r,now){
  if(r.side==null)return 'incomplete'
  if(r.side===0)return 'pass'
  const {slot,issued,stamp,bid,ask,closeStamp,endBid,endAsk}=r
  if(![-1,1].includes(r.side)||!Number.isSafeInteger(slot)||slot%3600||!Number.isSafeInteger(issued)||
    issued<slot||issued>slot+90||!Number.isFinite(now))return 'missing'
  // Never substitute a nearby tick. Allow 90 seconds for a scheduled observation.
  if(now<slot+ENTRY)return 'pending'
  if(!Number.isFinite(stamp)||stamp>now)return now<slot+ENTRY+90?'pending':'missing'
  if(!validPrice(bid,ask)||stamp<=issued||Math.abs(stamp-slot-ENTRY)>90)return 'missing'
  if(now<slot+EXIT)return 'pending'
  if(!Number.isFinite(closeStamp)||closeStamp>now)return now<slot+EXIT+90?'pending':'missing'
  if(!validPrice(endBid,endAsk)||Math.abs(closeStamp-slot-EXIT)>90||Math.abs(closeStamp-stamp-3600)>90)return 'missing'
  const change=Math.round((endBid+endAsk)*1e8)-Math.round((bid+ask)*1e8)
  if(!change)return 'flat'
  return Math.sign(change)===r.side?'hit':'miss'
}
