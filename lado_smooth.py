# Suavidad del movimiento dibujado con relojes de pantalla irregulares (60/90/120 Hz con ruido), con y sin interpolación.
import subprocess,os,re
js=r"""
window.__manual=true;
window.addEventListener('load',()=>{const L=window.__lado;const wait=()=>{if(!L.ready)return setTimeout(wait,20);run()};wait();
function run(){const out=[];let s=12345;const rn=()=>{s=(s*1664525+1013904223)>>>0;return s/4294967296};
 for(const [hz,jit] of [[60,0],[60,2.5],[120,0],[120,1.5],[90,2],[144,1]]){for(const interp of [false,true]){
  L.newGame(true);const W0=L.world;W0.g=[0,0];W0.sleepOn=false;const bb=W0.addBall(1.5,8,1,{density:1,edgeC:1e-8,areaC:3e-5,shapeK:0.3,damp:3,friction:0.55,rest:0.05},0);bb.r=1;for(let k=0;k<bb.count;k++){W0.vx[bb.start+k]=2;W0.vy[bb.start+k]=0;}L.step(2);const pid=bb.id;L.setInterp(interp);let t=1000;L.resetClock(t);L.frame(t);const P=[];
  for(let f=0;f<200;f++){t+=1000/hz+(rn()-0.5)*2*jit;L.frame(t);const p=L.probe(pid);if(p)P.push(p);}
  const d=[];for(let i=1;i<P.length;i++)d.push(Math.hypot(P[i][0]-P[i-1][0],P[i][1]-P[i-1][1]));
  const m=d.reduce((a,b)=>a+b,0)/d.length;const sd=Math.sqrt(d.reduce((a,b)=>a+(b-m)*(b-m),0)/d.length);const stalls=d.filter(x=>x<m*0.3).length;
  out.push(hz+' Hz ruido +-'+jit+' ms  '+(interp?'CON interp':'sin interp')+':  paso medio='+m.toFixed(4)+'  irregularidad (sd/media)='+(sd/m).toFixed(2)+'  cuadros casi parados='+stalls+'/'+d.length);}}
 const pre=document.createElement('pre');pre.id='out';pre.textContent=out.join('\n');document.body.appendChild(pre);}
});
"""
open('lado_t.html','w').write(open('index_lado.html').read().replace('</body>','<script>'+js+'</script></body>'))
r=subprocess.run(['/home/nico/.cache/ms-playwright/chromium-1254/chrome-linux64/chrome','--headless=new','--no-sandbox','--virtual-time-budget=60000','--dump-dom','file://'+os.getcwd()+'/lado_t.html'],capture_output=True,text=True,timeout=150)
m=re.search(r'<pre id="out">(.*?)</pre>',r.stdout,re.S);print(m.group(1) if m else 'SIN SALIDA')
