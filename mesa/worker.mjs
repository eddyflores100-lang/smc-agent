import {widget} from './tv.mjs'
import {comparison,recordAll,ensureHour,attachReading} from './compare.mjs'
import {assets,report} from './feeds.mjs'
import {Guard,broker} from './broker.mjs'
import files from './bundle.mjs'
const origin='https://smc.utalabs.tech'
const security={'Cache-Control':'private, no-store, no-transform','X-Content-Type-Options':'nosniff','X-Frame-Options':'DENY',
  'Referrer-Policy':'no-referrer','Cross-Origin-Resource-Policy':'same-origin',
  'Content-Security-Policy':"default-src 'none'; base-uri 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; frame-src https://smc-insights.eddyflores100.workers.dev; connect-src 'self'; img-src 'self'; form-action 'none'; frame-ancestors 'none'"}
const json=(object,status=200)=>Response.json(object,{status,headers:security})
export default {
  async scheduled(event,env){await recordAll(env)},
  async fetch(req,env,ctx){
    const u=new URL(req.url),path=u.pathname
    if(u.origin==='https://smc-insights.eddyflores100.workers.dev'&&req.method==='GET'&&path==='/mesa/tv'&&assets.includes(u.searchParams.get('s')))return widget(u.searchParams.get('s'))
    if(u.origin!==origin)return new Response('Not found',{status:404})
    if(path==='/mesa/compare'&&req.method==='GET'){
      const s=new URL(req.url).searchParams.get('s')
      if(!assets.includes(s))return json({error:'Activo no válido'},400)
      ctx.waitUntil(ensureHour(env).catch(()=>{}))
      try{return json(await comparison(env,s))}catch{return json({error:'Serie sin verificar'},503)}
    }
    if(['GET','HEAD'].includes(req.method)&&(path==='/'||path==='/mesa/inicio')){
      return new Response(files['home.html'],{headers:{...security,'Content-Type':'text/html; charset=utf-8'}})
    }
    if(req.method==='GET'&&path==='/mesa/terminal'){
      const r=await env.SMC.fetch(origin+'/')
      if(!r.ok||!r.headers.get('Content-Type')?.includes('text/html'))return r
      const out=new HTMLRewriter().on('body',{element(el){
        el.append('<script type="module" src="/mesa/launch.js"></script>',{html:true})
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
    if(req.method==='GET'&&(path==='/mesa'||path.startsWith('/mesa/'))){
      const name=path.slice(6)||'index.html'
      if(!Object.hasOwn(files,name))return json({error:'No encontrado'},404)
      const mime=name.endsWith('svg')?'image/svg+xml':name.endsWith('html')?'text/html':name.endsWith('css')?'text/css':'application/javascript'
      return new Response(files[name],{headers:{...security,'Content-Type':mime+'; charset=utf-8'}})
    }
    return env.SMC.fetch(req)
  }
}