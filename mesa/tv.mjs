const markets={BTCUSD:'COINBASE:BTCUSD',EURUSD:'FX:EURUSD',GBPUSD:'FX:GBPUSD',XAUUSD:'OANDA:XAUUSD',NAS100:'NASDAQ:NDX'}
export function widget(s,light=false){
  const symbol=markets[s]
  const options={interval:'1h',width:'100%',height:400,isTransparent:false,symbol,showIntervalTabs:true,displayMode:'single',locale:'es',colorTheme:light?'light':'dark'}
  return new Response('<!doctype html><html lang="es"><head><meta charset="utf-8"><style>body{margin:0;font:13px system-ui}'+(light?'body{background:white;color:#142546}a{color:#2059be}':'body{background:#101824;color:#aabbd2}a{color:#91baff}')+'</style></head><body><div class="tradingview-widget-container"><div class="tradingview-widget-container__widget"></div><div class="tradingview-widget-copyright"><a href="https://www.tradingview.com/symbols/'+symbol.replace(':','-')+'/technicals/" rel="noopener nofollow" target="_blank">'+symbol+' · TradingView</a></div><script src="https://s3.tradingview.com/external-embedding/embed-widget-technical-analysis.js" async>'+JSON.stringify(options)+'</script></div></body></html>',{headers:{
    'Content-Type':'text/html; charset=utf-8','Cache-Control':'private, no-store, no-transform',
    'Content-Security-Policy':"sandbox allow-same-origin allow-scripts allow-popups allow-popups-to-escape-sandbox; default-src 'none'; frame-ancestors https://smc.utalabs.tech; script-src https://s3.tradingview.com; style-src 'unsafe-inline' https://*.tradingview.com; frame-src https://*.tradingview.com https://*.tradingview-widget.com"
  }})
}