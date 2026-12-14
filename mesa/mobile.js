(()=>{
  const small=matchMedia('(max-width: 850px), (pointer: coarse) and (max-width: 1180px)')
  const standalone=matchMedia('(display-mode: standalone)')
  const $=id=>document.getElementById(id)
  let preference,installEvent,installed=false
  function read(){
    try{preference=localStorage.getItem('smc.style')}catch{}
    apply()
  }
  function apply(){
    const light=preference==='light'||(preference!=='dark'&&small.matches)
    document.documentElement.dataset.style=light?'light':'dark'
    for(const meta of document.querySelectorAll('meta[name="theme-color"]'))meta.content=light?'#ffffff':'#0f1826'
    if(!document.body)return
    document.body.classList.toggle('light',light)
    $('lightMode')?.setAttribute('aria-pressed',String(light))
    $('darkMode')?.setAttribute('aria-pressed',String(!light))
    window.dispatchEvent(new Event('theme-update'))
  }
  function closeMenu(focus=false){
    const menu=$('preferences')
    if(!menu?.open)return
    menu.open=false
    if(focus)menu.querySelector('summary').focus()
  }
  document.addEventListener('pointerdown',e=>{if(!$('preferences')?.contains(e.target))closeMenu()})
  document.addEventListener('keydown',e=>{if(e.key==='Escape')closeMenu(true)})
  document.addEventListener('focusin',e=>{if(!$('preferences')?.contains(e.target))closeMenu()})
  function choose(mode){
    closeMenu(true)
    preference=mode
    try{localStorage.setItem('smc.style',mode)}catch{}
    apply()
  }
  function updateInstall(){
    const done=installed||standalone.matches||navigator.standalone===true
    if($('installApp'))$('installApp').hidden=done
    if(done&&$('installation')?.open)$('installation').close()
    if($('nativeInstall'))$('nativeInstall').hidden=!installEvent
  }
  async function install(){
    closeMenu(true)
    const prompt=installEvent
    if(prompt){
      installEvent=null
      updateInstall()
      try{
        await prompt.prompt()
        const choice=await prompt.userChoice
        if(choice.outcome==='accepted')$('installation').close()
        return
      }catch{}
    }
    if(!$('installation').open)$('installation').showModal()
  }
  const terminal=location.pathname==='/mesa/terminal'
  if(!terminal)read()
  small.addEventListener?.('change',apply)
  standalone.addEventListener?.('change',updateInstall)
  addEventListener('storage',e=>{if(!e.key||e.key==='smc.style')read()})
  addEventListener('pageshow',()=>{read();updateInstall()})
  addEventListener('beforeinstallprompt',e=>{e.preventDefault();installEvent=e;updateInstall()})
  addEventListener('appinstalled',()=>{installed=true;installEvent=null;updateInstall()})
  let registered=false
  document.addEventListener(terminal?'terminal-ready':'DOMContentLoaded',()=>{
    read()
    $('lightMode').onclick=()=>choose('light')
    $('darkMode').onclick=()=>choose('dark')
    $('installApp').onclick=$('nativeInstall').onclick=install
    $('closeInstall').onclick=()=>$('installation').close()
    const apple=/iPhone|iPad|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1)
    const guide=$(apple?'iosGuide':/Android/i.test(navigator.userAgent)?'androidGuide':'desktopGuide')
    $('installGuides').prepend(guide)
    guide.open=true
    updateInstall()
    if(!registered&&'serviceWorker' in navigator){
      registered=true
      navigator.serviceWorker.register('/mesa/sw.js',{scope:'/',updateViaCache:'none'}).catch(()=>{
        $('installNote').textContent='El navegador bloqueó el registro. Abre el sitio en una pestaña normal de Safari o Chrome y vuelve a intentarlo.'
      })
    }
  })
})()
