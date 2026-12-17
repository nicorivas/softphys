e=open('engine3d.js').read();p=open('playground3d.html').read()
assert '/*ENGINE3D*/' in p
open('index3d.html','w').write(p.replace('/*ENGINE3D*/',e))
print('ok',len(p)+len(e))
