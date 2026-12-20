# Reproduce: dos semillas muy cerca (sin gravedad, blandas) -> ¿cuerpos degenerados?
import subprocess,os,re,sys
js=r"""
window.addEventListener('load',()=>{const L=window.__lado;const wait=()=>{if(!L.ready)return setTimeout(wait,20);run()};wait();
function area(w,b){let A=0;for(let k=0;k<b.count;k++){const i=b.start+k,j=b.start+(k+1)%b.count;A+=w.x[i]*w.y[j]-w.x[j]*w.y[i];}return A/2;}
function run(){const out=[];let bad=0,tot=0;
 for(const dist of [0.15,0.3,0.6,1.0,1.4,1.8,2.2]){for(const soft of [true,false]){
  L.newGame(true);if(soft){L.explode();}
  const w=L.world;const a=L.spawn(5,10),b=L.spawn(5+dist,10);
  let worst=1,nan=false,vmax=0;for(let i=0;i<240;i++){L.step(1);for(const q of w.bodies){if(!q.alive||q.kind!==0)continue;const r=area(w,q)/q.area0;if(!isFinite(r)){nan=true;}else worst=Math.min(worst,r);for(let k=0;k<q.count;k++)vmax=Math.max(vmax,Math.hypot(w.vx[q.start+k],w.vy[q.start+k]));}}
  tot++;const isBad=nan||worst<0.3;if(isBad)bad++;
  out.push('d='+dist+(soft?' blanda':' dura  ')+' b2='+(b?'si':'rechazada')+' areaMin/area0='+worst.toFixed(2)+' vmax='+vmax.toFixed(1)+(nan?' NaN':'')+(isBad?'  <<< MAL':''));}}
 out.push('malos '+bad+'/'+tot);
 // estres: toques aleatorios muy seguidos, 3 rondas
 for(const [nm,seedv] of [['A',1],['B',2],['C',3]]){L.newGame();let s=seedv*7919,rn=()=>{s=(s*1664525+1013904223)>>>0;return s/4294967296};let minA=1,nanx=false,ok=0,rej=0,que=0,vm=0;
  for(let i=0;i<60*70;i++){if(i%4==0){const r=L.spawn(rn()*10,2+rn()*16);if(r===null)rej++;else if(r==='espera')que++;else ok++;}L.step(1);const w=L.world;for(const q of w.bodies){if(!q.alive||q.kind!==0)continue;const r=area(w,q)/q.area0;if(!isFinite(r))nanx=true;else minA=Math.min(minA,r);}if(L.state().over)L.newGame();}
  const st=L.state();out.push('estres '+nm+': creadas='+ok+' en cola='+que+' rechazadas='+rej+' areaMin='+minA.toFixed(2)+' nan='+nanx+' rotas(guardia)='+st.broken+' overlap='+L.world.stats.maxOverlap.toFixed(3));const cat={};for(const e of L.brokenLog){const k=e.ph+(e.soft?'-blanda':'-dura')+(e.seed?'-semilla r<'+(Math.ceil(e.r*4)/4):'-ya crecida')+' edad<'+Math.ceil(e.age);cat[k]=(cat[k]||0)+1;}out.push('   causas: '+JSON.stringify(cat));}
 const pre=document.createElement('pre');pre.id='out';pre.textContent=out.join('\n');document.body.appendChild(pre);}
});
"""
h=open('index_lado.html').read().replace('</body>','<script>'+js+'</script></body>')
open('lado_t.html','w').write(h)
r=subprocess.run(['/home/nico/.cache/ms-playwright/chromium-1254/chrome-linux64/chrome','--headless=new','--no-sandbox','--virtual-time-budget=90000','--dump-dom','file://'+os.getcwd()+'/lado_t.html'],capture_output=True,text=True,timeout=170)
m=re.search(r'<pre id="out">(.*?)</pre>',r.stdout,re.S)
print(m.group(1) if m else 'SIN SALIDA\n'+r.stdout[-500:])
