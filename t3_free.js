const {World3}=require('./engine3d.js');
function trial(label,o,mat,setup){const w=new World3(o);w.g=[0,0,0];w.sleepOn=false;const b=w.addBall(0,0,0,1,mat);setup(w,b);
 const out=[];for(let i=0;i<=180;i++){w.step(1/60);if(i%30===0){let ke=0,px=0,py=0,pz=0;for(let k=0;k<b.count;k++){const t=b.start+k;ke+=0.5*(w.vx[t]**2+w.vy[t]**2+w.vz[t]**2)/w.w[t];px+=w.vx[t];py+=w.vy[t];pz+=w.vz[t]}out.push(ke.toFixed(2)+'|p'+(Math.hypot(px,py,pz)/b.count).toFixed(2))}}
 console.log(label.padEnd(30),out.join('  '))}
const squash=(w,b)=>{for(let k=0;k<b.count;k++){const i=b.start+k;w.z[i]*=0.5;w.x[i]*=1.2;w.y[i]*=1.2;}};
const spin=(w,b)=>{for(let k=0;k<b.count;k++){const i=b.start+k;w.vx[i]=-w.y[i]*5;w.vy[i]=w.x[i]*5;}};
for(const k of [0.05,0.3,0.9])trial('aplastada, shapeK '+k,{},{shapeK:k},squash);
for(const k of [0.05,0.3,0.9])trial('girando, shapeK '+k,{},{shapeK:k},spin);
trial('aplastada N20 k.3',{N:20},{shapeK:0.3},squash);
