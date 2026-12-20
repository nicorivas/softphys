# Atasco: frasco muy lleno (N filas), semillas en los huecos de las filas de abajo; recipiente rígido vs elástico.
#   python3 lado_jam.py [filas] [K] [D] [g0]   (g0: sin gravedad)
import subprocess,os,re,sys
rows=sys.argv[1] if len(sys.argv)>1 else '7'
K=sys.argv[2] if len(sys.argv)>2 else '0.2'
D=sys.argv[3] if len(sys.argv)>3 else '0.3'
JS=r"""
const MATS={density:1,edgeC:1e-8,areaC:3e-5,shapeK:0.3,damp:3,friction:0.55,rest:0.05};
window.addEventListener('load',()=>{const out=[];const L=window.__lado;const wait=()=>{if(!L.ready)return setTimeout(wait,20);try{run()}catch(e){out.push('ERR '+e.stack);fin()}};wait();
function fin(){const p=document.createElement('pre');p.id='out';p.textContent=out.join('\n');document.body.appendChild(p);}
function area(w,b){let A=0;for(let k=0;k<b.count;k++){const i=b.start+k,j=b.start+(k+1)%b.count;A+=w.x[i]*w.y[j]-w.x[j]*w.y[i];}return A/2;}
function gaps(w){const bs=w.bodies.filter(b=>b.alive&&b.kind===0&&!b.membrane&&!b.seed);const g=[];
  for(const a of bs){const cx=a.cx+1,cy=a.cy+1.05;const four=bs.filter(q=>Math.hypot(q.cx-cx,q.cy-cy)<1.9);if(four.length!==4)continue;
    const x=four.reduce((p,q)=>p+q.cx,0)/4,y=four.reduce((p,q)=>p+q.cy,0)/4;if(!g.some(p=>Math.hypot(p[0]-x,p[1]-y)<0.5))g.push([x,y]);}return g;}
function trial(el,idx){
  L.setElastic(el,K,D);L.newGame(true);const w=L.world;L.setNext(0);
  for(let r=0;r<ROWS;r++)for(let c=0;c<5;c++){const b=w.addBall(1+c*2+(r%2?0.04:0),1+r*2.1,1,Object.assign({},MATS),1+((r*2+c)%4));b.r=1;b.grpT=0;}
  if(ZG){L.noOver(true);w.g=[0,0];}L.step(ZG?200:300);const gs=gaps(w).filter(p=>p[1]<9);if(idx>=gs.length)return null;const [x,y]=gs[idx];
  out.push('dbg '+JSON.stringify(L.state())+' gap '+x.toFixed(2)+','+y.toFixed(2));const br0=L.state().broken;const s=L.spawn(x,y);if(!s||s==='espera')return {oc:s===null?'rechazada':'espera'};
  let t95=null,vmax=0,amin=1;for(let f=0;f<420;f++){L.step(1);if(t95===null&&s.alive&&s.r>=0.95)t95=f/60;
    for(const b of w.bodies){if(!b.alive||b.kind!==0||b.membrane)continue;const q=area(w,b)/b.area0;if(q<amin)amin=q;for(let k=0;k<b.count;k++){const v=Math.hypot(w.vx[b.start+k],w.vy[b.start+k]);if(v>vmax)vmax=v;}}}
  let ymax=0;for(const b of w.bodies)if(b.alive&&b.kind===0&&!b.membrane)ymax=Math.max(ymax,b.cy);
  let bulge=0;if(L.cont){const c=L.cont;for(let k=0;k<c.count;k++){const i=c.start+k;bulge=Math.max(bulge,Math.hypot(w.x[i]-w.ax[i],w.y[i]-w.ay[i]));}}
  return {oc:s.alive?('r='+s.r.toFixed(2)):'retirada',final:s.alive?s.r:0,t95,vmax,amin,ymax,bulge,broken:L.state().broken-br0,sc:L.state().score};}
function run(){for(const el of [false,true]){const R=[];for(let i=0;i<12;i++){const r=trial(el,i);if(r)R.push(r);}
  const ok=R.filter(r=>r.final>=0.95).length,ret=R.filter(r=>r.oc==='retirada').length,rech=R.filter(r=>r.oc==='rechazada').length;
  const fin=R.filter(r=>r.final!==undefined);const avg=(f)=>fin.length?(fin.reduce((a,r)=>a+(f(r)||0),0)/fin.length):0;
  out.push((el?'ELÁSTICO':'RÍGIDO  ')+' filas='+ROWS+' huecos='+R.length+' r>=0.95: '+ok+' | retiradas '+ret+' rechazadas '+rech+' | t95 medio '+avg(r=>r.t95).toFixed(2)+'s | vmax medio '+avg(r=>r.vmax).toFixed(1)+' | área mín peor '+Math.min(...fin.map(r=>r.amin)).toFixed(2)+' | altura máx '+avg(r=>r.ymax).toFixed(1)+' | desviación recipiente '+avg(r=>r.bulge).toFixed(2)+' | rotos '+fin.reduce((a,r)=>a+r.broken,0));}
 fin();}
});
"""
js=JS.replace('ZG',str(1 if len(sys.argv)>4 and sys.argv[4]=='g0' else 0)).replace('ROWS',rows).replace('setElastic(el,K,D)','setElastic(el,'+K+','+D+')')
open('lado_t.html','w').write(open('index_lado.html').read().replace('</body>','<script>'+js+'</script></body>'))
r=subprocess.run(['/home/nico/.cache/ms-playwright/chromium-1254/chrome-linux64/chrome','--headless=new','--no-sandbox','--virtual-time-budget=300000','--dump-dom','file://'+os.getcwd()+'/lado_t.html'],capture_output=True,text=True,timeout=400)
m=re.search(r'<pre id="out">(.*?)</pre>',r.stdout,re.S);print(m.group(1) if m else 'SIN SALIDA')
