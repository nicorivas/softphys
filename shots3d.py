import subprocess,sys,os
V=os.environ.get('THREE','/tmp/claude-1000/s/592021157916/scratchpad/vendor/three.min.js')
idx=[int(a) for a in sys.argv[1:]] or list(range(5))
base=open('index3d.html').read().replace('https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js','file://'+V)
for i in idx:
    steps=[480,900,600,700,700][i]
    inj="<script>window.addEventListener('load',()=>{s=window.__sp;s.ready().then(()=>{try{s.load(%d);const t0=performance.now();s.step(%d);s.render();const G=s.G;document.title='ok '+s.engine()+' '+G.balls.length+' bolas '+((performance.now()-t0)/%d).toFixed(1)+'ms/paso dorm '+G.balls.filter(b=>b.asleep).length+' solape '+G.world.stats.maxOverlap.toFixed(3)}catch(e){document.title='ERR '+e.message+' '+e.stack.split('\\n')[1]}})});</script></body>"%(i,steps,steps)
    open('shot3_%d.html'%i,'w').write(base.replace('</body>',inj))
    r=subprocess.run(['/home/nico/.cache/ms-playwright/chromium-1254/chrome-linux64/chrome','--headless=new','--no-sandbox','--allow-file-access-from-files','--use-angle=swiftshader','--enable-unsafe-swiftshader','--window-size=1400,820','--virtual-time-budget=60000','--dump-dom','--screenshot=sc3_%d.png'%i,'file://'+os.getcwd()+'/shot3_%d.html'%i],capture_output=True,text=True,timeout=300)
    t=[l for l in r.stdout.splitlines() if '<title>' in l]
    print(i,t[0].strip() if t else r.stderr[-300:])
