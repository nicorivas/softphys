/* SoftPhys 2D — soft bodies por partículas (XPBD + pasos pequeños), contactos punto↔arista con rozamiento de Coulomb.
 * Cada cuerpo blando es un anillo CCW de partículas con: aristas (XPBD), área/presión (XPBD) y shape-matching (rigidez de forma).
 * Sólidos estáticos o cinemáticos son anillos con masa infinita. Todo contacta con todo (blando↔blando, blando↔sólido).
 * Sin DOM: se usa igual en el navegador y en node. */
(function (root) {
'use strict';
const TAU = Math.PI * 2;
const CAP_P = 24000, CAP_B = 4096, CAP_C = 48000;
const KERNEL = { mod: null, inst: null, owner: null, v: null };
const hyp = (a, b) => Math.sqrt(a * a + b * b);

const DEFAULT_MAT = { density: 1, edgeC: 1e-8, areaC: 3e-5, shapeK: 0.35, damp: 3, friction: 0.6, rest: 0.05 };

class World {
  constructor(o = {}) {
    this.g = [0, -20];
    this.substeps = o.substeps || 8; this.iters = o.iters || 4;
    this.skin = 0.02; this.adjTol = 0.08; this.cell = 1.0; this.vmax = 60; this.dMax = 1.5;
    this.linDamp = 0; this.frictionLast = false; this.internalOnce = false; this.ballSpacing = 0.4; this.ballMin = 10; this.intEvery = 1; this.fricEvery = 1; this.sleepOn = true; this.sleepV = 0.12; this.sleepT = 0.5; this.legacyDetect = false; this._stamp = 0; this.maxCorr = 0.25; this.vmaxPost = 45;
    this.n = 0; this.cap = 0; this.bodies = []; this.nextId = 1; this.time = 0;
    this.nc = 0; this.ccap = 0;
    this.pairs = new Map();           // "a|b" -> {a,b,n,f}  contactos blando↔blando del último subpaso
    this.grab = null;                 // {body, idx, tx, ty, k}
    this.stats = { contacts: 0, maxOverlap: 0, ke: 0, ms: 0 };
    this.TS = 1 << 16; this.cellStart = new Int32Array(this.TS + 1); this.entries = new Int32Array(1 << 15);
    this.k = null; this.MP = CAP_P; this.MB = CAP_B; this.ccap = CAP_C;
    if (o.wasm !== false && KERNEL.inst) { if (KERNEL.owner && KERNEL.owner !== this) KERNEL.owner._detach(); KERNEL.owner = this; this.k = KERNEL.inst.exports; this._bindViews(KERNEL.v); this.Pm = KERNEL.v.P; this.Pm[28] = 1; KERNEL.v.P.fill(0); this.Pm[28] = 1; }
    else this._bindViews(null);
  }
  _bindViews(V) {
    const F = (n) => V ? V[n] : new Float64Array(CAP_P), I = (n) => V ? V[n] : new Int32Array(CAP_P);
    for (const n of ['x', 'y', 'px', 'py', 'vx', 'vy', 'w', 'rx', 'ry', 'lam', 'rl', 'ax', 'ay']) this[n] = F(n);
    for (const n of ['bid', 'nxt', 'prv']) this[n] = I(n);
    for (const n of ['ct', 'cl', 'cvn', 'cfx', 'cfy']) this[n] = V ? V[n] : new Float64Array(CAP_C);
    for (const n of ['cp', 'ce']) this[n] = V ? V[n] : new Int32Array(CAP_C);
  }
  // otro mundo reclama el kernel: este sigue funcionando en JS con copias de sus datos
  _detach() {
    for (const n of ['x', 'y', 'px', 'py', 'vx', 'vy', 'w', 'rx', 'ry', 'lam', 'rl', 'ax', 'ay', 'bid', 'nxt', 'prv', 'ct', 'cl', 'cvn', 'cfx', 'cfy', 'cp', 'ce']) this[n] = this[n].slice();
    this.k = null; this.Pm = null; this._solidDirty = true;
  }
  _ensure(extra) { if (this.n + extra > this.MP || this.bodies.length >= this.MB) throw new Error('SoftPhys: capacidad agotada (' + this.MP + ' partículas / ' + this.MB + ' cuerpos)'); }

  /* ---------- creación ---------- */
  _loop(local, kind, mat, color, px, py, ang, spacing) {
    const pts = resample(local, spacing);
    const N = pts.length; this._ensure(N);
    const start = this.n; this.n += N;
    let mx = 0, my = 0; for (const p of pts) { mx += p[0]; my += p[1]; } mx /= N; my /= N;
    const ca = Math.cos(ang), sa = Math.sin(ang);
    const b = { id: this.nextId++, kind, start, count: N, alive: true, color: color || 0, mat: Object.assign({}, DEFAULT_MAT, mat || {}),
      px: px, py: py, ang: ang, vx: 0, vy: 0, om: 0, motion: null, tag: null, la: 0, cx: px, cy: py, nTouch: 0, onSolid: false, age: 0, popT: -1, gscale: 1, asleep: false, sleepAcc: 0, wp: 0, bb: [0, 0, 0, 0], idx: this.bodies.length, mark: 0 };
    let A = 0;
    for (let k = 0; k < N; k++) {
      const i = start + k, rx = pts[k][0] - mx, ry = pts[k][1] - my, j = pts[(k + 1) % N];
      this.rx[i] = rx; this.ry[i] = ry;
      this.x[i] = this.px[i] = px + ca * rx - sa * ry; this.y[i] = this.py[i] = py + sa * rx + ca * ry;
      this.vx[i] = this.vy[i] = 0; this.bid[i] = this.bodies.length; this.lam[i] = 0;
      this.nxt[i] = start + (k + 1) % N; this.prv[i] = start + (k + N - 1) % N;
      A += pts[k][0] * j[1] - j[0] * pts[k][1];
    }
    b.area0 = Math.abs(A) / 2; b.restLen = new Float64Array(N);
    for (let k = 0; k < N; k++) { const j = (k + 1) % N; b.restLen[k] = hyp(pts[j][0] - pts[k][0], pts[j][1] - pts[k][1]); this.rl[start + k] = b.restLen[k]; }
    const wp = kind === 0 ? N / (b.mat.density * b.area0) : 0;
    for (let k = 0; k < N; k++) this.w[start + k] = wp;
    b.mass = kind === 0 ? b.mat.density * b.area0 : Infinity; b.inflate = 1;
    this._solidDirty = true; this.bodies.push(b); return b;
  }
  addSoft(local, x, y, ang = 0, mat, color, spacing = 0.4) { return this._loop(ccw(local), 0, mat, color, x, y, ang, spacing); }
  /* Membrana: recipiente elástico. Anillo de partículas con el sentido de giro tal que su normal mira hacia DENTRO (horario),
   * así lo de adentro choca contra ella por un solo lado. Cada partícula tiene un ancla absoluta (ax, ay) a la que vuelve con rigidez
   * anchorK (0..1, fracción de corrección por paso) y freno anchorDamp; las aristas se estiran según mat.edgeC. Sin área ni gravedad,
   * y nunca duerme. Las anclas se pueden mover (setAnchors) para que el recipiente nazca, se achique o cambie de forma. */
  addMembrane(loop, mat, color, spacing = 0.45, anchorK = 0.2, anchorDamp = 0.3) {
    let pts = loop.map(p => [p[0], p[1]]); if (area2(pts) > 0) pts = pts.reverse();   // horario
    const rs = resample(pts, spacing); let mx = 0, my = 0; for (const p of rs) { mx += p[0]; my += p[1]; } mx /= rs.length; my /= rs.length;
    const b = this._loop(pts, 0, Object.assign({ areaC: 1e9, shapeK: 0, damp: 0, density: 0.3, edgeC: 1e-4, friction: 0.1, rest: 0.1 }, mat || {}), color, mx, my, 0, spacing);
    b.membrane = true; b.gscale = 0; b.anchorK = anchorK; b.anchorDamp = anchorDamp;
    for (let k = 0; k < b.count; k++) { const i = b.start + k; this.ax[i] = this.x[i]; this.ay[i] = this.y[i]; }
    return b;
  }
  // fn(k, x0, y0) -> [x, y]: nueva ancla de la partícula k (x0, y0 = su ancla actual)
  setAnchors(b, fn) { for (let k = 0; k < b.count; k++) { const i = b.start + k, r = fn(k, this.ax[i], this.ay[i]); this.ax[i] = r[0]; this.ay[i] = r[1]; } }
  addBall(x, y, R = 1, mat, color) { const n = Math.max(this.ballMin, Math.round(TAU * R / this.ballSpacing)); const p = []; for (let k = 0; k < n; k++) p.push([R * Math.cos(TAU * k / n), R * Math.sin(TAU * k / n)]); return this.addSoft(p, x, y, 0, mat, color, 99); }
  addSolid(worldPts, kinematic = false, mat, pivot) {
    const pts = ccw(worldPts); let mx = 0, my = 0; for (const p of pts) { mx += p[0]; my += p[1]; } mx /= pts.length; my /= pts.length;
    const loc = pts.map(p => [p[0] - mx, p[1] - my]);
    const b = this._loop(loc, kinematic ? 2 : 1, Object.assign({ friction: 0.7, rest: 0.1 }, mat || {}), -1, mx, my, 0, 0.8);
    if (kinematic && pivot) { b.px = pivot[0]; b.py = pivot[1]; for (let k = 0; k < b.count; k++) { const i = b.start + k; this.rx[i] = this.x[i] - pivot[0]; this.ry[i] = this.y[i] - pivot[1]; } }
    return b;
  }
  addWall(x1, y1, x2, y2, th = 1.2, mat) {
    const dx = x2 - x1, dy = y2 - y1, L = hyp(dx, dy), nx = -dy / L * th / 2, ny = dx / L * th / 2;
    return this.addSolid([[x1 + nx, y1 + ny], [x2 + nx, y2 + ny], [x2 - nx, y2 - ny], [x1 - nx, y1 - ny]], false, mat);
  }
  // Escala el cuerpo (forma de reposo, aristas, área, masa —salvo keepMass— y posición actual) por f respecto a su centroide.
  // Sirve para crecer una bola desde un punto: los vecinos se apartan por contacto, sin teletransportes.
  grow(b, f, keepMass) {
    if (b.kind !== 0 || !b.alive || !(f > 0)) return;
    if (b.asleep) this.wake(b);
    const s = b.start, N = b.count; this.centroid(b);
    for (let k = 0; k < N; k++) { const i = s + k;
      this.x[i] = b.cx + (this.x[i] - b.cx) * f; this.y[i] = b.cy + (this.y[i] - b.cy) * f;
      this.px[i] = b.cx + (this.px[i] - b.cx) * f; this.py[i] = b.cy + (this.py[i] - b.cy) * f;
      this.rx[i] *= f; this.ry[i] *= f; b.restLen[k] *= f; this.rl[i] = b.restLen[k]; }
    b.area0 *= f * f;
    if (!keepMass) { b.mass = b.mat.density * b.area0; b.wp = N / b.mass; for (let k = 0; k < N; k++) this.w[s + k] = b.wp; } // keepMass: crece sin volverse ligera (empuja a los vecinos en vez de ser empujada)
  }
  remove(b) { this.wakeNear(b, 3.5); b.alive = false; for (let k = 0; k < b.count; k++) { this.w[b.start + k] = 0; } this._dead = (this._dead || 0) + 1; if (this.grab && this.grab.body === b) this.grab = null; }
  compact() {
    const keep = this.bodies.filter(b => b.alive); if (keep.length === this.bodies.length) return;
    this._solidDirty = true; keep.forEach((b, i) => b.idx = i);
    const m = {}; const oldN = this.n; let n = 0; const arr = ['x', 'y', 'px', 'py', 'vx', 'vy', 'w', 'rx', 'ry', 'lam', 'rl'];
    const tmp = {}; for (const a of arr) tmp[a] = this[a].slice(0, oldN);
    for (let bi = 0; bi < keep.length; bi++) {
      const b = keep[bi]; const s = b.start; b.start = n;
      for (let k = 0; k < b.count; k++) { for (const a of arr) this[a][n + k] = tmp[a][s + k]; this.bid[n + k] = bi; this.nxt[n + k] = n + (k + 1) % b.count; this.prv[n + k] = n + (k + b.count - 1) % b.count; }
      n += b.count;
    }
    this.n = n; this.bodies = keep; this._dead = 0; this.grab = null;
  }

  /* ---------- cuerpos dormidos ---------- */
  sleep(b) { if (b.asleep || b.kind !== 0) return; b.asleep = true; b.wp = this.w[b.start]; for (let k = 0; k < b.count; k++) { const i = b.start + k; this.w[i] = 0; this.vx[i] = 0; this.vy[i] = 0; this.px[i] = this.x[i]; this.py[i] = this.y[i]; } }
  wake(b) { if (!b.asleep) return; b.asleep = false; b.sleepAcc = 0; for (let k = 0; k < b.count; k++) { this.w[b.start + k] = b.wp; } }
  wakeAll() { for (const b of this.bodies) if (b.asleep) this.wake(b); }
  wakeNear(b, r) { if (b.kind !== 0) { this.wakeAll(); return; } this.centroid(b); for (const o of this.bodies) if (o.asleep && o.alive) { this.centroid(o); if (hyp(o.cx - b.cx, o.cy - b.cy) < r + 2) this.wake(o); } }
  _updateSleep(dt) {
    if (!this.sleepOn) return;
    for (const b of this.bodies) { if (!b.alive || b.kind !== 0 || b.asleep || b.membrane) continue;
      let vm = 0, s = b.start; for (let k = 0; k < b.count; k++) { const v = this.vx[s + k] * this.vx[s + k] + this.vy[s + k] * this.vy[s + k]; if (v > vm) vm = v; }
      if (vm < this.sleepV * this.sleepV && !b.onKin && !(this.grab && this.grab.body === b)) { b.sleepAcc += dt; if (b.sleepAcc > this.sleepT) this.sleep(b); } else b.sleepAcc = 0; }
  }

  /* ---------- consultas ---------- */
  inside(b, x, y) { // punto dentro del polígono del cuerpo
    let c = false; const s = b.start, N = b.count;
    for (let k = 0, j = N - 1; k < N; j = k++) { const xi = this.x[s + k], yi = this.y[s + k], xj = this.x[s + j], yj = this.y[s + j]; if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c; }
    return c;
  }
  pick(x, y) { for (let i = this.bodies.length - 1; i >= 0; i--) { const b = this.bodies[i]; if (b.alive && b.kind === 0 && this.inside(b, x, y)) return b; } return null; }
  centroid(b) { let sx = 0, sy = 0; const s = b.start; for (let k = 0; k < b.count; k++) { sx += this.x[s + k]; sy += this.y[s + k]; } b.cx = sx / b.count; b.cy = sy / b.count; return b; }

  /* ---------- paso ---------- */
  step(dt) {
    const t0 = (typeof performance !== 'undefined' ? performance.now() : Date.now());
    if (this._dead > 8 && this._dead > this.bodies.length * 0.2) this.compact();
    this.pairs.clear();
    const S = this.substeps, h = dt / S;
    if (this.k) this._syncW(); 
    for (let s = 0; s < S; s++) { if (this.k) this._substepW(h, s === S - 1); else this._substep(h, s === S - 1); }
    this._updateSleep(dt);
    for (const b of this.bodies) if (b.alive && b.kind === 0) { if (!b.asleep) this.centroid(b); b.age += dt; }
    let ke = 0; for (const b of this.bodies) if (b.alive && b.kind === 0 && !b.asleep) { const s = b.start; for (let k = 0; k < b.count; k++) ke += 0.5 * (this.vx[s + k] ** 2 + this.vy[s + k] ** 2) / this.w[s + k]; }
    this.stats.ke = ke; this.stats.ms = (typeof performance !== 'undefined' ? performance.now() : Date.now()) - t0; this.time += dt;
  }

  /* ---------- camino WASM: JS prepara parámetros/cuerpos y el kernel hace el trabajo numérico ---------- */
  _syncW() {
    const V = KERNEL.v, P = this.Pm, bs = this.bodies;
    P[0] = this.g[0]; P[1] = this.g[1]; P[3] = this.iters; P[4] = this.skin; P[5] = this.adjTol; P[6] = this.dMax; P[7] = this.maxCorr; P[8] = this.vmax; P[9] = this.vmaxPost; P[10] = this.linDamp; P[11] = this.cell;
    P[12] = this.frictionLast ? 1 : 0; P[13] = this.intEvery; P[14] = this.fricEvery; P[15] = this.internalOnce ? 1 : 0; P[16] = bs.length;
    const gr = this.grab; if (gr && gr.body.alive) { P[18] = 1; P[19] = gr.body.idx; P[20] = gr.idx; P[21] = gr.tx; P[22] = gr.ty; P[23] = gr.k; } else P[18] = 0;
    if (this._solidDirty) { P[28] = 1; this._solidDirty = false; }
    const S = this.substeps;
    for (let i = 0; i < bs.length; i++) { const b = bs[i], m = b.mat;
      V.start[i] = b.start; V.count[i] = b.count; V.kind[i] = b.kind; V.alive[i] = b.alive ? 1 : 0; V.asleep[i] = b.asleep ? 1 : 0;
      V.edgec[i] = m.edgeC; V.areac[i] = m.areaC; V.beta[i] = 1 - Math.pow(1 - Math.min(0.999, m.shapeK), 1 / S); V.damp[i] = m.damp; V.fric[i] = m.friction; V.rest[i] = m.rest;
      V.area0[i] = b.area0; V.infl[i] = b.inflate; V.gsc[i] = b.gscale;
      V.abeta[i] = b.membrane ? 1 - Math.pow(1 - Math.min(0.999, b.anchorK), 1 / S) : 0; V.adamp[i] = b.membrane ? b.anchorDamp : 0; }
  }
  _substepW(h, last) {
    const V = KERNEL.v;
    for (const b of this.bodies) if (b.alive && b.kind === 2) {
      if (b.motion) { const m = b.motion(this.time + h); b.vx = (m.x - b.px) / h; b.vy = (m.y - b.py) / h; b.om = (m.ang - b.ang) / h; b.px = m.x; b.py = m.y; b.ang = m.ang; }
      else { b.px += b.vx * h; b.py += b.vy * h; b.ang += b.om * h; }
      V.kp[b.idx * 3] = b.px; V.kp[b.idx * 3 + 1] = b.py; V.kp[b.idx * 3 + 2] = b.ang;
    }
    this.k.substep(h); this.nc = this.Pm[25];
    if (last) this._graph();
  }
  _substep(h, last) {
    const { x, y, px, py, vx, vy, w, bodies } = this; const gx = this.g[0], gy = this.g[1], vmax = this.vmax;
    // 1. cinemáticos
    for (const b of bodies) if (b.alive && b.kind === 2) {
      if (b.motion) { const m = b.motion(this.time + h); b.vx = (m.x - b.px) / h; b.vy = (m.y - b.py) / h; b.om = (m.ang - b.ang) / h; b.px = m.x; b.py = m.y; b.ang = m.ang; }
      else { b.px += b.vx * h; b.py += b.vy * h; b.ang += b.om * h; }
      const c = Math.cos(b.ang), s = Math.sin(b.ang);
      for (let k = 0; k < b.count; k++) { const i = b.start + k; px[i] = x[i]; py[i] = y[i]; x[i] = b.px + c * this.rx[i] - s * this.ry[i]; y[i] = b.py + s * this.rx[i] + c * this.ry[i]; vx[i] = (x[i] - px[i]) / h; vy[i] = (y[i] - py[i]) / h; }
    }
    // 2. predicción
    const ld = Math.max(0, 1 - this.linDamp * h);
    for (const b of bodies) if (b.alive && b.kind === 0 && !b.asleep) {
      const gs = b.gscale; for (let k = 0; k < b.count; k++) { const i = b.start + k;
        px[i] = x[i]; py[i] = y[i];
        let ux = (vx[i] + gx * gs * h) * ld, uy = (vy[i] + gy * gs * h) * ld; const sp = hyp(ux, uy); if (sp > vmax) { ux *= vmax / sp; uy *= vmax / sp; vx[i] = ux; vy[i] = uy; } else { vx[i] = ux; vy[i] = uy; }
        x[i] += ux * h; y[i] += uy * h; this.lam[i] = 0; }
      b.la = 0; b.beta = S_BETA(this, b);
    }
    // 3. contactos
    this._detect();
    for (let k = 0; k < this.nc; k++) { this.cl[k] = 0; this.cfx[k] = 0; this.cfy[k] = 0; }
    // 4. iteraciones
    const h2 = h * h, iters = this.iters; this._frictionPrep();
    for (let it = 0; it < iters; it++) {
      if (it % this.intEvery === 0 && (it === 0 || !this.internalOnce)) for (const b of bodies) if (b.alive && b.kind === 0 && !b.asleep) { this._solveBody(b, h2, it, b.beta); }
      if (this.grab) this._solveGrab(h);
      this._solveContacts();
      if ((!this.frictionLast || it === iters - 1) && ((iters - 1 - it) % this.fricEvery === 0)) this._friction();
    }
    // 5. velocidades
    const ih = 1 / h;
    for (const b of bodies) if (b.alive && b.kind === 0 && !b.asleep) {
      for (let k = 0; k < b.count; k++) { const i = b.start + k; let ux = (x[i] - px[i]) * ih, uy = (y[i] - py[i]) * ih; const sp = hyp(ux, uy); if (sp > this.vmaxPost) { ux *= this.vmaxPost / sp; uy *= this.vmaxPost / sp; } vx[i] = ux; vy[i] = uy; }
      this._dampBody(b, h);
    }
    this._restitution();
    if (last) this._graph();
  }

  _solveBody(b, h2, it, beta) {
    const { x, y, w, nxt, prv, lam } = this; const m = b.mat, s = b.start, N = b.count;
    // aristas
    const ae = m.edgeC / h2, rev = (it & 1) === 1;
    for (let kk = 0; kk < N; kk++) {
      const k = rev ? N - 1 - kk : kk, i = s + k, j = nxt[i]; const dx = x[j] - x[i], dy = y[j] - y[i], L = hyp(dx, dy); if (L < 1e-12) continue;
      const wi = w[i], wj = w[j], C = L - b.restLen[k], dl = (-C - ae * lam[i]) / (wi + wj + ae); lam[i] += dl;
      const nx = dx / L, ny = dy / L; x[i] -= wi * dl * nx; y[i] -= wi * dl * ny; x[j] += wj * dl * nx; y[j] += wj * dl * ny;
    }
    // área (presión); las membranas no tienen
    if (m.areaC < 1e8) {
    const aa = m.areaC / h2; let A = 0;
    for (let k = 0; k < N; k++) { const i = s + k, j = nxt[i]; A += x[i] * y[j] - x[j] * y[i]; } A *= 0.5;
    let den = aa; const gxs = this._gx || (this._gx = new Float64Array(256)), gys = this._gy || (this._gy = new Float64Array(256));
    let gX = gxs, gY = gys; if (N > gX.length) { gX = this._gx = new Float64Array(N * 2); gY = this._gy = new Float64Array(N * 2); }
    for (let k = 0; k < N; k++) { const i = s + k; const gxk = 0.5 * (y[nxt[i]] - y[prv[i]]), gyk = 0.5 * (x[prv[i]] - x[nxt[i]]); gX[k] = gxk; gY[k] = gyk; den += w[i] * (gxk * gxk + gyk * gyk); }
    if (den > 1e-12) {
      const dl = (-(A - b.area0 * b.inflate) - aa * b.la) / den; b.la += dl;
      for (let k = 0; k < N; k++) { const i = s + k; x[i] += w[i] * dl * gX[k]; y[i] += w[i] * dl * gY[k]; }
    }
    }
    // shape matching
    if (beta > 0) {
      let cx = 0, cy = 0; for (let k = 0; k < N; k++) { cx += x[s + k]; cy += y[s + k]; } cx /= N; cy /= N;
      let sn = 0, cs = 0; for (let k = 0; k < N; k++) { const i = s + k, qx = this.rx[i], qy = this.ry[i], ax = x[i] - cx, ay = y[i] - cy; cs += qx * ax + qy * ay; sn += qx * ay - qy * ax; }
      const L = hyp(cs, sn) || 1; cs /= L; sn /= L;
      for (let k = 0; k < N; k++) { const i = s + k, qx = this.rx[i], qy = this.ry[i]; x[i] += beta * (cx + cs * qx - sn * qy - x[i]); y[i] += beta * (cy + sn * qx + cs * qy - y[i]); }
    }
    // anclas (membrana): cada partícula vuelve a su posición objetivo absoluta, con un freno
    if (b.membrane) { const ab = 1 - Math.pow(1 - Math.min(0.999, b.anchorK), 1 / this.substeps), ad = b.anchorDamp, { ax, ay, px, py } = this;
      for (let k = 0; k < N; k++) { const i = s + k; let nx = x[i] + ab * (ax[i] - x[i]), ny = y[i] + ab * (ay[i] - y[i]); nx -= ad * (nx - px[i]); ny -= ad * (ny - py[i]); x[i] = nx; y[i] = ny; } }
  }

  _solveGrab(h) {
    const g = this.grab, b = g.body; if (!b.alive) { this.grab = null; return; }
    const i = g.idx, dx = g.tx - this.x[i], dy = g.ty - this.y[i], k = g.k;
    for (let q = 0; q < b.count; q++) { const j = b.start + q; const f = j === i ? k : k * 0.35; this.x[j] += dx * f; this.y[j] += dy * f; }
  }

  /* ---------- detección ---------- */
  /* Detección nueva: (1) pares blando↔blando por rejilla de CUERPOS; (2) partículas blandas vs aristas de sólidos (rejilla de sólidos);
   * (3) partículas de sólidos vs aristas de cuerpos blandos. Los sólidos estáticos se indexan una sola vez. */
  _detect() {
    if (this.legacyDetect) return this._detectLegacy();
    const { x, y, bodies } = this; const tol = Math.max(this.skin, this.adjTol); this.nc = 0;
    const soft = this._softList || (this._softList = []); soft.length = 0; let anyKin = false;
    for (const b of bodies) { if (!b.alive) continue; if (b.kind === 0) { soft.push(b); if (!b.asleep || !b.bbOk) { this._bbox(b); b.bbOk = true; } } else if (b.kind === 2) anyKin = true; }
    if (this._solidDirty || anyKin) { this._buildSolidGrid(); this._solidDirty = false; }
    // (1) pares blandos
    const BC = 2.0, inv = 1 / BC, TS = 1 << 12, mask = TS - 1, bs = this._bStart || (this._bStart = new Int32Array(TS + 1)); bs.fill(0);
    const hash = (cx, cy) => (Math.imul(cx, 92837111) ^ Math.imul(cy, 689287499)) & mask;
    let tot = 0; for (const b of soft) { const bb = b.bb; b.c0 = Math.floor((bb[0] - tol) * inv); b.c1 = Math.floor((bb[2] + tol) * inv); b.r0 = Math.floor((bb[1] - tol) * inv); b.r1 = Math.floor((bb[3] + tol) * inv);
      for (let cx = b.c0; cx <= b.c1; cx++) for (let cy = b.r0; cy <= b.r1; cy++) { bs[hash(cx, cy) + 1]++; tot++; } }
    if (!this._bEnt || this._bEnt.length < tot) this._bEnt = new Int32Array(tot * 2);
    for (let i = 0; i < TS; i++) bs[i + 1] += bs[i];
    const fill = this._bFill || (this._bFill = new Int32Array(TS)); fill.set(bs.subarray(0, TS)); const ent = this._bEnt;
    for (let k = 0; k < soft.length; k++) { const b = soft[k]; b.sk = k; for (let cx = b.c0; cx <= b.c1; cx++) for (let cy = b.r0; cy <= b.r1; cy++) ent[fill[hash(cx, cy)]++] = k; }
    for (let k = 0; k < soft.length; k++) { const A = soft[k]; const stamp = ++this._stamp;
      for (let cx = A.c0; cx <= A.c1; cx++) for (let cy = A.r0; cy <= A.r1; cy++) { const h = hash(cx, cy);
        for (let q = bs[h], qe = bs[h + 1]; q < qe; q++) { const j = ent[q]; if (j <= k) continue; const B = soft[j]; if (B.mark === stamp) continue; B.mark = stamp;
          const a = A.bb, b = B.bb; if (a[0] > b[2] + tol || b[0] > a[2] + tol || a[1] > b[3] + tol || b[1] > a[3] + tol) continue;
          const x0 = Math.max(a[0], b[0]) - tol, x1 = Math.min(a[2], b[2]) + tol, y0 = Math.max(a[1], b[1]) - tol, y1 = Math.min(a[3], b[3]) + tol;
          for (let i = 0, s0 = A.start; i < A.count; i++) { const p = s0 + i; if (x[p] >= x0 && x[p] <= x1 && y[p] >= y0 && y[p] <= y1) this._pe(p, B, tol); }
          for (let i = 0, s0 = B.start; i < B.count; i++) { const p = s0 + i; if (x[p] >= x0 && x[p] <= x1 && y[p] >= y0 && y[p] <= y1) this._pe(p, A, tol); } } } }
    // (2) y (3) contra sólidos
    if (this._sEdgeN > 0) {
      const ES = this._seStart, EE = this._seEnt, PS = this._spStart, PE = this._spEnt, sinv = 1 / this.cell, sm = this._sMask;
      const sh = (cx, cy) => (Math.imul(cx, 92837111) ^ Math.imul(cy, 689287499)) & sm;
      const sB = this._sB || (this._sB = new Int32Array(24)), sE = this._sE || (this._sE = new Int32Array(24)), sG = this._sG || (this._sG = new Float64Array(24)), sT = this._sT || (this._sT = new Float64Array(24)), { nxt, bid } = this;
      for (const A of soft) {
        for (let i = 0, s0 = A.start; i < A.count; i++) { const p = s0 + i, pxx = x[p], pyy = y[p]; const h = sh(Math.floor(pxx * sinv), Math.floor(pyy * sinv)); let ns = 0;
          for (let q = ES[h], qe = ES[h + 1]; q < qe; q++) { const a = EE[q], c = nxt[a], ex = x[c] - x[a], ey = y[c] - y[a], L2 = ex * ex + ey * ey; if (L2 < 1e-14) continue;
            const dxp = pxx - x[a], dyp = pyy - y[a], t = (dxp * ex + dyp * ey) / L2; if (t < -0.05 || t > 1.05) continue;
            const gap = (dxp * ey - dyp * ex) / Math.sqrt(L2); if (Math.abs(gap) > this.dMax) continue; const bi = bid[a];
            let slot = -1; for (let z = 0; z < ns; z++) if (sB[z] === bi) { slot = z; break; }
            if (slot < 0) { if (ns >= 24) continue; slot = ns++; sB[slot] = bi; sE[slot] = a; sG[slot] = gap; sT[slot] = t < 0 ? 0 : t > 1 ? 1 : t; }
            else if (Math.abs(gap) < Math.abs(sG[slot])) { sE[slot] = a; sG[slot] = gap; sT[slot] = t < 0 ? 0 : t > 1 ? 1 : t; } }
          for (let z = 0; z < ns; z++) if (sG[z] < tol) this._addContact(p, sE[z], sT[z]); }
        // (3) vértices de sólidos dentro de la caja del cuerpo blando
        const bb = A.bb, c0 = Math.floor((bb[0] - tol) * sinv), c1 = Math.floor((bb[2] + tol) * sinv), r0 = Math.floor((bb[1] - tol) * sinv), r1 = Math.floor((bb[3] + tol) * sinv);
        for (let cx = c0; cx <= c1; cx++) for (let cy = r0; cy <= r1; cy++) { const h = sh(cx, cy);
          for (let q = PS[h], qe = PS[h + 1]; q < qe; q++) { const p = PE[q]; if (x[p] < bb[0] - tol || x[p] > bb[2] + tol || y[p] < bb[1] - tol || y[p] > bb[3] + tol) continue;
            if (Math.floor(x[p] * sinv) !== cx || Math.floor(y[p] * sinv) !== cy) continue; this._pe(p, A, tol); } }
      }
    }
  }
  _bbox(b) { const { x, y } = this, s = b.start; let x0 = 1e18, y0 = 1e18, x1 = -1e18, y1 = -1e18; for (let k = 0; k < b.count; k++) { const px = x[s + k], py = y[s + k]; if (px < x0) x0 = px; if (px > x1) x1 = px; if (py < y0) y0 = py; if (py > y1) y1 = py; } const bb = b.bb; bb[0] = x0; bb[1] = y0; bb[2] = x1; bb[3] = y1; }
  // partícula p contra todas las aristas del cuerpo B: la de menor |gap| (lado correcto en paredes finas)
  _pe(p, B, tol) {
    const { x, y, nxt } = this; const pxx = x[p], pyy = y[p], dMax = this.dMax; let best = -1, bg = 1e18, bt = 0;
    for (let k = 0, a = B.start; k < B.count; k++, a++) { const c = nxt[a], ex = x[c] - x[a], ey = y[c] - y[a], L2 = ex * ex + ey * ey; if (L2 < 1e-14) continue;
      const dxp = pxx - x[a], dyp = pyy - y[a], t = (dxp * ex + dyp * ey) / L2; if (t < -0.05 || t > 1.05) continue;
      const gap = (dxp * ey - dyp * ex) / Math.sqrt(L2), ag = gap < 0 ? -gap : gap; if (ag > dMax || ag >= bg) continue; bg = ag; best = a; bt = t < 0 ? 0 : t > 1 ? 1 : t; bg = ag; this._lastGap = gap; }
    if (best >= 0) { const c = nxt[best], ex = x[c] - x[best], ey = y[c] - y[best], gap = ((pxx - x[best]) * ey - (pyy - y[best]) * ex) / hyp(ex, ey); if (gap < tol) this._addContact(p, best, bt); }
  }
  _addContact(p, a, t) {
    const { x, y, nxt } = this; if (this.nc >= this.ccap) return;
    const n = this.nc++; this.cp[n] = p; this.ce[n] = a; this.ct[n] = t;
    const c = nxt[a], ex = x[c] - x[a], ey = y[c] - y[a], L = hyp(ex, ey) || 1, nx = ey / L, ny = -ex / L;
    this.cvn[n] = (this.vx[p] - ((1 - t) * this.vx[a] + t * this.vx[c])) * nx + (this.vy[p] - ((1 - t) * this.vy[a] + t * this.vy[c])) * ny;
  }
  _buildSolidGrid() {
    const { x, y, nxt, bodies } = this; const cs = this.cell, inv = 1 / cs, mg = 0.12, TS = 1 << 13, mask = TS - 1; this._sMask = mask;
    const hash = (cx, cy) => (Math.imul(cx, 92837111) ^ Math.imul(cy, 689287499)) & mask;
    const es = this._seStart = this._seStart || new Int32Array(TS + 1), ps = this._spStart = this._spStart || new Int32Array(TS + 1); es.fill(0); ps.fill(0);
    let te = 0, tp = 0, ne = 0; const lst = [];
    for (const b of bodies) if (b.alive && b.kind !== 0) lst.push(b);
    for (const b of lst) for (let k = 0; k < b.count; k++) { const a = b.start + k, c = nxt[a]; ne++;
      const x0 = Math.floor((Math.min(x[a], x[c]) - mg) * inv), x1 = Math.floor((Math.max(x[a], x[c]) + mg) * inv), y0 = Math.floor((Math.min(y[a], y[c]) - mg) * inv), y1 = Math.floor((Math.max(y[a], y[c]) + mg) * inv);
      for (let cx = x0; cx <= x1; cx++) for (let cy = y0; cy <= y1; cy++) { es[hash(cx, cy) + 1]++; te++; }
      ps[hash(Math.floor(x[a] * inv), Math.floor(y[a] * inv)) + 1]++; tp++; }
    this._sEdgeN = ne; if (!this._seEnt || this._seEnt.length < te) this._seEnt = new Int32Array(te * 2); if (!this._spEnt || this._spEnt.length < tp) this._spEnt = new Int32Array(tp * 2);
    for (let i = 0; i < TS; i++) { es[i + 1] += es[i]; ps[i + 1] += ps[i]; }
    const fe = new Int32Array(es.subarray(0, TS)), fp = new Int32Array(ps.subarray(0, TS)), EE = this._seEnt, PE = this._spEnt;
    for (const b of lst) for (let k = 0; k < b.count; k++) { const a = b.start + k, c = nxt[a];
      const x0 = Math.floor((Math.min(x[a], x[c]) - mg) * inv), x1 = Math.floor((Math.max(x[a], x[c]) + mg) * inv), y0 = Math.floor((Math.min(y[a], y[c]) - mg) * inv), y1 = Math.floor((Math.max(y[a], y[c]) + mg) * inv);
      for (let cx = x0; cx <= x1; cx++) for (let cy = y0; cy <= y1; cy++) EE[fe[hash(cx, cy)]++] = a;
      PE[fp[hash(Math.floor(x[a] * inv), Math.floor(y[a] * inv))]++] = a; }
  }
  _detectLegacy() {
    const { x, y, nxt, bid, bodies } = this; const cs = this.cell, inv = 1 / cs, mask = this.TS - 1, mg = 0.12;
    const cellStart = this.cellStart; cellStart.fill(0);
    const hash = (cx, cy) => (Math.imul(cx, 92837111) ^ Math.imul(cy, 689287499)) & mask;
    // contar
    let tot = 0;
    for (const b of bodies) if (b.alive) for (let k = 0; k < b.count; k++) {
      const a = b.start + k, c = nxt[a]; const x0 = Math.floor((Math.min(x[a], x[c]) - mg) * inv), x1 = Math.floor((Math.max(x[a], x[c]) + mg) * inv), y0 = Math.floor((Math.min(y[a], y[c]) - mg) * inv), y1 = Math.floor((Math.max(y[a], y[c]) + mg) * inv);
      for (let cx = x0; cx <= x1; cx++) for (let cy = y0; cy <= y1; cy++) { cellStart[hash(cx, cy) + 1]++; tot++; }
    }
    if (tot > this.entries.length) this.entries = new Int32Array(tot * 2);
    for (let i = 0; i < this.TS; i++) cellStart[i + 1] += cellStart[i];
    const fill = this._fill || (this._fill = new Int32Array(this.TS)); fill.set(cellStart.subarray(0, this.TS));
    const entries = this.entries;
    for (const b of bodies) if (b.alive) for (let k = 0; k < b.count; k++) {
      const a = b.start + k, c = nxt[a]; const x0 = Math.floor((Math.min(x[a], x[c]) - mg) * inv), x1 = Math.floor((Math.max(x[a], x[c]) + mg) * inv), y0 = Math.floor((Math.min(y[a], y[c]) - mg) * inv), y1 = Math.floor((Math.max(y[a], y[c]) + mg) * inv);
      for (let cx = x0; cx <= x1; cx++) for (let cy = y0; cy <= y1; cy++) entries[fill[hash(cx, cy)]++] = a;
    }
    // consultas
    this.nc = 0; const tol = Math.max(this.skin, this.adjTol), dMax = this.dMax;
    const sB = this._sB || (this._sB = new Int32Array(24)), sE = this._sE || (this._sE = new Int32Array(24)), sG = this._sG || (this._sG = new Float64Array(24)), sT = this._sT || (this._sT = new Float64Array(24));
    for (const A of bodies) if (A.alive) for (let k = 0; k < A.count; k++) {
      const p = A.start + k, pxx = x[p], pyy = y[p]; const bk = hash(Math.floor(pxx * inv), Math.floor(pyy * inv)); let ns = 0;
      for (let q = cellStart[bk], qe = cellStart[bk + 1]; q < qe; q++) {
        const a = entries[q], bi = bid[a]; if (bi === bid[p]) continue; const B = bodies[bi]; if (A.kind !== 0 && B.kind !== 0) continue;
        const c = nxt[a], ex = x[c] - x[a], ey = y[c] - y[a], L2 = ex * ex + ey * ey; if (L2 < 1e-14) continue;
        const dxp = pxx - x[a], dyp = pyy - y[a], t = (dxp * ex + dyp * ey) / L2; if (t < -0.05 || t > 1.05) continue;
        const L = Math.sqrt(L2), gap = (dxp * ey - dyp * ex) / L; // normal saliente (ey,-ex)/L
        if (gap > tol || gap < -dMax) { // aún así cuenta para elegir la arista más cercana
          if (Math.abs(gap) > dMax) continue;
        }
        let slot = -1; for (let s = 0; s < ns; s++) if (sB[s] === bi) { slot = s; break; }
        if (slot < 0) { if (ns >= 24) continue; slot = ns++; sB[slot] = bi; sE[slot] = a; sG[slot] = gap; sT[slot] = t < 0 ? 0 : t > 1 ? 1 : t; }
        else if (Math.abs(gap) < Math.abs(sG[slot])) { sE[slot] = a; sG[slot] = gap; sT[slot] = t < 0 ? 0 : t > 1 ? 1 : t; }
      }
      for (let s = 0; s < ns; s++) if (sG[s] < tol) {
        if (this.nc >= this.ccap) break;
        const n = this.nc++; this.cp[n] = p; this.ce[n] = sE[s]; this.ct[n] = sT[s];
        // velocidad normal relativa previa (para restitución)
        const a = sE[s], c = nxt[a], tt = sT[s], ex = x[c] - x[a], ey = y[c] - y[a], L = hyp(ex, ey) || 1, nx = ey / L, ny = -ex / L;
        const qvx = (1 - tt) * this.vx[a] + tt * this.vx[c], qvy = (1 - tt) * this.vy[a] + tt * this.vy[c];
        this.cvn[n] = (this.vx[p] - qvx) * nx + (this.vy[p] - qvy) * ny;
      }
    }
  }

  _solveContacts() {
    const { x, y, w, nxt, cp, ce, ct, cl } = this, skin = this.skin;
    for (let k = 0; k < this.nc; k++) {
      const p = cp[k], a = ce[k], c = nxt[a], t = ct[k], wp = w[p], wa = w[a], wc = w[c], s0 = 1 - t;
      const ws = wp + s0 * s0 * wa + t * t * wc; if (ws === 0) continue;
      const ex = x[c] - x[a], ey = y[c] - y[a], L = hyp(ex, ey); if (L < 1e-12) continue; const nx = ey / L, ny = -ex / L;
      const qx = x[a] + t * ex, qy = y[a] + t * ey, C = (x[p] - qx) * nx + (y[p] - qy) * ny - skin; if (C >= 0) continue;
      const l = Math.min(-C, this.maxCorr) / ws; x[p] += wp * l * nx; y[p] += wp * l * ny; x[a] -= s0 * wa * l * nx; y[a] -= s0 * wa * l * ny; x[c] -= t * wc * l * nx; y[c] -= t * wc * l * ny; cl[k] += l;
    }
  }

  // Fricción de Coulomb: el impulso tangencial actúa sobre el CUERPO (traslación + rotación sobre todas sus partículas),
  // con tope mu·(impulso normal acumulado del contacto). Así una bola que rueda o se apoya se comporta como un sólido.
  _frictionPrep() {
    const { x, y, w, bodies } = this;
    for (const b of bodies) if (b.alive && b.kind === 0 && !b.asleep) { // centro e inercia (se fijan al inicio de las iteraciones)
      const s0 = b.start, N = b.count; let cx = 0, cy = 0; for (let k = 0; k < N; k++) { cx += x[s0 + k]; cy += y[s0 + k]; } cx /= N; cy /= N;
      let I = 0; for (let k = 0; k < N; k++) I += (x[s0 + k] - cx) ** 2 + (y[s0 + k] - cy) ** 2; const mp = 1 / w[s0]; b.fcx = cx; b.fcy = cy; b.fM = N * mp; b.fI = I * mp + 1e-9;
    }
  }
  _friction() {
    const { x, y, px, py, w, nxt, cp, ce, ct, cl, cfx, cfy, bid, bodies } = this;
    for (let k = 0; k < this.nc; k++) {
      const jn = cl[k]; if (jn <= 0) continue;
      const p = cp[k], a = ce[k], c = nxt[a], t = ct[k], s0 = 1 - t, A = bodies[bid[p]], B = bodies[bid[a]];
      const ex = x[c] - x[a], ey = y[c] - y[a], L = hyp(ex, ey); if (L < 1e-12) continue; const nx = ey / L, ny = -ex / L;
      const dx = (x[p] - px[p]) - (s0 * (x[a] - px[a]) + t * (x[c] - px[c])), dy = (y[p] - py[p]) - (s0 * (y[a] - py[a]) + t * (y[c] - py[c]));
      const dn = dx * nx + dy * ny, tx = dx - dn * nx, ty = dy - dn * ny, m = hyp(tx, ty); if (m < 1e-14) continue;
      const ux = tx / m, uy = ty / m;                                   // dirección tangencial del deslizamiento
      const qx = x[a] + t * ex, qy = y[a] + t * ey; let wE = 0, rAx = 0, rAy = 0, rBx = 0, rBy = 0;
      const aM = A.kind === 0 && !A.asleep, bM = B.kind === 0 && !B.asleep;
      if (aM) { rAx = x[p] - A.fcx; rAy = y[p] - A.fcy; const cr = rAx * uy - rAy * ux; wE += 1 / A.fM + cr * cr / A.fI; }
      if (bM) { rBx = qx - B.fcx; rBy = qy - B.fcy; const cr = rBx * uy - rBy * ux; wE += 1 / B.fM + cr * cr / B.fI; }
      if (wE === 0) continue;
      const mu = Math.sqrt(A.mat.friction * B.mat.friction);
      // impulso tangencial acumulado (sobre A); se lleva a cero el deslizamiento actual dentro del cono de Coulomb
      let Fx = cfx[k] - tx / wE, Fy = cfy[k] - ty / wE; const Fm = hyp(Fx, Fy), capS = mu * jn;
      if (Fm > capS) { const cap = 0.9 * capS; Fx *= cap / Fm; Fy *= cap / Fm; }
      const ix = Fx - cfx[k], iy = Fy - cfy[k]; cfx[k] = Fx; cfy[k] = Fy; if (ix === 0 && iy === 0) continue;
      if (aM) { const dth = (rAx * iy - rAy * ix) / A.fI, dcx = ix / A.fM, dcy = iy / A.fM, s = A.start;
        for (let q = 0; q < A.count; q++) { const i = s + q; x[i] += dcx - dth * (y[i] - A.fcy); y[i] += dcy + dth * (x[i] - A.fcx); } }
      if (bM) { const dth = -(rBx * iy - rBy * ix) / B.fI, dcx = -ix / B.fM, dcy = -iy / B.fM, s = B.start;
        for (let q = 0; q < B.count; q++) { const i = s + q; x[i] += dcx - dth * (y[i] - B.fcy); y[i] += dcy + dth * (x[i] - B.fcx); } }
    }
  }

  _dampBody(b, h) {
    const { x, y, vx, vy, w } = this, s = b.start, N = b.count, kd = Math.min(1, b.mat.damp * h); if (kd <= 0) return;
    let vcx = 0, vcy = 0, cx = 0, cy = 0; for (let k = 0; k < N; k++) { vcx += vx[s + k]; vcy += vy[s + k]; cx += x[s + k]; cy += y[s + k]; } vcx /= N; vcy /= N; cx /= N; cy /= N;
    let L = 0, I = 0; for (let k = 0; k < N; k++) { const rx = x[s + k] - cx, ry = y[s + k] - cy; L += rx * (vy[s + k] - vcy) - ry * (vx[s + k] - vcx); I += rx * rx + ry * ry; }
    const om = I > 1e-12 ? L / I : 0;
    for (let k = 0; k < N; k++) { const i = s + k, rx = x[i] - cx, ry = y[i] - cy, ux = vcx - om * ry, uy = vcy + om * rx; vx[i] -= (vx[i] - ux) * kd; vy[i] -= (vy[i] - uy) * kd; }
  }

  _restitution() {
    const { x, y, vx, vy, w, nxt, cp, ce, ct, cl, cvn, bid, bodies } = this;
    for (let k = 0; k < this.nc; k++) {
      const v0 = cvn[k]; if (v0 > -2 || cl[k] <= 0) continue;
      const p = cp[k], a = ce[k], c = nxt[a], t = ct[k], wp = w[p], wa = w[a], wc = w[c], s0 = 1 - t, ws = wp + s0 * s0 * wa + t * t * wc; if (ws === 0) continue;
      const e = Math.max(bodies[bid[p]].mat.rest, bodies[bid[a]].mat.rest); if (e <= 0) continue;
      const ex = x[c] - x[a], ey = y[c] - y[a], L = hyp(ex, ey) || 1, nx = ey / L, ny = -ex / L;
      const vn = (vx[p] - (s0 * vx[a] + t * vx[c])) * nx + (vy[p] - (s0 * vy[a] + t * vy[c])) * ny, want = -e * v0; if (vn >= want) continue;
      const j = (want - vn) / ws; vx[p] += wp * j * nx; vy[p] += wp * j * ny; vx[a] -= s0 * wa * j * nx; vy[a] -= s0 * wa * j * ny; vx[c] -= t * wc * j * nx; vy[c] -= t * wc * j * ny;
    }
  }

  _graph() {
    const { x, y, nxt, cp, ce, ct, bid, bodies } = this; let maxO = 0, nSoft = 0;
    for (const b of bodies) { b.nTouch = 0; b.onSolid = false; b.onKin = false; }
    for (let k = 0; k < this.nc; k++) {
      const p = cp[k], a = ce[k], c = nxt[a], t = ct[k], A = bodies[bid[p]], B = bodies[bid[a]];
      const ex = x[c] - x[a], ey = y[c] - y[a], L = hyp(ex, ey) || 1, gap = ((x[p] - x[a] - t * ex) * ey - (y[p] - y[a] - t * ey) * ex) / L;
      if (-gap > maxO) maxO = -gap;
      if (gap > this.adjTol) continue;
      if (A.kind !== 0) { B.onSolid = true; if (A.kind === 2) { B.onKin = true; this.wake(B); } continue; } if (B.kind !== 0) { A.onSolid = true; if (B.kind === 2) { A.onKin = true; this.wake(A); } continue; }
      if (A.asleep !== B.asleep) { const aw = A.asleep ? B : A, sl = A.asleep ? A : B, vs = this._speed(aw); if (vs > 0.5) this.wake(sl); }
      nSoft++; A.nTouch++; B.nTouch++;
      const lo = A.id < B.id ? A : B, hi = A.id < B.id ? B : A, key = lo.id * 1048576 + hi.id; let e = this.pairs.get(key);
      if (!e) { e = { a: lo, b: hi, n: 0, f: 0 }; this.pairs.set(key, e); } e.n++; e.f += Math.max(0, -gap);
    }
    this.stats.contacts = this.nc; this.stats.maxOverlap = maxO;
  }

  _speed(b) { let v = 0; const s = b.start; for (let k = 0; k < b.count; k++) v += hyp(this.vx[s + k], this.vy[s + k]); return v / b.count; }

  /* ---------- lógica de agrupación (conecta‑3) ---------- */
  // Componentes de cuerpos blandos del mismo color unidos por contactos reales (>= minN puntos de contacto)
  components(minN = 2, sameColor = true) {
    const par = new Map(); const find = (a) => { let r = a; while (par.get(r) !== r) r = par.get(r); while (par.get(a) !== r) { const n = par.get(a); par.set(a, r); a = n; } return r; };
    for (const b of this.bodies) if (b.alive && b.kind === 0 && !b.membrane) par.set(b.id, b.id);
    for (const e of this.pairs.values()) { if (e.n < minN) continue; if (sameColor && e.a.color !== e.b.color) continue; if (!par.has(e.a.id) || !par.has(e.b.id)) continue; par.set(find(e.a.id), find(e.b.id)); }
    const groups = new Map(); for (const b of this.bodies) if (b.alive && b.kind === 0 && !b.membrane) { const r = find(b.id); if (!groups.has(r)) groups.set(r, []); groups.get(r).push(b); }
    return [...groups.values()];
  }
}
function S_BETA(world, b) { const k = Math.min(0.999, b.mat.shapeK); return 1 - Math.pow(1 - k, 1 / world.substeps); }

/* ---------- geometría ---------- */
function area2(p) { let a = 0; for (let i = 0; i < p.length; i++) { const j = (i + 1) % p.length; a += p[i][0] * p[j][1] - p[j][0] * p[i][1]; } return a; }
function ccw(p) { return area2(p) < 0 ? p.slice().reverse() : p; }
function resample(p, sp) { // subdivide cada arista en tramos <= sp (conserva esquinas)
  const out = []; for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length], L = hyp(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.ceil(L / sp - 1e-9)); for (let k = 0; k < n; k++) out.push([a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n]); }
  return out;
}
const Shapes = {
  circle(R, n) { n = n || Math.max(10, Math.round(TAU * R / 0.4)); return Array.from({ length: n }, (_, k) => [R * Math.cos(TAU * k / n), R * Math.sin(TAU * k / n)]); },
  ellipse(a, b, n = 20) { return Array.from({ length: n }, (_, k) => [a * Math.cos(TAU * k / n), b * Math.sin(TAU * k / n)]); },
  box(w, h) { return [[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]]; },
  rbox(w, h, r, n = 4) { const o = []; const c = [[w / 2 - r, h / 2 - r, 0], [-w / 2 + r, h / 2 - r, 90], [-w / 2 + r, -h / 2 + r, 180], [w / 2 - r, -h / 2 + r, 270]]; for (const [cx, cy, a0] of c) for (let k = 0; k <= n; k++) { const a = (a0 + 90 * k / n) * Math.PI / 180; o.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]); } return o; },
  tri(s) { return [0, 1, 2].map(k => [s * Math.cos(TAU * k / 3 + Math.PI / 2), s * Math.sin(TAU * k / 3 + Math.PI / 2)]); },
  star(R, r, n = 5) { const o = []; for (let k = 0; k < 2 * n; k++) { const a = Math.PI * k / n + Math.PI / 2, q = k % 2 ? r : R; o.push([q * Math.cos(a), q * Math.sin(a)]); } return o; },
  capsule(L, R) { const o = []; for (let k = 0; k <= 8; k++) { const a = -Math.PI / 2 + Math.PI * k / 8; o.push([L / 2 + R * Math.cos(a), R * Math.sin(a)]); } for (let k = 0; k <= 8; k++) { const a = Math.PI / 2 + Math.PI * k / 8; o.push([-L / 2 + R * Math.cos(a), R * Math.sin(a)]); } return o; },
};
const api = { World, Shapes, DEFAULT_MAT, ccw, resample, hasWasm: () => !!KERNEL.inst };
// Carga el kernel WASM (bytes en base64 o Uint8Array). Si falla, todo sigue funcionando en JS.
api.init = async function (src) {
  if (KERNEL.inst) return true;
  try {
    src = src || api.WASM_B64; if (!src || typeof WebAssembly === 'undefined') return false;
    let bytes = src; if (typeof src === 'string') { if (typeof atob === 'function') { const bin = atob(src); bytes = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i); } else bytes = Uint8Array.from(Buffer.from(src, 'base64')); }
    KERNEL.mod = await WebAssembly.compile(bytes);
    KERNEL.inst = await WebAssembly.instantiate(KERNEL.mod, { env: { abort() { throw new Error('wasm abort'); } } });
    const ex = KERNEL.inst.exports; ex.init(CAP_P, CAP_B, CAP_C);
    const tab = new Int32Array(ex.memory.buffer, 256, 64), buf = ex.memory.buffer, v = {};
    const f = (n, k, c) => { v[n] = new Float64Array(buf, tab[k], c); }, i32 = (n, k, c) => { v[n] = new Int32Array(buf, tab[k], c); };
    f('P', 0, 64); for (const [n, k] of [['x', 1], ['y', 2], ['px', 3], ['py', 4], ['vx', 5], ['vy', 6], ['w', 7], ['rx', 8], ['ry', 9], ['lam', 10], ['rl', 11], ['ax', 60], ['ay', 61]]) f(n, k, CAP_P);
    for (const [n, k] of [['bid', 12], ['nxt', 13], ['prv', 14]]) i32(n, k, CAP_P);
    i32('cp', 15, CAP_C); i32('ce', 16, CAP_C); for (const [n, k] of [['ct', 17], ['cl', 18], ['cvn', 19], ['cfx', 20], ['cfy', 21]]) f(n, k, CAP_C);
    for (const [n, k] of [['edgec', 22], ['areac', 23], ['beta', 24], ['damp', 25], ['fric', 26], ['rest', 27], ['area0', 28], ['infl', 29], ['gsc', 30], ['abeta', 62], ['adamp', 63]]) f(n, k, CAP_B);
    f('kp', 34, CAP_B * 3); for (const [n, k] of [['start', 35], ['count', 36], ['kind', 37], ['alive', 38], ['asleep', 39]]) i32(n, k, CAP_B);
    KERNEL.v = v; return true;
  } catch (e) { KERNEL.inst = null; if (typeof console !== 'undefined') console.warn('SoftPhys: WASM no disponible, uso JS', e); return false; }
};
if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.SoftPhys = api;
})(typeof window !== 'undefined' ? window : globalThis);
