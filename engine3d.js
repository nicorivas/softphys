/* SoftPhys 3D — bolas blandas como cúmulos de partículas esféricas (XPBD + pasos pequeños).
 * Cada cuerpo: N partículas en una cáscara (Fibonacci) de radio Rs, con radio de contacto rp (R = Rs + rp).
 * Internos: aristas a vecinos (XPBD), inflado radial (presión) y shape matching 3D (rotación por cuaterniones).
 * Contactos: esfera↔esfera entre cuerpos y esfera↔SDF estático (plano, esfera, caja, cápsula, mapa de alturas).
 * Fricción de Coulomb sobre el CUERPO (traslación + rotación, inercia isótropa), con tope mu·impulso normal.
 * Eje Z hacia arriba. Sin DOM. */
(function (root) {
'use strict';
const sqrt = Math.sqrt;
const DEFAULT_MAT = { density: 1, edgeC: 1e-8, pressC: 2e-5, shapeK: 0.3, damp: 6, friction: 0.6 };
const CAP_P = 24000;

/* plantilla de bola: puntos de Fibonacci + aristas a los K vecinos más cercanos */
const TEMPLATES = {};
function template(N, K) {
  const key = N + ':' + K; if (TEMPLATES[key]) return TEMPLATES[key];
  const pts = []; const ga = Math.PI * (3 - sqrt(5));
  for (let i = 0; i < N; i++) { const z = 1 - 2 * (i + 0.5) / N, r = sqrt(1 - z * z), a = ga * i; pts.push([r * Math.cos(a), r * Math.sin(a), z]); }
  let mx = 0, my = 0, mz = 0; for (const p of pts) { mx += p[0]; my += p[1]; mz += p[2]; } mx /= N; my /= N; mz /= N; for (const p of pts) { p[0] -= mx; p[1] -= my; p[2] -= mz; }   // centrar: Σq = 0 (si no, el shape matching empuja el cuerpo)
  const set = new Set(), edges = [];
  for (let i = 0; i < N; i++) { const d = []; for (let j = 0; j < N; j++) if (j !== i) d.push([(pts[i][0] - pts[j][0]) ** 2 + (pts[i][1] - pts[j][1]) ** 2 + (pts[i][2] - pts[j][2]) ** 2, j]); d.sort((a, b) => a[0] - b[0]);
    for (let k = 0; k < K; k++) { const j = d[k][1], a = Math.min(i, j), b = Math.max(i, j), id = a * 1000 + b; if (!set.has(id)) { set.add(id); edges.push([a, b, sqrt(d[k][0])]); } } }
  return TEMPLATES[key] = { pts, edges, N };
}

class World3 {
  constructor(o = {}) {
    this.g = [0, 0, -20]; this.substeps = o.substeps || 6; this.iters = o.iters || 3; this.skin = 0.004; this.adj = 0.05;
    this.maxCorr = 0.2; this.vmax = 60; this.vmaxPost = 40; this.margin = 0.15; this.cell = 0.5; /* se ajusta al radio de contacto mayor en addBall */ this.sleepOn = true; this.sleepV = 0.35; this.sleepT = 0.5;
    this.N = o.N || 32; this.K = o.K || 5; this.rpFrac = o.rpFrac || 0.38;
    this.n = 0; this.bodies = []; this.colliders = []; this.nextId = 1; this.time = 0; this.pairs = new Map(); this.grab = null;
    this._alloc(o);
    this.sd = { d: 0, nx: 0, ny: 0, nz: 1 };
    this.stats = { contacts: 0, ke: 0, ms: 0, maxOverlap: 0 };
  }
  /* ---------- memoria: vistas dentro del WASM si hay núcleo libre; si no, arreglos JS ---------- */
  _alloc(o) {
    const P = CAP_P, E = CAP_P * 4, C = 200000, TS = 1 << 15, MB = 2048, F = Float64Array, I = Int32Array;
    this.ne = 0; this.ccap = C; this.TS = TS; this.MB = MB; this.HFCAP = 600000; this.hfn = 0; this.nCol = 0;
    const K = (o.wasm !== false && KERNEL && !KERNEL.owner) ? KERNEL : null; this.k = K;
    const spec = [['x',F,P],['y',F,P],['z',F,P],['px',F,P],['py',F,P],['pz',F,P],['vx',F,P],['vy',F,P],['vz',F,P],['w',F,P],['rad',F,P],['qx',F,P],['qy',F,P],['qz',F,P],['elam',F,E],
      ['bid',I,P],['ei',I,E],['ej',I,E],['er',F,E],
      ['ci',I,C],['cj',I,C],['cnx',F,C],['cny',F,C],['cnz',F,C],['cd',F,C],['cl',F,C],['cfx',F,C],['cfy',F,C],['cfz',F,C],
      ['cs',I,TS + 1],['cf',I,TS],['order',I,P],['pcell',I,P],
      ['bstart',I,MB],['bcount',I,MB],['balive',I,MB],['basleep',I,MB],['bes',I,MB],['bne',I,MB],
      ['brs',F,MB],['binfl',F,MB],['bedgec',F,MB],['bpressc',F,MB],['bbeta',F,MB],['bdamp',F,MB],['bfric',F,MB],['bla',F,MB],['bqr',F,MB * 4],['bfc',F,MB * 3],['bfm',F,MB],['bfi',F,MB],['bdc',F,MB * 6],
      ['ctype',I,64],['cpar',F,64 * 16],['hf',F,K ? this.HFCAP : 1],['ux',F,256],['uy',F,256],['uz',F,256],['pp',F,64],['vi',I,K ? 400000 : 1],['vj',I,K ? 400000 : 1],['bx',F,K ? P : 1],['by',F,K ? P : 1],['bz',F,K ? P : 1]];
    if (K) {
      let off = 4096; const offs = spec.map(([, T, n]) => { const a = off; off += (n * T.BYTES_PER_ELEMENT + 7) & ~7; return a; });
      const have = K.memory.buffer.byteLength, need = off; if (need > have) K.memory.grow(Math.ceil((need - have) / 65536));
      new Uint8Array(K.memory.buffer, 4096, need - 4096).fill(0);
      const tab = new Int32Array(K.memory.buffer, 256, 64);
      spec.forEach(([name, T, n], i) => { this[name] = new T(K.memory.buffer, offs[i], n); tab[i] = offs[i]; });
      K.bind(); K.owner = this;
    } else for (const [name, T, n] of spec) this[name] = (name.startsWith('b') && name !== 'bid' || name === 'ctype' || name === 'cpar' || name === 'hf' || name === 'pp' || name === 'vi' || name === 'vj' || name === 'bx' || name === 'by' || name === 'bz') ? null : new T(n);
    if (!K) { this.bodiesJs = true; }
  }
  dispose() { if (this.k && this.k.owner === this) { this.k.owner = null; } this.k = null; }
  _wc(c, i) { const p = this.cpar, o = i * 16; this.ctype[i] = c.type; p[o + 15] = c.fr;
    if (c.type === 0) { p[o] = c.nx; p[o + 1] = c.ny; p[o + 2] = c.nz; p[o + 3] = c.d; }
    else if (c.type === 1) { p[o] = c.cx; p[o + 1] = c.cy; p[o + 2] = c.cz; p[o + 3] = c.r; }
    else if (c.type === 2) { p[o] = c.cx; p[o + 1] = c.cy; p[o + 2] = c.cz; p[o + 3] = c.hx; p[o + 4] = c.hy; p[o + 5] = c.hz; p[o + 6] = c.ca; p[o + 7] = c.sa; }
    else if (c.type === 3) { p[o] = c.ax; p[o + 1] = c.ay; p[o + 2] = c.az; p[o + 3] = c.bx; p[o + 4] = c.by; p[o + 5] = c.bz; p[o + 6] = c.r; }
    else { if (this.hfn + c.h.length > this.HFCAP) throw new Error('SoftPhys3D: mapa de alturas demasiado grande'); this.hf.set(c.h, this.hfn); p[o] = c.x0; p[o + 1] = c.y0; p[o + 2] = c.nx; p[o + 3] = c.ny; p[o + 4] = c.cell; p[o + 5] = this.hfn; this.hfn += c.h.length; } }
  _pushCol(c) { if (this.colliders.length >= 64) throw new Error('SoftPhys3D: máximo 64 colisionadores'); this.colliders.push(c); if (this.k) this._wc(c, this.colliders.length - 1); return c; }
  _syncW() {
    const p = this.pp, bs = this.bodies, S = this.substeps; p[0] = this.g[0]; p[1] = this.g[1]; p[2] = this.g[2]; p[3] = this.iters; p[4] = this.skin; p[5] = this.adj; p[6] = this.maxCorr; p[7] = this.vmax; p[8] = this.vmaxPost; p[9] = this.cell;
    p[10] = bs.length; p[11] = this.n; p[12] = this.colliders.length; p[13] = this.TS; p[23] = this.ccap; p[24] = 1; p[25] = 400000; p[26] = this.margin;
    const g = this.grab; if (g && g.body.alive) { p[16] = 1; p[17] = g.body.idx; p[18] = g.idx; p[19] = g.tx; p[20] = g.ty; p[21] = g.tz; p[22] = g.k; } else p[16] = 0;
    for (let i = 0; i < bs.length; i++) { const b = bs[i], m = b.mat; this.balive[i] = b.alive ? 1 : 0; this.basleep[i] = b.asleep ? 1 : 0; this.bedgec[i] = m.edgeC; this.bpressc[i] = m.pressC; this.bbeta[i] = 1 - Math.pow(1 - Math.min(0.999, m.shapeK), 1 / S); this.bdamp[i] = m.damp; this.bfric[i] = m.friction; this.binfl[i] = b.inflate; }
    for (let c = 0; c < this.colliders.length; c++) this.cpar[c * 16 + 15] = this.colliders[c].fr;
  }

  /* ---------- creación ---------- */
  addBall(x, y, z, R = 1, mat, color = 0) {
    const T = template(this.N, this.K), N = T.N, rp = R * this.rpFrac, Rs = R - rp; if (N > 256) throw new Error('SoftPhys3D: N máximo 256'); if (this.n + N > CAP_P) throw new Error('SoftPhys3D: capacidad agotada');
    const m = Object.assign({}, DEFAULT_MAT, mat || {}), s = this.n; this.n += N; this.cell = Math.max(this.cell, 2 * rp + this.skin + this.adj + this.margin + 0.01);
    const M = m.density * 4 / 3 * Math.PI * R * R * R, wp = N / M;
    const b = { id: this.nextId++, idx: this.bodies.length, start: s, count: N, R, rp, Rs, mat: m, color, alive: true, asleep: false, sleepAcc: 0, wp, M, edges: T.edges, rest: T.edges.map(e => e[2] * Rs),
      cx: x, cy: y, cz: z, qr: [0, 0, 0, 1], nTouch: 0, onSolid: false, age: 0, L: null, la: 0, inflate: 1 };
    for (let k = 0; k < N; k++) { const i = s + k, p = T.pts[k];
      this.qx[i] = p[0] * Rs; this.qy[i] = p[1] * Rs; this.qz[i] = p[2] * Rs;
      this.x[i] = this.px[i] = x + this.qx[i]; this.y[i] = this.py[i] = y + this.qy[i]; this.z[i] = this.pz[i] = z + this.qz[i];
      this.vx[i] = this.vy[i] = this.vz[i] = 0; this.w[i] = wp; this.rad[i] = rp; this.bid[i] = b.idx; }
    b.es = this.ne; this.ne += T.edges.length;
    if (this.k) { if (this.bodies.length >= this.MB) throw new Error('SoftPhys3D: demasiados cuerpos'); const bi = this.bodies.length; this.bstart[bi] = s; this.bcount[bi] = N; this.bes[bi] = b.es; this.bne[bi] = T.edges.length; this.brs[bi] = Rs; this.bqr[bi * 4 + 3] = 1; for (let e = 0; e < T.edges.length; e++) { this.ei[b.es + e] = T.edges[e][0]; this.ej[b.es + e] = T.edges[e][1]; this.er[b.es + e] = b.rest[e]; } } if (this.ne > CAP_P * 4) throw new Error('SoftPhys3D: capacidad de aristas agotada');
    this.bodies.push(b); return b;
  }
  addPlane(nx, ny, nz, d) { const l = sqrt(nx * nx + ny * ny + nz * nz); const c = { type: 0, nx: nx / l, ny: ny / l, nz: nz / l, d: d / l, fr: 0.7 }; this._pushCol(c); return c; }
  addSphere(cx, cy, cz, r) { const c = { type: 1, cx, cy, cz, r, fr: 0.7 }; this._pushCol(c); return c; }
  addBox(cx, cy, cz, hx, hy, hz, ang = 0) { const c = { type: 2, cx, cy, cz, hx, hy, hz, ca: Math.cos(ang), sa: Math.sin(ang), fr: 0.7 }; this._pushCol(c); return c; }
  addCapsule(ax, ay, az, bx, by, bz, r) { const c = { type: 3, ax, ay, az, bx, by, bz, r, fr: 0.7 }; this._pushCol(c); return c; }
  // mapa de alturas: h(i,j) en rejilla regular nx×ny con celda `cell`, origen (x0,y0). Sólido por debajo de la superficie.
  addHeightfield(x0, y0, nx, ny, cell, heights) { const c = { type: 4, x0, y0, nx, ny, cell, h: heights, fr: 0.7 }; this._pushCol(c); return c; }
  remove(b) { this.wakeNear(b, 3); b.alive = false; for (let k = 0; k < b.count; k++) this.w[b.start + k] = 0; if (this.grab && this.grab.body === b) this.grab = null; }

  /* ---------- SDF estático: devuelve distancia con signo y normal en this.sd ---------- */
  sdf(c, x, y, z) {
    const s = this.sd;
    switch (c.type) {
      case 0: s.d = c.nx * x + c.ny * y + c.nz * z - c.d; s.nx = c.nx; s.ny = c.ny; s.nz = c.nz; return s.d;
      case 1: { const dx = x - c.cx, dy = y - c.cy, dz = z - c.cz, l = sqrt(dx * dx + dy * dy + dz * dz) || 1e-9; s.d = l - c.r; s.nx = dx / l; s.ny = dy / l; s.nz = dz / l; return s.d; }
      case 2: { const dx = x - c.cx, dy = y - c.cy, lx = dx * c.ca + dy * c.sa, ly = -dx * c.sa + dy * c.ca, lz = z - c.cz;
        const qx = Math.abs(lx) - c.hx, qy = Math.abs(ly) - c.hy, qz = Math.abs(lz) - c.hz;
        const ox = Math.max(qx, 0), oy = Math.max(qy, 0), oz = Math.max(qz, 0), out = sqrt(ox * ox + oy * oy + oz * oz); let nlx, nly, nlz;
        if (out > 1e-9) { s.d = out; nlx = ox * Math.sign(lx) / out; nly = oy * Math.sign(ly) / out; nlz = oz * Math.sign(lz) / out; }
        else { const m = Math.max(qx, qy, qz); s.d = m; nlx = nly = nlz = 0; if (m === qx) nlx = Math.sign(lx) || 1; else if (m === qy) nly = Math.sign(ly) || 1; else nlz = Math.sign(lz) || 1; }
        s.nx = nlx * c.ca - nly * c.sa; s.ny = nlx * c.sa + nly * c.ca; s.nz = nlz; return s.d; }
      case 3: { const abx = c.bx - c.ax, aby = c.by - c.ay, abz = c.bz - c.az, l2 = abx * abx + aby * aby + abz * abz; let t = ((x - c.ax) * abx + (y - c.ay) * aby + (z - c.az) * abz) / l2; t = t < 0 ? 0 : t > 1 ? 1 : t;
        const dx = x - (c.ax + t * abx), dy = y - (c.ay + t * aby), dz = z - (c.az + t * abz), l = sqrt(dx * dx + dy * dy + dz * dz) || 1e-9; s.d = l - c.r; s.nx = dx / l; s.ny = dy / l; s.nz = dz / l; return s.d; }
      case 4: { const gx = Math.min(Math.max((x - c.x0) / c.cell, 0), c.nx - 1 - 1e-6), gy = Math.min(Math.max((y - c.y0) / c.cell, 0), c.ny - 1 - 1e-6); const i = Math.floor(gx), j = Math.floor(gy);   // fuera del dominio se acota al borde: función continua
        const fx = gx - i, fy = gy - j, h = c.h, k = j * c.nx + i, h00 = h[k], h10 = h[k + 1], h01 = h[k + c.nx], h11 = h[k + c.nx + 1];
        const hh = h00 * (1 - fx) * (1 - fy) + h10 * fx * (1 - fy) + h01 * (1 - fx) * fy + h11 * fx * fy;
        const hx = ((h10 - h00) * (1 - fy) + (h11 - h01) * fy) / c.cell, hy = ((h01 - h00) * (1 - fx) + (h11 - h10) * fx) / c.cell, l = sqrt(1 + hx * hx + hy * hy);
        s.d = (z - hh) / l; s.nx = -hx / l; s.ny = -hy / l; s.nz = 1 / l; return s.d; }
    }
    return 1e9;
  }
  heightAt(c, x, y) { const gx = (x - c.x0) / c.cell, gy = (y - c.y0) / c.cell, i = Math.floor(gx), j = Math.floor(gy); if (i < 0 || j < 0 || i >= c.nx - 1 || j >= c.ny - 1) return -1e9; const fx = gx - i, fy = gy - j, h = c.h, k = j * c.nx + i;
    return h[k] * (1 - fx) * (1 - fy) + h[k + 1] * fx * (1 - fy) + h[k + c.nx] * (1 - fx) * fy + h[k + c.nx + 1] * fx * fy; }

  /* ---------- dormir ---------- */
  sleep(b) { if (b.asleep) return; b.asleep = true; for (let k = 0; k < b.count; k++) { const i = b.start + k; this.w[i] = 0; this.vx[i] = this.vy[i] = this.vz[i] = 0; this.px[i] = this.x[i]; this.py[i] = this.y[i]; this.pz[i] = this.z[i]; } }
  wake(b) { if (!b.asleep) return; b.asleep = false; b.sleepAcc = 0; for (let k = 0; k < b.count; k++) this.w[b.start + k] = b.wp; }
  wakeAll() { for (const b of this.bodies) if (b.asleep) this.wake(b); }
  wakeNear(b, r) { for (const o of this.bodies) if (o.asleep && o.alive && Math.hypot(o.cx - b.cx, o.cy - b.cy, o.cz - b.cz) < r + o.R + b.R) this.wake(o); }
  _updateSleep(dt) {
    if (!this.sleepOn) return;
    for (const b of this.bodies) { if (!b.alive || b.asleep) continue; let vm = 0; for (let k = 0; k < b.count; k++) { const i = b.start + k, v = this.vx[i] ** 2 + this.vy[i] ** 2 + this.vz[i] ** 2; if (v > vm) vm = v; }
      if (vm < this.sleepV * this.sleepV && !(this.grab && this.grab.body === b)) { b.sleepAcc += dt; if (b.sleepAcc > this.sleepT) this.sleep(b); } else b.sleepAcc = 0; }
  }
  centroid(b) { let sx = 0, sy = 0, sz = 0; const s = b.start; for (let k = 0; k < b.count; k++) { sx += this.x[s + k]; sy += this.y[s + k]; sz += this.z[s + k]; } b.cx = sx / b.count; b.cy = sy / b.count; b.cz = sz / b.count; return b; }
  rayPick(ox, oy, oz, dx, dy, dz) { let best = null, bt = 1e18; for (const b of this.bodies) if (b.alive) { const ex = b.cx - ox, ey = b.cy - oy, ez = b.cz - oz, t = ex * dx + ey * dy + ez * dz; if (t < 0) continue; const qx = ex - t * dx, qy = ey - t * dy, qz = ez - t * dz; if (qx * qx + qy * qy + qz * qz < b.R * b.R && t < bt) { bt = t; best = b; } } return best; }

  /* ---------- paso ---------- */
  step(dt) {
    const t0 = (typeof performance !== 'undefined' ? performance.now() : Date.now());
    this.pairs.clear(); const S = this.substeps, h = dt / S;
    if (this.k) { this._syncW(); for (let s = 0; s < S; s++) { this.nc = this.k.substep(h); if (s === S - 1) this._graph(); } }
    else for (let s = 0; s < S; s++) this._substep(h, s === S - 1);
    this._updateSleep(dt);
    let ke = 0; for (const b of this.bodies) if (b.alive) { if (!b.asleep) { this.centroid(b); for (let k = 0; k < b.count; k++) { const i = b.start + k; ke += 0.5 * (this.vx[i] ** 2 + this.vy[i] ** 2 + this.vz[i] ** 2) / this.w[i]; } } b.age += dt; }
    this.stats.ke = ke; this.stats.ms = (typeof performance !== 'undefined' ? performance.now() : Date.now()) - t0; this.time += dt;
  }
  _substep(h, last) {
    const { x, y, z, px, py, pz, vx, vy, vz, bodies } = this, gx = this.g[0], gy = this.g[1], gz = this.g[2], vm2 = this.vmax * this.vmax;
    for (const b of bodies) if (b.alive && !b.asleep) { for (let k = 0; k < b.count; k++) { const i = b.start + k;
      px[i] = x[i]; py[i] = y[i]; pz[i] = z[i]; let ux = vx[i] + gx * h, uy = vy[i] + gy * h, uz = vz[i] + gz * h; const s2 = ux * ux + uy * uy + uz * uz; if (s2 > vm2) { const f = this.vmax / sqrt(s2); ux *= f; uy *= f; uz *= f; }
      vx[i] = ux; vy[i] = uy; vz[i] = uz; x[i] += ux * h; y[i] += uy * h; z[i] += uz * h; } for (let e = 0; e < b.edges.length; e++) this.elam[b.es + e] = 0; b.la = 0; b.beta = 1 - Math.pow(1 - Math.min(0.999, b.mat.shapeK), 1 / this.substeps); }
    this._detect();
    for (let k = 0; k < this.nc; k++) { this.cl[k] = 0; this.cfx[k] = 0; this.cfy[k] = 0; this.cfz[k] = 0; }
    this._frictionPrep();
    const h2 = h * h;
    for (let it = 0; it < this.iters; it++) {
      if ((it & 1) === 0) for (const b of bodies) if (b.alive && !b.asleep) this._solveBody(b, h2);
      if (this.grab) this._solveGrab();
      this._solveContacts(); this._friction();
    }
    const ih = 1 / h;
    for (const b of bodies) if (b.alive && !b.asleep) { for (let k = 0; k < b.count; k++) { const i = b.start + k; let ux = (x[i] - px[i]) * ih, uy = (y[i] - py[i]) * ih, uz = (z[i] - pz[i]) * ih; const s = sqrt(ux * ux + uy * uy + uz * uz); if (s > this.vmaxPost) { const f = this.vmaxPost / s; ux *= f; uy *= f; uz *= f; } vx[i] = ux; vy[i] = uy; vz[i] = uz; } this._damp(b, h); }
    if (last) this._graph();
  }

  /* ---------- constraints internos ---------- */
  _solveBody(b, h2) {
    const { x, y, z, w } = this, lam = this.elam, s = b.start, N = b.count, m = b.mat, ae = m.edgeC / h2, E = b.edges, rest = b.rest;
    for (let e = 0; e < E.length; e++) { const i = s + E[e][0], j = s + E[e][1]; const dx = x[j] - x[i], dy = y[j] - y[i], dz = z[j] - z[i], L = sqrt(dx * dx + dy * dy + dz * dz); if (L < 1e-12) continue;
      const wi = w[i], wj = w[j], k = b.es + e; const C = L - rest[e], dl = (-C - ae * lam[k]) / (wi + wj + ae); lam[k] += dl;
      const f = dl / L; x[i] -= wi * f * dx; y[i] -= wi * f * dy; z[i] -= wi * f * dz; x[j] += wj * f * dx; y[j] += wj * f * dy; z[j] += wj * f * dz; }
    let cx = 0, cy = 0, cz = 0; for (let k = 0; k < N; k++) { cx += x[s + k]; cy += y[s + k]; cz += z[s + k]; } cx /= N; cy /= N; cz /= N;
    // inflado radial: radio medio = Rs. Gradiente exacto (el centro depende de las partículas): g_i = (u_i - ū)/N, suma cero → conserva el momento
    const ap = m.pressC / h2, ux = this._ux || (this._ux = new Float64Array(256)), uy = this._uy || (this._uy = new Float64Array(256)), uz = this._uz || (this._uz = new Float64Array(256));
    let mr = 0, mux = 0, muy = 0, muz = 0; for (let k = 0; k < N; k++) { const i = s + k, dx = x[i] - cx, dy = y[i] - cy, dz = z[i] - cz, l = sqrt(dx * dx + dy * dy + dz * dz) || 1e-9; mr += l; ux[k] = dx / l; uy[k] = dy / l; uz[k] = dz / l; mux += ux[k]; muy += uy[k]; muz += uz[k]; }
    mr /= N; mux /= N; muy /= N; muz /= N; let den = ap; for (let k = 0; k < N; k++) { const gx = ux[k] - mux, gy = uy[k] - muy, gz = uz[k] - muz; den += w[s + k] * (gx * gx + gy * gy + gz * gz) / (N * N); }
    const dlp = (-(mr - b.Rs * b.inflate) - ap * b.la) / den; b.la += dlp;
    for (let k = 0; k < N; k++) { const i = s + k, f = w[i] * dlp / N; x[i] += f * (ux[k] - mux); y[i] += f * (uy[k] - muy); z[i] += f * (uz[k] - muz); }
    // shape matching con rotación por cuaterniones (warm start)
    const beta = b.beta; if (beta <= 0) return;
    cx = 0; cy = 0; cz = 0; for (let k = 0; k < N; k++) { cx += x[s + k]; cy += y[s + k]; cz += z[s + k]; } cx /= N; cy /= N; cz /= N;
    let a00 = 0, a01 = 0, a02 = 0, a10 = 0, a11 = 0, a12 = 0, a20 = 0, a21 = 0, a22 = 0; const { qx, qy, qz } = this;
    for (let k = 0; k < N; k++) { const i = s + k, ex = x[i] - cx, ey = y[i] - cy, ez = z[i] - cz, rx = qx[i], ry = qy[i], rz = qz[i];
      a00 += ex * rx; a01 += ex * ry; a02 += ex * rz; a10 += ey * rx; a11 += ey * ry; a12 += ey * rz; a20 += ez * rx; a21 += ez * ry; a22 += ez * rz; }
    const q = b.qr; for (let iter = 0; iter < 4; iter++) {
      const X = q[0], Y = q[1], Z = q[2], Wq = q[3];
      const r00 = 1 - 2 * (Y * Y + Z * Z), r01 = 2 * (X * Y - Z * Wq), r02 = 2 * (X * Z + Y * Wq), r10 = 2 * (X * Y + Z * Wq), r11 = 1 - 2 * (X * X + Z * Z), r12 = 2 * (Y * Z - X * Wq), r20 = 2 * (X * Z - Y * Wq), r21 = 2 * (Y * Z + X * Wq), r22 = 1 - 2 * (X * X + Y * Y);
      // columnas de R y de A
      const c0x = r00, c0y = r10, c0z = r20, c1x = r01, c1y = r11, c1z = r21, c2x = r02, c2y = r12, c2z = r22, A0x = a00, A0y = a10, A0z = a20, A1x = a01, A1y = a11, A1z = a21, A2x = a02, A2y = a12, A2z = a22;
      const ox = c0y * A0z - c0z * A0y + c1y * A1z - c1z * A1y + c2y * A2z - c2z * A2y, oy = c0z * A0x - c0x * A0z + c1z * A1x - c1x * A1z + c2z * A2x - c2x * A2z, oz = c0x * A0y - c0y * A0x + c1x * A1y - c1y * A1x + c2x * A2y - c2y * A2x;
      const dn = Math.abs(c0x * A0x + c0y * A0y + c0z * A0z + c1x * A1x + c1y * A1y + c1z * A1z + c2x * A2x + c2y * A2y + c2z * A2z) + 1e-9, wx = ox / dn, wy = oy / dn, wz = oz / dn, ang = sqrt(wx * wx + wy * wy + wz * wz);
      if (ang < 1e-9) break; const sn = Math.sin(ang / 2) / ang, dqx = wx * sn, dqy = wy * sn, dqz = wz * sn, dqw = Math.cos(ang / 2);
      let nx = dqw * X + dqx * Wq + dqy * Z - dqz * Y, ny = dqw * Y - dqx * Z + dqy * Wq + dqz * X, nz = dqw * Z + dqx * Y - dqy * X + dqz * Wq, nw = dqw * Wq - dqx * X - dqy * Y - dqz * Z;
      const nl = sqrt(nx * nx + ny * ny + nz * nz + nw * nw); q[0] = nx / nl; q[1] = ny / nl; q[2] = nz / nl; q[3] = nw / nl; }
    const X = q[0], Y = q[1], Z = q[2], Wq = q[3], r00 = 1 - 2 * (Y * Y + Z * Z), r01 = 2 * (X * Y - Z * Wq), r02 = 2 * (X * Z + Y * Wq), r10 = 2 * (X * Y + Z * Wq), r11 = 1 - 2 * (X * X + Z * Z), r12 = 2 * (Y * Z - X * Wq), r20 = 2 * (X * Z - Y * Wq), r21 = 2 * (Y * Z + X * Wq), r22 = 1 - 2 * (X * X + Y * Y);
    for (let k = 0; k < N; k++) { const i = s + k, rx = qx[i], ry = qy[i], rz = qz[i]; x[i] += beta * (cx + r00 * rx + r01 * ry + r02 * rz - x[i]); y[i] += beta * (cy + r10 * rx + r11 * ry + r12 * rz - y[i]); z[i] += beta * (cz + r20 * rx + r21 * ry + r22 * rz - z[i]); }
  }
  _solveGrab() { const g = this.grab, b = g.body; if (!b.alive) { this.grab = null; return; } const i = g.idx, dx = g.tx - this.x[i], dy = g.ty - this.y[i], dz = g.tz - this.z[i];
    for (let q = 0; q < b.count; q++) { const j = b.start + q, f = j === i ? g.k : g.k * 0.35; this.x[j] += dx * f; this.y[j] += dy * f; this.z[j] += dz * f; } }

  /* ---------- detección ---------- */
  _detect() {
    const { x, y, z, rad, bid, bodies } = this, n = this.n, inv = 1 / this.cell, TS = this.TS, mask = TS - 1, cs = this.cs, cf = this.cf, order = this.order, pcell = this.pcell, skinD = this.skin + this.adj;
    this.nc = 0; cs.fill(0);
    for (let i = 0; i < n; i++) { if (!bodies[bid[i]].alive) { pcell[i] = -1; continue; } const h = ((Math.imul(Math.floor(x[i] * inv), 73856093) ^ Math.imul(Math.floor(y[i] * inv), 19349663) ^ Math.imul(Math.floor(z[i] * inv), 83492791)) & mask); pcell[i] = h; cs[h + 1]++; }
    for (let i = 0; i < TS; i++) cs[i + 1] += cs[i]; cf.set(cs.subarray(0, TS));
    for (let i = 0; i < n; i++) if (pcell[i] >= 0) order[cf[pcell[i]]++] = i;
    // pares dinámicos: cada partícula consulta las 27 celdas vecinas y toma j > i
    const ci = this.ci, cj = this.cj, C = this.ccap;
    for (let i = 0; i < n; i++) { if (pcell[i] < 0) continue; const xi = x[i], yi = y[i], zi = z[i], ri = rad[i], bi = bid[i]; const cx = Math.floor(xi * inv), cy = Math.floor(yi * inv), cz = Math.floor(zi * inv); const Ai = bodies[bi];
      for (let ox = -1; ox <= 1; ox++) for (let oy = -1; oy <= 1; oy++) for (let oz = -1; oz <= 1; oz++) {
        const h = ((Math.imul(cx + ox, 73856093) ^ Math.imul(cy + oy, 19349663) ^ Math.imul(cz + oz, 83492791)) & mask);
        for (let q = cs[h], qe = cs[h + 1]; q < qe; q++) { const j = order[q]; if (j <= i || bid[j] === bi) continue; const dx = x[j] - xi, dy = y[j] - yi, dz = z[j] - zi, R = ri + rad[j] + skinD, d2 = dx * dx + dy * dy + dz * dz;
          if (d2 < R * R) { if (this.nc >= C) continue; if (Ai.asleep && bodies[bid[j]].asleep) { /* ambas dormidas: sólo para el grafo */ } const k = this.nc++; ci[k] = i; cj[k] = j; } } } }
    // estáticos
    const cols = this.colliders; for (let i = 0; i < n; i++) { if (pcell[i] < 0) continue; const ri = rad[i] + skinD; for (let c = 0; c < cols.length; c++) { const d = this.sdf(cols[c], x[i], y[i], z[i]); if (d < ri) { if (this.nc >= C) break; const k = this.nc++; ci[k] = i; cj[k] = -1 - c; this.cnx[k] = this.sd.nx; this.cny[k] = this.sd.ny; this.cnz[k] = this.sd.nz; this.cd[k] = this.sd.nx * x[i] + this.sd.ny * y[i] + this.sd.nz * z[i] - d; } } }
  }
  _solveContacts() {
    const { x, y, z, w, rad, ci, cj, cl, cnx, cny, cnz, cd } = this, skin = this.skin, mc = this.maxCorr;
    for (let k = 0; k < this.nc; k++) { const i = ci[k], j = cj[k];
      if (j >= 0) { const wi = w[i], wj = w[j], ws = wi + wj; if (ws === 0) continue; const dx = x[j] - x[i], dy = y[j] - y[i], dz = z[j] - z[i], d = sqrt(dx * dx + dy * dy + dz * dz); if (d < 1e-12) continue; const C = d - (rad[i] + rad[j] + skin); if (C >= 0) continue;
        const l = Math.min(-C, mc) / ws, f = l / d; x[i] -= wi * f * dx; y[i] -= wi * f * dy; z[i] -= wi * f * dz; x[j] += wj * f * dx; y[j] += wj * f * dy; z[j] += wj * f * dz; cl[k] += l; }
      else { const wi = w[i]; if (wi === 0) continue; const C = cnx[k] * x[i] + cny[k] * y[i] + cnz[k] * z[i] - cd[k] - (rad[i] + skin); if (C >= 0) continue; const l = Math.min(-C, mc) / wi; x[i] += wi * l * cnx[k]; y[i] += wi * l * cny[k]; z[i] += wi * l * cnz[k]; cl[k] += l; } }
  }
  _frictionPrep() {
    const { x, y, z, w } = this;
    for (const b of this.bodies) if (b.alive && !b.asleep) { const s = b.start, N = b.count; let cx = 0, cy = 0, cz = 0; for (let k = 0; k < N; k++) { cx += x[s + k]; cy += y[s + k]; cz += z[s + k]; } cx /= N; cy /= N; cz /= N;
      let I = 0; for (let k = 0; k < N; k++) { const dx = x[s + k] - cx, dy = y[s + k] - cy, dz = z[s + k] - cz; I += dx * dx + dy * dy + dz * dz; } const mp = 1 / w[s];
      b.fcx = cx; b.fcy = cy; b.fcz = cz; b.fM = N * mp; b.fI = (2 / 3) * I * mp + 1e-9; if (!b.dc) b.dc = new Float64Array(6); }
  }
  // Fricción de Coulomb a nivel de cuerpo: traslación + rotación acumuladas (virtuales) y repartidas una vez por pase
  _friction() {
    const { x, y, z, px, py, pz, ci, cj, cl, cnx, cny, cnz, cfx, cfy, cfz, bid, bodies, colliders } = this;
    for (const b of bodies) if (b.dc) b.dc.fill(0);
    for (let k = 0; k < this.nc; k++) { const jn = cl[k]; if (jn <= 0) continue; const i = ci[k], j = cj[k], A = bodies[bid[i]]; const aM = A.alive && !A.asleep; let B = null, bM = false; if (j >= 0) { B = bodies[bid[j]]; bM = B.alive && !B.asleep; } if (!aM && !bM) continue;
      let nx, ny, nz, dx = x[i] - px[i], dy = y[i] - py[i], dz = z[i] - pz[i], rAx = 0, rAy = 0, rAz = 0, rBx = 0, rBy = 0, rBz = 0, mu;
      if (j >= 0) { nx = x[j] - x[i]; ny = y[j] - y[i]; nz = z[j] - z[i]; const l = sqrt(nx * nx + ny * ny + nz * nz) || 1; nx /= l; ny /= l; nz /= l; dx -= x[j] - px[j]; dy -= y[j] - py[j]; dz -= z[j] - pz[j]; mu = sqrt(A.mat.friction * B.mat.friction); }
      else { nx = cnx[k]; ny = cny[k]; nz = cnz[k]; mu = sqrt(A.mat.friction * colliders[-1 - j].fr); }
      if (aM) { rAx = x[i] - A.fcx; rAy = y[i] - A.fcy; rAz = z[i] - A.fcz; const d = A.dc; dx += d[0] + d[4] * rAz - d[5] * rAy; dy += d[1] + d[5] * rAx - d[3] * rAz; dz += d[2] + d[3] * rAy - d[4] * rAx; }
      if (bM) { rBx = x[j] - B.fcx; rBy = y[j] - B.fcy; rBz = z[j] - B.fcz; const d = B.dc; dx -= d[0] + d[4] * rBz - d[5] * rBy; dy -= d[1] + d[5] * rBx - d[3] * rBz; dz -= d[2] + d[3] * rBy - d[4] * rBx; }
      const dn = dx * nx + dy * ny + dz * nz; const tx = dx - dn * nx, ty = dy - dn * ny, tz = dz - dn * nz, m = sqrt(tx * tx + ty * ty + tz * tz); if (m < 1e-14) continue; const ux = tx / m, uy = ty / m, uz = tz / m;
      let wE = 0; if (aM) { const cx = rAy * uz - rAz * uy, cy = rAz * ux - rAx * uz, cz = rAx * uy - rAy * ux; wE += 1 / A.fM + (cx * cx + cy * cy + cz * cz) / A.fI; }
      if (bM) { const cx = rBy * uz - rBz * uy, cy = rBz * ux - rBx * uz, cz = rBx * uy - rBy * ux; wE += 1 / B.fM + (cx * cx + cy * cy + cz * cz) / B.fI; }
      let Fx = cfx[k] - tx / wE, Fy = cfy[k] - ty / wE, Fz = cfz[k] - tz / wE; const Fm = sqrt(Fx * Fx + Fy * Fy + Fz * Fz), cap = mu * jn; if (Fm > cap) { const f = 0.9 * cap / Fm; Fx *= f; Fy *= f; Fz *= f; }
      const ix = Fx - cfx[k], iy = Fy - cfy[k], iz = Fz - cfz[k]; cfx[k] = Fx; cfy[k] = Fy; cfz[k] = Fz;
      if (aM) { const d = A.dc, im = 1 / A.fM, ii = 1 / A.fI; d[0] += ix * im; d[1] += iy * im; d[2] += iz * im; d[3] += (rAy * iz - rAz * iy) * ii; d[4] += (rAz * ix - rAx * iz) * ii; d[5] += (rAx * iy - rAy * ix) * ii; }
      if (bM) { const d = B.dc, im = 1 / B.fM, ii = 1 / B.fI; d[0] -= ix * im; d[1] -= iy * im; d[2] -= iz * im; d[3] -= (rBy * iz - rBz * iy) * ii; d[4] -= (rBz * ix - rBx * iz) * ii; d[5] -= (rBx * iy - rBy * ix) * ii; } }
    for (const b of bodies) if (b.alive && !b.asleep && b.dc) { const d = b.dc; if (d[0] === 0 && d[1] === 0 && d[2] === 0 && d[3] === 0 && d[4] === 0 && d[5] === 0) continue; const s = b.start;
      for (let q = 0; q < b.count; q++) { const i = s + q, rx = x[i] - b.fcx, ry = y[i] - b.fcy, rz = z[i] - b.fcz; x[i] += d[0] + d[4] * rz - d[5] * ry; y[i] += d[1] + d[5] * rx - d[3] * rz; z[i] += d[2] + d[3] * ry - d[4] * rx; } }
  }
  _damp(b, h) {
    const { x, y, z, vx, vy, vz } = this, s = b.start, N = b.count, kd = Math.min(1, b.mat.damp * h); if (kd <= 0) return;
    let vcx = 0, vcy = 0, vcz = 0, cx = 0, cy = 0, cz = 0; for (let k = 0; k < N; k++) { const i = s + k; vcx += vx[i]; vcy += vy[i]; vcz += vz[i]; cx += x[i]; cy += y[i]; cz += z[i]; } vcx /= N; vcy /= N; vcz /= N; cx /= N; cy /= N; cz /= N;
    let Lx = 0, Ly = 0, Lz = 0, I = 0; for (let k = 0; k < N; k++) { const i = s + k, rx = x[i] - cx, ry = y[i] - cy, rz = z[i] - cz, ux = vx[i] - vcx, uy = vy[i] - vcy, uz = vz[i] - vcz; Lx += ry * uz - rz * uy; Ly += rz * ux - rx * uz; Lz += rx * uy - ry * ux; I += rx * rx + ry * ry + rz * rz; }
    I *= 2 / 3; const ox = I > 1e-12 ? Lx / I : 0, oy = I > 1e-12 ? Ly / I : 0, oz = I > 1e-12 ? Lz / I : 0;
    for (let k = 0; k < N; k++) { const i = s + k, rx = x[i] - cx, ry = y[i] - cy, rz = z[i] - cz, ux = vcx + oy * rz - oz * ry, uy = vcy + oz * rx - ox * rz, uz = vcz + ox * ry - oy * rx; vx[i] -= (vx[i] - ux) * kd; vy[i] -= (vy[i] - uy) * kd; vz[i] -= (vz[i] - uz) * kd; }
  }
  _graph() {
    const { ci, cj, bid, bodies, x, y, z, rad } = this; let maxO = 0; for (const b of bodies) { b.nTouch = 0; b.onSolid = false; }
    for (let k = 0; k < this.nc; k++) { const i = ci[k], j = cj[k], A = bodies[bid[i]];
      if (j < 0) { A.onSolid = true; continue; } const B = bodies[bid[j]]; const d = sqrt((x[j] - x[i]) ** 2 + (y[j] - y[i]) ** 2 + (z[j] - z[i]) ** 2), gap = d - rad[i] - rad[j]; if (-gap > maxO) maxO = -gap; if (gap > this.adj) continue;
      if (A.asleep !== B.asleep) { const aw = A.asleep ? B : A, sl = A.asleep ? A : B; let v = 0; for (let q = 0; q < aw.count; q++) { const t = aw.start + q; v += sqrt(this.vx[t] ** 2 + this.vy[t] ** 2 + this.vz[t] ** 2); } if (v / aw.count > 0.5) this.wake(sl); }
      A.nTouch++; B.nTouch++; const lo = A.id < B.id ? A : B, hi = A.id < B.id ? B : A, key = lo.id * 1048576 + hi.id; let e = this.pairs.get(key); if (!e) { e = { a: lo, b: hi, n: 0 }; this.pairs.set(key, e); } e.n++; }
    this.stats.contacts = this.nc; this.stats.maxOverlap = maxO;
  }
  // matriz afín para dibujar la bola (columnas de L·R + traslación): 16 valores column-major (three.js)
  affine(b, out) {
    const { x, y, z, qx, qy, qz } = this, s = b.start, N = b.count; let cx = 0, cy = 0, cz = 0; for (let k = 0; k < N; k++) { cx += x[s + k]; cy += y[s + k]; cz += z[s + k]; } cx /= N; cy /= N; cz /= N;
    let a00 = 0, a01 = 0, a02 = 0, a10 = 0, a11 = 0, a12 = 0, a20 = 0, a21 = 0, a22 = 0, qq = 0;
    for (let k = 0; k < N; k++) { const i = s + k, ex = x[i] - cx, ey = y[i] - cy, ez = z[i] - cz, rx = qx[i], ry = qy[i], rz = qz[i]; a00 += ex * rx; a01 += ex * ry; a02 += ex * rz; a10 += ey * rx; a11 += ey * ry; a12 += ey * rz; a20 += ez * rx; a21 += ez * ry; a22 += ez * rz; qq += rx * rx + ry * ry + rz * rz; }
    const f = 3 / qq * b.R; // Σqq^T = (qq/3) I
    out[0] = a00 * f; out[1] = a10 * f; out[2] = a20 * f; out[3] = 0; out[4] = a01 * f; out[5] = a11 * f; out[6] = a21 * f; out[7] = 0; out[8] = a02 * f; out[9] = a12 * f; out[10] = a22 * f; out[11] = 0; out[12] = cx; out[13] = cy; out[14] = cz; out[15] = 1; return out;
  }
  components(minN = 3, sameColor = true) {
    const par = new Map(); const find = (a) => { let r = a; while (par.get(r) !== r) r = par.get(r); while (par.get(a) !== r) { const n = par.get(a); par.set(a, r); a = n; } return r; };
    for (const b of this.bodies) if (b.alive) par.set(b.id, b.id);
    for (const e of this.pairs.values()) { if (e.n < minN) continue; if (sameColor && e.a.color !== e.b.color) continue; if (!par.has(e.a.id) || !par.has(e.b.id)) continue; par.set(find(e.a.id), find(e.b.id)); }
    const groups = new Map(); for (const b of this.bodies) if (b.alive) { const r = find(b.id); if (!groups.has(r)) groups.set(r, []); groups.get(r).push(b); } return [...groups.values()];
  }
}
let KERNEL = null;
// Carga el núcleo WASM (bytes, base64 o por defecto SoftPhys3D.WASM_B64). Devuelve true si quedó disponible.
async function init(src) {
  try {
    if (typeof src === 'string' || src == null) { src = src || api.WASM_B64; if (!src) return false; src = typeof Buffer !== 'undefined' ? new Uint8Array(Buffer.from(src, 'base64')) : Uint8Array.from(atob(src), c => c.charCodeAt(0)); }
    const m = await WebAssembly.instantiate(src, {env: {abort() { throw new Error('abort'); }}}); const e = m.instance.exports; KERNEL = { substep: e.substep, bind: e.bind, audit: e.audit, memory: e.memory, owner: null }; return true;
  } catch (err) { KERNEL = null; return false; }
}
const api = { World3, DEFAULT_MAT, init, hasWasm: () => !!KERNEL };
if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.SoftPhys3D = api;
})(typeof window !== 'undefined' ? window : globalThis);
