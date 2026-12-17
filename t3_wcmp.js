// compara trayectorias JS vs WASM del motor 3D (misma escena, misma semilla)
const fs=require('fs');const SP=require('./engine3d.js');
function scene(wasm){const w=new SP.World3({wasm});w.addPlane(0,0,1,0);const L=5;
 w.addBox(-L-.5,0,2.5,.5,L+1,2.5);w.addBox(L+.5,0,2.5,.5,L+1,2.5);w.addBox(0,-L-.5,2.5,L+1,.5,2.5);w.addBox(0,L+.5,2.5,L+1,.5,2.5);
 const nx=41,ny=41,h=new Float64Array(nx*ny);for(let j=0;j<ny;j++)for(let i=0;i<nx;i++){const x=-5+i*.25,y=-5+j*.25;h[j*nx+i]=1.2+0.3*Math.sin(x)*Math.cos(y)}w.addHeightfield(-5,-5,nx,ny,.25,h);
 w.addCapsule(-2,0,2.5,2,0,2.5,0.4);w.addSphere(0,3,1.5,1);
 let s=11;const rnd=()=>(s=(s*16807)%2147483647)/2147483647;const bs=[];for(let i=0;i<12;i++)bs.push(w.addBall((rnd()-.5)*7,(rnd()-.5)*7,4+i*2.5,1,{friction:0.8},i%3));return{w,bs}}
(async()=>{console.log('wasm',await SP.init(fs.readFileSync('wasm/kernel3d.wasm')));
 const A=scene(false);console.log('A usa wasm:',!!A.w.k);const B=scene(true);console.log('B usa wasm:',!!B.w.k);
 for(const N of [1,10,60,200,400]){let done=A.w.time;while(Math.round(A.w.time*60)<N){A.w.step(1/60);B.w.step(1/60)}
  let m=0;for(let i=0;i<A.bs.length;i++){const a=A.bs[i],b=B.bs[i];A.w.centroid(a);B.w.centroid(b);m=Math.max(m,Math.hypot(a.cx-b.cx,a.cy-b.cy,a.cz-b.cz))}
  console.log('paso',N,'| desvío máx de centroides',m.toExponential(2),'| contactos',A.w.nc,B.w.nc,'| asleep',A.bs.filter(b=>b.asleep).length,B.bs.filter(b=>b.asleep).length)}})();
