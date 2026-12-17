const fs=require('fs');const SP=require('./engine.js');
function spread(r,n,x0,x1,y0,sp){const out=[];let t=0;while(out.length<n&&t++<100000){const x=x0+r()*(x1-x0),y=y0+r()*60;if(out.every(o=>Math.hypot(o[0]-x,o[1]-y)>sp))out.push([x,y])}return out}
function bench(N,o){let s=3;const r=()=>{s=(s*1664525+1013904223)%4294967296;return s/4294967296};
 const w=new SP.World(o);Object.assign(w,o);w.addWall(-2,-1,42,-1,2);w.addWall(-1,-1,-1,200,2);w.addWall(41,-1,41,200,2);
 spread(r,N,1.5,38.5,2,2.1).forEach((p,i)=>w.addBall(p[0],p[1]+2,1,{},i%4));
 for(let i=0;i<60*3;i++)w.step(1/60);const t0=process.hrtime.bigint();for(let i=0;i<60;i++)w.step(1/60);
 const ms=Number(process.hrtime.bigint()-t0)/60/1e6;return {ms:ms.toFixed(1),wasm:!!w.k,asleep:w.bodies.filter(b=>b.asleep).length,contacts:w.nc}}
(async()=>{await SP.init(fs.readFileSync('wasm/kernel.wasm'));
 for(const N of [100,300,600]){for(const [n,o] of [['JS  N16',{wasm:false,sleepOn:false}],['WASM N16',{sleepOn:false}],['WASM N10',{sleepOn:false,ballSpacing:0.63,ballMin:8}],['WASM N16 +dormir',{}]]){const r=bench(N,o);console.log(String(N).padStart(4),'bolas',n.padEnd(18),r.ms.padStart(6),'ms/frame | dormidos',r.asleep,'| contactos',r.contacts)}}
})();
