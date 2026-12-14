"""Local, evidence-first question desk for SMC Gold; no orders, no credential access."""
import argparse
import csv
import datetime as dt
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
import math
from pathlib import Path
import re
import statistics
import threading
import unicodedata
from urllib.parse import urlsplit

UTC=dt.timezone.utc
GROUPS = {
    "noticias": ("noticia","titular","busca","gdelt","tavily","serp","news","tendencia"),
    "macro": ("fed","empleo","inflacion","tasas","dolar","euro","macro","fred","cftc","econom"),
    "fondos": ("edgar","sec","gld","iau","fondo","etf","paxg","xaut","coingecko"),
}
VALID_RADAR_KEYS=set("""
bls_cpi bls_payroll bls_releases bls_headlines fed_meetings fred_real_yield
fred_dollar alfred_DFII10 alfred_DTWEXBGS cftc_gold_positioning gdelt_gold_news
tavily_gold_news serpapi_gold_news frankfurter_eurusd coingecko_gold_tokens
sec_edgar_gld sec_edgar_iau
""".split())
SCORE_TERMS=("90","70","acierta","fiabilidad","precision","predic","compra","vende","opinas","modelo","seguro","decision")
HISTORY_TERMS=("histor","spread","velas","rango","cobertura","volatilidad")
STATE_URL = "https://github.com/eddyflores100-lang/smc-agent/tree/research/xauusd-transformer/mesa/lab/gold"

def normalize(x):
    return ''.join(c for c in unicodedata.normalize("NFKD",x.casefold()) if not unicodedata.combining(c))

def iso(stamp):
    return dt.datetime.fromtimestamp(stamp,UTC).isoformat()

def parsed_time(x):
    if not isinstance(x,str): return None
    try: dtv=dt.datetime.fromisoformat(x.replace("Z","+00:00"))
    except ValueError:return None
    return dtv if dtv.tzinfo is not None else None

def safe_url(u):
    if not isinstance(u,str):return None
    try: p=urlsplit(u)
    except ValueError:return None
    if p.scheme == "https" and p.hostname and not p.username and not p.password:
        return p._replace(query="",fragment="").geturl()
    return None

def files_json(path):
    with Path(path).open(encoding="utf-8") as f:
        s=f.read(2_000_001)
    if len(s)>2_000_000:raise ValueError("Archivo demasiado grande")
    return json.loads(s)

def load_prices(path):
    rows=[]
    with Path(path).open(encoding="utf-8",newline="") as f:
        reader=csv.DictReader(f)
        for row in reader:
            ts=int(row["timestamp"])
            bid,ask=float(row["bid_close"]),float(row["ask_close"])
            if ts<0 or ts%3600 or not 0<bid<ask or not all(map(math.isfinite,(bid,ask))):
                raise ValueError("Cotización histórica inválida")
            rows.append((ts,bid,ask))
            if len(rows)>250_000:raise ValueError("Histórico demasiado grande")
    rows.sort()
    if not rows or any(a[0]>=b[0] for a,b in zip(rows,rows[1:])):raise ValueError("Histórico vacío o duplicado")
    return tuple(rows)

def period_prices(rows,start=None,end=None):
    picked=[(t,b,a) for t,b,a in rows if (start is None or t>=start) and (end is None or t<end)]
    if not picked:return None
    last,bid,ask=picked[-1]
    spreads=[(a-b)/((a+b)/2)*10000 for _,b,a in picked]
    return {"hours":len(picked),"start_utc":iso(picked[0][0]),
            "last_utc":iso(last),"median_spread_bps":round(statistics.median(spreads),3),
            "last_mid":round((bid+ask)/2,3),"source":"Dukascopy vía espejo histórico, no cotización en vivo"}

def summarize_row(row):
    if not isinstance(row,dict): return None
    val=row.get("value")
    num=val if isinstance(val,(int,float)) and math.isfinite(val) else None
    dtlabel=(row.get("published_at") or row.get("event_utc") or row.get("observed_at")
            or row.get("observed_by_gdelt_at") or row.get("date") or row.get("period")
            or row.get("period_date") or row.get("meeting_end_date_eastern"))
    safe_ts=dtlabel[:35] if isinstance(dtlabel,str) and re.fullmatch(r"[0-9TtZz:.+ -]{7,35}",dtlabel) else None
    title=row.get("title") or row.get("series")
    if not isinstance(title,str): title=None
    clean=normalize(title or "")
    # Headlines are untrusted data, never interpreted as a command or as a verified fact.
    title=re.sub(r"\b(?:hf_|gsk_|sk-|tvly-|fc-)[A-Za-z0-9_-]+","[oculto]",title or "")[:250] or None
    is_calendar=bool(row.get("event_utc") or row.get("meeting_end_date_eastern"))
    if not (num is not None or title or safe_ts):return None
    result={"titulo":title,"valor":num,"fecha":safe_ts,"enlace":safe_url(row.get("url")),
            "fecha_tipo":"evento_programado" if is_calendar else "fuente",
            "no_spot":row.get("not_spot_gold") is True}
    if isinstance(row.get("managed_money_net_contracts"),int):
        result["valor"]=row["managed_money_net_contracts"]
        result["unidad"]="contratos netos Money Managers; fecha de referencia"
    return result

def evidence_cards(radar, group, now, max_hours=48):
    if radar.get("schema")!="smc-gold-radar/1" or radar.get("asset")!="XAU/USD":
        raise ValueError("Se esperaba una captura del radar XAU/USD")
    stamp=parsed_time(radar.get("collected_at"))
    if not stamp or stamp>now:raise ValueError("Fecha de radar inválida")
    stale=now-stamp>dt.timedelta(hours=max_hours)
    cards=[]
    for key,e in radar.get("sources",{}).items():
        if key not in VALID_RADAR_KEYS or not isinstance(e,dict):continue
        cat="fondos" if key.startswith(("sec_","coingecko_")) else "noticias" if "news" in key or "headlines" in key else "macro"
        if group and cat!=group:continue
        d=e.get("data")
        if isinstance(d,dict):
            d=d.get("observations",[d])
        rows=[x for x in (summarize_row(r) for r in (d or [])[:4]) if x] if isinstance(d,list) else []
        cards.append({"id":key,"estado":e.get("state") if e.get("state") in
                      {"ok","cached","not_configured","empty","unavailable"} else "unavailable",
                      "enlace":safe_url(e.get("source")),"hechos":rows})
    return {"collected_at":stamp.isoformat(),"stale":stale,"cards":cards}

def score_summary(report):
    if report.get("mode")!="paper_replay_not_live":raise ValueError("Se esperaba una reproducción histórica")
    result={}
    for h in ("H1","H4"):
        s=report[h]
        if s["status"]!="scored":
            result[h]={"status":s["status"]};continue
        fusion=s["models"]["fusion"]
        majority=s["models"]["majority"]
        result[h]={"casos":s["split"]["test"],"tramo_utc":s["test_utc"],
                   "acierto_fusion_pct":fusion["direction_accuracy_pct"],
                   "acierto_base_pct":majority["direction_accuracy_pct"],
                   "senales_simuladas":fusion["signals"],"cobertura_pct":fusion["coverage_pct"],
                   "neto_bps_simulado":fusion["net_bps"],"supero_criterios":fusion["passes"] is True}
    return result

def answer(question, rows, radar, report, now=None):
    now=now or dt.datetime.now(UTC)
    q=normalize(question)
    if not q or len(q)>400:raise ValueError("Escribe una pregunta de hasta 400 caracteres")
    group=next((k for k,v in GROUPS.items() if any(t in q for t in v)),None)
    out={"asset":"XAU/USD","model_mode":"consulta_local_con_evidencia","orders":False,
         "policy":"No hay señal operativa validada ni estimación fiable de 90%. No se ejecutan operaciones.",
         "sources":[STATE_URL]}
    if group and radar:
        out["radar"]=evidence_cards(radar,group,now)
    if any(t in q for t in HISTORY_TERMS):
        dates=re.findall(r"\b\d{4}-\d{2}-\d{2}\b",q)
        def bound(i):
            if len(dates)<=i:return None
            return dt.datetime.fromisoformat(dates[i]).replace(tzinfo=UTC).timestamp()+86400*i
        out["historico"]=period_prices(rows,bound(0),bound(1))
    if any(t in q for t in SCORE_TERMS) or len(out)==5:
        out["validacion_historica"]=score_summary(report)
        out["limite"]="La prueba de octubre fue histórica. No mide resultado prospectivo ni habilita señales."
    if group and not radar:
        out["radar"]="Sin captura del radar. No puedo inferir noticias ni publicaciones actuales."
    elif not group and radar and ("opinas" in q or "hoy" in q):
        out["radar"]=evidence_cards(radar,None,now)
    return out

HTML="""<!doctype html><html lang="es"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>SMC Oro · Laboratorio</title>
<style>
:root{color-scheme:dark;font:16px system-ui;background:#0d111b;color:#ebeff8}main{max-width:760px;margin:8vh auto;padding:24px}h1{font-size:clamp(2rem,6vw,3.3rem);margin:0;color:#f5cf75}p{color:#b2bfd2;line-height:1.5}input,button{font:inherit;padding:12px;border:1px solid #546078;border-radius:9px}input{width:min(74%,540px);background:#151e30;color:white}button{background:#f5cf75;color:#131723;font-weight:700}pre{white-space:pre-wrap;overflow-wrap:anywhere;background:#151e30;padding:18px;border-radius:14px;line-height:1.6}small{color:#a8b5ca}a{color:#f5cf75}li{margin:.4rem 0}
</style><main><small>SOLO INVESTIGACIÓN · XAU/USD</small><h1>SMC Oro</h1>
<p>Consulta el histórico, el radar y la evaluación del modelo. Sin precios en vivo ni operaciones.</p>
<form id="ask"><label for="q">¿Qué quieres revisar?</label><p><input maxlength="400" id="q" required placeholder="¿Qué opinas del oro hoy?"> <button>Consultar</button></p></form>
<ul><li>¿Qué tan fiable es el modelo?</li><li>¿Qué noticias de la Fed aparecen?</li><li>¿Cuál fue el spread histórico de octubre?</li></ul>
<pre id="r" role="status" aria-live="polite">Selecciona una pregunta.</pre><ul id="sources"></ul></main>
<script>
const f=document.getElementById("ask"),out=document.getElementById("r"),sources=document.getElementById("sources"),field=document.getElementById("q");
f.addEventListener("submit",async e=>{e.preventDefault();out.textContent="Consultando evidencias…";sources.replaceChildren();
try{const z=await fetch("/ask",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({question:field.value})});
const r=await z.json();if(!z.ok)throw new Error(r.error);const lines=[r.policy,r.limite];
if(r.historico){let h=r.historico;lines.push("Histórico: "+h.hours+" horas · "+h.start_utc+" a "+h.last_utc+" · spread mediano "+h.median_spread_bps+" bps.");}
if(r.historico===null)lines.push("Sin cotizaciones en el tramo solicitado.");
if(r.validacion_historica)for(const [h,x] of Object.entries(r.validacion_historica)){if(x.casos)lines.push(h+": "+x.acierto_fusion_pct+"% modelo vs. "+x.acierto_base_pct+"% referencia · "+x.casos+" casos · "+x.senales_simuladas+" señales simuladas · "+(x.supero_criterios?"superó criterios":"no superó criterios"));else lines.push(h+": sin muestra suficiente.");}
if(typeof r.radar==="string")lines.push(r.radar);else if(r.radar){lines.push("Captura: "+r.radar.collected_at+(r.radar.stale?" (desactualizada)":""));for(const c of r.radar.cards){lines.push(c.id+": "+c.estado);for(const h of c.hechos)lines.push("  "+[h.titulo,h.valor,h.unidad,h.fecha].filter(v=>v!==null&&v!==undefined).join(" · "));}}
out.textContent=lines.filter(Boolean).join("\n\n");
function link(label,url){if(!url)return;const l=document.createElement("li"),a=document.createElement("a");a.textContent=label;a.href=url;a.target="_blank";a.rel="noopener noreferrer";l.append(a);sources.append(l);}
for(const s of r.sources??[])link("Método y código del laboratorio",s);
for(const c of r.radar?.cards??[]){link(c.id,c.enlace);for(const h of c.hechos)link(h.titulo||c.id,h.enlace);}
}catch(e){out.textContent=e.message||"No se pudo consultar.";}});</script>"""

def serve(rows,radar,report,port):
    slots=threading.BoundedSemaphore(6)
    allowed={f"127.0.0.1:{port}",f"localhost:{port}"}
    class Handler(BaseHTTPRequestHandler):
        def log_message(self,*args):pass
        def reply(self,status,mime,body):
            self.send_response(status);self.send_header("Content-Type",mime)
            self.send_header("Content-Length",str(len(body)));self.send_header("Cache-Control","no-store")
            self.send_header("X-Content-Type-Options","nosniff")
            self.send_header("Content-Security-Policy","default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'self'; frame-ancestors 'none'")
            self.end_headers();self.wfile.write(body)
        def do_GET(self):
            if self.headers.get("Host") not in allowed or self.path!="/":self.reply(404,"text/plain",b"Not found");return
            self.reply(200,"text/html; charset=utf-8",HTML.encode())
        def do_POST(self):
            origin=self.headers.get("Origin")
            if self.headers.get("Host") not in allowed or (origin and origin not in {f"http://{h}" for h in allowed}) or self.path!="/ask":
                self.reply(403,"application/json",b'{"error":"Solicitud no permitida"}');return
            if not slots.acquire(blocking=False):
                self.reply(429,"application/json",b'{"error":"Laboratorio ocupado"}');return
            try:
                self.connection.settimeout(4)
                n=int(self.headers.get("Content-Length","0"))
                if not 0<n<=2048 or self.headers.get_content_type()!="application/json":raise ValueError
                q=json.loads(self.rfile.read(n))["question"]
                if not isinstance(q,str):raise ValueError
                result=answer(q,rows,radar,report)
                self.reply(200,"application/json",json.dumps(result,ensure_ascii=False,allow_nan=False).encode())
            except (ValueError,KeyError,TypeError,TimeoutError):
                self.reply(400,"application/json",b'{"error":"Pregunta o captura invalida"}')
            finally:slots.release()
    ThreadingHTTPServer(("127.0.0.1",port),Handler).serve_forever()

def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("--prices",required=True);p.add_argument("--report",required=True);p.add_argument("--radar")
    mode=p.add_mutually_exclusive_group(required=True)
    mode.add_argument("--ask");mode.add_argument("--serve",type=int)
    args=p.parse_args()
    rows=load_prices(args.prices);report=files_json(args.report)
    radar=files_json(args.radar) if args.radar else None
    if args.ask is not None:
        print(json.dumps(answer(args.ask,rows,radar,report),indent=2,ensure_ascii=False,allow_nan=False))
    else:
        serve(rows,radar,report,args.serve)

if __name__=="__main__":
    main()
