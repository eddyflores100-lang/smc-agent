const $=id=>document.getElementById(id)
const el=$('chart'),c=el.getContext('2d')
let state=null,offset=0,count=0,hover=null,drag=null,step=8,kind='candles',showRef=true,showSMC=true
const date=timestamp=>new Date(timestamp*1000).toLocaleTimeString('es-EC',{timeZone:'America/Guayaquil',hour:'2-digit',minute:'2-digit',hour12:false})
const day=timestamp=>new Date(timestamp*1000).toLocaleDateString('es-EC',{timeZone:'America/Guayaquil',day:'2-digit',month:'short'})
const bound=(n,l,h)=>Math.min(h,Math.max(n,l))
function path(points,color,width=1,dash=[]){
  c.beginPath();c.setLineDash(dash);c.strokeStyle=color;c.lineWidth=width
  points.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y))
  c.stroke();c.setLineDash([])
}
function text(t,x,y,color,align='left'){
  c.fillStyle=color;c.textAlign=align;c.textBaseline='middle';c.fillText(t,x,y)
}
function draw(){
  const w=el.clientWidth,h=el.clientHeight,scale=Math.min(3,devicePixelRatio||1)
  el.width=Math.round(w*scale);el.height=Math.round(h*scale);c.scale(scale,scale)
  $('tip').hidden=true
  if(!state||!w||!h)return
  const {data,comparison,tf,format}=state
  const all=data.candles
  const total=Math.min(all.length,count||Math.round(bound(w/8.6,29,115)))
  offset=bound(offset,0,all.length-total)
  const bars=all.slice(all.length-total-offset,all.length-offset)
  const last=bars.at(-1)
  const ref=showRef&&tf==='1h'?new Map(comparison?.line?.map(([t,v])=>[t,v])):new Map()
  const estimate=showSMC&&tf==='1h'&&!offset&&comparison?.live?comparison.estimate:null
  const axis=w<450?66:85,edge=w-axis,top=19,bottom=h-35
  step=(edge-8)/(total+(estimate?3:0))
  const x=i=>6+(i+.5)*step
  const levels=bars.flatMap(b=>[b.high,b.low,ref.get(b.time)]).filter(Number.isFinite)
  if(estimate)levels.push(estimate.median,comparison.price)
  const high=Math.max(...levels),low=Math.min(...levels)
  const span=high-low||high*.0005
  const y=v=>bottom-(v-low)/span*(bottom-top)
  c.font=(w<450?'11':'12')+'px system-ui'
  const accent=(offset?last.close>=bars[0].close:data.changePct>=0)?'#59e6c2':'#ff7888'
  for(let i=0;i<=4;i++){
    const v=low+span*i/4
    path([[0,y(v)],[edge,y(v)]],'#213041',1,[3,4])
    if(Math.abs(y(last.close)-y(v))>20)text(format(v),w-4,y(v),'#95a7be','right')
  }
  const ticks=w<440?3:5
  for(let i=0;i<ticks;i++){
    const idx=Math.round(i*(total-1)/(ticks-1)),bar=bars[idx]
    const label=(tf==='4h'||(tf==='1h'&&total>58))?(w>=580?day(bar.time)+' · '+date(bar.time):day(bar.time)):date(bar.time)
    path([[x(idx),top],[x(idx),bottom]],'#1b2939')
    text(label,x(idx),h-11,'#95a7be',!i?'left':i===ticks-1?'right':'center')
  }
  if(kind==='area'){
    const points=bars.map((b,i)=>[x(i),y(b.close)])
    path(points,accent,2)
    c.lineTo(x(total-1),bottom+10);c.lineTo(x(0),bottom+10);c.closePath()
    const grad=c.createLinearGradient(0,top,0,bottom+10)
    grad.addColorStop(0,accent+'48');grad.addColorStop(1,accent+'00')
    c.fillStyle=grad;c.fill()
  }else bars.forEach((b,i)=>{
    const col=b.close>=b.open?'#4bdfbb':'#ff7485'
    path([[x(i),y(b.high)],[x(i),y(b.low)]],col,1.25)
    c.fillStyle=col;c.fillRect(x(i)-step*.32,Math.min(y(b.open),y(b.close)),step*.64,Math.max(1.5,Math.abs(y(b.open)-y(b.close))))
  })
  for(let i=1;i<total;i++){
    const a=ref.get(bars[i-1].time),b=ref.get(bars[i].time)
    if(Number.isFinite(a)&&Number.isFinite(b))path([[x(i-1),y(a)],[x(i),y(b)]],'#b49aff',1.8)
  }
  if(estimate){
    const xx=edge-7,yy=y(estimate.median)
    path([[x(total-2),y(comparison.price)],[xx,yy]],'#59e6c2',2,[4,3])
    c.beginPath();c.arc(xx,yy,4,0,2*Math.PI);c.fillStyle='#59e6c2';c.fill()
  }
  path([[0,y(last.close)],[edge,y(last.close)]],accent+'a0',1,[4,4])
  c.fillStyle=accent;c.beginPath();c.roundRect(edge+1,y(last.close)-11,axis-1,22,4);c.fill()
  text(format(last.close),edge+axis/2,y(last.close),'#071b20','center')
  if(hover!==null){
    const idx=bound(Math.floor((hover-6)/step),0,total-1),b=bars[idx]
    path([[x(idx),top],[x(idx),bottom]],'#d2e4f5',1,[3,4])
    path([[0,y(b.close)],[edge,y(b.close)]],'#d2e4f5',1,[3,4])
    $('tip').textContent=day(b.time)+' '+date(b.time)+' · Apertura '+format(b.open)+' · Máx. '+format(b.high)+' · Mín. '+format(b.low)+' · Cierre '+format(b.close)
    $('tip').style.top=y(b.close)<h/2?'auto':'4px'
    $('tip').style.bottom=y(b.close)<h/2?'35px':'auto'
    $('tip').hidden=false
  }
}
function move(n){offset+=n;hover=null;draw()}
function zoom(amount){count=bound(Math.round((count||bound(el.clientWidth/8.6,29,115))*amount),14,180);draw()}
$('minus').onclick=()=>zoom(1.3)
$('plus').onclick=()=>zoom(.75)
$('reset').onclick=()=>{offset=count=0;hover=null;draw()}
for(const name of ['area','candles'])$(name).onclick=()=>{
  kind=name
  for(const m of ['area','candles'])$(m).setAttribute('aria-pressed',m===kind)
  draw()
}
$('trend').onclick=()=>{$('trend').setAttribute('aria-pressed',showRef=!showRef);draw()}
$('projection').onclick=()=>{$('projection').setAttribute('aria-pressed',showSMC=!showSMC);draw()}
$('expand').onclick=()=>{document.body.classList.toggle('wide');draw()}
document.addEventListener('keydown',e=>{if(e.key==='Escape')document.body.classList.remove('wide')})
el.onpointerdown=e=>{
  drag={x:e.clientX,offset};el.setPointerCapture(e.pointerId)
  hover=e.clientX-el.getBoundingClientRect().left;draw()
}
el.onpointermove=e=>{
  if(drag&&Math.abs(e.clientX-drag.x)>6){offset=drag.offset+Math.round((e.clientX-drag.x)/step);hover=null}
  else hover=e.clientX-el.getBoundingClientRect().left
  draw()
}
el.onpointerup=()=>drag=null
el.onpointercancel=el.onpointerleave=()=>{drag=null;hover=null;draw()}
el.onkeydown=e=>{if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();move(e.key==='ArrowLeft'?4:-4)}}
new ResizeObserver(draw).observe(el)
export function renderChart(s){
  if(!s||state?.tf!==s.tf||state?.data.symbol!==s.data.symbol){offset=count=0;hover=null}
  state=s
  const enabled=s?.tf==='1h'
  $('trend').hidden=$('projection').hidden=!enabled
  $('trend').disabled=!s?.comparison?.line
  $('projection').disabled=!s?.comparison?.estimate
  draw()
}