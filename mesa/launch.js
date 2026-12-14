// Keep controls outside React. Next can replace the body during hydration.
const controls=document.createElement('template')
controls.innerHTML=markup
const tools=controls.content.querySelector('#terminalTools')
const dialog=controls.content.querySelector('#installation')
// Append outside the React root. Preserve the active instrument when opening the report.
const link=document.createElement('a')
link.href='/'
link.textContent='← Mercados'
link.addEventListener('click',()=>{
 const s=document.querySelector('.symbol-tabs .active')?.firstChild?.textContent.trim()
 link.href='/mesa/inicio'+(/^(EURUSD|GBPUSD|XAUUSD|BTCUSD|NAS100)$/.test(s)?'?s='+s:'')
})

tools.prepend(link)
function mount(){
  if(!document.body||!document.querySelector('body > .app')||tools.isConnected)return
  document.body.prepend(tools,dialog)
  fit()
  const manifest=document.querySelector('link[rel=manifest]')||document.createElement('link')
  manifest.rel='manifest';manifest.href='/mesa/app.webmanifest'
  if(!manifest.isConnected)document.head.append(manifest)
  document.dispatchEvent(new Event('terminal-ready'))
}
const changes=new MutationObserver(mount)
changes.observe(document.documentElement,{childList:true,subtree:true})
if(document.readyState==='complete')mount()
else window.addEventListener('load',mount,{once:true})
function fit(){
  if(tools.isConnected)document.body.style.setProperty('--toolbar',tools.offsetHeight+'px')
}
new ResizeObserver(fit).observe(tools)
fit()
