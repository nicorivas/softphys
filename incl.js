const {World,Shapes}=require('./engine.js');
function trial(mu,deg,sh,opts={}){const a=deg*Math.PI/180;const w=new World();Object.assign(w,opts);
 const x1=60*Math.cos(a),y1=-60*Math.sin(a);w.addSolid([[0,0],[x1,y1],[x1,y1-2],[0,-2]],false,{friction:mu});
 const nx=Math.sin(a),ny=Math.cos(a);let b;
 const mat={shapeK:0.95,areaC:1e-6,friction:mu};
 if(sh==='box'){b=w.addSoft(Shapes.rbox(2,2,0.2),10*Math.cos(a)+nx*1.02,-10*Math.sin(a)+ny*1.02,-a,mat,0);}
 else b=w.addBall(10*Math.cos(a)+nx*1.02,-10*Math.sin(a)+ny*1.02,1,mat,0);
 for(let i=0;i<60*3;i++)w.step(1/60);w.centroid(b);const d=Math.hypot(b.cx-(10*Math.cos(a)+nx*1.02),b.cy-(-10*Math.sin(a)+ny*1.02));return d;}
for(const mu of [0.3,0.6,1.0]){const crit=Math.atan(mu)*180/Math.PI;
 const res=[];for(const dd of [-8,-3,3,8]){res.push((crit+dd).toFixed(0)+'°→'+trial(mu,crit+dd,'box').toFixed(1))}
 console.log('BLOQUE μ',mu,'(crit',crit.toFixed(1)+'°) desplazamiento en 3s:',res.join('  '));}
console.log('--- μ=1, 40° (debe sostenerse hasta 45°) ---');
for(const [n,o] of [['base',{}],['iters 4',{iters:4}],['subpasos 16',{substeps:16}],['subpasos 16 iters 1',{substeps:16,iters:1}],['skin 0.005',{skin:0.005}],['skin 0.06',{skin:0.06}]])console.log(n.padEnd(22),trial(1.0,40,'box',o).toFixed(2));
