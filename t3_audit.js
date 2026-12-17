const fs=require('fs');const SP=require('./engine3d.js');
function build(fast,opt){const w=new SP.World3(opt);w.addPlane(0,0,1,0);const L=6;
 w.addBox(-L-.5,0,3,.5,L+1,3);w.addBox(L+.5,0,3,.5,L+1,3);w.addBox(0,-L-.5,3,L+1,.5,3);w.addBox(0,L+.5,3,L+1,.5,3);
 const nx=41,ny=41,h=new Float64Array(nx*ny);for(let j=0;j<ny;j++)for(let i=0;i<nx;i++)h[j*nx+i]=0.4+0.25*Math.sin(i*.5)*Math.cos(j*.4);w.addHeightfield(-5,-5,nx,ny,.25,h);
 let s=9;const rnd=()=>(s=(s*16807)%2147483647)/2147483647;
 for(let i=0;i<40;i++)w.addBall(-4.5+(i%4)*3,-4.5+(Math.floor(i/4)%4)*3,2.5+Math.floor(i/16)*2.6+rnd()*.2,1,{},i%3);
 for(let k=0;k<fast;k++){const p=w.addBall(-5.2,-3+k*2,3.5,1);for(let q=0;q<p.count;q++){w.vx[p.start+q]=50}}return w}
(async()=>{await SP.init(fs.readFileSync('wasm/kernel3d.wasm'));
 for(const [label,fast,opt] of [['quieto 6×3',0,{}],['proyectiles 50 u/s',3,{}],['1 subpaso/paso',3,{substeps:1,iters:3}],['Alta 8×4',3,{substeps:8,iters:4}],['N=20 Rápida',3,{N:20,substeps:5}]]){
  const w=build(fast,opt);w.pp[27]=1;let steps=0,worstNc=0;for(let i=0;i<300;i++){w.step(1/60);steps++;worstNc=Math.max(worstNc,w.nc)}const miss=w.pp[28];w.dispose();
  console.log(label.padEnd(22),'contactos perdidos',miss,'en',steps,'pasos | máx contactos/subpaso',worstNc,'| solape máx',w.stats.maxOverlap.toFixed(3))}})();
