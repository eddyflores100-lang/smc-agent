// Exploratory pre-signal filters, intentionally separate from the +5 confirmation experiment.
export const priorModes=['base','daily','rise5','rise30','first5','first30','flat5','flat30']
export function priorSubset(paths,mode){
  if(!priorModes.includes(mode))throw Error('Invalid mode')
  const selected=[]
  let previous=-Infinity
  for(const p of paths){
    if(!Number.isSafeInteger(p.slot)||p.slot<=previous)throw Error('Sequence')
    if(p.action==='skip')continue
    const first=Math.floor(p.slot/86400)!==Math.floor(previous/86400)
    previous=p.slot
    if(!first&&(mode==='daily'||mode.startsWith('first')))continue
    if(mode!=='base'&&mode!=='daily'){
      const before=mode.endsWith('5')?p.prev5:p.prev30
      if(![before,p.signal].every(q=>Number.isFinite(q?.ask)&&Number.isFinite(q?.bid)&&q.ask>q.bid&&q.bid>0))throw Error('No valid observation')
      const rose=p.signal.ask+p.signal.bid>before.ask+before.bid
      if(mode.startsWith('flat')?rose:!rose)continue
    }
    selected.push(p)
  }
  return selected
}
