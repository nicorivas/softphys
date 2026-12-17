import subprocess,sys,re
idx=[int(a) for a in sys.argv[1:]] or list(range(10))
base=open('index.html').read()
for i in idx:
    steps=int(240 if i not in (7,) else 360)
    inj="<script>window.addEventListener('load',()=>{const s=window.__sp;s.ready().then(()=>{s.loadScene(%d);s.step(%d);s.draw();document.title='engine '+(s.world.k?'WASM':'JS')}).catch(e=>{document.title='ERR '+e.message})});</script></body>"%(i,steps)
    open('shot_%d.html'%i,'w').write(base.replace('</body>',inj))
    r=subprocess.run(['/home/nico/.cache/ms-playwright/chromium-1254/chrome-linux64/chrome','--headless=new','--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--window-size=1400,820','--virtual-time-budget=3000','--enable-logging=stderr','--v=0','--screenshot=sc_%d.png'%i,'file://'+__import__('os').getcwd()+'/shot_%d.html'%i],capture_output=True,text=True,timeout=120)
    errs=[l for l in r.stderr.splitlines() if 'CONSOLE' in l or 'ERR' in l]
    print(i,'ok' if not errs else errs[:3])
