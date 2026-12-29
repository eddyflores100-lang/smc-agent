import {pastOnly,compare,trialMin} from './gate.mjs'
export function balance(s){
  if(s.n<trialMin)return 'waiting'
  if(Math.abs(s.yes-s.actual)>.25*s.n)return 'bias'
  if(s.hits<=Math.max(s.actual,s.n-s.actual)||s.brier>=.25)return 'paused'
  return 'tracking'
}
// Independent abstention test. No rejected case disappears from the full benchmark.
export function safeguard(t,history,p){
  const past=pastOnly(t,history),s=compare(past,'up','v10')
  const state=balance(s)
  const eligible=state==='tracking'&&Math.max(p.up,1-p.up)>=.52
  return {state,eligible}
}
