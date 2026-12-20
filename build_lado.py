import base64
e=open('engine.js').read();p=open('lado.html').read()
w=base64.b64encode(open('wasm/kernel.wasm','rb').read()).decode()
assert '/*ENGINE*/' in p
e=e+"\nSoftPhys.WASM_B64=\""+w+"\";\n"
open('index_lado.html','w').write(p.replace('/*ENGINE*/',e))
print('ok',len(p)+len(e))
