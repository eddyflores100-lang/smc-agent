const FX='https://api.frankfurter.dev/v2/rate/eur/usd'
const BLS='https://www.bls.gov/feed/bls_latest.rss'
const FED='https://www.federalreserve.gov/monetarypolicy/fomccalendars.htm'
const SEC='https://data.sec.gov/submissions/CIK0001278680.json'
const docs='https://github.com/eddyflores100-lang/smc-agent/blob/research/xauusd-transformer/mesa/lab/gold/AGENT_LAB.md'
const hdr={'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','X-Robots-Tag':'noindex, nofollow','Content-Security-Policy':"default-src 'none'; base-uri 'none'; script-src 'self'; style-src 'unsafe-inline'; connect-src 'self'; frame-ancestors 'none'; form-action 'none'"}
const HIST={hours:6210,begin:'2026-01-01',end:'2026-10-19 13:00 UTC',h1:{raw:52.16,reference:50.36,n:278,selected:0},h4:{raw:50.79,reference:50.79,n:63,net:-153.7},mode:'reproducción histórica; no prueba en vivo'}
const script=`const f=document.getElementById('question-form'),o=document.getElementById('answer'),s=document.getElementById('sources');
function draw(parts,links){o.textContent=parts.join('\\n\\n');s.replaceChildren();for(const x of links){const li=document.createElement('li'),a=document.createElement('a');a.href=x.url;a.textContent=x.title;a.target='_blank';a.rel='noopener noreferrer';li.append(a);s.append(li);}}
let pending;function radar(){if(!pending)pending=fetch('/mesa/oro/radar').then(x=>{if(!x.ok)throw Error();return x.json()}).catch(e=>{pending=null;throw e});return pending;}
f.addEventListener('submit',async e=>{e.preventDefault();const q=document.getElementById('question').value.toLowerCase().normalize('NFD').replace(/[\\u0300-\\u036f]/g,'');if(!q.trim())return;const model='Reproducción de octubre: una hora, 52,16% frente a 50,36% de referencia, 278 casos, 0 señales elegibles. Cuatro horas, 50,79% frente a 50,79%, 63 casos y resultado neto negativo. No hay una señal validada ni evidencia para 90%.';const hist='6.210 horas de enero al 19 de octubre de 2026. La muestra no es una cotización actual; un informe de un fondo tampoco reemplaza el bid/ask de XAU/USD.';const base=[];const links=[];
if(/modelo|aciert|confia|90|70|opin|compra|vende|pronost|precio/.test(q))base.push(model);
if(/histor|spread|vela/.test(q))base.push(hist);
if(/hoy|radar|fed|bls|edgar|notici|dolar|macro|iau|sec|fuente|opin|precio|actual/.test(q)){draw(['Consultando fuentes oficiales…'],[]);try{const x=await radar();base.push('Fuentes oficiales consultadas: '+x.checked_at+(x.age_minutes>120?' · captura desactualizada':''));for(const t of x.sources){if(/fed/.test(q)&&!/hoy|opin|fuente/.test(q))continue;if(t.status!=='ok'){base.push(t.id+': no disponible ahora');continue;}for(const row of t.rows){base.push(row.title+' · '+row.date);links.push({title:row.title,url:row.url});}}links.push({title:'Calendario FOMC',url:'https://www.federalreserve.gov/monetarypolicy/fomccalendars.htm'});}catch{base.push('No se pudo actualizar el radar. No se infieren datos actuales.');}}
if(!base.length)base.push('Puedo responder con el histórico de XAU/USD, los resultados del modelo o el radar oficial. No tengo evidencia para otra respuesta.');
links.push({title:'Método y límites del laboratorio',url:'${docs}'});draw(base,links);});
for(const b of document.querySelectorAll('[data-q]'))b.addEventListener('click',()=>{document.getElementById('question').value=b.dataset.q;f.requestSubmit();});`
const page=`<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>SMC Oro · Laboratorio</title><script src="/mesa/oro/app.js" defer></script><style>
:root{color-scheme:dark;font:16px/1.55 system-ui;background:#0b111b;color:#edf2f8}main{max-width:820px;padding:7vh 22px;margin:auto}small{color:#9eaeca;text-transform:uppercase;letter-spacing:.1em}h1{font-size:clamp(2.8rem,8vw,4.7rem);letter-spacing:-.05em;line-height:1.04;margin:.25em 0;color:#efd293}.hero{border-bottom:1px solid #34425a;padding-bottom:24px}p{color:#b8c9e1}form{margin:24px 0 12px;display:flex;gap:8px;flex-wrap:wrap}label{flex-basis:100%}input,button{font:inherit;border-radius:10px;padding:12px;border:1px solid #516279}input{background:#111d2b;color:#fff;flex:1;min-width:175px}button{background:#f0d49a;color:#1a1420;font-weight:700;cursor:pointer}.chips{display:flex;gap:8px;flex-wrap:wrap}.chips button{background:#172435;color:#e3edff;border-color:#334963;font-size:.86rem;padding:7px 10px}output{display:block;white-space:pre-wrap;background:#121f30;border:1px solid #354866;border-radius:13px;padding:18px;margin-top:22px}a{color:#efd293}li{margin:.28rem 0}
</style></head><body><main><header class="hero"><small>AliceLabs · Investigación de XAU/USD</small><h1>SMC Oro</h1><p>Pregunta por el histórico, el modelo o publicaciones oficiales. Consulta de solo lectura. No toma posiciones ni muestra una cotización de oro en vivo.</p></header>
<form id="question-form"><label for="question">¿Qué quieres revisar?</label><input id="question" maxlength="250" required placeholder="¿Qué opinas del oro hoy?"><button type="submit">Consultar</button></form>
<div class="chips"><button data-q="¿Qué opinas del oro hoy?">Radar de hoy</button><button data-q="¿Qué fiabilidad tiene el modelo?">Fiabilidad</button><button data-q="¿Qué cubre el histórico?">Histórico</button></div>
<output id="answer" aria-live="polite">Preparado para consultar: histórico, evaluación o radar oficial.</output><ul id="sources"></ul></main></body></html>`
export default {async fetch(request,env){
 const u=new URL(request.url),p=u.pathname
 if(request.method!=='GET'||u.search)return new Response('No permitido',{status:405,headers:hdr})
 if(p==='/mesa/oro'||p==='/mesa/oro/')return new Response(page,{headers:{...hdr,'Content-Type':'text/html; charset=utf-8'}})
 if(p==='/mesa/oro/app.js')return new Response(script,{headers:{...hdr,'Content-Type':'application/javascript; charset=utf-8'}})
 if(p==='/mesa/oro/health')return Response.json({mode:'read_only_research',history:HIST,orders:false,live_xau_bid_ask:false},{headers:hdr})
 if(p==='/mesa/oro/radar'){
   try{
      const row=await env.GOLD_CONTEXT.prepare("SELECT checked_at,snapshot FROM current_radar WHERE id=1").first();
      if(!row)throw Error();
      const snap=JSON.parse(row.snapshot);const epoch=Date.parse(row.checked_at);
      if(!Array.isArray(snap.sources)||!Number.isFinite(epoch))throw Error();
      return Response.json({checked_at:row.checked_at,age_minutes:Math.max(0,Math.round((Date.now()-epoch)/60000)),
                        sources:snap.sources,scope:'public_context_not_trading'},{headers:hdr})
   }catch{return Response.json({status:'source_snapshot_unavailable'},{status:503,headers:hdr})}
 }
 return new Response('No encontrado',{status:404,headers:hdr})
}}
