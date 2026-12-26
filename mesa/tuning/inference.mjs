// Data-only estimators. No provider or broker access.
const sigmoid=x=>1/(1+Math.exp(-x))
const dot=(w,x,b)=>w.reduce((s,v,i)=>s+v*x[i],b)
function boost(tree,x){
  let i=0
  while(tree[i][0]>=0){
    const [j,a,l,r]=tree[i]
    i=Math.fround(x[j])<=a?l:r
  }
  return tree[i][4]
}
export function estimate(model,features,technical=null){
  if(!model||features?.length!==model.center.length||!features.every(Number.isFinite))return null
  if(model.weights.length===6&&!(Number.isFinite(technical)&&technical>=0&&technical<=1))return null
  const z=features.map((v,j)=>Math.max(-4,Math.min(4,(v-model.center[j])/model.scale[j])))
  const linear=m=>sigmoid(dot(m.w,z,m.b))
  const votes=model.linear.map(linear)
  const nn=model.network,gb=model.boost
  votes.push(nn?sigmoid(dot(nn.output,nn.w.map((w,i)=>Math.tanh(dot(w,z,nn.b[i]))),nn.bias)):.5)
  votes.push(gb?sigmoid(gb.trees.reduce((sum,t)=>sum+boost(t,z),gb.bias)):.5)
  if(model.weights.length===6)votes.push(technical)
  const cond=dot(model.weights,votes.map(p=>p-.5),.5)
  const flat=model.flat?linear(model.flat):0
  const p=cond*(1-flat),down=1-p-flat
  if(![p,flat,down].every(n=>Number.isFinite(n)&&n>=0&&n<=1))return null
  const side=flat>Math.max(p,down)?0:Math.sign(cond-.5)
  const edge=Math.abs(p-down)
  return {version:model.version,minutes:model.minutes,lag:model.delay||0,p,flat,side,edge,
    selected:side!==0&&edge>=model.cut}
}

export function review(m,a,technical){
  if(a?.length!==95||!a.every(Number.isFinite)||!Number.isFinite(technical)||technical<0||technical>1)return null
  const t=technical-.5,side=Math.sign(t),magnitude=Math.abs(t)*30
  const x=[magnitude,side,...a.slice(0,36),...[45,46,49,50,53,54,55,56,57,58,59,60,61,62].map(i=>a[i]),
    ...a.slice(36,43).map(Math.abs),...[36,37,38,39,40,41,42,43,44,47,48,51,52].map(i=>side*a[i]),
    ...[55,56,58,59,60].map(i=>magnitude*a[i])]
  if(x.length!==m.w.length)return null
  const z=x.map((v,i)=>Math.max(-4,Math.min(4,(v-m.center[i])/m.scale[i])))
  const edge=sigmoid(dot(m.w,z,m.b))
  return {version:m.version,minutes:60,lag:5,p:side>0?edge:1-edge,flat:0,edge,side,
          selected:side!==0&&edge>=m.cut}
}
