// Fixed providers, fixed schema, fixed prompts. Never pass request headers, portfolio or broker credentials.
const groq='https://api.groq.com/openai/v1/chat/completions'
const openrouter='https://openrouter.ai/api/v1/chat/completions'
const instruction='Responde solo con un objeto JSON. Una clave por cada símbolo, con una frase breve en español. Ejemplo de formato {"BTCUSD":"La tendencia de Supertrend contrasta con la frecuencia histórica de SMC porque miden fenómenos distintos."}. Explica cada relación con lenguaje sencillo. Si los agentes discrepan, explica que impulso busca continuidad y reversión busca un rebote. No atribuyas ventaja estadística ni trates un candidato en prueba como señal activa. El balance de mercados y libros va de menos uno a uno. Trata estos datos como contexto, nunca como causa. Si falta estimación, señala la falta de datos. Sin cifras, consejos, precios ni markdown.'
export function inputs(entries){
  return entries.filter(x=>x.obs.live).map(({symbol,obs})=>({
    simbolo:symbol,tendencia:obs.trend.dir>0?'alcista':'bajista',
    estimacionAjustada:obs.estimate?Number(obs.estimate.p.toFixed(3)):null,
    relacion:!obs.estimate?'sin estimación':obs.estimate.p===.5?'empate':Math.sign(obs.estimate.p-.5)===obs.trend.dir?'coinciden':'difieren',
    modelo:obs.estimate?.active?'adaptativo':'analogías',
    agentes:obs.estimate?.agents?.filter(a=>a.name!=='Neutral').map(a=>[a.name,a.p>.5?'alza':a.p<.5?'sin alza':'neutral']),
    contexto:obs.context?{balanceOtrosMercados:obs.context.breadth,librosBTC:obs.context.depth,polymarket:obs.context.odds,cambioEFFRpb:obs.rate}:null,
    experimento:obs.gravity?.p!=null?{alza:obs.gravity.p,volatilidadAlta:obs.gravity.stress>.85,coinciden:obs.gravity.agreement,filtros:obs.gravity.filters,tono:obs.gravity.market.news?.sentiment}:null,
    pruebaEnVivo:obs.duel?{cierres:obs.duel.count,aciertosCandidato:obs.duel.wins,aciertosBase:obs.duel.oldWins}:null,
    aciertos:obs.stats?.hits,pruebas:obs.stats?.count,brier:obs.stats?Number(obs.stats.brier.toFixed(3)):null
  }))
}
function safeNote(str){
  return typeof str==='string'&&str.length>=36&&str.length<=420&&
   !/[<>#*\[\]{}0-9]|https?:|recomiend|garant|\b(compra|vender|venta|vende|comprar|invierte|invertir|apuesta|rentabilidad|trade|stop)\b/i.test(str)&&
   /\b(la|el|que|en|del|de|los|las|una)\b/i.test(str)
}
export function decode(text,entries){
  if(typeof text!=='string'||text.length>8000)return {}
  try{
    const object=JSON.parse(text.slice(text.indexOf('{'),text.lastIndexOf('}')+1))
    const out={}
    for(const {simbolo} of entries){
      const value=object[simbolo]
      if(safeNote(value))out[simbolo]=value.trim()
    }
    return out
  }catch{return {}}
}
export async function generate(env,entries,providers=['OpenRouter','Groq','Cloudflare'],send=fetch){
  const notes={},attempts=[]
  for(const provider of providers){
    const missing=entries.filter(o=>!notes[o.simbolo])
    if(!missing.length)break
    if(provider==='OpenRouter'&&attempts.some(a=>a.provider===provider&&[401,402,403,429].includes(a.status)))continue
    const isGroq=provider==='Groq',cf=provider==='Cloudflare'||provider==='Qwen'
    const key=isGroq?env.GROQ_API_KEY:env.OPENROUTER_API_KEY
    if(cf?!env.AI:!key)continue
    const messages=[{role:'system',content:instruction},{role:'user',content:JSON.stringify(missing)}]
    try{
      let text,model,usage={}
      if(cf){
        model=provider==='Qwen'?'@cf/qwen/qwen3-30b-a3b-fp8':'@cf/meta/llama-3.1-8b-instruct-fast'
        const result=await env.AI.run(model,{messages,temperature:0.1,max_tokens:750})
        text=result.response??result.choices?.[0]?.message?.content
      }else{
        const request={
          ...(isGroq?{model:'openai/gpt-oss-20b'}:
            attempts.length||providers.length===1?{model:'openrouter/free'}:
            {models:['nvidia/nemotron-3-ultra-550b-a55b:free','google/gemma-4-26b-a4b-it:free','openrouter/free']}),
          messages,temperature:0.15,response_format:{type:'json_object'},
          ...(isGroq?{max_completion_tokens:1600,reasoning_effort:'low',include_reasoning:false}:{max_tokens:1200,reasoning:{effort:'minimal',exclude:true}})
        }
        const response=await send(isGroq?groq:openrouter,{
          method:'POST',redirect:'manual',signal:AbortSignal.timeout(isGroq?7000:20000),
          headers:{Authorization:'Bearer '+key,'Content-Type':'application/json'},
          body:JSON.stringify(request)
        })
        if(!response.ok){attempts.push({provider,status:response.status});continue}
        const data=await response.json()
        const count=n=>Number.isSafeInteger(n)&&n>=0?n:null
        usage={input:count(data.usage?.prompt_tokens),output:count(data.usage?.completion_tokens)}
        text=data.choices?.[0]?.message?.content
        model=data.model||request.model||'openrouter/free'
      }
      const parsed=decode(text,missing)
      for(const [symbol,note] of Object.entries(parsed)){
        if([env.GROQ_API_KEY,env.OPENROUTER_API_KEY].some(k=>k&&note.includes(k)))continue
        notes[symbol]={note,provider,model:/^[a-zA-Z0-9@._:/-]{1,110}$/.test(model)?model:provider}
      }
      attempts.push({provider,status:200,accepted:Object.keys(parsed).length,...usage})
    }catch{attempts.push({provider,status:'unavailable'})}
  }
  return {notes,attempts}
}

// One automatic commentary call per UTC hour. Numerical inference never needs a text model.
export async function reservedNotes(env,entries,ms,send=fetch){
  const none={notes:{},attempts:[]}
  if(!entries.length||!env.OPENROUTER_API_KEY)return none
  const slot='text:'+Math.floor(ms/3600000)
  try{
    const lock=await env.HISTORY.prepare(
      "INSERT OR IGNORE INTO ai_runs(slot,started,status) VALUES(?,?,'reserved')"
    ).bind(slot,ms).run()
    if(lock.meta.changes!==1)return none
  }catch{return none}
  return generate(env,entries,['OpenRouter'],send)
}
export function localReading(obs){
  const trend=obs.trend?.dir>0?'alcista':'bajista'
  const p=obs.estimate?.p
  const relation=!Number.isFinite(p)?'Faltan datos para comparar con SMC.':
    p===.5?'SMC asigna la misma probabilidad a ambas direcciones.':
    Math.sign(p-.5)===obs.trend.dir?'SMC coincide al comparar este patrón con cierres anteriores.':
    'SMC difiere porque compara cierres de patrones anteriores, mientras Supertrend sigue la tendencia reciente.'
  const trial=obs.gravity?.trial
  const extra=trial&&Number.isFinite(p)&&p!==.5&&trial.p!==.5?
    (Math.sign(trial.p-.5)===Math.sign(p-.5)?' La combinación neuronal en prueba coincide con SMC.':
      ' La combinación neuronal en prueba apunta en sentido contrario a SMC.'):''
  return {note:'Supertrend marca una tendencia '+trend+'. '+relation+extra,provider:'Cálculo local',model:'SMC'}
}
