const fs=require('fs');const SP=require('./engine3d.js');
(async()=>{await SP.init(fs.readFileSync('wasm/kernel3d.wasm'));
 function mk(wasm){const w=new SP.World3({wasm});let s=5;const rnd=()=>(s=(s*16807)%2147483647)/2147483647;for(let i=0;i<30;i++)w.addBall((rnd())*6,(rnd())*6,(rnd())*6,1);return w}
 const A=mk(false),B=mk(true);A.g=[0,0,0];B.g=[0,0,0];
 A._detect();B._syncW();B.nc=B.k.substep(1e-9);
 // el substep integra con h≈0: las posiciones no cambian
 const set=(w,nc)=>{const S=new Set();for(let k=0;k<nc;k++)S.add(Math.min(w.ci[k],w.cj[k])+':'+Math.max(w.ci[k],w.cj[k]));return S};
 const sa=set(A,A.nc),sb=set(B,B.nc);console.log('JS',sa.size,'WASM',sb.size,'sólo JS',[...sa].filter(x=>!sb.has(x)).length,'sólo WASM',[...sb].filter(x=>!sa.has(x)).length,'cell',A.cell,B.cell)})();
