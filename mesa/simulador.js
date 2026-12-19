import {dailyTest,goldStudy} from './labview.js'
const byId=id=>document.getElementById(id)
const assets={XAUUSD:'Oro',BTCUSD:'Bitcoin',EURUSD:'EUR/USD',GBPUSD:'GBP/USD',NAS100:'Nasdaq'}
const requested=new URLSearchParams(location.search).get('s')
const key=Object.hasOwn(assets,requested)?requested:'XAUUSD'
let theme
try{theme=localStorage.getItem('smc.style')}catch{}
document.documentElement.dataset.style=theme==='light'||(theme!=='dark'&&matchMedia('(max-width:850px), (prefers-color-scheme: light)').matches)?'light':'dark'
byId('back').href='/mesa/inicio?s='+key
for(const [id,name] of Object.entries(assets)){
 const a=document.createElement('a')
 a.textContent=name;a.href='?s='+id
 if(key===id)a.setAttribute('aria-current','page')
 byId('markets').append(a)
}
const fusionReady=import('./fusion-ui.js').then(m=>m.renderFusion(byId('fusion'),key)).catch(()=>{byId('fusion').hidden=true})
const neuralReady=import('./neural-view.js').then(m=>m.showTrial(byId('neural'),key)).catch(()=>{byId('neural').textContent='No se pudo cargar el seguimiento neuronal.'})
const anchor=location.hash.slice(1)
if(['neural','original'].includes(anchor)){
  let moved=false
  const interrupted=()=>{moved=true}
  const events=['wheel','touchstart','keydown','pointerdown']
  for(const e of events)addEventListener(e,interrupted,{once:true,passive:true})
  Promise.all([fusionReady,neuralReady]).then(()=>{
    for(const e of events)removeEventListener(e,interrupted)
    if(!moved&&location.hash==='#'+anchor)byId(anchor).scrollIntoView({block:'start'})
  })
}
const box=byId('results')
try{
 const res=await fetch('/mesa/daily?s='+key)
 if(!res.ok)throw Error()
 const {daily,spot}=await res.json()
 const section=(id,caption,body)=>'<section class="og" id="'+id+'"><div class="summary">'+caption+'</div>'+body+'</section>'
 box.innerHTML=section('mainTest',key==='XAUUSD'?'FUTUROS · GC=F':assets[key].toUpperCase(),dailyTest(daily,true))+
   (key==='XAUUSD'?section('spot','ORO AL CONTADO · XAU/USD',goldStudy(spot)):'')
}catch{box.textContent='El histórico no está disponible en este momento.'}
