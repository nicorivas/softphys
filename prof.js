const {World}=require('./engine.js');
function spread(r,n,x0,x1,y0,sp){const out=[];let t=0;while(out.length<n&&t++<100000){const x=x0+r()*(x1-x0),y=y0+r()*60;if(out.every(o=>Math.hypot(o[0]-x,o[1]-y)>sp))out.push([x,y])}return out}
module.exports=function(N,opt={},report=true){let s=3;const r=()=>{s=(s*1664525+1013904223)%4294967296;return s/4294967296};
const w=new World();Object.assign(w,opt);w.addWall(-2,-1,42,-1,2);w.addWall(-1,-1,-1,200,2);w.addWall(41,-1,41,200,2);
spread(r,N,1.5,38.5,2,2.1).forEach((p,i)=>w.addBall(p[0],p[1]+2,1,{},i%4));
for(let i=0;i<60*8;i++)w.step(1/60);
const T={};for(const f of ['_detect','_solveContacts','_friction','_dampBody','_solveBody']){if(!w[f])continue;const o=w[f].bind(w);w[f]=function(...a){const t=process.hrtime.bigint();const q=o(...a);T[f]=(T[f]||0n)+(process.hrtime.bigint()-t);return q}}
const t0=process.hrtime.bigint();let ke=0;for(let i=0;i<120;i++){w.step(1/60);ke+=w.stats.ke}const tot=Number(process.hrtime.bigint()-t0)/120/1e6;
if(report){console.log('N',N,'total',tot.toFixed(1),'ms/frame | contactos',w.nc,'| KE',(ke/120).toFixed(2),'| solape',w.stats.maxOverlap.toFixed(3));for(const k in T)console.log('  ',k.padEnd(16),(Number(T[k])/120/1e6).toFixed(2),'ms')}
return {tot,w}}
if(require.main===module)module.exports(+process.argv[2]||300);
