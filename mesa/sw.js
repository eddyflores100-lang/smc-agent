const name='alicelabs-smc-offline-v2'
const page='/mesa/offline.html'
const icon='/mesa/icon-192.png'
self.addEventListener('install',event=>event.waitUntil((async()=>{
  const cache=await caches.open(name)
  await cache.addAll([page,icon])
  await self.skipWaiting()
})()))
self.addEventListener('activate',event=>event.waitUntil((async()=>{
  for(const key of await caches.keys())if(key.startsWith('alicelabs-smc-offline-')&&key!==name)await caches.delete(key)
  await self.clients.claim()
})()))
self.addEventListener('fetch',event=>{
  const req=event.request,url=new URL(req.url)
  if(req.method!=='GET'||url.origin!==self.location.origin)return
  if(url.pathname===icon&&!url.search){
    event.respondWith(caches.open(name).then(async c=>await c.match(icon)||fetch(req)))
  }else if(req.mode==='navigate'&&['/','/mesa','/mesa/','/mesa/inicio','/mesa/spot','/mesa/terminal','/mesa/politicas.html'].includes(url.pathname)){
    event.respondWith(fetch(req).catch(async()=>await (await caches.open(name)).match(page)||Response.error()))
  }
})
