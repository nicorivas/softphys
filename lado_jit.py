# Mide el jitter cuando una semilla crece junto a otras bolas (fase con gravedad y fase blanda).
import subprocess,os,re,sys
js=r"""
window.addEventListener('load',()=>{const L=window.__lado;const wait=()=>{if(!L.ready)return setTimeout(wait,20);run()};wait();
function run(){const out=[];
 for(const [vn,gn,pr,sm,dn] of VARS)for(const mode of ['A','B']){L.setVSeed(gn);const agg={r:[],rms:[],vmax:[],pr:[]};
  for(let trial=0;trial<8;trial++){
   L.newGame();if(mode==='B'){L.step(60*22+30);} else L.step(40);
   const w=L.world;const bs=w.bodies.filter(q=>q.alive&&q.kind===0);
   // candidatos: puntos con holgura 0.2..0.7 al borde mas cercano, cerca de bolas
   let best=null;const cands=[];for(let y=1;y<14;y+=0.3)for(let x=0.6;x<9.5;x+=0.3){let c=1e9,n=0;for(const q of bs){const d=Math.hypot(q.cx-x,q.cy-y);if(d<2.6)n++;}if(n<2)continue;cands.push([x,y]);}
   if(!cands.length)continue;let s=trial*7919+13;const rn=()=>{s=(s*1664525+1013904223)>>>0;return s/4294967296};
   let seed=null;for(let k=0;k<60&&!seed;k++){const [x,y]=cands[Math.floor(rn()*cands.length)];const r=L.spawn(x,y);if(r&&r!=='espera')seed=r;}
   if(!seed)continue;
   const near=()=>w.bodies.filter(q=>q.alive&&q.kind===0&&Math.hypot(q.cx-seed.cx,q.cy-seed.cy)<3.2);
   const hist=new Map();let acc2=0,n2=0,vm=0,prm=0;
   for(let i=0;i<75;i++){L.step(1);const ns=near();let pen=w.stats.maxOverlap;prm=Math.max(prm,pen);
    for(const q of ns){let sx=0,sy=0,mv=0;for(let k=0;k<q.count;k++){const vx=w.vx[q.start+k],vy=w.vy[q.start+k];sx+=vx;sy+=vy;mv=Math.max(mv,Math.hypot(vx,vy));}sx/=q.count;sy/=q.count;vm=Math.max(vm,mv);
     const h=hist.get(q.id);if(h){const ax=(sx-h[0])*60,ay=(sy-h[1])*60;if(!q.asleep||true){acc2+=ax*ax+ay*ay;n2++;}}hist.set(q.id,[sx,sy]);}}
   agg.r.push(seed.alive?seed.r:0);agg.rms.push(Math.sqrt(acc2/Math.max(1,n2)));agg.vmax.push(vm);agg.pr.push(prm);}
  const f=a=>a.length?(a.reduce((x,y)=>x+y,0)/a.length).toFixed(2)+' (max '+Math.max(...a).toFixed(2)+')':'-';
  out.push(vn+' fase '+mode+': aceleracion rms del centro de las vecinas='+f(agg.rms)+'  vel max de particula='+f(agg.vmax)+'  solape max='+f(agg.pr)+'  r final='+f(agg.r)+' n='+agg.rms.length);}
 const pre=document.createElement('pre');pre.id='out';pre.textContent=out.join('\n');document.body.appendChild(pre);}
});
"""
VARS=sys.argv[1] if len(sys.argv)>1 else "[['base',1,0.6,1,1]]"
js=js.replace('VARS',VARS)
open('lado_t.html','w').write(open('index_lado.html').read().replace('</body>','<script>'+js+'</script></body>'))
r=subprocess.run(['/home/nico/.cache/ms-playwright/chromium-1254/chrome-linux64/chrome','--headless=new','--no-sandbox','--virtual-time-budget=150000','--dump-dom','file://'+os.getcwd()+'/lado_t.html'],capture_output=True,text=True,timeout=190)
m=re.search(r'<pre id="out">(.*?)</pre>',r.stdout,re.S);print(m.group(1) if m else 'SIN SALIDA')
