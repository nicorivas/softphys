const {World}=require('./engine.js');
function spread(r,n,x0,x1,y0,sp){const out=[];let t=0;while(out.length<n&&t++<100000){const x=x0+r()*(x1-x0),y=y0+r()*40;if(out.every(o=>Math.hypot(o[0]-x,o[1]-y)>sp))out.push([x,y])}return out}
function trial(th,mat,seed){const w=new World();const W=16,y=8,c=W/2;let s=seed;const r=()=>{s=(s*1664525+1013904223)%4294967296;return s/4294967296};
 w.addWall(-1,-1,-1,200,2);w.addWall(W+1,-1,W+1,200,2);w.addSolid([[-2,y+8],[0,y+8],[c-th/2,y],[c-th/2,y-1.5],[-2,y-1.5]]);w.addSolid([[W+2,y+8],[W,y+8],[c+th/2,y],[c+th/2,y-1.5],[W+2,y-1.5]]);w.addWall(-5,-30,25,-30,2);
 spread(r,40,1.8,W-1.8,y+3,2.15).forEach((p,i)=>w.addBall(p[0],p[1]-y/2,1,mat,i%4));
 let t=0,passed=0;for(;t<25*60;t++){w.step(1/60);if(t%30===0){passed=0;for(const b of w.bodies)if(b.kind===0&&w.centroid(b).cy<y-1)passed++;if(passed===40)break}}return [passed,t/60];}
for(const [name,mat] of [['blanda',{shapeK:0.15,areaC:1e-4}],['media',{}],['rígida',{shapeK:0.9,areaC:1e-6}]]){
 for(const th of [2.0,3.0,4.0,6.0,8.0]){const res=[1,2,3].map(sd=>trial(th,mat,sd*977));console.log(name,'garganta',th,'→',res.map(r=>r[0]+'/40 '+r[1].toFixed(0)+'s').join(' | '))}}
