const fs=require('fs');const SP=require('./engine.js');
function spread(r,n,x0,x1,y0,sp){const out=[];let t=0;while(out.length<n&&t++<100000){const x=x0+r()*(x1-x0),y=y0+r()*40;if(out.every(o=>Math.hypot(o[0]-x,o[1]-y)>sp))out.push([x,y])}return out}
function build(wasm){let s=7;const r=()=>{s=(s*1664525+1013904223)%4294967296;return s/4294967296};
 const w=new SP.World({wasm});w.addWall(-2,-1,26,-1,2);w.addWall(-1,-1,-1,200,2);w.addWall(25,-1,25,200,2);
 w.addSolid([[-2,18],[0,18],[10,10],[10,8],[-2,8]]);const k=w.addSolid([[18,6],[24,6],[24,7],[18,7]],true);k.motion=(t)=>({x:k.px,y:6.5+2*Math.sin(t*2),ang:0});
 spread(r,60,1.5,23.5,10,2.1).forEach((p,i)=>w.addBall(p[0],p[1]+2,1,{},i%4));return w}
(async()=>{console.log('wasm cargado:',await SP.init(fs.readFileSync('wasm/kernel.wasm')));
 const A=build(false),B=build(true);console.log('A usa wasm:',!!A.k,'| B usa wasm:',!!B.k);
 for(let i=1;i<=300;i++){A.step(1/60);B.step(1/60);if([1,10,30,60,120,300].includes(i)){let d=0,n=0;for(let p=0;p<A.n;p++){d=Math.max(d,Math.abs(A.x[p]-B.x[p]),Math.abs(A.y[p]-B.y[p]))}
  console.log('paso',String(i).padStart(3),'| dif. máx de posición JS vs WASM',d.toExponential(2),'| contactos',A.nc,B.nc,'| solape',A.stats.maxOverlap.toFixed(3),B.stats.maxOverlap.toFixed(3))}}
})();
