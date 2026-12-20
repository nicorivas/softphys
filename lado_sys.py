# Revisión sistemática de creación y crecimiento de bolas en Gelatina (juego real, Chromium sin pantalla).
#   python3 lado_sys.py [B|C|A|todo]    (necesita index_lado.html: python3 build_lado.py)
# B: sin gravedad, una bola T (quieta o en movimiento) y una semilla a distinta distancia/ángulo/velocidad relativa.
# C: dos semillas a distintas distancias; semillas junto a pared y esquina.
# A: con gravedad, pila asentada; semillas en huecos y posiciones al azar; bola que cae sobre una semilla que crece.
import subprocess,os,re,sys,json
JS=r"""
const MATS={density:1,edgeC:1e-8,areaC:3e-5,shapeK:0.3,damp:3,friction:0.55,rest:0.05};
const SOFTM=Object.assign({},MATS,{shapeK:0.002,areaC:0.1,damp:0.05,edgeC:1e-3,rest:0.5,friction:0.1});
window.addEventListener('load',()=>{const L=window.__lado;const wait=()=>{if(!L.ready)return setTimeout(wait,20);try{run()}catch(e){const p=document.createElement('pre');p.id='out';p.textContent='ERROR '+e.stack;document.body.appendChild(p);}};wait();
function area(w,b){let A=0;for(let k=0;k<b.count;k++){const i=b.start+k,j=b.start+(k+1)%b.count;A+=w.x[i]*w.y[j]-w.x[j]*w.y[i];}return A/2;}
function monitor(w,seeds,steps,onStep){
  const r={nan:false,areaMin:9,vmax:0,pen:0,br0:L.state().broken};
  for(let s=0;s<steps;s++){L.step(1);if(onStep)onStep(s);
    for(const b of w.bodies){if(!b.alive||b.kind!==0||b.membrane)continue;const q=area(w,b)/b.area0;if(!isFinite(q)){r.nan=true;continue;}
      if(b.r>=0.6||!b.seed)r.areaMin=Math.min(r.areaMin,q);
      for(let k=0;k<b.count;k++){const v=Math.hypot(w.vx[b.start+k],w.vy[b.start+k]);if(v>r.vmax)r.vmax=v;}}}
  // solape: partículas dentro de otro cuerpo vivo
  const bs=w.bodies.filter(b=>b.alive&&b.kind===0&&!b.membrane);
  for(const A of bs)for(const B of bs){if(A===B||Math.hypot(A.cx-B.cx,A.cy-B.cy)>4)continue;
    for(let k=0;k<A.count;k++){const px=w.x[A.start+k],py=w.y[A.start+k];if(!w.inside(B,px,py))continue;let m=9;
      for(let j=0;j<B.count;j++){const a=B.start+j,e=B.start+(j+1)%B.count;const dx=w.x[e]-w.x[a],dy=w.y[e]-w.y[a],LL=dx*dx+dy*dy;let u=LL?((px-w.x[a])*dx+(py-w.y[a])*dy)/LL:0;u=Math.max(0,Math.min(1,u));m=Math.min(m,Math.hypot(w.x[a]+u*dx-px,w.y[a]+u*dy-py));}
      r.pen=Math.max(r.pen,m);}}
  r.broken=L.state().broken-r.br0;return r;}
function outcome(s){return s===null?'rechazada':s==='espera'?'espera':'creada';}
function resumen(name,rows){
  const n=rows.length,bad=rows.filter(r=>r.bad);const oc={};for(const r of rows)oc[r.oc]=(oc[r.oc]||0)+1;
  const grown=rows.filter(r=>r.oc!=='rechazada');const rs=grown.map(r=>r.rf).filter(x=>x!=null);
  const tipos={};for(const r of bad)for(const f of r.bad)tipos[f]=(tipos[f]||0)+1;
  return name+': '+n+' casos '+JSON.stringify(oc)+' | con fallo '+bad.length+' '+JSON.stringify(tipos)+' | r final min '+(rs.length?Math.min(...rs).toFixed(2):'-')+' mediana '+(rs.length?rs.sort((a,b)=>a-b)[rs.length>>1].toFixed(2):'-')+
   ' | areaMin peor '+Math.min(...rows.map(r=>r.areaMin)).toFixed(2)+' vmax p95 '+rows.map(r=>r.vmax).sort((a,b)=>a-b)[Math.floor(n*0.95)].toFixed(1)+' pen max '+Math.max(...rows.map(r=>r.pen)).toFixed(2)+'\n   '+bad.slice(0,6).map(r=>r.id+' => '+r.bad.join('+')).join('\n   ');}
function judge(m,o,limV){const bad=[];if(m.nan)bad.push('NaN');if(m.broken>0)bad.push('cuerpo roto');if(m.areaMin<0.3)bad.push('área<0.3');if(m.pen>0.25)bad.push('solape>0.25');if(m.vmax>limV)bad.push('vmax>'+limV);return bad.length?bad:null;}

function sceneB(gap,alpha,v,beta,soft){
  L.newGame(true);L.explode();L.step(40);const w=L.world;
  const mat=Object.assign({},MATS,SOFTM);
  const T=w.addBall(5,10,1,mat,1);T.r=1;T.grpT=0;
  const a=alpha*Math.PI/180,bt=(alpha+beta)*Math.PI/180;for(let k=0;k<T.count;k++){w.vx[T.start+k]=Math.cos(bt)*v;w.vy[T.start+k]=Math.sin(bt)*v;}
  w.centroid(T);L.setNext(0);L.step(0);
  const sx=5+(1+gap)*Math.cos(a),sy=10+(1+gap)*Math.sin(a);
  const s=L.spawn(sx,sy);const o=outcome(s);
  const m=monitor(w,[],240);const rf=(s&&s!=='espera')?(s.alive||s.r>0?s.r:null):null;
  const seedNow=w.bodies.find(b=>b.alive&&b.kind===0&&!b.membrane&&b!==T&&b.color===0);
  const res={id:'B gap'+gap+' α'+alpha+' v'+v+' β'+beta,oc:(o==='espera'?(seedNow?'espera→creada':'espera→perdida'):o),rf:seedNow?seedNow.r:(o==='creada'?null:null),areaMin:m.areaMin,vmax:m.vmax,pen:m.pen,bad:judge(m,o,12)};return res;}
function sceneC(d,kind){
  L.newGame(true);L.explode();L.step(40);const w=L.world;let ss=[];L.setNext(0);
  if(kind==='par'){ss.push(L.spawn(5,10));L.setNext(0);ss.push(L.spawn(5+d,10));}
  else if(kind==='parSeq'){ss.push(L.spawn(5,10));L.step(20);L.setNext(0);ss.push(L.spawn(5+d,10));}
  else if(kind==='pared'){ss.push(L.spawn(-1.1+1.05+d,10));}   // d = holgura entre la semilla (r=1) y la pared interior x=-1.1 -> centro a 1.1+... se recorta por 'm'
  else if(kind==='esquina'){ss.push(L.spawn(-1.1+1.05+d,-0.7+1.05+d));}
  const outs=ss.map(outcome);const m=monitor(w,[],300);
  const rs=w.bodies.filter(b=>b.alive&&b.kind===0&&!b.membrane).map(b=>b.r);
  return {id:'C '+kind+' d'+d,oc:outs.join('/'),rf:rs.length?Math.min(...rs):null,areaMin:m.areaMin,vmax:m.vmax,pen:m.pen,bad:judge(m,0,12)};}

function pile(){L.newGame(true);const w=L.world;L.setNext(0);
  for(let r=0;r<5;r++)for(let c=0;c<5;c++){const b=w.addBall(1+c*2+(r%2?0.04:0),1+r*2.1,1,Object.assign({},MATS),1+((r*2+c)%4));b.r=1;b.grpT=0;}
  L.step(240);return w;}
function gaps(w){const bs=w.bodies.filter(b=>b.alive&&b.kind===0&&!b.membrane&&!b.seed);const g=[];
  for(const a of bs){const cx=a.cx+1,cy=a.cy+1.05;const four=bs.filter(q=>Math.hypot(q.cx-cx,q.cy-cy)<1.9);if(four.length!==4)continue;
    const x=four.reduce((p,q)=>p+q.cx,0)/4,y=four.reduce((p,q)=>p+q.cy,0)/4;if(!g.some(p=>Math.hypot(p[0]-x,p[1]-y)<0.5))g.push([x,y]);}
  return g;}
function sceneA(kind,idx,h){
  const w=pile();let x,y;const gs=gaps(w);
  if(kind==='hueco'){const p=gs[idx%gs.length];x=p[0];y=p[1];}
  else if(kind==='azar'){x=1+((idx*7919)%1000)/1000*8;y=1+((idx*104729)%1000)/1000*10;}
  else{const top=Math.max(...w.bodies.filter(b=>b.alive&&b.kind===0&&!b.membrane).map(b=>b.cy));x=idx===0?3:5;y=top+1.1;}
  L.setNext(0);const s=L.spawn(x,y);const o=outcome(s);let drop=null;
  const m=monitor(w,[],kind==='caida'?300:240,(i)=>{if(kind==='caida'&&i===5&&!drop){drop=w.addBall(x,y+h,1,Object.assign({},MATS),1);drop.r=1;drop.grpT=0;}});
  const sn=w.bodies.filter(b=>b.alive&&b.kind===0&&!b.membrane&&b.color===0)[0];
  return {id:'A '+kind+' ('+x.toFixed(2)+','+y.toFixed(2)+')'+(h?' h'+h:''),oc:o,rf:sn?sn.r:null,areaMin:m.areaMin,vmax:m.vmax,pen:m.pen,bad:judge(m,o,30)};}

function run(){const out=[];const W=WHICH;
 if(W==='B'||W==='todo'){const rows=[];
  for(const gap of [0.1,0.2,0.3,0.5,1,2])for(const al of [0,45,90,135,180])for(const v of [0,0.5,1,2,4])for(const be of (v?[0,60,120]:[0]))rows.push(sceneB(gap,al,v,be));
  out.push(resumen('B semilla junto a bola (g=0)',rows));
  for(const v of [0,0.5,1,2,4]){const rr=rows.filter(r=>r.id.includes(' v'+v+' '));out.push('   v='+v+': '+rr.filter(r=>!r.bad).length+'/'+rr.length+' bien, rechazadas '+rr.filter(r=>r.oc==='rechazada').length+', espera→creada '+rr.filter(r=>r.oc==='espera→creada').length+', espera→perdida '+rr.filter(r=>r.oc==='espera→perdida').length);}
  for(const gap of [0.1,0.2,0.3,0.5,1,2]){const rr=rows.filter(r=>r.id.startsWith('B gap'+gap+' '));out.push('   gap='+gap+': '+rr.filter(r=>!r.bad).length+'/'+rr.length+' bien, rechazadas '+rr.filter(r=>r.oc==='rechazada').length+', espera→creada '+rr.filter(r=>r.oc==='espera→creada').length+', espera→perdida '+rr.filter(r=>r.oc==='espera→perdida').length);}}
 if(W==='C'||W==='todo'){const rows=[];
  for(const d of [0.3,0.6,1,1.5,2,2.5,3,4]){rows.push(sceneC(d,'par'));rows.push(sceneC(d,'parSeq'));}
  for(const d of [0,0.05,0.1,0.2,0.4,0.8]){rows.push(sceneC(d,'pared'));rows.push(sceneC(d,'esquina'));}
  out.push(resumen('C dos semillas / pared / esquina',rows));for(const r of rows)out.push('   '+r.id+' '+r.oc+' rmin='+(r.rf==null?'-':r.rf.toFixed(2))+' area='+r.areaMin.toFixed(2)+' vmax='+r.vmax.toFixed(1)+(r.bad?' FALLO '+r.bad.join('+'):''));}
 if(W==='A'||W==='todo'){const rows=[];
  for(let i=0;i<16;i++)rows.push(sceneA('hueco',i));
  for(let i=0;i<40;i++)rows.push(sceneA('azar',i));
  for(const h of [1,2,4,8])for(const ix of [0,1])rows.push(sceneA('caida',ix,h));
  out.push(resumen('A con gravedad, pila asentada',rows));}
 const pre=document.createElement('pre');pre.id='out';pre.textContent=out.join('\n');document.body.appendChild(pre);}
});
"""
which=sys.argv[1] if len(sys.argv)>1 else 'todo'
js=JS.replace('WHICH',json.dumps(which))
open('lado_t.html','w').write(open('index_lado.html').read().replace('</body>','<script>'+js+'</script></body>'))
r=subprocess.run(['/home/nico/.cache/ms-playwright/chromium-1254/chrome-linux64/chrome','--headless=new','--no-sandbox','--virtual-time-budget=600000','--dump-dom','file://'+os.getcwd()+'/lado_t.html'],capture_output=True,text=True,timeout=900)
m=re.search(r'<pre id="out">(.*?)</pre>',r.stdout,re.S);print(m.group(1) if m else 'SIN SALIDA\n'+r.stderr[-800:])
