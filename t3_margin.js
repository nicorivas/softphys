// el margen Verlet no debe cambiar la física: margen 0.15 vs 0.02 (reconstruye casi cada subpaso), incluyendo proyectiles rápidos
const fs=require('fs');const SP=require('./engine3d.js');
function build(margin,fast){const w=new SP.World3();w.margin=margin;w.addPlane(0,0,1,0);const L=6;
 w.addBox(-L-.5,0,3,.5,L+1,3);w.addBox(L+.5,0,3,.5,L+1,3);w.addBox(0,-L-.5,3,L+1,.5,3);w.addBox(0,L+.5,3,L+1,.5,3);
 let s=9;const rnd=()=>(s=(s*16807)%2147483647)/2147483647;const bs=[];
 for(let i=0;i<30;i++)bs.push(w.addBall(-4.5+(i%4)*3,-4.5+(Math.floor(i/4)%4)*3,2+Math.floor(i/16)*2.6+rnd()*.2,1,{},i%3));
 if(fast){const p=w.addBall(-5.5,0.3,2.3,1,{},0);for(let k=0;k<p.count;k++){w.vx[p.start+k]=45}bs.push(p)}return{w,bs}}
(async()=>{await SP.init(fs.readFileSync('wasm/kernel3d.wasm'));
 for(const fast of [false,true]){const A=build(0.15,fast),B=build(0.02,fast);let worst=0,ctA=0,ctB=0;
  for(let i=1;i<=240;i++){A.w.step(1/60);B.w.step(1/60);ctA+=A.w.nc;ctB+=B.w.nc;if(i%60===0||i===1){let m=0;for(let k=0;k<A.bs.length;k++){A.w.centroid(A.bs[k]);B.w.centroid(B.bs[k]);m=Math.max(m,Math.hypot(A.bs[k].cx-B.bs[k].cx,A.bs[k].cy-B.bs[k].cy,A.bs[k].cz-B.bs[k].cz))}worst=Math.max(worst,m);if(i===1||i===60||i===240)console.log(fast?'proyectil':'quieto  ','paso',String(i).padStart(3),'desvío',m.toExponential(2))}}
  console.log('   contactos acumulados margen .15 =',ctA,'| margen .02 =',ctB)}})();
