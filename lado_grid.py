# Semillas en los huecos de una rejilla cuadrada (el frasco recién armado).
import subprocess,os,re
js=r"""
window.addEventListener('load',()=>{const L=window.__lado;const wait=()=>{if(!L.ready)return setTimeout(wait,20);run()};wait();
function run(){const out=[];
 for(const [clr,pr] of CFG){L.setMinClear(clr);L.setPress(pr);L.newGame();L.step(60);
  const w=L.world;const bs=w.bodies.filter(q=>q.alive&&q.kind===0);
  // centros de huecos: punto medio de 4 bolas vecinas (2x2)
  const res=[];let tried=0;
  for(let r=0;r<4;r++)for(let c=0;c<4;c++){const four=bs.filter(q=>q.cx>1+c*2-0.5&&q.cx<1+(c+1)*2+0.5&&q.cy>1+r*2.1-0.7&&q.cy<1+(r+1)*2.1+0.7);if(four.length!==4)continue;
   const gx=four.reduce((a,q)=>a+q.cx,0)/4,gy=four.reduce((a,q)=>a+q.cy,0)/4;tried++;
   L.newGame();L.step(60);const w2=L.world;
   const four2=w2.bodies.filter(q=>q.alive&&q.kind===0&&Math.hypot(q.cx-gx,q.cy-gy)<1.9);
   const x=four2.reduce((a,q)=>a+q.cx,0)/four2.length,y=four2.reduce((a,q)=>a+q.cy,0)/four2.length;
   const sc0=L.state().score,br0=L.state().broken;const s=L.spawn(x,y);let fin='rechazada';if(s&&s!=='espera'){for(let i=0;i<240;i++)L.step(1);fin=s.alive?(s.seed?'aun crece r='+s.r.toFixed(2):'ok r='+s.r.toFixed(2)):'retirada('+(L.state().score>sc0?'puntos':L.state().broken>br0?'guardia':'otra')+')';}else if(s==='espera'){fin='espera';}
   res.push(fin);}
  const cnt={};for(const f of res)cnt[f.replace(/r=.*/,'')]=(cnt[f.replace(/r=.*/,'')]||0)+1;
  out.push('minClear='+clr+' press='+pr+' huecos probados='+tried+' -> '+JSON.stringify(cnt)+' ej: '+res.slice(0,4).join(', '));
  L.newGame();}
 const pre=document.createElement('pre');pre.id='out';pre.textContent=out.join('\n');document.body.appendChild(pre);}
});
"""
import sys
cfg=sys.argv[1] if len(sys.argv)>1 else "[[0.4,0.6]]"
js=js.replace("CFG",cfg)
open('lado_t.html','w').write(open('index_lado.html').read().replace('</body>','<script>'+js+'</script></body>'))
r=subprocess.run(['/home/nico/.cache/ms-playwright/chromium-1254/chrome-linux64/chrome','--headless=new','--no-sandbox','--virtual-time-budget=120000','--dump-dom','file://'+os.getcwd()+'/lado_t.html'],capture_output=True,text=True,timeout=170)
m=re.search(r'<pre id="out">(.*?)</pre>',r.stdout,re.S);print(m.group(1) if m else 'SIN SALIDA')
