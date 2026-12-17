const {World}=require('./engine.js');
function spread(r,n,x0,x1,y0,sp){const out=[];let t=0;while(out.length<n&&t++<100000){const x=x0+r()*(x1-x0),y=y0+r()*60;if(out.every(o=>Math.hypot(o[0]-x,o[1]-y)>sp))out.push([x,y])}return out}
function rng(s){return()=>{s=(s*1664525+1013904223)%4294967296;return s/4294967296}}
module.exports=function(cfg){const o=Object.assign({sleepOn:false},cfg);const R={};
 // a) pirámide 3 filas μ1.3
 {const w=new World();Object.assign(w,o);w.addWall(-2,-1,40,-1,2,{friction:1.3});w.addWall(-1,-1,-1,60,2);w.addWall(40,-1,40,60,2);let id=0;const bs=[];for(let r=0;r<3;r++)for(let k=0;k<3-r;k++)bs.push(w.addBall(10+k*2.02+r*1.01,1.02+r*1.75,1,{friction:1.3},id++%3));
  for(let i=0;i<360;i++)w.step(1/60);let top=0;for(const b of bs)top=Math.max(top,w.centroid(b).cy);R.pir=top>4.2?'ok':'COLAPSA('+top.toFixed(1)+')';}
 // b) KE reposo pila 150
 {const r=rng(5);const w=new World();Object.assign(w,o);w.addWall(-2,-1,26,-1,2);w.addWall(-1,-1,-1,200,2);w.addWall(25,-1,25,200,2);spread(r,150,1.5,23.5,2,2.1).forEach((p,i)=>w.addBall(p[0],p[1]+2,1,{},i%4));
  for(let i=0;i<60*14;i++)w.step(1/60);let ke=0;for(let i=0;i<60;i++){w.step(1/60);ke+=w.stats.ke}R.ke=(ke/60).toFixed(2);R.ov=w.stats.maxOverlap.toFixed(3);}
 // c) tolva garganta 6 (3 semillas)
 {let tt=0,ok=0;for(const sd of [977,1954,2931]){const r=rng(sd);const w=new World();Object.assign(w,o);const W=16,y=8,c=8,th=6;w.addWall(-1,-1,-1,200,2);w.addWall(W+1,-1,W+1,200,2);w.addSolid([[-2,y+8],[0,y+8],[c-th/2,y],[c-th/2,y-1.5],[-2,y-1.5]]);w.addSolid([[W+2,y+8],[W,y+8],[c+th/2,y],[c+th/2,y-1.5],[W+2,y-1.5]]);w.addWall(-5,-30,25,-30,2);
  spread(r,40,1.8,W-1.8,y+3,2.15).forEach((p,i)=>w.addBall(p[0],p[1]-y/2,1,{},i%4));let t=0,pass=0;for(;t<20*60;t++){w.step(1/60);if(t%30===0){pass=0;for(const b of w.bodies)if(b.kind===0&&w.centroid(b).cy<y-1)pass++;if(pass===40)break}}if(pass===40){ok++;tt+=t/60}}R.tolva=ok+'/3 '+(ok?(tt/ok).toFixed(1):'-')+'s';}
 // d) rodadura
 {const a=20*Math.PI/180;const w=new World();Object.assign(w,o);const x1=40*Math.cos(a),y1=10-40*Math.sin(a);w.addWall(0,9,x1,y1-1,2);const nx=Math.sin(a),ny=Math.cos(a);const b=w.addBall(3+nx,10-3*Math.tan(a)+ny*1.02,1,{},0);
  for(let i=0;i<150;i++)w.step(1/60);w.centroid(b);let vcx=0,vcy=0,L=0,I=0;const s=b.start;for(let k=0;k<b.count;k++){vcx+=w.vx[s+k];vcy+=w.vy[s+k]}vcx/=b.count;vcy/=b.count;for(let k=0;k<b.count;k++){const rx=w.x[s+k]-b.cx,ry=w.y[s+k]-b.cy;L+=rx*(w.vy[s+k]-vcy)-ry*(w.vx[s+k]-vcx);I+=rx*rx+ry*ry}R.roll=Math.abs(L/I*1/Math.hypot(vcx,vcy)).toFixed(2);}
 // e) túnel 50
 {const w=new World();Object.assign(w,o);w.addWall(10,-5,10,10,0.4);w.addWall(-30,-1,30,-1,2);const b=w.addBall(0,2,1);for(let k=0;k<b.count;k++)w.vx[b.start+k]=50;for(let i=0;i<72;i++)w.step(1/60);R.tunel=w.centroid(b).cx<9.5?'ok':'ATRAVIESA';}
 // f) tiempo: 300 bolas despiertas en caída
 {const r=rng(3);const w=new World();Object.assign(w,o);w.addWall(-2,-1,42,-1,2);w.addWall(-1,-1,-1,200,2);w.addWall(41,-1,41,200,2);spread(r,300,1.5,38.5,2,2.1).forEach((p,i)=>w.addBall(p[0],p[1]+2,1,{},i%4));
  for(let i=0;i<60*3;i++)w.step(1/60);const t0=process.hrtime.bigint();for(let i=0;i<60;i++)w.step(1/60);R.ms=(Number(process.hrtime.bigint()-t0)/60/1e6).toFixed(1);}
 return R}
if(require.main===module){const cfgs=JSON.parse(process.argv[2]);for(const [n,c] of Object.entries(cfgs)){console.log(n.padEnd(24),JSON.stringify(module.exports(c)))}}
