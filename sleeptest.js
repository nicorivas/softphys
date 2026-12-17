const {World}=require('./engine.js');
function mk(){const w=new World();w.addWall(-2,-1,16,-1,2);w.addWall(-1,-1,-1,200,2);w.addWall(15,-1,15,200,2);return w}
// 1) pila dormida; quitar una de abajo -> las de arriba deben caer
{const w=mk();const bs=[];for(let r=0;r<5;r++)for(let k=0;k<6;k++)bs.push(w.addBall(1.2+k*2.2,1.1+r*2.05,1,{},0));
 for(let i=0;i<60*6;i++)w.step(1/60);const asleep=bs.filter(b=>b.asleep).length;
 const target=bs[2];w.centroid(target);const before=bs.filter(b=>b!==target).map(b=>w.centroid(b).cy);
 w.remove(target);for(let i=0;i<60*2;i++)w.step(1/60);
 const dropped=bs.filter((b,i)=>b!==target&&w.centroid(b).cy<before[i-(i>2?1:0)]-0.5).length;
 console.log('1) dormidos antes:',asleep,'/30 | tras quitar una bola, cuerpos que bajaron >0.5:',dropped,'(esperado ≥1: las de su columna)');}
// 2) impacto contra pila dormida
{const w=mk();const bs=[];for(let r=0;r<4;r++)for(let k=0;k<6;k++)bs.push(w.addBall(1.2+k*2.2,1.1+r*2.05,1,{},0));
 for(let i=0;i<60*6;i++)w.step(1/60);const a0=bs.filter(b=>b.asleep).length;
 const sh=w.addBall(7,16,1,{},1);for(let k=0;k<sh.count;k++)w.vy[sh.start+k]=-25;for(let i=0;i<60*1.5;i++)w.step(1/60);
 console.log('2) dormidos antes del impacto',a0,'→ después',bs.filter(b=>b.asleep).length,'(deben despertar los golpeados)');}
// 3) cambio de gravedad despierta
{const w=mk();const b=w.addBall(8,1.1,1);for(let i=0;i<60*4;i++)w.step(1/60);const s0=b.asleep;w.g=[10,-20];w.wakeAll();for(let i=0;i<60;i++)w.step(1/60);console.log('3) dormida',s0,'| tras inclinar gravedad se mueve:',Math.abs(w.centroid(b).cx-8)>0.1);}
// 4) sin dormir vs con dormir dan el mismo resultado visible (posiciones finales de una caída)
{const run=(sl)=>{const w=mk();w.sleepOn=sl;const bs=[];for(let i=0;i<20;i++)bs.push(w.addBall(2+(i%5)*2.4,3+Math.floor(i/5)*2.3,1,{},0));for(let i=0;i<60*8;i++)w.step(1/60);return bs.map(b=>w.centroid(b).cy)};
 const a=run(true),b=run(false);let d=0;a.forEach((v,i)=>d=Math.max(d,Math.abs(v-b[i])));console.log('4) diferencia máx de altura final con/sin dormir:',d.toFixed(3));}
