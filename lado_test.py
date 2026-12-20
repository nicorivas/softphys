# Prueba headless del juego: crea bolas por la API, deja correr la simulación y vuelca el estado en el DOM.
import subprocess,sys,os,re
js=r"""
window.addEventListener('load',()=>{const L=window.__lado;const wait=()=>{if(!L.ready)return setTimeout(wait,20);run()};wait();
function run(){const out=[];const W=L.world;
 // 0) lleno al empezar, sin grupos hechos, y una semilla en un hueco
 L.newGame();{const w=L.world;const bs=w.bodies.filter(q=>q.alive&&q.kind===0);const g=w.components(2,true).filter(x=>x.length>=3).length;let top=0;for(const q of bs)top=Math.max(top,q.cy);out.push('inicio: '+bs.length+' bolas, grupos>=3: '+g+', altura maxima '+top.toFixed(1)+', dormidas '+bs.filter(q=>q.asleep).length);
  L.step(90);out.push('tras 1.5s: '+JSON.stringify(L.state()));
  // buscar huecos: puntos de rejilla fina libres
  let gaps=[];for(let y=1;y<10;y+=0.25)for(let x=0.5;x<9.6;x+=0.25){let ok=true;for(const q of bs){if(w.inside(q,x,y)){ok=false;break;}for(let k=0;k<q.count;k++)if(Math.hypot(w.x[q.start+k]-x,w.y[q.start+k]-y)<0.2){ok=false;break;}if(!ok)break;}if(ok)gaps.push([x,y]);}
  out.push('huecos libres: '+gaps.length);if(gaps.length){const [gx,gy]=gaps[0];L.setNext(1);const s=L.spawn(gx,gy);out.push('semilla en hueco ('+gx.toFixed(2)+','+gy.toFixed(2)+') '+(s?'creada':'rechazada'));for(let i=0;i<150;i++)L.step(1);out.push('tras crecer: '+JSON.stringify(L.state())+' overlap='+w.stats.maxOverlap.toFixed(3)+' semilla r='+(s&&s.r.toFixed(2))+' ms='+w.stats.ms.toFixed(2));}}
 // 0b) ciclo completo de fases
 L.newGame();{const w=L.world;const c0=L.state().balls;let drops=0,last=c0;let esc=0,nan=false,vmax=0;let log=[];
  for(let i=0;i<60*58;i++){L.step(1);const st=L.state();const W2=L.world;
   if(i%60==0&&[5,15,22,25,35,50,56].includes(i/60|0))log.push((i/60|0)+'s '+st.phase+' balls='+st.balls+' g='+W2.g[1]);
   if(st.phase==='B'){for(const q of W2.bodies){if(!q.alive||q.kind!==0)continue;if(q.cx<-1.6||q.cx>11.6||q.cy<-1.2||q.cy>21.3)esc++;if(!isFinite(q.cx))nan=true;let s=0;for(let k=0;k<q.count;k++)s+=Math.hypot(W2.vx[q.start+k],W2.vy[q.start+k]);vmax=Math.max(vmax,s/q.count);}}}
  out.push('ciclo: '+log.join(' | '));out.push('B: escapadas='+esc+' nan='+nan+' vel media max='+vmax.toFixed(2)+' final '+JSON.stringify(L.state())+' overlap='+L.world.stats.maxOverlap.toFixed(3));}
 // 0c) contactos en la fase sin gravedad
 L.newGame();{let ep=0,dur=[],open={};L.step(60*22+30);const w=L.world;const bs=w.bodies.filter(q=>q.alive&&q.kind===0).length;let ph=L.state().phase;for(let i=0;i<60*28;i++){L.step(1);const now=new Set();for(const e of L.world.pairs.values()){if(e.a.kind!==0||e.b.kind!==0||e.n<2)continue;const k=e.a.id+'|'+e.b.id;now.add(k);if(!(k in open)){open[k]=0;ep++;}open[k]++;}for(const k of Object.keys(open))if(!now.has(k)){dur.push(open[k]/60);delete open[k];}}
  const md=dur.length?dur.reduce((a,b)=>a+b,0)/dur.length:0;dur.sort((a,b)=>a-b);out.push('B: bolas al empezar='+bs+' episodios de contacto='+ep+' duracion media='+md.toFixed(2)+'s mediana='+(dur[dur.length>>1]||0).toFixed(2)+'s p90='+(dur[Math.floor(dur.length*0.9)]||0).toFixed(2)+'s fase='+ph);}
 // 1) crecer: una semilla crece hasta radio 1 sin solapar
 L.newGame(true);L.setNext(0);const b=L.spawn(5,8);const r0=b.r;let rs=[];for(let i=0;i<45;i++){L.step(1);if(i%11==0)rs.push(+b.r.toFixed(2));}
 out.push('seed r0='+r0+' crece '+rs.join(',')+' final r='+b.r.toFixed(2)+' seed='+b.seed+' area/area0='+(()=>{let A=0;for(let k=0;k<b.count;k++){const i=b.start+k,j=b.start+(k+1)%b.count;A+=W.x[i]*W.y[j]-W.x[j]*W.y[i];}return (Math.abs(A)/2/b.area0).toFixed(3)})());
 L.step(120);
 // 2) tocar sobre una bola: se rechaza
 out.push('tap dentro de bola -> '+(L.spawn(b.cx,b.cy)===null?'rechazado':'ACEPTADO'));
 // 3) tres rojas deben desaparecer; una azul no
 L.newGame(true);L.setNext(0);L.spawn(3,6);L.setNext(0);L.spawn(5.05,6);L.setNext(0);L.spawn(7.1,6);L.setNext(1);L.spawn(5,10);
 let popped=false;for(let i=0;i<600;i++){L.step(1);const s=L.state();if(s.balls<4&&!popped){popped=true;out.push('pop en paso '+i+' '+JSON.stringify(s));}}
 out.push('final '+JSON.stringify(L.state()));
 // 4) dos rojas + tres azules: solo desaparecen azules
 L.newGame(true);for(const [x,c] of [[3,0],[5.05,0],[3.1,1],[5.0,1],[4.0,1]]){L.setNext(c);L.spawn(x,c?(x==4.0?13.5:10.5):6);}
 for(let i=0;i<500;i++)L.step(1);out.push('2R+3A final '+JSON.stringify(L.state())+' cuerpos '+L.world.bodies.filter(q=>q.alive&&q.kind===0).map(q=>q.color+'@'+q.cx.toFixed(1)+','+q.cy.toFixed(1)).join(' '));
 // 5) lluvia aleatoria: sin NaN, sin solapes grandes, fin de partida
 L.newGame(true);let nan=false,maxN=0;for(let k=0;k<400;k++){if(k%8==0)L.spawn(1+Math.random()*8,12+Math.random()*3);L.step(1);if(!isFinite(W.x[0]))nan=true;maxN=Math.max(maxN,L.state().balls);}
 out.push('lluvia '+JSON.stringify(L.state())+' max='+maxN+' nan='+nan+' ms/paso='+L.world.stats.ms.toFixed(1)+' overlap='+L.world.stats.maxOverlap.toFixed(3));
 const pre=document.createElement('pre');pre.id='out';pre.textContent=out.join('\n');document.body.appendChild(pre);}
});
"""
h=open('index_lado.html').read().replace('</body>','<script>'+js+'</script></body>')
open('lado_t.html','w').write(h)
r=subprocess.run(['/home/nico/.cache/ms-playwright/chromium-1254/chrome-linux64/chrome','--headless=new','--no-sandbox','--virtual-time-budget=60000','--dump-dom','file://'+os.getcwd()+'/lado_t.html'],capture_output=True,text=True,timeout=170)
m=re.search(r'<pre id="out">(.*?)</pre>',r.stdout,re.S)
print(m.group(1) if m else 'SIN SALIDA\n'+r.stdout[-600:]+r.stderr[-600:])
