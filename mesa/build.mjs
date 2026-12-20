import {readFile,writeFile} from 'node:fs/promises'
const files={}
for(const file of ["markets.html","markets.css","markets.js","oro.html","oro.css","oro.js","index.html","style.css","client.js","account.js","launch.js","home.html","home.css","home.js","chart.js","indicators.mjs","mark.svg","desk.js","politicas.html","mobile.js","mobile.css","sw.js","offline.html","app.webmanifest","icon-180.png.b64","icon-192.png.b64","icon-512.png.b64","performance.js","labview.js","simulador.html","simulador.js","fusion-ui.js","fusion.css","fusion-scores.js","neural-view.js","guide.js","guide.css","guide-core.js","paired-view.js","review-data.js"]){
  files[file]=await readFile(new URL(file,import.meta.url),'utf8')
}
files['home.html']=files['home.html'].replace('{{DIALOG}}',files['index.html'].match(/<dialog[\s\S]*?<\/dialog>/)[0])
await writeFile(new URL('bundle.mjs',import.meta.url),'export default '+JSON.stringify(files))
