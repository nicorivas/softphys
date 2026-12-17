const {World}=require('./engine.js');
function run(mat,floorF,rows,sec=8,fl){const w=new World();for(const o of (fl||[]))Object.assign(w,o);
 w.addWall(-2,-1,40,-1,2,{friction:floorF});w.addWall(-1,-1,-1,60,2);w.addWall(40,-1,40,60,2);
 let id=0;const bs=[];for(let r=0;r<rows;r++)for(let k=0;k<rows-r;k++)bs.push(w.addBall(10+k*2.02+r*1.01,1.02+r*1.75,1,mat,id++%3));
 const h0=0;for(let i=0;i<sec*60;i++)w.step(1/60);
 let top=0,minx=1e9,maxx=-1e9;for(const b of bs){w.centroid(b);top=Math.max(top,b.cy);minx=Math.min(minx,b.cx);maxx=Math.max(maxx,b.cx)}
 return `alto ${top.toFixed(2)} (inicial ${(1.02+(rows-1)*1.75).toFixed(2)}) ancho ${(maxx-minx).toFixed(1)} (inicial ${(rows-1)*2.02}) KE ${w.stats.ke.toFixed(2)}`}
for(const rows of [3,6]){console.log('--- filas',rows);
 console.log('media μ.6        ',run({},0.7,rows));
 console.log('μ=1.2            ',run({friction:1.2},1.2,rows));
 console.log('rígida μ.6       ',run({shapeK:0.95,areaC:1e-6},0.7,rows));
 console.log('rígida μ1.2      ',run({shapeK:0.95,areaC:1e-6,friction:1.2},1.2,rows));
 console.log('rígida μ1.2 sub16',run({shapeK:0.95,areaC:1e-6,friction:1.2},1.2,rows,8,[{substeps:16,iters:3}]));}
