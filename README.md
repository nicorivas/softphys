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
| `lado.html`, `build_lado.py`, `lado_test.py`, `lado_close.py`, `lado_grid.py`, `lado_jit.py`, `lado_smooth.py`, `lado_diag.py` | **Gelatina**: match‑3 en vista lateral para móvil (ver abajo). `build_lado.py` genera `index_lado.html`; `lado_test.py` lo prueba en Chromium sin pantalla; `lado_close.py` prueba semillas muy juntas y un estrés de toques; `lado_jit.py` mide el jitter al crecer; `lado_smooth.py` mide la suavidad del dibujo con relojes irregulares; `lado_grid.py` siembra en los huecos de la rejilla; `lado_diag.py` rastrea el primer cuerpo roto |
| `membrane_test.js` | Pruebas de la **membrana** (recipiente elástico): contención, elasticidad, achicar, JS = WASM. `node membrane_test.js` |
| `lado_rondas.py` | Gelatina: varias rondas seguidas con distintas formas de recipiente. `python3 lado_rondas.py [rondas] [formas] [rigido]` |
| `lado_jam.py` | Gelatina: semillas en un frasco muy lleno, rígido vs elástico. `python3 lado_jam.py [filas] [K] [D] [g0]` |
| `sys_tests.js` | **Revisión sistemática** del motor 2D (node, JS y WASM): bola‑bola, bola‑pared y proyectil contra pila, por ángulo × velocidad. `node sys_tests.js [bb\|bw\|pile]` (≈3 min). Escribe `sys_results.json` (ignorado por git) |
| `lado_sys.py` | Lo mismo para la creación y crecimiento de semillas en el juego real (Chromium). `python3 lado_sys.py [A\|B\|C\|todo]` (necesita `build_lado.py`) |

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

## Gelatina: match‑3 de cuerpos blandos (vista lateral, 2D)
- **Juego:** un toque (o clic) dentro del frasco crea una bola: nace como un punto que crece en 0,55 s hasta el radio normal, flotando donde se tocó, y luego cae.
  Tres o más del mismo color en contacto real, sostenido 0,25 s, se encogen y desaparecen. Puntos = n²·10 × combo. Si hay bolas quietas sobre la línea roja
  durante 1,6 s, se acaba la partida. Se muestra el color de la siguiente bola.
- **Rondas (cambio de reglas):** fase A, 22 s con gravedad: caen bolas desde arriba cada 2 s (se avisa con una gota parpadeante) y gana el que las junta. Luego un aviso
  de 1,8 s y la **explosión**: desaparece el frasco, `g=0`, las bolas se vuelven muy blandas (`SOFT` en `lado.html`: shapeK 0.002, areaC 0.1, damp 0.05) y salen despacio
  hacia fuera; rebotan en los bordes de la pantalla (paredes invisibles). Fase B, 30 s: casi no se amortiguan y se tocan ~0,8 s de media (hasta ~1,4 s) antes de separarse;
  ese es el tiempo para crear una bola nueva y que se toquen 3. Después vuelve la gravedad y empieza otra ronda. Se probaron tres blanduras: la más blanda
  (areaC 0.3) se desestabiliza (partículas a 70 u/s), por eso se usa 0.1.
- **Empieza lleno:** 5 filas de 5 bolas, asentadas 3 s antes de jugar y recoloreadas hasta que no haya ningún grupo de 3. Al desaparecer grupos quedan huecos, y se puede
  poner una bola nueva en cualquiera (nace pequeña para caber y crece apartando a las vecinas).
- **Rendimiento:** la física cuesta ~1,5 ms por paso con 35 bolas en node; lo caro era dibujar (recorte y degradado por bola, píxeles ×3). Ahora el brillo es una elipse, el dpr se limita a 2 y la física usa 5×3.
- **Crecer sin trampas:** `world.grow(body, f)` escala forma de reposo, aristas, área, masa y posición actual respecto al centroide; los vecinos se apartan por
  contacto. El mismo `grow` con f<1 hace la desaparición. Un toque dentro de una bola o a menos de 0,12 de una partícula se rechaza.
- **Prueba (`python3 lado_test.py`, motor WASM):** la semilla crece de 0,14 a 1,00 con área exacta; tocar dentro de una bola se rechaza; tres rojas en contacto
  desaparecen y una azul no (90 puntos); una lluvia de 400 pasos no da NaN ni solapes (0.000). Los números de tiempo de Chromium sin pantalla no son fiables.
- **Bug de las manchas blancas (corregido):** dos semillas muy juntas, o una semilla pegada a una bola, sin gravedad (cuerpos blandos), producían cuerpos invertidos
  (área negativa: una mancha que tirita). Causas, en orden: (1) `grow` teletransporta las partículas y el contacto lo corrige en un subpaso: una penetración de 0,05 se vuelve
  15 u/s (XPBD: v = Δx/h) y patea a las vecinas blandas hasta 45 u/s; (2) la semilla se volvía ligera al ser diminuta (masa ∝ área) y la empujaban en vez de empujar;
  (3) una bola rápida atraviesa una semilla diminuta. Arreglos: `grow(b,f,true)` conserva la masa; la semilla solo crece hasta donde hay espacio (`clearance`, margen 0,08) y si
  está apretada empuja a 0,6 u/s; si no cabe se queda más chica (≥0,6) o se retira; un toque a <2 de otra semilla, o junto a una bola rápida, **espera en cola** hasta 1,5 s;
  un toque a <0,2 de cualquier borde se rechaza (con 0,4 no se podía crear nada en los huecos de una rejilla cuadrada: el hueco entre 4 bolas mide 0,41; `lado_grid.py` prueba los 16 huecos del frasco recién armado: con 0,4 se rechazaban 14, con 0,2 caben todos y crecen a 1,00 sin romperse); en la fase sin gravedad `vmaxPost=3` (la velocidad de salida de un contacto no pasa de 3 u/s); y una guardia quita sin puntos
  cualquier cuerpo con área <20 % o NaN. Medido (`lado_close.py`, 2×70 s): 15 toques/s al azar daban 131 cuerpos rotos; con los arreglos, ~10; a 2 toques/s, 0.
- **Jitter al crecer (mitigado):** `lado_jit.py` mide la aceleración de las vecinas y la velocidad máxima de partícula mientras una semilla crece junto a otras.
  Causa: empujar un montón de bolas duras (fase con gravedad) convierte la corrección de una penetración en velocidad (v = Δx/h): picos de 20–45 u/s que se ven como
  vibración. No era el tamaño del paso de crecimiento (crecer dentro de cada subpaso no cambió nada), ni la fricción, ni la rigidez de la semilla. Arreglo: mientras crece
  una semilla se limita la velocidad tras cada contacto (`VPOST_SEED`=5 u/s; en la fase sin gravedad ya era 3). Con las mismas 8 semillas: velocidad máxima de partícula
  23 → ~3–4 u/s (pico 45 → 6), solape máximo 0,19 → ~0,05, la semilla llega a r≈0,96–1,0. Queda aceleración residual (bolas duras empujadas) y, mientras crece una
  semilla, las bolas que caen se frenan a 5 u/s. Sin éxito: más iteraciones, bolas más blandas, `maxCorr` bajo (deja solapes de ~1).
- **Tirones por el reloj (corregido):** la física corre a 60 Hz fijos y el dibujo iba a la frecuencia de la pantalla sin interpolar. En una pantalla de 90/120/144 Hz la mitad de
  los cuadros repetían la posición anterior (con ±1 ms de ruido en el reloj, también a 60 Hz salen cuadros de 0 y de 2 pasos). Ahora se dibuja interpolando entre el estado
  anterior y el actual (`snapPrev`/`interp` en `lado.html`) y el acumulador arranca en medio paso. `lado_smooth.py` (una bola a 2 u/s sin gravedad, relojes simulados): cuadros casi
  parados a 120 Hz 100/199 → 0/199, a 144 Hz 116 → 0, a 90 Hz 68 → 0; irregularidad (sd/media del paso por cuadro) 1,0 → 0,00–0,10. Cuesta ~medio paso (8 ms) de retraso al dibujar.
- **Hipótesis «crecer a velocidad constante ignorando fuerzas» (probada, no era la causa principal):** crecer solo la forma de reposo (sin mover partículas) y dejar que las
  restricciones la estiren dio más picos (24 u/s de media, solapes hasta 0,86), no menos. Frenar el crecimiento según la presión de contacto de la semilla (suma de lambdas de
  sus contactos) bajó los picos pero la semilla llegaba solo a r≈0,8–0,9; con el tope de velocidad sí queda en r≈1 con calma, así que no se dejó. Ver `lado_jit.py`.
- **Sin probar:** no se ha jugado en un teléfono real; la sensación (tamaño de bola, tiempo de crecer, 4 colores) es una primera estimación. Con el frasco muy lleno
  una semilla puede apretar mucho a las vecinas (no hay límite de fuerza).

## Recipiente elástico (membrana)
Idea de Nico: si una bola no puede crecer sin solaparse porque hay un atasco, que ceda **el recipiente**, y que el recipiente sea un objeto con dinámica (nace, se achica, cambia de forma) para encadenar estados y contenedores, como un roguelike de match‑3 blando.

- **Motor:** `world.addMembrane(loop, mat, color, spacing, anchorK, anchorDamp)`. Es un anillo de partículas con el sentido de giro al revés (la normal mira hacia dentro), así que lo de adentro choca por un solo lado. Cada partícula tiene un **ancla absoluta** (`world.ax/ay`) a la que vuelve con rigidez `anchorK` (fracción de corrección por subpaso; 0,2 = firme, 0,05 = cede ~0,5, 0,01 = cede ~1 con 37 bolas) y un freno `anchorDamp`. Las aristas se estiran según `mat.edgeC`. No tiene área ni gravedad y no duerme. `world.setAnchors(b, (k,x0,y0)=>[x,y])` mueve las anclas: así el recipiente nace, se achica o cambia de forma. `components()` lo ignora. Está en JS y en el núcleo WASM (`wasm/kernel.ts`: tablas 60–63, `solveBody`).
- **Límites conocidos:** es una línea sin grosor (el contacto es partícula‑arista en ambos sentidos, igual que entre bolas); con `anchorK` ≤ 0,005 y sobrecarga se escapan bolas. Las esquinas salen redondeadas (la separación de partículas es 0,45). La fricción es de cuerpo entero, así que la de la pared se probó solo empíricamente.
- **En Gelatina:** el frasco es una membrana (`CK` = 0,05, `CD` = 0,3) de 10 × 21,5 con el techo cerrado y topes rígidos lejos como seguro. Al explotar, las anclas pasan a los bordes de pantalla (la arena de antes) y en los **últimos 12 s de la fase B el recipiente se achica solo** hasta ser otra vez el frasco, y entonces vuelve la gravedad: el contenedor «nace» de la arena en vez de aparecer. Cuerpos con `kind===0` y `membrane` se excluyen de todo lo que cuenta bolas (grupos, puntos, guardias, dibujo de bolas). `setElastic(false)` en el hook vuelve al frasco rígido.
- **Medido:** `membrane_test.js` (contención 25 bolas, cede 0,19 con carga y recupera, achicar a 85 % × 65 % empuja las bolas adentro, JS = WASM a 0,05). Ciclo completo de Gelatina (58 s): 0 escapadas, sin NaN, solape 0. `lado_sys.py` A y C: 0 fallos; B: los mismos 11 fallos de antes (el recipiente no los cambia). `sys_tests.js`: 368/392 y 96/96, idéntico a antes del cambio del núcleo.
- **Lo que NO se demostró:** que destrabe atascos. En un frasco de 8–9 filas sin gravedad, las semillas en huecos crecen 12/12 tanto con paredes rígidas como con la membrana (tiempo a r ≥ 0,95: 1,21 s vs 1,16 s; v máx medio 3,5 vs 4,5 u/s, algo peor). Con `MAX_BALLS` = 48 las bolas ocupan ~70 % del frasco o menos, así que el atasco real solo se da en bolsillos locales. El valor probado es otro: un contenedor con dinámica (achicarse, nacer, deformarse).
- **Formas por ronda (hecho):** `SHAPES` define contornos (frasco, embudo, cuenco, reloj de arena, escalón), todos igual de anchos arriba (por ahí caen las bolas y está la línea de peligro). Cada partícula del recipiente tiene la misma fracción de perímetro en todos los contornos (`cont.frac`), así que se puede pasar de uno a otro moviendo las anclas. Una ronda: gravedad en la forma actual → explota a la arena → durante los últimos 12 s la arena se achica **hacia la forma de la ronda siguiente** (`SEQ`, se muestra «sigue: …») → vuelve la gravedad. Un toque fuera del recipiente se rechaza. `lado_rondas.py [rondas] [formas] [rigido]` corre varias rondas seguidas con un toque al azar por segundo: 5 rondas con las 5 formas dan 0 bolas fuera del recipiente, sin NaN; cuerpos rotos 2–6 por 270 s (el frasco rígido con la misma prueba da 5; es el mismo problema de tocar junto a una bola en movimiento).
- **Siguiente:** techo que baja, paredes con rigidez distinta por zona, orden de formas elegido por el jugador (roguelike), y medir el atasco con una carga que lo provoque de verdad.

## Revisión sistemática del motor (19‑dic)
Dos baterías, con medidas propias (no las estadísticas del motor): área del cuerpo / área nominal (inversión), profundidad máxima de una partícula dentro de otro cuerpo (solape), distancia mínima entre centros (atravesar), momento y energía antes/después. La energía se compara contra un **control sin choque** (la misma bola sola, para descontar la vibración con que arranca un cuerpo blando).

**`sys_tests.js`, 2D, ambos motores y dos configuraciones (Gelatina 5×3, playground 8×4):**

| familia | casos | pasan | qué falla |
|---|---|---|---|
| bola‑bola, ángulo de impacto 0–85° × v (duro 0,5–40; blando 0,3–5 u/s) | 392 | 368 | 24, todos blandos y rasantes (45–75°, v ≤ 1,5): **ganan energía** 5–34 % |
| bola‑pared (suelo, vertical, inclinada 30°, esquina) × 0–85° × v | 1344 | 1336 | 8, blandos: ganan energía (22 % en el suelo a 0,3 u/s y 45°; **×3,6** en la pared inclinada, 0,3 u/s y 60°, config playground, donde el control es casi cero) |
| proyectil contra pila triangular de 6, ±30–60° × 1–40 u/s | 96 | 96 | — |

- **Sin NaN, sin inversiones, sin solapes, sin atravesar:** área mínima 0,99 (duro) y 0,84–0,93 (blando); solape máximo 0,00; el centro nunca llega a < 0,6 de una pared ni < 1,45 de otra bola.
- **JS y WASM dan lo mismo** (diferencia de energía final ≤ 3e‑5).
- Duro: restitución aparente 0,77 a 5 u/s y 0,47 a 40; el momento se conserva a 0,0 % hasta 2 u/s.
- **Hallazgo abierto:** la ganancia de energía en choques blandos rasantes. Ocurre durante el contacto (no por una inestabilidad posterior), no depende de fricción, `rest`, amortiguación ni del recorte de velocidad, y baja con más subpasos (en un caso probado, 16 la deja en 0,92 en vez de 1,10). Es pequeña en el juego (el blando solo está en la fase sin gravedad, con velocidades ≤ 1,5), pero es real.
- Artefacto conocido de la prueba: con `vmaxPost = 3` (el valor del juego en fase B) un choque blando a 5 u/s pierde ~43 % del momento porque el recorte lo frena; no es un fallo del solver.
- La primera versión de la prueba mal planteada dio falsos positivos (esquina con la bola naciendo dentro de la pared, pila de 3×3 que no está en reposo: un cuadrado de 9 bolas tiene vmax 8 u/s tras 200 pasos, y al lanzarle algo suelta 40 u/s). Quedó una pila triangular, que sí asienta.

**`lado_sys.py`, el juego real (semillas):**

| escena | casos | resultado |
|---|---|---|
| **C** dos semillas a 0,3–4 de distancia (a la vez y una tras otra), junto a pared y a esquina (0–0,8) | 28 | 0 fallos; las cercanas (< 2) se ponen en cola y se crean después; r final 1,00 |
| **A** con gravedad: 16 huecos de la rejilla, 40 puntos al azar, bola cayendo sobre una semilla desde 1–8 de altura | 64 | 0 fallos; los 16 huecos se crean; 44 rechazos son puntos dentro de una bola (correcto); área mínima 0,89 |
| **B** sin gravedad: semilla a 0,1–2 de una bola (quieta o a 0,5–4 u/s, rumbo 0/60/120° respecto de la semilla) | 390 | **11 fallos** (cuerpo roto por la guardia): semilla a 0,2–0,3 del borde de una bola que se mueve a 0,5–2 u/s (11 de los 90 casos con v 0,5–2 y gap 0,2–0,3; 0 en el resto) |

- **Distancias:** a ≤ 0,2 del borde se rechaza (regla `MIN_CLEAR`); a 0,5 o más no hubo ningún fallo.
- **Lo probado y descartado en B:** (1) no seguir presionando cuando el área < 85 % → la semilla igual colapsa (el choque la aplasta de un paso al otro) y no se recupera; (2) poner en espera el toque si una bola pegada (< 0,6) avanza hacia el punto → los 11 bajan a 2, pero se pierden **95** toques de 390 (frente a 35 de la regla actual), peor para el jugador que perder la semilla. Se dejó como estaba. Una mejora real sería que el crecimiento *predijera* la bola que llega (usar su velocidad relativa) y no solo la holgura actual.
- Los fallos de B son una semilla de 0,2–0,3 de radio contra una bola blanda de masa completa; en el juego eso pasa cuando uno toca justo delante de una bola en movimiento, y el efecto es que la semilla estalla sin puntos.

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
