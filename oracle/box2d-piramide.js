const pl=require('planck');
function run(rows,mu,gap){const w=new pl.World(pl.Vec2(0,-20));const g=w.createBody();g.createFixture(pl.Edge(pl.Vec2(-50,0),pl.Vec2(50,0)),{friction:mu});
 const bs=[];for(let r=0;r<rows;r++)for(let k=0;k<rows-r;k++){const b=w.createDynamicBody(pl.Vec2(10+k*(2+gap)+r*(1+gap/2),1+r*(1.732+gap)));b.createFixture(pl.Circle(1),{density:1,friction:mu,restitution:0});bs.push(b)}
 for(let i=0;i<60*6;i++)w.step(1/60,8,3);let top=0,mn=1e9,mx=-1e9;for(const b of bs){const p=b.getPosition();top=Math.max(top,p.y);mn=Math.min(mn,p.x);mx=Math.max(mx,p.x)}
 return `alto ${top.toFixed(2)}/${(1+(rows-1)*(1.732+gap)).toFixed(2)} ancho ${(mx-mn).toFixed(1)}/${((rows-1)*(2+gap)).toFixed(1)}`}
for(const mu of [0.6,1.2,3])for(const rows of [3,4,6])console.log('Box2D(planck) filas',rows,'μ',mu,run(rows,mu,0.02));
