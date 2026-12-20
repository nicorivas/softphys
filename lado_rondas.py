# Varias rondas seguidas: el recipiente cambia de forma en cada una. Mide escapadas (bola con el centro fuera del recipiente), áreas, rotos.
#   python3 lado_rondas.py [rondas] [forma1,forma2,...] [rigido]
import subprocess,os,re,sys
R=sys.argv[1] if len(sys.argv)>1 else '5'
seq=(sys.argv[2] if len(sys.argv)>2 else 'frasco,embudo,cuenco,reloj,escalon').split(',')
JS=r"""
window.addEventListener('load',()=>{const out=[];const L=window.__lado;const wait=()=>{if(!L.ready)return setTimeout(wait,20);try{run()}catch(e){out.push('ERR '+e.stack);fin()}};wait();
function fin(){const p=document.createElement('pre');p.id='out';p.textContent=out.join('\n');document.body.appendChild(p);}
function area(w,b){let A=0;for(let k=0;k<b.count;k++){const i=b.start+k,j=b.start+(k+1)%b.count;A+=w.x[i]*w.y[j]-w.x[j]*w.y[i];}return A/2;}
function run(){L.setElastic(EL);L.setSeq(SEQ);L.newGame();L.noOver(true);const w0=()=>L.world;
 let per={};let rounds=0,lastPhase='A';
 for(let i=0;i<60*ROUNDS*55;i++){L.step(1);const st=L.state(),w=w0(),c=L.cont;
  // tapas aleatorias en fase B y A para que haya crecimiento (1 por segundo)
  if(i%60===30){const x=0.5+Math.random()*9,y=1+Math.random()*14;L.spawn(x,y);}
  const key=L.shapes[0]+'#'+Math.floor(i/(60*55));const e=per[key]||(per[key]={esc:0,amin:9,nan:false,brk:0,n:0,vm:0,balls:0});
  for(const b of w.bodies){if(!b.alive||b.kind!==0||b.membrane)continue;w.centroid(b);if(!isFinite(b.cx)){e.nan=true;continue;}
    if(!b.seed||b.r>0.6){const q=area(w,b)/b.area0;if(q<e.amin)e.amin=q;}
    if(c&&!w.inside(c,b.cx,b.cy))e.esc++;}
  e.balls=st.balls;e.brk=st.broken;}
 for(const k of Object.keys(per)){const e=per[k];out.push(k+': escapadas(cuadros×bola)='+e.esc+' área mín='+e.amin.toFixed(2)+' nan='+e.nan+' rotos(acum)='+e.brk+' bolas='+e.balls);}
 out.push('estado final '+JSON.stringify(L.state())+' forma '+L.shapes.join('/'));fin();}
});
"""
js=JS.replace('EL',('false' if len(sys.argv)>3 and sys.argv[3]=='rigido' else 'true')).replace('SEQ',str(seq)).replace('ROUNDS',R)
open('lado_t.html','w').write(open('index_lado.html').read().replace('</body>','<script>'+js+'</script></body>'))
r=subprocess.run(['/home/nico/.cache/ms-playwright/chromium-1254/chrome-linux64/chrome','--headless=new','--no-sandbox','--virtual-time-budget=900000','--dump-dom','file://'+os.getcwd()+'/lado_t.html'],capture_output=True,text=True,timeout=900)
m=re.search(r'<pre id="out">(.*?)</pre>',r.stdout,re.S);print(m.group(1) if m else 'SIN SALIDA')
