const fs=require('fs');const SP=require('./engine3d.js');
(async()=>{await SP.init(fs.readFileSync('wasm/kernel3d.wasm'));
 const n=+process.argv[2]||100;const w=new SP.World3();w.addPlane(0,0,1,0);const L=Math.max(6,Math.sqrt(n)*1.5);
 w.addBox(-L-.5,0,4,.5,L+1,4);w.addBox(L+.5,0,4,.5,L+1,4);w.addBox(0,-L-.5,4,L+1,.5,4);w.addBox(0,L+.5,4,L+1,.5,4);
 let s=7;const rnd=()=>(s=(s*16807)%2147483647)/2147483647;const per=Math.floor(L*2/2.6);
 for(let i=0;i<n;i++){const gx=i%per,gy=Math.floor(i/per)%per,gz=Math.floor(i/(per*per));w.addBall(-L+1.3+gx*2.6+(rnd()-.5)*.3,-L+1.3+gy*2.6+(rnd()-.5)*.3,3+gz*2.3,1,{},i%4)}
 const T={sync:0,kern:0,graph:0,rest:0};const k=w.k,sub=k.substep;let kn=0;
 const g0=w._graph.bind(w),sy=w._syncW.bind(w);
 w._graph=()=>{const t=performance.now();g0();T.graph+=performance.now()-t};
 w._syncW=()=>{const t=performance.now();sy();T.sync+=performance.now()-t};
 k.substep=(h)=>{const t=performance.now();const r=sub(h);T.kern+=performance.now()-t;kn++;return r};
 let tot=0,c=0;for(let i=0;i<200;i++){const t=performance.now();w.step(1/60);if(i>=20){tot+=performance.now()-t;c++}if(i==19){T.sync=T.kern=T.graph=0;kn=0}}
 const f=v=>(v/c).toFixed(2);console.log(n,'bolas  total',f(tot),'ms/paso | kernel',f(T.kern),'| grafo',f(T.graph),'| sync',f(T.sync),'| resto (sueño, ke, centroides)',((tot-T.kern-T.graph-T.sync)/c).toFixed(2),'| contactos',w.nc)})();
