import {markets,lesson,answer,verdict,percent,localTime} from './guide-core.js'
const by=id=>document.getElementById(id)
const launch=by('easyLaunch')
const page=by('neural')?'sim':by('grafico')?'main':'report'
const initial=new URLSearchParams(location.search)
const storageKey='alicelabs.guide.v2.'+page
let step=0
try{step=Math.max(0,Math.min(5,parseInt(localStorage.getItem(storageKey),10)||0))}catch{}
const save=()=>{try{localStorage.setItem(storageKey,String(step))}catch{}}
function symbol(){
  const value=by('ticker')?.textContent?.trim() || new URLSearchParams(location.search).get('s') || initial.get('s')
  return Object.hasOwn(markets,value)?value:page==='sim'?'XAUUSD':'BTCUSD'
}

const sheet=document.createElement('dialog')
sheet.id='easyGuide'
sheet.setAttribute('aria-labelledby','egHeading')
sheet.innerHTML=`
  <div class="eg-head">
    <div class="eg-avatar" aria-hidden="true"><svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M16 10V6m-1-2h2M3 16v5m26-5v5"/><rect x="6" y="9" width="20" height="18" rx="6"/><path d="M12 15v2m8-2v2m-7 5q3 2 6 0"/></svg></div>
    <div><b>Alicia</b><small id="egContext"></small></div>
    <button id="egClose" type="button" aria-label="Cerrar guía">×</button>
  </div>
  <div class="eg-flow">
    <div class="eg-progress"><span id="egCount"></span><progress id="egProgress" max="6" value="1" aria-label="Progreso de la guía"></progress></div>
    <h2 id="egHeading" tabindex="-1"></h2>
    <p id="egIntro"></p>
    <button id="egShow" type="button"></button>
    <div id="egDemo" hidden>
      <div class="eg-date" id="egDate"></div>
      <div id="egPrompt"></div>
      <div id="egChoices"><button type="button" id="egUp">↗ Subió</button><button type="button" id="egDown">↘ Bajó</button></div>
      <div id="egFeedback" role="status"></div>
      <button id="egMore" type="button" hidden>Probar con otra hora</button>
    </div>
    <a id="egGo" hidden></a>
    <div class="eg-chat">
      <b>Pregúntame</b>
      <div id="egPrompts"></div>
      <div id="egReply" aria-live="polite" hidden></div>
      <form id="egAsk" autocomplete="off">
        <input aria-label="Pregunta a Alicia" id="egText" type="text" maxlength="180" placeholder="¿Qué es una vela?" autocomplete="off" required>
        <button aria-label="Enviar pregunta" type="submit">↑</button>
      </form>
      <small>Respuestas locales · No escribas claves ni datos personales.</small>
    </div>
  </div>
  <div class="eg-nav">
    <button type="button" id="egReset" aria-label="Reiniciar guía" title="Reiniciar guía">↺</button>
    <button type="button" id="egPrev">Atrás</button>
    <button type="button" id="egNext">Siguiente →</button>
  </div>`
document.body.append(sheet)
const resume=document.createElement('div')
resume.id='egResume'
resume.hidden=true
resume.innerHTML='<button type="button"></button><button type="button" aria-label="Ocultar recordatorio">×</button>'
document.body.append(resume)
let mark,example,seq=0,lastSample=-1
const points=()=>lesson(page,symbol())
const text=(id,v)=>{by(id).textContent=v}
function clearMark(){
  mark?.classList.remove('eg-marker')
  mark=null
  resume.hidden=true
}
function item(node,value,cls){
  const el=document.createElement('div')
  el.className=cls
  el.textContent=value
  node.append(el)
}
async function newExample(){
  const turn=++seq
  example=null
  by('egChoices').hidden=true
  by('egMore').hidden=true
  text('egFeedback','')
  text('egDate','Buscando una hora verificada…')
  text('egPrompt','')
  try{
    const {examples}=await import('./review-data.js')
    if(turn!==seq||step!==3)return
    const i=(lastSample+1+Math.floor(Math.random()*(examples.length-1)))%examples.length
    lastSample=i
    example=examples[i]
    text('egDate',localTime(example[0])+' · Quito')
    text('egPrompt','El modelo original estimó '+percent(example[1]/1e6)+' de subida. ¿Cómo terminó esa hora?')
    by('egChoices').hidden=false
  }catch{
    if(turn===seq)text('egDate','Ejemplos no disponibles ahora. Puedes seguir con la guía.')
  }
}
function reveal(choice){
  const result=verdict(example,choice)
  if(!result)return
  by('egChoices').hidden=true
  const feedback=by('egFeedback')
  item(feedback,(result.hit?'Acertaste.':'Esta vez fue al revés.')+' El oro '+result.actual+'.','eg-result')
  result.forecasts.forEach((f,i)=>item(feedback,['Original','Redes','Ajuste mensual'][i]+' · '+percent(f.p)+' de subida · '+(f.hit?'acertó':'falló'),'eg-vote'))
  item(feedback,'La combinación conserva la decisión original cuando se activa el filtro. Este caso es uno de los 690 históricos.','eg-reason')
  by('egMore').hidden=false
  by('egMore').focus({preventScroll:true})
  feedback.scrollIntoView({block:'nearest'})
}
function render(){
  seq++
  const s=symbol(),steps=points(),current=steps[step]
  save()
  text('egContext','Guía fácil · '+markets[s])
  text('egCount','Paso '+(step+1)+' de '+steps.length)
  by('egProgress').value=step+1
  text('egHeading',current.title)
  text('egIntro',current.body)
  by('egPrev').disabled=!step
  text('egNext',step===steps.length-1?'Terminar ✓':'Siguiente →')
  by('egShow').hidden=!by(current.target)
  text('egShow',current.action?current.action+' ↗':'')
  by('egDemo').hidden=!current.quiz
  by('egGo').hidden=step!==steps.length-1
  by('egGo').href=page==='sim'?'/mesa/inicio?s='+s:'/mesa/simulador.html?s='+s
  text('egGo',page==='sim'?'Volver al gráfico ↗':'Ir al simulador ↗')
  if(current.quiz)newExample()
  const quick=by('egPrompts')
  quick.replaceChildren()
  for(const q of [step===1?'¿Qué es una vela?':s==='XAUUSD'?(page==='sim'?'¿Datos nuevos?':'¿53 % o 48 %?'):'¿Cómo funciona?', '¿Cuánto acertó?', '¿Sin señal?']){
    const b=document.createElement('button')
    b.type='button'
    b.textContent=q
    b.onclick=()=>ask(q)
    quick.append(b)
  }
  by('egReply').hidden=true
  text('egReply','')
  by('egText').value=''
  sheet.querySelector('.eg-flow').scrollTop=0
  if(sheet.open)by('egHeading').focus({preventScroll:true})
}
function openGuide(){
  clearMark()
  if(!sheet.open)sheet.showModal()
  render()
}
function closeGuide(){
  seq++
  questionId++
  sheet.close()
  clearMark()
  by('egText').value=''
  launch.focus({preventScroll:true})
}
let questionId=0
async function ask(value){
  const q=value.trim()
  if(!q)return
  const id=++questionId,when=step,s=symbol()
  by('egText').value=''
  by('egReply').hidden=false
  let reply=answer(q,{symbol:s})
  const display=()=>{
    if(questionId!==id||when!==step||!sheet.open)return
    text('egReply',reply)
    by('egReply').scrollIntoView({block:'nearest'})
  }
  display()
  // Only a whitelisted asset is sent. Never send chat text or account data.
  if(reply.startsWith('Busca «Prueba en vivo»')){
    try{
      const res=await fetch('/mesa/neural?s='+s,{credentials:'omit',signal:AbortSignal.timeout(6500)})
      if(!res.ok)return
      reply=answer(q,{symbol:s,control:(await res.json()).live?.recentControl})
      display()
    }catch{}
  }
}
launch.onclick=openGuide
by('egClose').onclick=closeGuide
sheet.addEventListener('cancel',e=>{e.preventDefault();closeGuide()})
by('egAsk').onsubmit=e=>{e.preventDefault();ask(by('egText').value)}
by('egUp').onclick=()=>reveal(1)
by('egDown').onclick=()=>reveal(0)
by('egMore').onclick=newExample
by('egReset').onclick=()=>{step=0;render()}
by('egPrev').onclick=()=>{step=Math.max(0,step-1);render()}
by('egNext').onclick=()=>{
  if(step===points().length-1){step=0;save();closeGuide();return}
  step++;render()
}
by('egShow').onclick=()=>{
  const target=by(points()[step].target)
  if(!target)return
  sheet.close()
  mark=target
  mark.classList.add('eg-marker')
  mark.scrollIntoView({block:'start'})
  resume.hidden=false
  resume.firstElementChild.textContent='Volver a Alicia · Paso '+(step+1)
  resume.firstElementChild.focus({preventScroll:true})
}
resume.firstElementChild.onclick=openGuide
resume.lastElementChild.onclick=clearMark
if(initial.get('guia')==='1'||initial.get('guia')==='practica'){
  step=initial.get('guia')==='practica'?3:0
  setTimeout(openGuide,60)
}
