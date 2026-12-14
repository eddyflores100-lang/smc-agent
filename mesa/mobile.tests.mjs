// Run with node mesa/mobile.tests.mjs. No broker access or external services.
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {runInNewContext} from 'node:vm'
import {inflateSync} from 'node:zlib'
const read=name=>readFile(new URL(name,import.meta.url),'utf8')
const manifest=JSON.parse(await read('app.webmanifest'))
assert.equal(manifest.display,'standalone')
assert.equal(manifest.start_url,'/')
for(const size of [180,192,512]){
  const b=Buffer.from(await read('icon-'+size+'.png.b64'),'base64')
  assert.equal(b.readUInt32BE(16),size)
  assert.equal(b.readUInt32BE(20),size)
  const pos=b.indexOf('IDAT')
  assert.equal(inflateSync(b.subarray(pos+4,pos+4+b.readUInt32BE(pos-4))).length,size*(size+1))
}
const source=await read('mobile.js')
let saved=null
function browser(mobile,standalone=false){
  const elements={},events={}
  const on=(k,f)=>events[k]=f
  const el=id=>elements[id]??={setAttribute(){},prepend(){},showModal(){this.open=true},close(){this.open=false}}
  const document={documentElement:{dataset:{}},body:{classList:{toggle(){}}},querySelectorAll:()=>[],addEventListener:on,getElementById:el}
  const window={document,Event,location:{pathname:'/'},addEventListener:on,dispatchEvent(){},
    navigator:{userAgent:'Android'},localStorage:{getItem:()=>saved,setItem:(k,v)=>{saved=v}},
    matchMedia:q=>({matches:q.includes('standalone')?standalone:mobile})}
  runInNewContext(source,{window,...window})
  events.DOMContentLoaded()
  return {el,events,style:()=>document.documentElement.dataset.style}
}
assert.equal(browser(false).style(),'dark')
const m=browser(true)
assert.equal(m.style(),'light')
m.el('darkMode').onclick()
assert.equal(browser(true).style(),'dark')
m.el('lightMode').onclick()
assert.equal(browser(false).style(),'light')
await m.el('installApp').onclick()
assert(m.el('installation').open&&m.el('androidGuide').open)
let prompts=0
m.events.beforeinstallprompt({preventDefault(){},prompt(){prompts++},userChoice:{outcome:'accepted'}})
await m.el('nativeInstall').onclick()
assert.equal(prompts,1)
m.events.appinstalled()
assert(m.el('installApp').hidden)
assert(browser(true,true).el('installApp').hidden)
const listeners={}
const origin='https://smc.utalabs.tech'
runInNewContext(await read('sw.js'),{URL,self:{location:{origin},addEventListener:(name,f)=>listeners[name]=f},
  fetch:async()=>{throw new Error('offline')},caches:{open:async()=>({match:async key=>key})}})
function request(path,method='GET',mode='navigate'){
  let response
  listeners.fetch({request:{url:origin+path,method,mode},respondWith(promise){response=promise}})
  return response
}
assert.equal(await request('/'),'/mesa/offline.html')
assert.equal(request('/mesa/broker','POST'),undefined)
assert.equal(request('/mesa/report?s=BTCUSD'),undefined)
assert.equal(request('/api/prices'),undefined)
assert.equal(request('/mesa/compare?s=BTCUSD'),undefined)
console.log('OK: manifest, PNGs, themes, install prompt, standalone and offline boundaries')
