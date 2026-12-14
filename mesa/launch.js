// Append outside the React root. Preserve the active instrument when opening the report.
const link=document.createElement('a')
link.href='/'
link.textContent='← Volver al gráfico y a la comparativa'
link.setAttribute('style','display:flex;justify-content:center;align-items:center;padding:9px 12px;box-sizing:border-box;height:38px;font:600 14px system-ui;color:#67edce;background:#102433;border-bottom:1px solid #264559;text-decoration:none;position:relative;z-index:10')
link.addEventListener('click',()=>{
 const s=document.querySelector('.symbol-tabs .active')?.firstChild?.textContent.trim()
 link.href='/mesa/inicio'+(/^(EURUSD|GBPUSD|XAUUSD|BTCUSD|NAS100)$/.test(s)?'?s='+s:'')
})
document.body.prepend(link)
const app=document.querySelector('body > .app')
if(app)app.style.setProperty('height',CSS.supports('height','100dvh')?'calc(100dvh - 38px)':'calc(100vh - 38px)','important')
