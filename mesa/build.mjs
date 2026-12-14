import {readFile,writeFile} from 'node:fs/promises'
const files={}
for(const file of ['index.html','style.css','client.js','account.js','launch.js']){
  files[file]=await readFile(new URL(file,import.meta.url),'utf8')
}
await writeFile(new URL('bundle.mjs',import.meta.url),'export default '+JSON.stringify(files))
