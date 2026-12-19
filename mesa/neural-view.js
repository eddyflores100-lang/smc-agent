// Frozen, independently reproducible spot run. Runtime metrics come from /mesa/neural.
export const spotStudy={
  "schema": 1,
  "name": "NeuralH1",
  "sha": "cf1c129d6adcb2f44f8fbea20e7ee9915ebc1803",
  "run": 50429529759,
  "minutes": 8771002,
  "first": "2024-01-02",
  "last": "2026-09-30",
  "rows": 11346,
  "flat": 26,
  "missing": 3,
  "all": {
    "n": 11320,
    "hits": 5768,
    "rate": 0.5095406360424029,
    "up": 5860,
    "brier": 0.24986943003952303
  },
  "baseline": {
    "n": 11320,
    "hits": 5754,
    "rate": 0.5083038869257951,
    "up": 5860,
    "brier": 0.2499239226193532
  },
  "selected": {
    "n": 280,
    "hits": 140,
    "rate": 0.5,
    "up": 140,
    "brier": 0.25081831443205216
  },
  "simulation": {
    "n": 286,
    "win": 131,
    "averageBP": -3.983967169494399
  },
  "oldFilter": {
    "n": 690,
    "hits": 372,
    "rate": 0.5391304347826087,
    "up": 366,
    "brier": 0.24876497998185534
  },
  "oldOnNew": {
    "n": 280,
    "hits": 140,
    "rate": 0.5,
    "up": 140,
    "brier": 0.25133348189037213
  },
  "newOnOld": {
    "n": 690,
    "hits": 371,
    "rate": 0.5376811594202898,
    "up": 366,
    "brier": 0.2489755378302562
  },
  "threshold": 0.025437327619024907,
  "interval": [
    0.4985843639575972,
    0.5204063604240282
  ],
  "lift": [
    -0.007243816254416961,
    0.009807862190812708
  ],
  "liftUp": [
    -0.01740503533568905,
    0.001325088339222615
  ],
  "price": {
    "mae": 6.408277481878142,
    "same": 6.408133306892296
  },
  "over70": {
    "n": 0,
    "hits": 0,
    "rate": null,
    "up": 0
  },
  "networks": {
    "MLP": {
      "n": 11320,
      "hits": 5682,
      "rate": 0.5019434628975264,
      "up": 5860,
      "brier": 0.25071466437915085
    },
    "TCN": {
      "n": 11320,
      "hits": 5731,
      "rate": 0.5062720848056537,
      "up": 5860,
      "brier": 0.25061519197071697
    }
  },
  "annual": {
    "2024": {
      "all": {
        "n": 4133,
        "hits": 2100,
        "rate": 0.5081054923784176,
        "up": 2173,
        "brier": 0.24979410268970723
      },
      "previous": {
        "n": 4133,
        "hits": 2058,
        "rate": 0.49794338253084924,
        "up": 2173,
        "brier": 0.25015515078210737
      },
      "selected": {
        "n": 41,
        "hits": 20,
        "rate": 0.4878048780487805,
        "up": 20,
        "brier": 0.2521118164126508
      }
    },
    "2025": {
      "all": {
        "n": 4113,
        "hits": 2168,
        "rate": 0.5271091660588378,
        "up": 2187,
        "brier": 0.24939795537058368
      },
      "previous": {
        "n": 4113,
        "hits": 2177,
        "rate": 0.5292973498662776,
        "up": 2187,
        "brier": 0.24938385500825724
      },
      "selected": {
        "n": 73,
        "hits": 42,
        "rate": 0.5753424657534246,
        "up": 42,
        "brier": 0.24603945911997804
      }
    },
    "2026": {
      "all": {
        "n": 3074,
        "hits": 1500,
        "rate": 0.48796356538711777,
        "up": 1500,
        "brier": 0.25060153909942423
      },
      "previous": {
        "n": 3074,
        "hits": 1519,
        "rate": 0.49414443721535456,
        "up": 1500,
        "brier": 0.2503356441833658
      },
      "selected": {
        "n": 166,
        "hits": 78,
        "rate": 0.46987951807228917,
        "up": 78,
        "brier": 0.2526003798331176
      }
    }
  },
  "status": "shadow",
  "passes": false,
  "traceHash": "f7cabe5f2a904b88490128f16f7e9fba2eede072326431118e84ff340d884062"
}

const n=(x,d=2)=>Number.isFinite(x)?x.toLocaleString('es-EC',{minimumFractionDigits:d,maximumFractionDigits:d}):'—'
const pct=x=>Number.isFinite(x)?n(x*100)+' %':'—'
const rate=a=>a?.n?pct(a.hits/a.n):'—'
const when=(t,clock=false)=>new Date(t*1000).toLocaleString('es-EC',{timeZone:'America/Guayaquil',
  day:'2-digit',month:'short',year:'numeric',...(clock?{hour:'2-digit',minute:'2-digit',hour12:false}:{})})
const line=t=>'<p>'+t+'</p>'
const part=(label,content)=>'<details><summary>'+label+'</summary>'+content+'</details>'
const mark=(label,value,caption)=>'<div><span>'+label+'</span><strong>'+value+'</strong>'+line(caption)+'</div>'
const grid=(header,rows)=>'<table><thead><tr>'+header.map(h=>'<th scope="col">'+h+'</th>').join('')+
  '</tr></thead><tbody>'+rows.map(row=>'<tr>'+row.map((v,i)=>i?'<td>'+v+'</td>':'<th scope="row">'+v+'</th>').join('')+'</tr>').join('')+'</tbody></table>'
const names={Dense:'Densa',Conv:'Temporal',Session:'Hora del día',Logit:'Logística',Pool:'Media anterior',Balanced:'Equilibrada',Blend:'Fusión neuronal'}
const meters=items=>items.map(([caption,value],i)=>'<div class="ft-row"><span>'+caption+'</span><b>'+pct(value)+
  '</b></div><div aria-hidden="true" class="ft-track"><i class="'+(i===0?'main':'')+'" style="width:'+100*value+'%"></i></div>').join('')

export function spotReport(){
  const a=spotStudy,b=a.all,old=a.baseline
  const lift=a.lift.map(x=>n(x*100)).join(' y ')
  const count=s=>n(s.hits,0)+' / '+n(s.n,0)
  const score=(label,s)=>[label,rate(s),n(s.brier,5)]
  const link='https://github.com/eddyflores100-lang/smc-agent/actions/runs/'+a.run
  return '<div class="nn-block"><div class="ft-head"><h3>Redes neuronales · oro al contado</h3><a href="'+link+'" rel="noopener noreferrer" target="_blank">Ver prueba ↗</a></div>'+
    line('2 ene 2024 – 30 sep 2026 · Dirección de la próxima hora. Prueba histórica con '+n(a.minutes,0)+' pares de precios de compra y venta desde 2010.')+
    '<div class="ft-result"><div><div class="ft-small">Acierto de la nueva fusión</div><strong class="ft-score">'+pct(b.rate)+'</strong>'+
    line(count(b)+' cambios. '+n(a.flat,0)+' empates y '+a.missing+' horas sin resultado completo se excluyen del acierto.')+
    line('Intervalo del 95 % · '+pct(a.interval[0])+' a '+pct(a.interval[1]))+'</div><div>'+
    meters([['Con redes',b.rate],['Fusión anterior',old.rate],['Siempre al alza',b.up/b.n]])+
    line('La marca vertical señala el objetivo del 70 %.')+'</div></div>'+
    '<div class="nn-note"><b>En evaluación · sin órdenes</b>'+
    line('La fusión acertó '+(b.hits-old.hits)+' veces más que la anterior, pero quedó por debajo de predecir siempre una subida. La diferencia frente al modelo anterior puede deberse al azar.')+'</div>'+
    part('Aciertos por año',grid(['Año','Con redes','Anterior','Al alza'],Object.entries(a.annual).map(([year,x])=>
      [year,rate(x.all),rate(x.previous),pct(x.all.up/x.all.n)]))+
      line('2026 incluye hasta septiembre. La diferencia estimada frente al modelo anterior está entre '+lift+' puntos porcentuales al 95 %, con remuestreo por bloques de 320 observaciones.'))+
    part('Señales filtradas · '+count(a.selected),line('El filtro exige que la media de las dos redes coincida con la dirección final y que la confianza supere el umbral fijado en 2023. Cubrió el '+pct(a.selected.n/b.n)+' de los cambios.')+
      grid(['Mismas horas','Con redes','Anterior'],[['Filtro nuevo',rate(a.selected),rate(a.oldOnNew)],['Filtro anterior',rate(a.newOnOld),rate(a.oldFilter)]])+
      line('De '+a.simulation.n+' operaciones simuladas con el filtro nuevo, '+a.simulation.win+' dieron un resultado positivo. Promedio neto de '+n(a.simulation.averageBP)+' puntos básicos, incluidos cierres planos, diferencial y un punto básico adicional. Entrada al minuto siguiente.')+
      line('Pronósticos con probabilidad del 70 % o superior en alguna dirección · '+a.over70.n+'.'))+
    part('Redes, probabilidades y error de precio',grid(['Método','Acierto','Brier'],[score('Red densa',a.networks.MLP),score('Red temporal',a.networks.TCN),score('Fusión previa',old),score('Con redes',b)])+
      line('Un Brier menor implica menos error de probabilidad. Asignar siempre un 50 % da 0,25.')+
      line('Error medio absoluto de precio por onza · USD '+n(a.price.mae,4)+' frente a USD '+n(a.price.same,4)+' al repetir el cierre. Incluye empates.')+
      line('Cada año se entrenan una red densa y una red temporal con los seis años anteriores. Esta última solo usa secuencias pasadas y el cierre conocido. Una regresión combina ambas con cinco modelos a partir de predicciones anteriores ya resueltas.'))+'</div>'
}

const source={XAUUSD:'Futuros de oro · GC=F',BTCUSD:'Bitcoin · BTC/USD',NAS100:'Futuros del Nasdaq · NQ=F',EURUSD:'EUR/USD',GBPUSD:'GBP/USD'}
export function hourlyPanel(s,data){
  const {test:t,live:l}=data
  const title='<div class="ft-head"><h2>Seguimiento neuronal</h2><span class="ft-tag">1 H · SIN ÓRDENES</span></div>'+line(source[s]+' · Datos de Yahoo Finance.')
  const info=l.latest
  let live='<h3>Prueba en vivo</h3>'
  if(l.recentControl?.n){
    const r=l.recentControl
    live+='<div class="nn-benchmark"><span>Sistema actual · últimos cierres con dirección</span><b>'+rate(r)+'</b>'+
      line(n(r.hits,0)+' de '+n(r.n,0)+' aciertos en registros previos al cierre. Incluye horas anteriores al lanzamiento de las redes. La comparación simultánea se muestra por separado.')+'</div>'
  }
  live+=info?line('Último registro · '+when(info.recorded,true)+' de Quito. Cierre previsto a las '+when(info.at+3600,true)+'.')+
    '<div class="nn-metrics">'+mark('Probabilidad de subida',pct(info.p),'Ajuste sobre '+n(info.n,0)+' cierres')+
    mark('Dirección equilibrada',info.balanced===1?'Alza':info.balanced===-1?'Baja':'Neutral',info.result==null?'Pendiente de cierre':info.result===0?'Sin variación':info.result>0?'Resultado al alza':'Resultado a la baja')+'</div>':
    line('Aún no hay pronósticos registrados con la nueva versión. Se necesita un cierre reciente y seis horas consecutivas de datos.')
  if(l.n){
    live+=grid(['Mismas horas','Aciertos','Tasa'],[['Sistema activo',l.incumbent.hits+' / '+l.n,pct(l.incumbent.hits/l.n)],
      ['Redes',l.blend.hits+' / '+l.n,pct(l.blend.hits/l.n)],['Con ajuste',l.adjusted.hits+' / '+l.n,pct(l.adjusted.hits/l.n)],
      ['Equilibrada',l.equal.hits+' / '+l.equal.n,rate(l.equal)],['Siempre al alza',l.up+' / '+l.n,pct(l.up/l.n)]])
  }
  if(l.logged)live+=line(n(l.logged,0)+' registros · '+n(l.pending,0)+' pendientes · '+n(l.ties,0)+' empates · '+n(l.neutral,0)+' sin dirección comparable. La variante equilibrada excluye sus propios votos neutrales.')
  live+=part('Cómo aprende de los cierres',line('El servidor registra cada pronóstico durante los primeros 20 minutos de la hora y lo compara con el cierre de esa misma hora. Se consultan hasta 720 registros recientes del sistema por activo. La referencia es el cierre anterior a la emisión.')+
    line('A partir de 24 resultados con dirección, el modelo ajusta el sesgo según sus errores recientes, con un máximo de 2,5 puntos porcentuales. Los resultados futuros y los empates quedan fuera. La dirección equilibrada se mide por separado.'))
  if(!t?.Balanced)return title+live+line('El último entrenamiento completo está pendiente de verificación.')
  const a=t.Blend,b=t.Balanced
  const fixed=a.upCalls===0||a.upCalls===a.n
  const spread=x=>n(x.hits,0)+' de '+n(x.n,0)
  const classes=Object.keys(names).map(k=>[names[k],rate(t[k]),pct(t[k].balanced)])
  const score=Object.keys(names).map(k=>[names[k],n(t[k].correctUp,0),n(t[k].correctDown,0),k==='Balanced'?'—':n(t[k].brier,4)])
  const bias=fixed?'La fusión estándar pronosticó '+(a.upCalls?'alza':'baja')+' en todos los casos. Su acierto coincide con seguir siempre esa dirección.':
    'La fusión estándar pronosticó '+n(a.upCalls,0)+' subidas y '+n(a.n-a.upCalls,0)+' bajadas.'
  return title+'<div class="nn-live">'+live+'</div><h3>Última prueba histórica · '+source[s]+'</h3>'+
    line(when(data.first)+' – '+when(data.last)+' · '+n(a.n,0)+' cambios de precio. Se excluyeron '+n(data.flat,0)+' empates.')+
    '<div class="nn-metrics">'+mark('Dirección equilibrada',rate(b),spread(b))+mark('Media anterior',rate(t.Pool),spread(t.Pool))+'</div>'+
    '<div class="nn-note"><b>Control de sesgo</b>'+line(bias)+'<div class="nn-split" role="img" aria-label="Pronósticos al alza de la versión equilibrada, '+pct(b.upCalls/b.n)+'"><i style="width:'+100*b.upCalls/b.n+'%"></i></div>'+
    line('La variante equilibrada pronosticó '+n(b.upCalls,0)+' subidas y '+n(b.n-b.upCalls,0)+' bajadas. Detectó '+n(b.correctUp,0)+' de '+n(b.up,0)+' subidas y '+n(b.correctDown,0)+' de '+n(b.n-b.up,0)+' bajadas.')+'</div>'+
    committeePanel(data)+
    part('Comparar acierto y equilibrio',grid(['Método','Acierto','Por clase'],classes.concat([['Siempre al alza',pct(a.up/a.n),pct(.5)],['Siempre a la baja',pct(1-a.up/a.n),pct(.5)]]))+
      line('La última columna promedia el porcentaje de subidas detectadas y el de bajadas detectadas. Predecir siempre una dirección obtiene el 50 % en esa columna.')+
      line('La media anterior combina XGBoost, LightGBM, CatBoost y LSTM. Las dos fusiones nuevas combinan una red densa, una red convolucional, una regresión y la frecuencia por hora. La equilibrada da el mismo peso a las dos clases y solo indica dirección.'))+
    part('Aciertos por dirección y error',grid(['Método','Alza','Baja','Brier'],score)+
      line('Alza y baja cuentan aciertos. Un Brier más bajo indica menos error en las probabilidades. Se omite para el clasificador equilibrado porque su puntuación no es una probabilidad calibrada.'))+
    part('Entrenamiento y costes',line('Actualizado el '+when(data.created,true)+' de Quito. Entrenamiento con '+n(data.fit,0)+' ejemplos y calibración con otros '+n(data.calibration,0)+'. Se reservó el tramo final, cerca del 22 %, para la prueba.')+
      line(data.selected?n(data.selected,0)+' operaciones simuladas con la fusión estándar. Resultado medio de '+n(data.netBP)+' puntos básicos tras aplicar '+n(data.fee,0)+' de coste.':'La fusión estándar no alcanzó el umbral del 55 % en ninguna dirección. No hubo operaciones simuladas con ese filtro.')+
      line('La actualización diaria puede cambiar las fechas y el número de observaciones. La prueba histórica y los registros en vivo usan muestras distintas.'))
}
export async function showTrial(box,s){
  if(!box||!Object.hasOwn(source,s))return
  try{
    const res=await fetch('/mesa/neural?s='+s,{signal:AbortSignal.timeout(12000)})
    if(!res.ok)throw Error()
    box.innerHTML=hourlyPanel(s,await res.json())
  }catch{
    box.textContent='No se ha podido verificar el seguimiento neuronal de este activo. Vuelve a cargar la página para actualizarlo.'
  }
}

export function committeePanel(data){
  const a=data.committee, l=data.live?.committee
  if(!a?.rows||!a.n||!Number.isInteger(a.signals))return ''
  const reasons={range:'movimiento lateral',shock:'volatilidad extrema',cost:'margen insuficiente',
    drift:'pausa por aumento de errores',paper:'incluido en la simulación'}
  const count=(v,t)=>n(v,0)+' / '+n(t,0)
  const ratio=(v,t)=>t?pct(v/t):'—'
  const net=v=>Number.isFinite(v)?n(v)+' pb':'pendiente'
  const recent=l?.logged?line('Último registro del '+when(l.last.recorded,true)+' en Quito · '+(reasons[l.last.reason]||'en revisión')+'. '+
    n(l.logged,0)+' registros, '+n(l.pending,0)+' sin resolución.')+
    (l.paired.n?grid(['En las mismas horas','Aciertos','Tasa'],[
      ['Sistema actual',count(l.paired.control,l.paired.n),ratio(l.paired.control,l.paired.n)],
      ['Especialistas',count(l.paired.hits,l.paired.n),ratio(l.paired.hits,l.paired.n)]])
      :line('Aún no hay cierres comparables.'))+
    (l.closed?line('Tres escenarios · '+count(l.tripleHits,l.closed)+' correctos. El filtro dejó pasar '+n(l.trades,0)+' casos. '+
     (l.trades?count(l.positive,l.trades)+' positivos después de costes, con una media de '+net(l.meanBP)+'.':'')):''):
    line('El registro empieza con el próximo cierre válido. No se reconstruyen pronósticos pasados.')
  return '<section class="nn-special" aria-label="Prueba de especialistas"><div class="ft-head"><h3>Tres escenarios</h3><span class="ft-tag">EN PRUEBA</span></div>'+
    line('El modelo distingue subida, caída y movimiento lateral. La segunda etapa estima si el cambio cubriría los costes.')+
    '<div class="nn-metrics">'+mark('Dirección con filtro',ratio(a.correct,a.signals),count(a.correct,a.signals)+' aciertos')+
    mark('Saldo medio simulado',net(a.meanBP),count(a.positive,a.trades)+' en positivo')+'</div>'+
    line('El filtro incluyó el '+ratio(a.signals,a.n)+' de los cambios de precio. Los saldos descuentan '+n(data.fee,0)+' puntos básicos por operación y cuentan también los empates.')+
    part('Revisar los tres escenarios',grid(['Medida','Aciertos','Tasa'],[
      ['Dirección sin filtro',count(a.hits,a.n),ratio(a.hits,a.n)],
      ['Subidas detectadas',count(a.upHit,a.up),ratio(a.upHit,a.up)],
      ['Bajadas detectadas',count(a.downHit,a.n-a.up),ratio(a.downHit,a.n-a.up)],
      ['Tres escenarios',count(a.tripleHits,a.rows),ratio(a.tripleHits,a.rows)]])+
      line('La dirección compara alza y baja aun si domina el escenario lateral. Se pronosticaron '+n(a.upPred,0)+' subidas y '+n(a.n-a.upPred,0)+' bajadas en las horas con cambio. '+
      'La tercera clase incluye variaciones que no rebasan el mayor valor entre el coste y el 35 % de la volatilidad horaria reciente.')+
      line('La selección descarta movimientos laterales y saltos bruscos. En vivo también se suspende durante 24 cierres con dirección si el detector Page-Hinkley identifica un aumento de errores. El modelo principal sigue igual.'))+
    part('Comprobar resultados nuevos en vivo',recent+line('Se utiliza el último cierre disponible al emitir el pronóstico. Los saldos son estimaciones a precios de cierre sin ejecución real.'))+'</section>'
}
