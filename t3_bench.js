const fs=require('fs');const SP=require('./engine3d.js');
function run(n,wasm,opt){const w=new SP.World3(Object.assign({wasm},opt));w.addPlane(0,0,1,0);const L=Math.max(6,Math.sqrt(n)*1.5);
 w.addBox(-L-.5,0,4,.5,L+1,4);w.addBox(L+.5,0,4,.5,L+1,4);w.addBox(0,-L-.5,4,L+1,.5,4);w.addBox(0,L+.5,4,L+1,.5,4);
 let s=7;const rnd=()=>(s=(s*16807)%2147483647)/2147483647;const per=Math.floor(L*2/2.6);const bs=[];
 for(let i=0;i<n;i++){const gx=i%per,gy=Math.floor(i/per)%per,gz=Math.floor(i/(per*per));bs.push(w.addBall(-L+1.3+gx*2.6+(rnd()-.5)*.3,-L+1.3+gy*2.6+(rnd()-.5)*.3,3+gz*2.3,1,{},i%4))}
 let ms=0,c=0,mx=0;for(let i=0;i<300;i++){w.step(1/60);if(i>=20&&i<120){ms+=w.stats.ms;c++;mx=Math.max(mx,w.stats.ms)}}
 return {avg:ms/c,mx,asleep:bs.filter(b=>b.asleep).length,ov:w.stats.maxOverlap,nc:w.nc,w}}
(async()=>{await SP.init(fs.readFileSync('wasm/kernel3d.wasm'));
 for(const n of [50,100,200,400]){const a=run(n,false),b=(a.w.dispose(),run(n,true));console.log(String(n).padStart(4),'bolas | JS',a.avg.toFixed(1),'ms | WASM',b.avg.toFixed(1),'ms (pico',b.mx.toFixed(1)+') | ×'+(a.avg/b.avg).toFixed(1),'| solape',b.ov.toFixed(3),'| dormidas a 5 s',b.asleep+'/'+n);b.w.dispose()}
 console.log('— calidad Rápida (N=20, 5×3) —');for(const n of [200,400]){const b=run(n,true,{N:20,substeps:5,iters:3});console.log(String(n).padStart(4),'bolas WASM',b.avg.toFixed(1),'ms');b.w.dispose()}})();
