import base64
e=open('engine3d.js').read();w=base64.b64encode(open('wasm/kernel3d.wasm','rb').read()).decode();e+="\nSoftPhys3D.WASM_B64=\""+w+"\";\n";p=open('playground3d.html').read()
assert '/*ENGINE3D*/' in p
open('index3d.html','w').write(p.replace('/*ENGINE3D*/',e))
print('ok',len(p)+len(e))
