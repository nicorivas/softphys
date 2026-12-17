# SoftPhys

Motor de física de **cuerpos blandos 2D** para juegos de bolas (Zuma, Conecta‑3). Cada cuerpo es un
contorno cerrado de partículas; todo contacta con todo: blando↔blando y blando↔sólido (estático o
móvil). Pensado para jugar con la sensación del gameplay, no para ser un fiel reflejo de la realidad.

Estado: **v0.3.** Motor 2D y **motor 3D**, ambos con núcleo WASM y respaldo en JS.

## Cómo funciona
- **Integración:** XPBD con subpasos pequeños (Macklin 2019). Por defecto 8 subpasos × 4 iteraciones.
- **Cuerpo:** aristas (XPBD), área/presión (XPBD) y *shape matching* (rigidez de forma). Cualquier contorno
  cerrado sirve: bola, triángulo, caja, estrella, cápsula.
- **Contactos:** punto↔arista con fricción de Coulomb aplicada al cuerpo entero (traslación + rotación),
  con tope `mu · impulso normal acumulado`. Broadphase por rejilla de cuerpos y rejilla de sólidos.
- **Dormir:** los cuerpos en reposo duermen y despiertan por impacto, por quitar un vecino, al cambiar la gravedad
  o al tocar un sólido móvil.
- **Conecta‑3:** `world.components()` agrupa cuerpos del mismo color en contacto real, para eliminar grupos
  cuando están atascados.
- **Núcleo en WASM:** `wasm/kernel.ts` (AssemblyScript) hace el trabajo numérico. `engine.js` conserva el mismo
  algoritmo en JS como respaldo si WASM no carga.

## Archivos
| Ruta | Qué es |
|---|---|
| `engine.js` | Motor (UMD, sin DOM). Creación de cuerpos, grafo, dormir, camino JS y puente a WASM |
| `wasm/kernel.ts` | Núcleo numérico. `wasm/kernel.wasm` es su compilado (se incrusta en el HTML) |
| `playground.html` | Playground (Canvas2D). `build.py` lo une con el motor y el WASM en `index.html` |
| `tests.js`, `quality.js`, `incl.js`, `pyr*.js`, `hop.js`, `sleeptest.js` | Pruebas: pila, pirámide, túnel, rodadura, plano inclinado, tolva, dormir |
| `wcmp.js` | Compara trayectorias JS vs WASM |
| `prof.js`, `bench2.js` | Rendimiento |
| `oracle/box2d-piramide.js` | Oráculo independiente (Box2D vía Planck.js): `npm i planck` para correrlo |
| `shots.py` | Capturas del playground con Chromium sin pantalla |

## Versión 3D (v0.2)
- **Cuerpo:** cada bola es una cáscara de 32 partículas esféricas (20 en calidad Rápida) con radio de contacto propio;
  aristas a los 5 vecinos más cercanos, inflado radial (presión) y *shape matching* con rotación por cuaterniones.
- **Contactos:** esfera↔esfera y esfera↔colisionador estático por SDF: plano, esfera, caja, cápsula y **mapa de alturas**
  (el relieve de un Zuma). Fricción de Coulomb sobre el cuerpo entero, dormir, `components()` para Conecta‑3.
- **Dibujo:** `world.affine(body, out)` da la matriz 4×4 que ajusta la bola a sus partículas (se ve aplastada y estirada).
- **Playground:** `playground3d.html` (three.js r128 por CDN) → `python3 build3d.py` genera `index3d.html`. Escenas: lluvia en caja,
  valle con canal, cuenco, Conecta‑3, colinas. Herramientas: agarrar, lanzar, bola, borrar, explosión, orbitar.
- **Pruebas:** `t3_drop.js` (caída y reposo), `t3_free.js` (conservación sin gravedad), `t3_pile.js` (pila en caja, costo), `t3_conn.js` (grupos Conecta‑3).
  `shots3d.py` saca capturas headless (necesita una copia local de three.js: variable `THREE`).
- **Núcleo WASM 3D:** `wasm/kernel3d.ts` → `wasm/kernel3d.wasm` (15 KB). JS reparte la memoria y le pasa los punteros por una tabla en la
  dirección 256; el kernel hace integración, detección, constraints, contactos, fricción y amortiguación. `engine3d.js` conserva el mismo
  algoritmo en JS como respaldo (`new World3({wasm:false})` o si el WASM no carga). Un solo mundo usa el núcleo a la vez: al cambiar de escena
  hay que llamar a `world.dispose()`. Carga: `await SoftPhys3D.init(bytes)` (node) o `SoftPhys3D.init()` (usa `WASM_B64` incrustado).
- **Detección:** lista de candidatos tipo Verlet (margen 0.15, medio vecindario de 13 celdas); se reconstruye al inicio de cada paso o cuando una
  partícula se mueve más de margen/2. El mapa de alturas se acota a su borde fuera del dominio (si no, la función es discontinua y el margen falla).
- **Medidas (node, bolas cayendo en caja, 6×3, N=32):**

  | bolas | JS | WASM | factor |
  |---|---|---|---|
  | 50 | 12.8 ms | 3.3 ms | 3.9× |
  | 100 | 26.0 ms | 6.0 ms | 4.4× |
  | 200 | 54.2 ms | 13.1 ms | 4.1× |
  | 400 | 119.9 ms | 27.3 ms | 4.4× |

  Sin solapes en ningún caso. WASM y JS coinciden a 4e‑15 en el primer paso y a 1e‑6 tras 400 pasos con el mismo orden de contactos; con otro orden
  (medio vecindario) divergen por caos en cuanto hay rebotes, como es esperable.
- **Auditoría:** `t3_audit.js` activa una comprobación por fuerza bruta dentro del kernel tras cada detección; 0 contactos perdidos en 5 configuraciones
  (incluye proyectiles a 50 u/s).
- **Pruebas 3D:** `t3_drop.js`, `t3_free.js`, `t3_pile.js`, `t3_conn.js` (motor JS), `t3_wcmp.js` (JS vs WASM), `t3_audit.js`, `t3_bench.js`, `t3_prof.js`.
- **Límites 3D:** 400 bolas en movimiento (27 ms) siguen sin llegar a 60 fps; la calidad «Rápida» (N=20) no resultó más rápida que N=32 en `t3_bench.js`
  (sin investigar); recorte de velocidad asimétrico rompe el momento en deformaciones extremas; sin resistencia a la rodadura; 24.000 partículas,
  2.048 cuerpos y 64 colisionadores por mundo; el mapa de alturas continúa plano más allá de su borde aunque la malla dibujada termine ahí.

## Uso
```
npm install          # solo para recompilar el WASM
npm run wasm         # recompila wasm/kernel.wasm
npm run build        # genera index.html (el playground autocontenido)
npm test             # banco de pruebas (usa el motor JS salvo que se llame SoftPhys.init antes)
```
En node, para probar el camino WASM: `SoftPhys.init(fs.readFileSync('wasm/kernel.wasm'))` antes de crear mundos.

## Medidas (node, 300 bolas en movimiento, 16 partículas por bola, 8×4)
JS 31 ms · WASM 18 ms por cuadro. Con bolas dormidas y menos partículas baja bastante; ver `bench2.js`.

## Conocido
- 300 bolas todas en movimiento no llegan a 60 fps con calidad Alta.
- Los discos no tienen resistencia a la rodadura: pirámides de 4+ filas colapsan (Box2D también).
- Un solo mundo a la vez usa el núcleo WASM; los demás caen a JS.
- Capacidad fija: 24.000 partículas y 4.096 cuerpos por mundo.
- SIMD, hilos y GPU no se han probado.
