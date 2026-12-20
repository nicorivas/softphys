/* Revisión sistemática del motor 2D: colisiones a distintos ángulos y velocidades.
 *   node sys_tests.js            -> corre todo y escribe sys_results.json
 *   node sys_tests.js bb|bw|pile -> una familia
 * Familias:
 *   bb    bola contra bola (ángulo de impacto × velocidad × material × config × motor JS/WASM)
 *   bw    bola contra pared (suelo, pared vertical, pared inclinada 30°, esquina) × ángulo × velocidad
 *   pile  proyectil contra una pila de 3×3 dentro de una caja
 * Las medidas NO usan las estadísticas del motor: el solape se calcula aparte (partícula dentro del polígono de otro cuerpo).
 */
'use strict';
const fs = require('fs');
const SP = require('./engine.js');

const MAT_HARD = { density: 1, edgeC: 1e-8, areaC: 3e-5, shapeK: 0.3, damp: 3, friction: 0.55, rest: 0.05 };
const MAT_SOFT = Object.assign({}, MAT_HARD, { shapeK: 0.002, areaC: 0.1, damp: 0.05, edgeC: 1e-3, rest: 0.5, friction: 0.1 });
const CONFIGS = {
  gelatina:   { sub: 5, it: 3, spacing: 0.45, ballMin: 9, intEvery: 2 },
  playground: { sub: 8, it: 4, spacing: 0.4, ballMin: 8, intEvery: 2 },
};
const R = 1;

function mk(cfg, path, mat) {
  const w = new SP.World({ wasm: path === 'wasm' });
  const c = CONFIGS[cfg];
  w.ballSpacing = c.spacing; w.ballMin = c.ballMin; w.intEvery = c.intEvery; w.substeps = c.sub; w.iters = c.it; w.sleepOn = false;
  w.g = [0, 0];
  if (mat === 'soft') w.vmaxPost = 3;
  return w;
}
function ball(w, x, y, mat) { const b = w.addBall(x, y, R, Object.assign({}, mat), 0); w.centroid(b); return b; }

/* ---- medidas independientes ---- */
const area = (w, b) => { let A = 0; for (let k = 0; k < b.count; k++) { const i = b.start + k, j = b.start + (k + 1) % b.count; A += w.x[i] * w.y[j] - w.x[j] * w.y[i]; } return A / 2; };
function segd(px, py, ax, ay, bx, by) { const dx = bx - ax, dy = by - ay, L = dx * dx + dy * dy; let u = L > 0 ? ((px - ax) * dx + (py - ay) * dy) / L : 0; u = u < 0 ? 0 : u > 1 ? 1 : u; const x = ax + u * dx - px, y = ay + u * dy - py; return Math.sqrt(x * x + y * y); }
// Penetración de A en B: máxima profundidad (distancia al borde más cercano) de una partícula de A que está dentro del polígono de B.
function depth(w, A, B) {
  let d = 0; const X = w.x, Y = w.y;
  for (let k = 0; k < A.count; k++) {
    const px = X[A.start + k], py = Y[A.start + k];
    if (!w.inside(B, px, py)) continue;
    let m = 1e9; for (let j = 0; j < B.count; j++) { const a = B.start + j, e = B.start + (j + 1) % B.count; const s = segd(px, py, X[a], Y[a], X[e], Y[e]); if (s < m) m = s; }
    if (m > d) d = m;
  }
  return d;
}
function maxPen(w, bodies) {
  let m = 0;
  for (let i = 0; i < bodies.length; i++) for (let j = 0; j < bodies.length; j++) { if (i === j) continue; const A = bodies[i], B = bodies[j]; if (A.kind !== 0) continue;
    if (Math.hypot(A.cx - B.cx, A.cy - B.cy) > 4 && B.kind === 0) continue; m = Math.max(m, depth(w, A, B)); }
  return m;
}
const mass = (w, b) => { let s = 0; for (let k = 0; k < b.count; k++) s += 1 / w.w[b.start + k]; return s; };
function momentum(w, bs) { let px = 0, py = 0; for (const b of bs) for (let k = 0; k < b.count; k++) { const m = 1 / w.w[b.start + k]; px += m * w.vx[b.start + k]; py += m * w.vy[b.start + k]; } return [px, py]; }
function kinetic(w, bs) { let e = 0; for (const b of bs) for (let k = 0; k < b.count; k++) { const m = 1 / w.w[b.start + k]; e += 0.5 * m * (w.vx[b.start + k] ** 2 + w.vy[b.start + k] ** 2); } return e; }
const meanV = (w, b) => { let x = 0, y = 0; for (let k = 0; k < b.count; k++) { x += w.vx[b.start + k]; y += w.vy[b.start + k]; } return [x / b.count, y / b.count]; };
const finite = (w) => { for (let i = 0; i < w.n; i++) if (!isFinite(w.x[i]) || !isFinite(w.y[i])) return false; return true; };

/* ---------- control sin choque: ruido de energía propio del cuerpo blando (vibración al arrancar) ---------- */
const _ctl = new Map();
function control(cfg, path, mat, v) {
  const key = [cfg, path, mat, v].join('|'); if (_ctl.has(key)) return _ctl.get(key);
  const M = mat === 'soft' ? MAT_SOFT : MAT_HARD, w = mk(cfg, path, mat);
  const A = ball(w, -6, 0, M), B = ball(w, 0, 9, M); for (let k = 0; k < A.count; k++) w.vx[A.start + k] = v;
  const E0 = kinetic(w, [A, B]); let dK = 0;
  for (let f = 0; f < 240; f++) { w.step(1 / 60); dK = Math.max(dK, Math.abs(kinetic(w, [A, B]) - E0)); }
  const r = { E0, dK }; _ctl.set(key, r); return r;
}
/* ---------- bola contra bola ---------- */
function runBB(cfg, path, mat, v, thetaDeg) {
  const M = mat === 'soft' ? MAT_SOFT : MAT_HARD, w = mk(cfg, path, mat);
  const th = thetaDeg * Math.PI / 180, b = 2 * R * Math.sin(th);        // parámetro de impacto
  const A = ball(w, -6, b, M), B = ball(w, 0, 0, M);
  for (let k = 0; k < A.count; k++) w.vx[A.start + k] = v;
  const bs = [A, B]; const P0 = momentum(w, bs), E0 = kinetic(w, bs);
  let areaMin = 1, penMax = 0, dmin = 1e9, ok = true; const T = Math.ceil((12 / v + 3) * 60);
  for (let f = 0; f < Math.min(T, 900); f++) {
    w.step(1 / 60); if (!finite(w)) { ok = false; break; }
    w.centroid(A); w.centroid(B);
    areaMin = Math.min(areaMin, area(w, A) / A.area0, area(w, B) / B.area0);
    penMax = Math.max(penMax, depth(w, A, B), depth(w, B, A));
    dmin = Math.min(dmin, Math.hypot(A.cx - B.cx, A.cy - B.cy));
  }
  const P1 = momentum(w, bs), E1 = kinetic(w, bs);
  const dp = Math.hypot(P1[0] - P0[0], P1[1] - P0[1]) / Math.hypot(P0[0], P0[1]);
  // velocidad relativa normal antes/después (coeficiente de restitución aparente), si hubo contacto
  const touched = dmin < 2 * R - 0.05; let e = null;
  if (touched) { const va = meanV(w, A), vb = meanV(w, B), dx = A.cx - B.cx, dy = A.cy - B.cy, L = Math.hypot(dx, dy) || 1; e = ((va[0] - vb[0]) * dx / L + (va[1] - vb[1]) * dy / L) / v; }
  const ctl = control(cfg, path, mat, v);
  return { ok, areaMin, penMax, dmin, dp, eRatio: E1 / E0, eGain: (E1 - E0) / (0.05 * E0 + 3 * ctl.dK), touched, e, mass: mass(w, A) };
}
function judgeBB(r, mat, v) {
  const f = [];
  if (!r.ok) f.push('NaN');
  if (r.areaMin < (mat === 'soft' ? 0.3 : 0.5)) f.push('área ' + r.areaMin.toFixed(2));
  if (r.penMax > (mat === 'soft' ? 0.3 : 0.15)) f.push('penetra ' + r.penMax.toFixed(2));
  if (r.touched === false && r.dmin < 1.2) f.push('dmin');
  if (r.dmin < (mat === 'soft' ? 0.9 : 1.2)) f.push('atraviesa dmin=' + r.dmin.toFixed(2));
  if (r.eGain > 1) f.push('gana energía ×' + r.eRatio.toFixed(2));
  if (v < 20 && mat === 'hard' && r.dp > 0.05) f.push('momento ' + (100 * r.dp).toFixed(1) + '%');
  return f;
}

/* ---------- bola contra pared ---------- */
// geometrías: devuelven {walls:[...], n:(normal unitaria hacia el interior), start:[x,y]}, la bola viaja hacia la pared con ángulo respecto a la normal
function wallSetup(w, kind) {
  if (kind === 'suelo') { const s = w.addWall(-30, -1, 30, -1, 2); return { solids: [s], n: [0, 1], p: [0, 0] }; }
  if (kind === 'vertical') { const s = w.addWall(-1, -30, -1, 30, 2); return { solids: [s], n: [1, 0], p: [0, 0] }; }
  if (kind === 'inclinada30') { const a = 30 * Math.PI / 180, c = Math.cos(a), s = Math.sin(a); const sl = w.addWall(-30 * c, -30 * s, 30 * c, 30 * s, 2); return { solids: [sl], n: [-s, c], p: [0, 0] }; }
  if (kind === 'esquina') { const a = w.addWall(-30, -1, 30, -1, 2), b = w.addWall(-1, -30, -1, 30, 2); return { solids: [a, b], n: [Math.SQRT1_2, Math.SQRT1_2], p: [0, 0] }; }
}
const _ctl2 = new Map();
function controlBW(cfg, path, mat, v) { const key = [cfg, path, mat, v].join('|'); if (_ctl2.has(key)) return _ctl2.get(key);
  const M = mat === 'soft' ? MAT_SOFT : MAT_HARD, w = mk(cfg, path, mat), A = ball(w, 0, 0, M); for (let k = 0; k < A.count; k++) w.vx[A.start + k] = v;
  const E0 = kinetic(w, [A]); let dK = 0; for (let f = 0; f < 240; f++) { w.step(1 / 60); dK = Math.max(dK, Math.abs(kinetic(w, [A]) - E0)); }
  const r = { E0, dK }; _ctl2.set(key, r); return r; }
function runBW(cfg, path, mat, kind, v, thetaDeg) {
  const M = mat === 'soft' ? MAT_SOFT : MAT_HARD, w = mk(cfg, path, mat);
  const S = wallSetup(w, kind); const n = S.n, t = [-n[1], n[0]];
  const th = thetaDeg * Math.PI / 180, vd = [-Math.cos(th) * n[0] + Math.sin(th) * t[0], -Math.cos(th) * n[1] + Math.sin(th) * t[1]];
  const d0 = 4, start = [n[0] * d0 + 0.0 - vd[0] * 0, n[1] * d0]; // 4 unidades frente a la pared, desplazado para llegar al punto de impacto
  // la bola arranca en p0 = origen_impacto - vd * (d0 / cosθ)
  const dist = d0 / Math.cos(th); const p0 = [-vd[0] * dist, -vd[1] * dist];
  const A = ball(w, p0[0], p0[1], M); for (let k = 0; k < A.count; k++) { w.vx[A.start + k] = vd[0] * v; w.vy[A.start + k] = vd[1] * v; }
  // escenario inválido: la bola arranca tocando o dentro de alguna pared
  let invalid = false; for (const s of S.solids) if (depth(w, A, s) > 0) invalid = true; for (const s of S.solids) { for (let j = 0; j < s.count; j++) { const a = s.start + j, e = s.start + (j + 1) % s.count; for (let k = 0; k < A.count; k++) if (segd(w.x[A.start + k], w.y[A.start + k], w.x[a], w.y[a], w.x[e], w.y[e]) < 0.1) invalid = true; } }
  const E0 = kinetic(w, [A]); let areaMin = 1, penMax = 0, ok = true, minSd = 1e9;
  const T = Math.ceil((10 / v + 3) * 60);
  for (let f = 0; f < Math.min(T, 900); f++) {
    w.step(1 / 60); if (!finite(w)) { ok = false; break; } w.centroid(A);
    areaMin = Math.min(areaMin, area(w, A) / A.area0);
    for (const s of S.solids) penMax = Math.max(penMax, depth(w, A, s));
    minSd = Math.min(minSd, A.cx * n[0] + A.cy * n[1]);         // distancia con signo del centro al plano de la pared (R = 1)
  }
  const vv = meanV(w, A), vn = vv[0] * n[0] + vv[1] * n[1];
  const ctl = controlBW(cfg, path, mat, v); const E1 = kinetic(w, [A]);
  return { ok, areaMin, penMax, minSd, vnAfter: vn / v, eRatio: E1 / E0, eGain: (E1 - E0) / (0.05 * E0 + 3 * ctl.dK), inside: A.cx * n[0] + A.cy * n[1], invalid };
}
function judgeBW(r, mat) {
  const f = []; if (r.invalid) return ['inválido (arranca dentro de la pared)'];
  if (!r.ok) f.push('NaN');
  if (r.areaMin < (mat === 'soft' ? 0.3 : 0.5)) f.push('área ' + r.areaMin.toFixed(2));
  if (r.penMax > (mat === 'soft' ? 0.3 : 0.15)) f.push('penetra ' + r.penMax.toFixed(2));
  if (r.minSd < (mat === 'soft' ? 0.4 : 0.6)) f.push('centro llega a ' + r.minSd.toFixed(2) + ' de la pared');
  if (r.inside < 0.9) f.push('quedó dentro/al otro lado (' + r.inside.toFixed(2) + ')');
  if (r.eGain > 1) f.push('gana energía ×' + r.eRatio.toFixed(2));
  return f;
}

/* ---------- proyectil contra pila ---------- */
function runPile(cfg, path, v, thetaDeg) {
  const w = mk(cfg, path, 'hard'); w.g = [0, -20]; w.sleepOn = true;
  w.addWall(-2, -1, 12, -1, 2); w.addWall(-1, -1, -1, 40, 2); w.addWall(11, -1, 11, 40, 2);
  const bs = [[4.2, 1], [6.2, 1], [8.2, 1], [5.2, 2.74], [7.2, 2.74], [6.2, 4.48]].map(([x, y]) => ball(w, x, y, MAT_HARD)); // pila triangular estable
  for (let i = 0; i < 300; i++) w.step(1 / 60);
  const th = thetaDeg * Math.PI / 180;               // 0 = horizontal desde la izquierda, positivo hacia abajo
  const P = ball(w, 1.4, Math.max(1.4, 5 + Math.tan(th) * 3), MAT_HARD); // arranca fuera de la pared; se apunta al centro de la pila
  const ang = Math.atan2(3 - P.cy, 6.2 - P.cx); for (let k = 0; k < P.count; k++) { w.vx[P.start + k] = Math.cos(ang) * v; w.vy[P.start + k] = Math.sin(ang) * v; }
  const all = bs.concat([P]); let ok = true, areaMin = 1, vmax = 0, esc = 0, penMax = 0;
  for (let f = 0; f < 240; f++) {
    w.step(1 / 60); if (!finite(w)) { ok = false; break; }
    for (const b of all) { w.centroid(b); areaMin = Math.min(areaMin, area(w, b) / b.area0); if (b.cx < -0.2 || b.cx > 10.2 || b.cy < 0) esc++; for (let k = 0; k < b.count; k++) vmax = Math.max(vmax, Math.hypot(w.vx[b.start + k], w.vy[b.start + k])); }
    if (f % 3 === 0) penMax = Math.max(penMax, maxPen(w, all.concat(w.bodies.filter(b => b.kind !== 0))));
  }
  return { ok, areaMin, vmax, esc, penMax };
}
function judgePile(r, v) {
  const f = [];
  if (!r.ok) f.push('NaN'); if (r.areaMin < 0.4) f.push('área ' + r.areaMin.toFixed(2));
  if (r.esc) f.push('escapan ' + r.esc); if (r.penMax > 0.2) f.push('penetra ' + r.penMax.toFixed(2));
  if (r.vmax > 1.25 * Math.sqrt(v * v + 2 * 20 * 6)) f.push('vmax ' + r.vmax.toFixed(0));
  return f;
}

/* ---------- ejecución ---------- */
(async () => {
  await SP.init(fs.readFileSync(__dirname + '/wasm/kernel.wasm'));
  const only = process.argv[2]; const out = { bb: [], bw: [], pile: [] }; const t0 = Date.now();
  const SPEEDS_H = [0.5, 1, 2, 5, 10, 20, 40], SPEEDS_S = [0.3, 0.6, 1, 1.5, 2, 3, 5];
  const THETAS = [0, 15, 30, 45, 60, 75, 85];

  if (!only || only === 'bb') for (const cfg of Object.keys(CONFIGS)) for (const path of ['wasm', 'js']) for (const mat of ['hard', 'soft'])
    for (const v of (mat === 'soft' ? SPEEDS_S : SPEEDS_H)) for (const th of THETAS) {
      const r = runBB(cfg, path, mat, v, th); const f = judgeBB(r, mat, v); out.bb.push({ cfg, path, mat, v, th, ...r, fail: f });
    }
  if (!only || only === 'bw') for (const cfg of Object.keys(CONFIGS)) for (const path of ['wasm', 'js']) for (const mat of ['hard', 'soft'])
    for (const kind of ['suelo', 'vertical', 'inclinada30', 'esquina']) for (const v of (mat === 'soft' ? SPEEDS_S : SPEEDS_H)) for (const th of (kind === 'esquina' ? [0, 15, 30] : [0, 15, 30, 45, 60, 75, 85])) {
      const r = runBW(cfg, path, mat, kind, v, th); const f = judgeBW(r, mat); out.bw.push({ cfg, path, mat, kind, v, th, ...r, fail: f });
    }
  if (!only || only === 'pile') for (const cfg of Object.keys(CONFIGS)) for (const path of ['wasm', 'js']) for (const v of [1, 2, 5, 10, 20, 40]) for (const th of [-30, 0, 30, 60]) {
    const r = runPile(cfg, path, v, th); const f = judgePile(r, v); out.pile.push({ cfg, path, v, th, ...r, fail: f });
  }
  fs.writeFileSync(__dirname + '/sys_results.json', JSON.stringify(out));
  const sum = (arr, keyf) => { const m = new Map(); for (const r of arr) { const k = keyf(r); const e = m.get(k) || { n: 0, bad: 0 }; e.n++; if (r.fail.length) e.bad++; m.set(k, e); } return [...m].map(([k, e]) => k + ': ' + (e.n - e.bad) + '/' + e.n).join('   '); };
  for (const fam of ['bb', 'bw', 'pile']) { const a = out[fam]; if (!a.length) continue;
    console.log('\n== ' + fam + ' == ' + (a.length - a.filter(r => r.fail.length).length) + '/' + a.length + ' bien');
    console.log(' por config/motor/material :', sum(a, r => r.cfg + '/' + r.path + (r.mat ? '/' + r.mat : '')));
    console.log(' por velocidad             :', sum(a, r => 'v' + r.v));
    console.log(' por ángulo                :', sum(a, r => r.th + '°'));
    if (fam === 'bw') console.log(' por pared                 :', sum(a, r => r.kind));
    const inv = a.filter(r => r.fail[0] && r.fail[0].startsWith('inválido')).length; if (inv) console.log(' (inválidos, excluidos del conteo de fallos: ' + inv + ')');
    const bad = a.filter(r => r.fail.length && !(r.fail[0] || '').startsWith('inválido')); const kinds = {}; for (const r of bad) for (const f of r.fail) { const k = f.replace(/[0-9.]+/g, '#'); kinds[k] = (kinds[k] || 0) + 1; }
    console.log(' tipos de fallo            :', JSON.stringify(kinds));
  }
  console.log('\n' + ((Date.now() - t0) / 1000).toFixed(0) + ' s');
})();
