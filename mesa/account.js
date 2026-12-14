const $=id=>document.getElementById(id)
const say=msg=>{$('status').textContent=msg}
let session=null,busy=false,armed=false,timer,deadline=0,expires
function stop(){
  clearTimeout(timer)
  armed=false
  $('pair').disabled=false
  $('arm').textContent='Activar una entrada de práctica'
}
function clearPreview(){$('approval').replaceChildren()}
function disconnect(){
  stop();clearTimeout(expires);session=null
  $('token').value=''
  for(const key of ['accounts','summary','trades','approval'])$(key).replaceChildren()
  $('linked').hidden=true;$('login').hidden=false;$('connect').textContent='Conectar cuenta'
  say('')
}
$('connect').onclick=()=>$('dialog').showModal()
$('close').onclick=()=>$('dialog').close()
$('dialog').onclose=()=>{disconnect()}
$('logout').onclick=disconnect
window.addEventListener('pagehide',disconnect)
$('pips').oninput=clearPreview
async function run(fn){
  if(busy)return
  busy=true
  const who=session
  for(const e of $('dialog').querySelectorAll('input,button,select'))if(!['close','logout'].includes(e.id))e.disabled=true
  say('Consultando OANDA…')
  try{await fn()}
  catch(e){
    if(session===who){stop();say(e.message)}
  }finally{
    busy=false
    for(const e of $('dialog').querySelectorAll('input,button,select'))e.disabled=armed&&e.id==='pair'
  }
}
async function api(action,extra={}){
  const who=session
  const result=await fetch('/mesa/broker',{method:'POST',credentials:'omit',redirect:'error',cache:'no-store',
    headers:{'Content-Type':'application/json'},body:JSON.stringify({...who,action,id:$('accounts').value,...extra}),
    signal:AbortSignal.timeout(30000)}).then(r=>r.json()).catch(()=>null)
  if(!who||who!==session)throw Error('Sesión terminada.')
  if(!result)throw Error('Respuesta incierta. Comprueba el estado en OANDA antes de repetir.')
  if(result.error)throw Error(result.error)
  return result
}
function element(tag,label){
  const node=document.createElement(tag);node.textContent=label;return node
}
async function account(note=''){
  clearPreview()
  $('summary').replaceChildren();$('trades').replaceChildren();$('risk').hidden=true
  const a=await api('account')
  const money=x=>Number(x).toLocaleString('es-EC',{maximumFractionDigits:2})+' '+a.currency
  $('summary').append(element('h3','Patrimonio · '+money(a.nav)),
    element('p','Saldo '+money(a.balance)+' · Margen usado '+money(a.margin)+' · P/G flotante '+money(a.pl)),
    element('p',a.trades.length+' operaciones abiertas · '+a.pending+' órdenes pendientes'))
  const uncovered=a.trades.filter(t=>!t.protected).length
  const exposure=+a.nav>0?(100*Number(a.margin)/Number(a.nav)).toFixed(1)+' %':'sin calcular'
  const risk=element('p','Margen utilizado sobre patrimonio · '+exposure+'. '+uncovered+' de '+a.trades.length+' operaciones sin stop. '+(uncovered?'Revisa las posiciones descubiertas.':''))
  risk.className=uncovered?'warn':'pos'
  $('summary').append(risk)
  for(const t of a.trades){
    $('summary').append(element('p','#'+t.id+' · '+t.instrument+' · '+t.units+' u. · '+money(t.pl)+(t.protected?' · Con stop':' · Sin stop')))
    if(t.eligible){
      $('risk').hidden=false
      const btn=element('button','Calcular stop · '+t.instrument+' #'+t.id)
      btn.onclick=()=>run(()=>preview(t.id))
      $('trades').append(btn)
    }
  }
  say(note||'Cuenta actualizada. '+(armed?'Agente de práctica activo.':''))
}
async function preview(trade){
  clearPreview()
  const pips=Number($('pips').value)
  const p=await api('preview',{trade,pips})
  const label=session.mode==='live'?'REAL':'PRÁCTICA'
  const description=label+' · '+$('accounts').value+' · '+p.instrument+' #'+trade+' · '+p.units+' u. · stop GTC a '+p.level
  const confirmBtn=element('button','Confirmar stop a '+p.level)
  confirmBtn.onclick=()=>run(async()=>{
    clearPreview()
    if(!window.confirm('¿Enviar a OANDA? '+description+'\nPuede cerrar la posición con pérdidas.')){say('Cancelado.');return}
    const result=await api('protect',{trade,pips,level:p.level,transaction:p.transaction,at:p.at,confirm:session.mode+'-STOP-'+trade})
    await account(result.message)
  })
  $('approval').append(element('p',description+' · Referencia '+p.ref+' · Válido 30 segundos.'),confirmBtn)
  say('Revisa el precio antes de confirmar.')
}
$('login').onsubmit=event=>{
  event.preventDefault()
  if(busy)return
  session={mode:$('mode').value,token:$('token').value.trim()}
  $('token').value=''
  const who=session
  run(async()=>{
    let ids
    try{
      ids=(await api('list')).ids
      if(!ids.length)throw Error('Sin cuentas v20 disponibles.')
    }catch(e){if(session===who){disconnect();say(e.message)}return}
    expires=setTimeout(()=>{disconnect();say('Sesión caducada.')},3600000)
    const real=session.mode==='live'
    $('environment').textContent=real?'OANDA · REAL':'OANDA · PRÁCTICA'
    $('practice').hidden=real;$('live').hidden=!real
    $('accounts').replaceChildren(...ids.map(id=>new Option(id,id)))
    $('login').hidden=true;$('linked').hidden=false
    $('connect').textContent='Mi cuenta'
    await account()
  })
}
$('accounts').onchange=()=>{stop();run(()=>account())}
$('sync').onclick=()=>run(()=>account())
function tick(){
  if(!armed||Date.now()>=deadline){stop();say('Sesión automática terminada.');return}
  if(busy){timer=setTimeout(tick,5000);return}
  run(async()=>{
    const result=await api('cycle',{pair:$('pair').value,confirm:'PRACTICE-ONCE'})
    if(!result.waiting){stop();say(result.message);await account(result.message);return}
    say(result.message+' Próxima revisión en 5 minutos.')
    timer=setTimeout(tick,300000)
  })
}
$('arm').onclick=()=>{
  if(armed){stop();say('Agente detenido.');return}
  if(session?.mode!=='practice'||!window.confirm('¿Autorizar una entrada automática de práctica de 100 unidades en '+$('pair').value+' con stop de 20 pips y objetivo de 40?'))return
  armed=true;deadline=Date.now()+3600000
  $('arm').textContent='Detener agente'
  $('pair').disabled=true;tick()
}