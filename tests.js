const SP=require("./engine.js");const {World,Shapes}=SP;
const P=(...a)=>console.log(...a);
function box(w,W=24,H=200){w.addWall(-2,-1,W+2,-1,2);w.addWall(-1,-1,-1,H,2);w.addWall(W+1,-1,W+1,H,2);}
function spread(r,n,x0,x1,y0,sp){const out=[];let tries=0;while(out.length<n&&tries++<100000){const x=x0+r()*(x1-x0),y=y0+r()*40;if(out.every(o=>Math.hypot(o[0]-x,o[1]-y)>sp))out.push([x,y])}return out}
function rng(s){return()=>{s=(s*1664525+1013904223)%4294967296;return s/4294967296}}
function run(w,sec,every,fn){for(let i=0;i<sec*60;i++){w.step(1/60);if(fn&&i%every===0)fn(i/60)}}
// T1 pile
{const w=new World();box(w);const r=rng(5);spread(r,150,1.5,22.5,2,2.1).forEach((p,i)=>w.addBall(p[0],p[1]+2,1,{},i%4));
 let t0=Date.now();run(w,12,1);const ms=(Date.now()-t0)/720;
 let maxPen=0,sumv=0;for(const b of w.bodies)if(b.kind===0){let hi=-1e9;for(let k=0;k<b.count;k++)sumv+=Math.hypot(w.vx[b.start+k],w.vy[b.start+k]);}
 // chequeos: ningún cuerpo fuera de caja
 let out=0;for(const b of w.bodies)if(b.kind===0){w.centroid(b);if(b.cx<0||b.cx>24||b.cy<0)out++}
 // kinetic jitter over next 2 s
 let ke=0,n=0;run(w,2,10,()=>{ke+=w.stats.ke;n++});
 P('PILA 150: paso',ms.toFixed(2),'ms | fuera de la caja',out,'| KE medio en reposo',(ke/n).toFixed(2),'| solape máx',w.stats.maxOverlap.toFixed(3),'| contactos',w.stats.contacts);}
// T2 pirámide 3 filas, fricción alta (como Box2D: con μ≥1.2 se sostiene, con 0.6 no)
{for(const mu of [0.6,1.2]){const w=new World();box(w,24,60);w.bodies[0].mat.friction=mu;let id=0;for(let row=0;row<3;row++)for(let k=0;k<3-row;k++)w.addBall(9+k*2.02+row*1.01,1.02+row*1.75,1,{friction:mu},id++%3);
 run(w,6,1);const top=w.bodies.filter(b=>b.kind===0).reduce((m,b)=>Math.max(m,w.centroid(b).cy),0);P('PIRÁMIDE 3 filas μ',mu,': altura',top.toFixed(2),'(4.52 en pie) | KE',w.stats.ke.toFixed(3));}}
// T3 tunnel
{let ok=0;for(const sp of [20,35,50,60]){const w=new World();w.addWall(10,-5,10,10,0.4);w.addWall(-30,-1,30,-1,2);const b=w.addBall(0,2,1);for(let k=0;k<b.count;k++)w.vx[b.start+k]=sp;run(w,1.2,1);w.centroid(b);P('  túnel v='+sp,b.cx<9.5?'OK retenida':'ATRAVESÓ',b.cx.toFixed(2));}}
// T4 roll
{const w=new World();const a=20*Math.PI/180;w.g=[0,-20];w.addWall(-40*Math.cos(a)+30,-40*Math.sin(a)+ (-1),40*Math.cos(a)+30,40*Math.sin(a)-1,2);
 // rampa descendente hacia la derecha: de (−10,+14) a (70,−14) aprox
 const w2=new World();const x0=0,y0=10,x1=40*Math.cos(a),y1=y0-40*Math.sin(a);w2.addWall(x0,y0-1,x1,y1-1,2);const nx=Math.sin(a),ny=Math.cos(a);
 const b=w2.addBall(3+nx,y0-3*Math.tan(a)+ny*1.02,1,{},0);let t=0;
 run(w2,2.5,1);w2.centroid(b);let L=0,I=0,vcx=0,vcy=0;const s=b.start;for(let k=0;k<b.count;k++){vcx+=w2.vx[s+k];vcy+=w2.vy[s+k]}vcx/=b.count;vcy/=b.count;
 for(let k=0;k<b.count;k++){const rx=w2.x[s+k]-b.cx,ry=w2.y[s+k]-b.cy;L+=rx*(w2.vy[s+k]-vcy)-ry*(w2.vx[s+k]-vcx);I+=rx*rx+ry*ry}
 const om=L/I,v=Math.hypot(vcx,vcy);P('RODADURA 20°: v',v.toFixed(2),'ω',om.toFixed(2),'|ω·R/v| =',Math.abs(om/v).toFixed(2),'(1.0 = rueda sin deslizar)');}
// T5 hopper jam
for(const th of [1.6,2.0,2.4,3.0]){const w=new World();const W=16;w.addWall(-1,-1,-1,200,2);w.addWall(W+1,-1,W+1,200,2);
 const c=W/2,y=8;const L=[[0,y+8],[c-th/2,y]],R=[[W,y+8],[c+th/2,y]];w.addWall(L[0][0],L[0][1],L[1][0],L[1][1],1.4);w.addWall(R[0][0],R[0][1],R[1][0],R[1][1],1.4);
 w.addWall(-5,-30,25,-30,2);const r=rng(9);spread(r,40,1.8,W-1.8,y+3,2.15).forEach((p,i)=>w.addBall(p[0],p[1]+y/3,1,{},i%4));
 let passed=0,t=0;for(;t<20*60;t++){w.step(1/60);if(t%30===0){passed=0;for(const b of w.bodies)if(b.kind===0&&w.centroid(b).cy<y-1)passed++;if(passed===40)break}}
 P('TOLVA garganta',th.toFixed(1),'(=',(th/2).toFixed(2),'D) → pasaron',passed,'/40 en',(t/60).toFixed(1),'s | solape',w.stats.maxOverlap.toFixed(3));}
// T6 energy conservation / elasticity: drop
{for(const k of [0.15,0.35,0.9]){const w=new World();w.addWall(-20,-1,20,-1,2);const b=w.addBall(0,10,1,{shapeK:k});let top=0,bounced=false,lastvy=0;
  for(let i=0;i<60*4;i++){w.step(1/60);w.centroid(b);let vy=0;for(let q=0;q<b.count;q++)vy+=w.vy[b.start+q];vy/=b.count;if(lastvy<0&&vy>0&&!bounced){bounced=true}if(bounced&&vy<0&&lastvy>=0){top=b.cy}lastvy=vy;}
  P('REBOTE shapeK',k,'→ altura 2ª cima',top.toFixed(2),'(caída desde 10)');}}
// T7 perf
for(const N of [200,400]){const w=new World();box(w,40,60);const r=rng(3);spread(r,N,1.5,38.5,2,2.1).forEach((p,i)=>w.addBall(p[0],p[1]+2,1,{},i%4));run(w,4,1);let t0=Date.now();run(w,2,1);P('RENDIMIENTO',N,'bolas:',((Date.now()-t0)/120).toFixed(1),'ms/frame (8 subpasos×2 iter) | contactos',w.stats.contacts,'| KE',w.stats.ke.toFixed(1));}
