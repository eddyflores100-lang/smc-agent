import {forecast} from './model.mjs'
export class Guard extends Error {}
function check(ok,msg){if(!ok)throw new Guard(msg)}
const pairs=['EUR_USD','GBP_USD']
const host={practice:'https://api-fxpractice.oanda.com',live:'https://api-fxtrade.oanda.com'}
const protectedTrade=t=>!!(t.stopLossOrder||t.guaranteedStopLossOrder||t.trailingStopLossOrder)
const price=n=>n.toFixed(5)
const valid=x=>Number.isFinite(+x)&&+x>0
const identity=x=>typeof x==='string'&&/^\d{1,24}$/.test(x)
export async function broker(input,send=fetch){
  const {token,mode,id,action}=input
  check(mode==='live'||mode==='practice','Entorno no válido.')
  check(typeof token==='string'&&/^[\w.-]{24,220}$/.test(token),'Verifica el token de OANDA v20.')
  check(['list','account','preview','protect','cycle'].includes(action),'Acción no válida.')
  check(action!=='cycle'||mode==='practice','Solo se permiten entradas automáticas en práctica.')
  async function call(path,order){
    const r=await send(host[mode]+'/v3/'+path,{
      method:order?'POST':'GET',redirect:'manual',signal:AbortSignal.timeout(8500),
      headers:{Authorization:'Bearer '+token,'Content-Type':'application/json','Cache-Control':'no-store'},
      body:order?JSON.stringify({order}):undefined
    })
    check(r.ok,r.status===401||r.status===403?'Acceso denegado. Revisa el entorno y los permisos del token.':
      order?'El bróker no confirmó la orden. Revisa OANDA antes de repetir.':'OANDA no respondió correctamente. Comprueba tu cuenta.')
    return r.json()
  }
  const validID=x=>typeof x==='string'&&/^\d{3}-\d{3}-\d{6,12}-\d{3}$/.test(x)
  if(action==='list')return {ids:(await call('accounts')).accounts.map(a=>a.id).filter(validID)}
  check(validID(id),'Cuenta no válida.')
  const base='accounts/'+id
  const state=await call(base)
  const a=state.account
  check(a.id===id&&Array.isArray(a.trades)&&Array.isArray(a.orders),'Estado de cuenta incompleto.')
  if(action==='account')return {currency:a.currency,balance:a.balance,nav:a.NAV,pl:a.unrealizedPL,
    margin:a.marginUsed,pending:a.orders.length,trades:a.trades.map(t=>({
      id:t.id,instrument:t.instrument,units:t.currentUnits,pl:t.unrealizedPL,price:t.price,
      protected:protectedTrade(t),eligible:pairs.includes(t.instrument)&&!protectedTrade(t)&&t.state==='OPEN'
    }))}
  async function quote(pair){
    const q=(await call(base+'/pricing?instruments='+pair)).prices?.[0]
    check(q?.instrument===pair&&q.tradeable===true&&Math.abs(Date.now()-Date.parse(q.time))<30000,
      'Mercado cerrado o cotización sin actualizar.')
    const bid=+q.bids[0].price,ask=+q.asks[0].price
    check(valid(bid)&&valid(ask)&&ask>=bid&&ask-bid<=0.00030,'Spread superior a 3 pips o precio inválido.')
    return {bid,ask}
  }
  if(action==='preview'||action==='protect'){
    const trade=a.trades.find(t=>t.id===input.trade)
    check(identity(input.trade)&&trade?.state==='OPEN'&&pairs.includes(trade.instrument)&&!protectedTrade(trade),
      'Solo se puede añadir un stop a una operación abierta sin protección en EUR/USD o GBP/USD.')
    check(Number.isInteger(input.pips)&&input.pips>=10&&input.pips<=250,'Elige entre 10 y 250 pips enteros.')
    const long=+trade.currentUnits>0
    const {bid,ask}=await quote(trade.instrument)
    const ref=long?bid:ask
    const direction=long?1:-1
    const level=price(ref-direction*input.pips/10000)
    check(identity(state.lastTransactionID),'No se pudo validar la versión de la cuenta.')
    if(action==='preview')return {level,ref,transaction:state.lastTransactionID,at:Date.now(),
      instrument:trade.instrument,units:trade.currentUnits,trade:trade.id}
    check(input.confirm===mode+'-STOP-'+trade.id&&input.transaction===state.lastTransactionID&&
      Number.isFinite(input.at)&&Math.abs(Date.now()-input.at)<30000&&
      typeof input.level==='string'&&/^\d\.\d{5}$/.test(input.level)&&valid(input.level)&&
      (ref-Number(input.level))*direction>=0.0005&&Math.abs(+level-Number(input.level))<=0.0003,
      'La vista previa venció o cambió el precio. Vuelve a revisar el stop.')
    const result=await call(base+'/orders',{type:'STOP_LOSS',tradeID:trade.id,price:input.level,timeInForce:'GTC'})
    check(result.orderCreateTransaction?.type==='STOP_LOSS_ORDER'&&!result.orderCancelTransaction,
      'Stop sin confirmar. Comprueba OANDA antes de continuar.')
    return {message:'Stop aceptado por OANDA. Orden '+result.orderCreateTransaction.id}
  }
  // No market order route exists for live accounts.
  check(mode==='practice'&&input.confirm==='PRACTICE-ONCE'&&pairs.includes(input.pair),'Falta activar la sesión de práctica.')
  check(a.trades.length===0&&a.orders.length===0&&+a.openPositionCount===0&&a.currency==='USD'&&
    +a.marginAvailable>=100&&+a.NAV>=100,'Práctica requiere cuenta USD sin operaciones ni órdenes y margen libre de 100 USD.')
  const pair=input.pair
  const candles=await call('instruments/'+pair+'/candles?granularity=H1&price=M&count=400')
  check(candles.instrument===pair,'Instrumento incorrecto.')
  const data=forecast(candles.candles.filter(c=>c.complete).map(c=>({time:Date.parse(c.time)/1000,close:+c.mid.c})))
  const e=data.estimate,s=data.stats
  if(!e||!s||s.count<50||s.brier>=0.25||s.hits/s.count<=0.5||Math.abs(e.p-.5)<0.15)
    return {waiting:true,message:'En espera · datos insuficientes o sin ventaja histórica para '+pair+'.'}
  const {bid,ask}=await quote(pair)
  const long=e.p>0.5, entry=long?ask:bid,sign=long?1:-1
  check(Math.abs(entry/data.price-1)<0.003,'El precio se alejó del último cierre.')
  // Re-check the broker ledger immediately before dispatch. Never retry a write.
  const fresh=await call(base+'/summary')
  check(identity(state.lastTransactionID)&&fresh.lastTransactionID===state.lastTransactionID,'Cambió el estado de la cuenta.')
  const result=await call(base+'/orders',{type:'MARKET',instrument:pair,units:String(100*sign),timeInForce:'FOK',
    positionFill:'OPEN_ONLY',priceBound:price(entry+sign*0.0002),
    stopLossOnFill:{price:price(entry-sign*0.002)},takeProfitOnFill:{price:price(entry+sign*0.004)}})
  check(result.orderFillTransaction?.id,'Práctica sin ejecución confirmada. Revisa la cuenta.')
  return {message:'Práctica ejecutada · transacción '+result.orderFillTransaction.id}
}
