import subprocess,os,re
js=r"""
window.addEventListener('load',()=>{const L=window.__lado;const wait=()=>{if(!L.ready)return setTimeout(wait,20);run()};wait();
function area(w,b){let A=0;for(let k=0;k<b.count;k++){const i=b.start+k,j=b.start+(k+1)%b.count;A+=w.x[i]*w.y[j]-w.x[j]*w.y[i];}return A/2;}
function sp(w,b){let m=0;for(let k=0;k<b.count;k++)m=Math.max(m,Math.hypot(w.vx[b.start+k],w.vy[b.start+k]));return m;}
function run(){const out=[];let s=7919,rn=()=>{s=(s*1664525+1013904223)>>>0;return s/4294967296};
 L.newGame();const hist=new Map();let found=0;
 for(let i=0;i<60*70&&found<7;i++){if(i%4==0)L.spawn(rn()*10,2+rn()*16);
  const pre=new Map();for(const q of L.world.bodies)if(q.alive&&q.kind===0)pre.set(q.id,{c:[q.cx,q.cy],seed:!!q.seed,dying:!!q.dying,r:q.r});
  L.step(1);const w=L.world;
  for(const q of w.bodies){if(!q.alive||q.kind!==0)continue;const a=area(w,q)/q.area0,v=sp(w,q);let h=hist.get(q.id);if(!h){h=[];hist.set(q.id,h);}h.push([i,+a.toFixed(2),+v.toFixed(1),q.seed?'S':q.dying?'D':'-',+(q.r||0).toFixed(2)]);if(h.length>14)h.shift();
   if((a<0.6)&&!q._rep){q._rep=1;found++;out.push('anomalia id='+q.id+' paso='+i+' fase='+L.state().phase+' pos='+q.cx.toFixed(1)+','+q.cy.toFixed(1)+' historia[paso,area,vmax,tipo,r]='+JSON.stringify(h.slice(-10)));
     const near=[];for(const o of w.bodies){if(o===q||!o.alive)continue;const d=Math.hypot(o.cx-q.cx,o.cy-q.cy);if(o.kind!==0||d<3)near.push((o.kind?'pared':'bola')+' d='+d.toFixed(1)+(o.seed?' semilla r='+o.r.toFixed(2):'')+(o.dying?' muriendo':''));}out.push('   cerca: '+near.join('; '));}}
  if(L.state().over)L.newGame();}
 const pre=document.createElement('pre');pre.id='out';pre.textContent=out.join('\n');document.body.appendChild(pre);}
});
"""
open('lado_t.html','w').write(open('index_lado.html').read().replace('</body>','<script>'+js+'</script></body>'))
r=subprocess.run(['/home/nico/.cache/ms-playwright/chromium-1254/chrome-linux64/chrome','--headless=new','--no-sandbox','--virtual-time-budget=90000','--dump-dom','file://'+os.getcwd()+'/lado_t.html'],capture_output=True,text=True,timeout=170)
m=re.search(r'<pre id="out">(.*?)</pre>',r.stdout,re.S);print(m.group(1) if m else 'SIN SALIDA')
