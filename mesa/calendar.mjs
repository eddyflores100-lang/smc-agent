// BLS 2027 monthly calendars and the Federal Reserve's tentative 2027 meeting schedule.
// Checked 2026-12-19. Eastern clock times converted via America/New_York.
const calendar=[[1799415000,"empsit","01"],[1799847000,"cpi","01"],[1801076400,"fomc","01"],[1801834200,"empsit","02"],[1802352600,"cpi","02"],[1804253400,"empsit","03"],[1804685400,"cpi","03"],[1805306400,"fomc","03"],[1806669000,"empsit","04"],[1807619400,"cpi","04"],[1808935200,"fomc","04"],[1809693000,"empsit","05"],[1810125000,"cpi","05"],[1812112200,"empsit","06"],[1812564000,"fomc","06"],[1812630600,"cpi","06"],[1814531400,"empsit","07"],[1815568200,"cpi","07"],[1816797600,"fomc","07"],[1817555400,"empsit","08"],[1817987400,"cpi","08"],[1819974600,"empsit","09"],[1820925000,"cpi","09"],[1821031200,"fomc","09"],[1822998600,"empsit","10"],[1823517000,"cpi","10"],[1824660000,"fomc","10"],[1825417800,"empsit","11"],[1825853400,"cpi","11"],[1827840600,"empsit","12"],[1828292400,"fomc","12"],[1828445400,"cpi","12"]]
export const eventNames={cpi:'Inflación de EE. UU. (IPC)',empsit:'Empleo de EE. UU.',fomc:'Decisión de la Reserva Federal'}
export const events=calendar.map(([at,category,month])=>({
  at,category,title:eventNames[category],
  url:category==='fomc'?'https://www.federalreserve.gov/newsevents/pressreleases/monetary20250905a.htm':
    'https://www.bls.gov/schedule/2027/'+month+'_sched_list.htm'
}))
export function agenda(now){
  const upcoming=events.filter(x=>x.at>now)
  const active=events.find(e=>now>=e.at-3600&&now<e.at+3600)??null
  return {checked:'2026-12-19',upcoming,active}
}
export function eventAt(slot){
  return events.find(x=>x.at>=slot&&x.at<slot+3600)??null
}
const iso=t=>new Date(t*1000).toISOString().replace(/[-:]/g,'').replace('.000Z','Z')
export function eventFile(reminder=false){
  const lines=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//AliceLabs//Oro//ES','CALSCALE:GREGORIAN']
  for(const event of events){
    lines.push('BEGIN:VEVENT','UID:xau-hour-'+event.at+'@smc.utalabs.tech','DTSTAMP:20261219T220000Z',
      'DTSTART:'+iso(event.at),'SUMMARY:'+event.title,'STATUS:TENTATIVE','URL:'+event.url)
    if(reminder)lines.push('BEGIN:VALARM','ACTION:DISPLAY','TRIGGER:-PT15M','DESCRIPTION:'+event.title,'END:VALARM')
    lines.push('END:VEVENT')
  }
  lines.push('END:VCALENDAR')
  return lines.map(x=>x.replace(/(.{70})(?=.)/g,'$1\r\n ')).join('\r\n')+'\r\n'
}
