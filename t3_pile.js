const {World3}=require('./engine3d.js');
function pile(n,opt){const w=new World3(opt);w.addPlane(0,0,1,0);const L=6;
 w.addBox(-L-0.5,0,4,0.5,L,4);w.addBox(L+0.5,0,4,0.5,L,4);w.addBox(0,-L-0.5,4,L,0.5,4);w.addBox(0,L+0.5,4,L,0.5,4);
 const balls=[];let s=7;const rnd=()=>(s=(s*16807)%2147483647)/2147483647;
 for(let i=0;i<n;i++){const gx=i%4,gy=Math.floor(i/4)%4,gz=Math.floor(i/16);balls.push(w.addBall(-4.5+gx*3+(rnd()-.5)*.3,-4.5+gy*3+(rnd()-.5)*.3,3+gz*2.3,1,{},i%4));}
 let ms=0,cnt=0,t0=Date.now();
 for(let i=0;i<60*8;i++){w.step(1/60);if(i>60){ms+=w.stats.ms;cnt++}}
 let ke=w.stats.ke,asl=balls.filter(b=>b.asleep).length,maxz=Math.max(...balls.map(b=>b.cz)),out=balls.filter(b=>Math.abs(b.cx)>L||Math.abs(b.cy)>L||b.cz<0).length;
 // tiempo en movimiento (primeros 2 s)
 console.log(String(n).padStart(4),'bolas | ms/paso medio',(ms/cnt).toFixed(1),'| KE',ke.toFixed(1),'| dormidas',asl,'/',n,'| z máx',maxz.toFixed(2),'| fuera',out,'| solape máx',w.stats.maxOverlap.toFixed(3),'| contactos',w.stats.contacts)}
pile(16);pile(48);pile(96);
