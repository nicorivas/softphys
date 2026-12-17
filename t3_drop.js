const {World3}=require('./engine3d.js');
function run(o,mat,label){const w=new World3(o);w.addPlane(0,0,1,0);const b=w.addBall(0,0,4,1,mat);let peak2=0,landed=false,lastvz=0,minz=9;
 for(let i=0;i<60*5;i++){w.step(1/60);w.centroid(b);let vz=0;for(let k=0;k<b.count;k++)vz+=w.vz[b.start+k];vz/=b.count;if(!landed&&b.cz<1.3&&vz<0)landed=true;if(landed&&lastvz>0&&vz<=0&&i>60)peak2=Math.max(peak2,b.cz);lastvz=vz;if(i>240)minz=Math.min(minz,b.cz)}
 let ke=0,n=0;for(let i=0;i<60;i++){w.step(1/60);ke+=w.stats.ke;n++}
 console.log(label.padEnd(34),'2ª cima',peak2.toFixed(2),'| KE final',(ke/n).toFixed(2),'| dormida',b.asleep,'| z',b.cz.toFixed(3));}
run({},{}, 'base 6×3');
run({},{damp:10},'damp 10');
run({substeps:8,iters:4},{}, '8×4');
run({},{shapeK:0.1},'shapeK 0.1');
run({},{pressC:1e-4},'presión blanda');
run({},{shapeK:0.1,damp:8,pressC:1e-4},'blanda+damp');
run({N:20},{}, 'N20');
