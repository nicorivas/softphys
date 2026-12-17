const {World3}=require('./engine3d.js');
const w=new World3({substeps:6,iters:3});w.addPlane(0,0,1,0);const L=6;
w.addBox(-L-0.5,0,2.5,0.5,L+1,2.5);w.addBox(L+0.5,0,2.5,0.5,L+1,2.5);w.addBox(0,-L-0.5,2.5,L+1,0.5,2.5);w.addBox(0,L+0.5,2.5,L+1,0.5,2.5);
let s=3;const rnd=()=>(s=(s*16807)%2147483647)/2147483647;const balls=[];let tmr=0,removed=0,maxGrp=0,evals=0,ready=0;
for(let i=0;i<60*20;i++){tmr+=1/60;if(tmr>0.2&&balls.filter(b=>b.alive).length<60){tmr=0;const x=(rnd()-.5)*8,y=(rnd()-.5)*8;if(!balls.some(b=>b.alive&&!b.asleep&&Math.hypot(b.cx-x,b.cy-y,b.cz-12)<2.4))balls.push(w.addBall(x,y,12,1,{},Math.floor(rnd()*3)))}
 w.step(1/60);
 if(i%20===0){const gs=w.components(2,true);evals++;for(const g of gs){maxGrp=Math.max(maxGrp,g.length);if(g.length>=3){const still=g.every(b=>b.asleep);const slow=g.every(b=>{let v=0;for(let k=0;k<b.count;k++)v=Math.max(v,Math.hypot(w.vx[b.start+k],w.vy[b.start+k],w.vz[b.start+k]));return v<1.5});if(still||slow){ready++;for(const b of g)w.remove(b);removed+=g.length}}}}}
console.log('grupo máx',maxGrp,'| eliminadas',removed,'| listos',ready,'| pairs',w.pairs.size,'| vivas',balls.filter(b=>b.alive).length,'| dormidas',balls.filter(b=>b.alive&&b.asleep).length);
