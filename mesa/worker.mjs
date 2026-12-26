import {capture} from './tuning/shadow.mjs'
import {tuningResponse} from './tuning/page.mjs'
import {maybePaper30} from './integration.mjs'
import {dashboard,recordFlow,exportFlow,exchangeHours} from './flow-market.mjs'
import {livePanel,recordSpotHour,archive,archiveCSV} from './radar.mjs'
import {eventFile} from './calendar.mjs'
import {trialReport} from './gravity.mjs'
import {spotRecord,spotStats} from './spot.mjs'
import {findSession,replayData} from './streams.mjs'
import {widget} from './tv.mjs'
import {comparison,recordAll,ensureHour,attachReading} from './compare.mjs'
import {assets,report} from './feeds.mjs'
import {Guard,broker} from './broker.mjs'
import files from './bundle.mjs'
const origin='https://smc.utalabs.tech'
const security={'Cache-Control':'private, no-store, no-transform','X-Content-Type-Options':'nosniff','X-Frame-Options':'DENY',
  'Referrer-Policy':'no-referrer','Cross-Origin-Resource-Policy':'same-origin',
  'Content-Security-Policy':"default-src 'none'; base-uri 'none'; script-src 'self'; worker-src 'self'; manifest-src 'self'; style-src 'self' 'unsafe-inline'; frame-src https://smc-insights.eddyflores100.workers.dev; connect-src 'self'; img-src 'self'; form-action 'none'; frame-ancestors 'none'"}
const json=(object,status=200)=>Response.json(object,{status,headers:security})
const download=(content,mime,name)=>new Response(content,{headers:{...security,
  'Content-Type':mime+'; charset=utf-8','Content-Disposition':'attachment; filename="'+name+'"'}})
export default {
  async scheduled(event,env){
    if(event.cron==='*/5 * * * *'){
      const both=await Promise.allSettled([recordSpotHour(env,event),recordFlow(env,event)])
      const paper=await maybePaper30(env,event,both)
      if(paper.state==='paper_unavailable')console.error('Paper30 audit unavailable')
      if(env.XAU_SHADOW_ENABLED==='YES'&&both[0].status==='fulfilled'){
        try{await capture(env.HISTORY,event)}catch{console.error('XAU shadow capture unavailable')}
      }
      if(both.some(r=>r.status==='rejected'))throw Error('Collection incomplete')
      return
    }
    await Promise.all([recordAll(env),spotRecord(env).catch(()=>console.error('Spot snapshot unavailable'))])},
  async fetch(req,env,ctx){
    const u=new URL(req.url),path=u.pathname
    if(u.origin==='https://smc-insights.eddyflores100.workers.dev'&&req.method==='GET'&&path==='/mesa/tv'&&assets.includes(u.searchParams.get('s')))return widget(u.searchParams.get('s'),u.searchParams.get('style')==='light')
    if(u.origin!==origin)return new Response('Not found',{status:404})
    if(['GET','HEAD'].includes(req.method)&&['/mesa/spot/mercados','/mesa/spot/markets.js','/mesa/spot/markets.css'].includes(path)){
      const [file,mime]=path.endsWith('.css')?['markets.css','text/css']:path.endsWith('.js')?['markets.js','application/javascript']:['markets.html','text/html']
      return new Response(req.method==='HEAD'?null:files[file],{headers:{...security,'Content-Type':mime+'; charset=utf-8'}})
    }
    if(path==='/mesa/spot/global'&&req.method==='GET'){
      try{
        const stamp=Math.floor(Date.now()/1000),slot=stamp-stamp%300
        const k=new Request(origin+'/mesa/spot/global?corte='+slot)
        const cache=globalThis.caches?.default
        const hit=await cache?.match(k).catch(()=>null)
        if(hit)return json(await hit.json())
        const data=await exchangeHours(stamp)
        if(cache&&ctx){
          const ttl=data.rows.some(r=>r.error)?30:240
          ctx.waitUntil(cache.put(k,Response.json(data,{headers:{'Cache-Control':'public, max-age='+ttl}})).catch(()=>{}))
        }
        return json(data)
      }catch{return json({error:'Faltan cierres de los contratos.'},503)}
    }
    if(path==='/mesa/spot/muestras.csv'&&req.method==='GET'){
      const key=u.searchParams.get('par')
      try{
        const csv=await exportFlow(env.HISTORY,key)
        return csv?download(csv,'text/csv','AliceLabs-'+(key||'Mercados')+'-24h.csv'):json({error:'Activo desconocido.'},400)
      }catch{return json({error:'No se pudieron verificar las muestras.'},503)}
    }
    if(path==='/mesa/spot/pulso'&&req.method==='GET'){
      try{
        const body=await dashboard(env,u.searchParams.get('par')??'BTCUSDT')
        return body?json(body):json({error:'Mercado desconocido.'},400)
      }catch{return json({error:'Consulta de mercados pendiente.'},503)}
    }
    if(path==='/mesa/spot/agenda.ics'&&req.method==='GET'){
      return download(eventFile(u.searchParams.get('aviso')==='15'),'text/calendar','AliceLabs-Oro-2027.ics')
    }
    if(path==='/mesa/spot/revision.csv'&&req.method==='GET'){
      const month=u.searchParams.get('mes')
      try{
        const csv=await archive(env.HISTORY,month,Math.floor(Date.now()/1000),true)
        return csv?download(csv,'text/csv','AliceLabs-Revision-'+month+'.csv'):json({error:'Mes no disponible.'},400)
      }catch{return json({error:'No se pudo leer la revisión.'},503)}
    }
    if((path==='/mesa/spot/registro'||path==='/mesa/spot/registro.csv')&&req.method==='GET'){
      try{
        const data=await archive(env.HISTORY,u.searchParams.get('mes'))
        if(!data)return json({error:'Elige un mes válido hasta el mes actual de Quito.'},400)
        return path.endsWith('.csv')?download(archiveCSV(data),'text/csv','AliceLabs-Oro-'+data.month+'.csv'):json(data)
      }catch{return json({error:'No se pudo leer el registro mensual.'},503)}
    }
    if(req.method==='GET'&&(path==='/mesa/spot/tuning'||path==='/mesa/spot/tuning.json'))
      return tuningResponse(env.HISTORY,path,security)
    if(path==='/mesa/spot/datos'&&req.method==='GET'){
      try{return json(await livePanel(env))}
      catch{return json({error:'No se pudo comprobar el registro del oro.'},503)}
    }
    if(path==='/mesa/neural'&&req.method==='GET'){
      const s=u.searchParams.get('s')
      if(!assets.includes(s))return json({error:'Activo no válido'},400)
      try{return json(await trialReport(env,s,Math.floor(Date.now()/1000)))}
      catch{return json({error:'Evaluación pendiente de verificación'},503)}
    }
    if(path==='/mesa/daily'&&req.method==='GET'){
      const s=u.searchParams.get('s')
      if(!assets.includes(s))return json({error:'Mercado fuera de cobertura'},400)
      const [daily,spot]=await Promise.all([replayData(env,s,Math.floor(Date.now()/1000)),
        s==='XAUUSD'?env.HISTORY.prepare("SELECT payload FROM gravity_cache WHERE asset='spot-study'").first().catch(()=>null):null])
      if(!daily)return json({error:'Histórico pendiente de verificación'},503)
      return json({daily,spot:spot?{...JSON.parse(spot.payload),live:await spotStats(env).catch(()=>null)}:null})
    }
    if(path==='/mesa/session'&&req.method==='GET'){
      try{
        const r=await findSession(env,u.searchParams.get('s'),u.searchParams.get('day'))
        return r?json(r):json({error:'Fecha fuera de cobertura'},404)
      }catch{return json({error:'Archivo temporalmente no disponible'},503)}
    }
    if(path==='/mesa/compare'&&req.method==='GET'){
      const s=new URL(req.url).searchParams.get('s')
      if(!assets.includes(s))return json({error:'Activo no válido'},400)
      ctx.waitUntil(ensureHour(env).catch(()=>{}))
      try{return json(await comparison(env,s))}catch{return json({error:'Serie sin verificar'},503)}
    }
    if(['GET','HEAD'].includes(req.method)&&(path==='/mesa/spot'||((path==='/'||path==='/mesa/inicio')&&
      (!u.searchParams.has('s')||u.searchParams.get('s')==='XAUUSD')&&u.searchParams.get('modo')!=='mesa'&&!u.searchParams.has('guia')))){
      return new Response(files['oro.html'],{headers:{...security,'Content-Type':'text/html; charset=utf-8'}})
    }
    if(['GET','HEAD'].includes(req.method)&&(path==='/'||path==='/mesa/inicio')){
      return new Response(files['home.html'],{headers:{...security,'Content-Type':'text/html; charset=utf-8'}})
    }
    if(req.method==='GET'&&path==='/mesa/terminal'){
      const r=await env.SMC.fetch(origin+'/')
      if(!r.ok||!r.headers.get('Content-Type')?.includes('text/html'))return r
      const out=new HTMLRewriter().on('head',{element(el){
        el.append('<link rel="stylesheet" href="/mesa/mobile.css"><script src="/mesa/mobile.js"></script><script type="module" src="/mesa/launch.js"></script>',{html:true})
      }}).transform(r)
      out.headers.delete('etag')
      out.headers.set('Cache-Control','private, no-store')
      return out
    }
    if(path==='/mesa/broker'){
      if(req.method!=='POST'||req.headers.get('Origin')!==origin||
        req.headers.get('content-type')!=='application/json'||u.search)
        return json({error:'Solicitud no permitida.'},403)
      if(!req.body||Number(req.headers.get('Content-Length'))>2048)return json({error:'Solicitud no válida.'},400)
      try{
        const reader=req.body.getReader()
        let bytes=0,input=''
        while(true){
          const {done,value}=await reader.read()
          if(done)break
          bytes+=value.byteLength
          if(bytes>2048)throw new Guard('Solicitud demasiado grande.')
          input+=new TextDecoder().decode(value)
        }
        const parsed=JSON.parse(input)
        return json(await broker(parsed))
      }catch(err){
        if(err instanceof Guard)return json({error:err.message},400)
        return json({error:'No se recibió confirmación. Comprueba OANDA antes de repetir.'},502)
      }
    }
    if(path==='/mesa/report'&&req.method==='GET'){
      const key=u.searchParams.get('s')
      if(!assets.includes(key))return json({error:'Activo no válido.'},400)
      ctx.waitUntil(ensureHour(env).catch(()=>{}))
      return json(await attachReading(env,await report(key,env)))
    }
    if(['GET','HEAD'].includes(req.method)&&(path==='/mesa'||path.startsWith('/mesa/'))){
      const name=path==='/mesa/spot.js'?'oro.js':path==='/mesa/spot.css'?'oro.css':path.slice(6)||'index.html'
      if(/^icon-(180|192|512)\.png$/.test(name)){
        const icon=Uint8Array.from(atob(files[name+'.b64'].trim()),c=>c.charCodeAt(0))
        return new Response(icon,{headers:{...security,'Content-Type':'image/png','Cache-Control':'public, max-age=86400'}})
      }
      if(name==='launch.js'){
        const home=files['home.html']
        const prefs=home.slice(home.indexOf('<div class="prefs">'),home.indexOf('<button class="primary" id="connect"'))
        const dialog=home.match(/<dialog id="installation"[\s\S]*?<\/dialog>/)[0]
        const markup='<div id="terminalTools">'+prefs+'</div>'+dialog
        return new Response('const markup='+JSON.stringify(markup)+';'+files[name],{headers:{...security,'Content-Type':'application/javascript; charset=utf-8'}})
      }
      if(name==='sw.js')return new Response(files[name],{headers:{...security,'Content-Type':'application/javascript; charset=utf-8','Service-Worker-Allowed':'/','Cache-Control':'no-cache'}})
      if(name==='app.webmanifest')return new Response(files[name],{headers:{...security,'Content-Type':'application/manifest+json; charset=utf-8','Cache-Control':'no-cache'}})
      if(name.endsWith('.b64')||!Object.hasOwn(files,name))return json({error:'No encontrado'},404)
      const mime=name.endsWith('svg')?'image/svg+xml':name.endsWith('html')?'text/html':name.endsWith('css')?'text/css':'application/javascript'
      return new Response(files[name],{headers:{...security,'Content-Type':mime+'; charset=utf-8'}})
    }
    return env.SMC.fetch(req)
  }
}
