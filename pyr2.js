const {World}=require('./engine.js');
function run(mat,fr,rows,opt,sec=6){const w=new World();Object.assign(w,opt);
 w.addWall(-2,-1,40,-1,2,{friction:fr});w.addWall(-1,-1,-1,60,2);w.addWall(40,-1,40,60,2);let id=0;const bs=[];
 for(let r=0;r<rows;r++)for(let k=0;k<rows-r;k++)bs.push(w.addBall(10+k*2.02+r*1.01,1.02+r*1.75,1,mat,id++%3));
 const t0=Date.now();for(let i=0;i<sec*60;i++)w.step(1/60);const ms=(Date.now()-t0)/(sec*60);
 let top=0,mn=1e9,mx=-1e9;for(const b of bs){w.centroid(b);top=Math.max(top,b.cy);mn=Math.min(mn,b.cx);mx=Math.max(mx,b.cx)}
 return `alto ${top.toFixed(2)}/${(1.02+(rows-1)*1.75).toFixed(2)} ancho ${(mx-mn).toFixed(1)}/${((rows-1)*2.02).toFixed(1)} KE ${w.stats.ke.toFixed(2)} ${ms.toFixed(1)}ms`}
const m={shapeK:0.9,areaC:1e-6,friction:1.2};
for(const rows of [3,6])for(const [n,o] of [['8×2',{}],['16×2',{substeps:16}],['16×4',{substeps:16,iters:4}],['32×2',{substeps:32}],['8×6',{iters:6}]])console.log('filas',rows,n.padEnd(5),run(m,1.2,rows,o));
console.log('--- 6 filas, más iteraciones ---');
for(const [n,o] of [['8×10',{iters:10}],['12×8',{substeps:12,iters:8}],['16×8',{substeps:16,iters:8}]])console.log(n.padEnd(6),run(m,1.2,6,o));
console.log('--- 6 filas, fricción enorme μ=3 ---');console.log(run({shapeK:0.9,areaC:1e-6,friction:3},3,6,{iters:6}));
