// SoftPhys kernel (AssemblyScript → WASM). Mismo algoritmo que la versión JS de engine.js; memoria lineal con capacidades fijas.
// Tabla de offsets en la dirección 256 (i32). Parámetros en el bloque P (f64).
let curO: usize = 4096;
let MP: i32 = 0, MB: i32 = 0, MC: i32 = 0;
let P: usize = 0, X: usize = 0, Y: usize = 0, PX: usize = 0, PY: usize = 0, VX: usize = 0, VY: usize = 0, W: usize = 0, RX: usize = 0, RY: usize = 0, LAM: usize = 0, RL: usize = 0;
let BID: usize = 0, NXT: usize = 0, PRV: usize = 0, CP: usize = 0, CE: usize = 0, CT: usize = 0, CL: usize = 0, CVN: usize = 0, CFX: usize = 0, CFY: usize = 0;
let EDGEC: usize = 0, AREAC: usize = 0, BETA: usize = 0, DAMP: usize = 0, FRIC: usize = 0, REST: usize = 0, AREA0: usize = 0, INFL: usize = 0, GSC: usize = 0, LA: usize = 0;
let BB: usize = 0, FC: usize = 0, KP: usize = 0, START: usize = 0, COUNT: usize = 0, KIND: usize = 0, ALIVE: usize = 0, ASLEEP: usize = 0, MARK: usize = 0, SK: usize = 0, CC: usize = 0;
let BS: usize = 0, BFILL: usize = 0, BENT: usize = 0, SOFTL: usize = 0, ES: usize = 0, PS: usize = 0, EE: usize = 0, PE: usize = 0, FE: usize = 0, FP: usize = 0, GX: usize = 0, GY: usize = 0;
let DC: usize = 0;
let AXP: usize = 0, AYP: usize = 0, ABE: usize = 0, ADA: usize = 0; // anclas (membrana): objetivo absoluto de cada partícula, fracción de corrección y freno por subpaso
let SB: usize = 0, SE: usize = 0, SG: usize = 0, STT: usize = 0;
let EEcap: i32 = 0, BENTcap: i32 = 0, stamp: i32 = 0;

const PGX = 0, PGY = 1, PITERS = 3, PSKIN = 4, PADJ = 5, PDMAX = 6, PMAXC = 7, PVMAX = 8, PVPOST = 9, PLIN = 10, PCELL = 11, PFLAST = 12, PIEVERY = 13, PFEVERY = 14, PIONCE = 15, PNB = 16, PGA = 18, PGB = 19, PGI = 20, PGTX = 21, PGTY = 22, PGK = 23, PNC = 25, PDIRTY = 28;

@inline function lf(a: usize, i: i32): f64 { return load<f64>(a + ((<usize>i) << 3)); }
@inline function sf(a: usize, i: i32, v: f64): void { store<f64>(a + ((<usize>i) << 3), v); }
@inline function li(a: usize, i: i32): i32 { return load<i32>(a + ((<usize>i) << 2)); }
@inline function si(a: usize, i: i32, v: i32): void { store<i32>(a + ((<usize>i) << 2), v); }
@inline function sq(a: f64, b: f64): f64 { return Math.sqrt(a * a + b * b); }

function a8(k: i32, n: i32): usize { const a = curO; store<i32>(256 + ((<usize>k) << 2), <i32>a); curO += (<usize>n) << 3; return a; }
function a4(k: i32, n: i32): usize { const a = curO; store<i32>(256 + ((<usize>k) << 2), <i32>a); curO += ((((<usize>n) << 2) + 7) & ~7); return a; }

export function init(maxP: i32, maxB: i32, maxC: i32): i32 {
  MP = maxP; MB = maxB; MC = maxC; curO = 4096;
  P = a8(0, 64); X = a8(1, maxP); Y = a8(2, maxP); PX = a8(3, maxP); PY = a8(4, maxP); VX = a8(5, maxP); VY = a8(6, maxP); W = a8(7, maxP); RX = a8(8, maxP); RY = a8(9, maxP); LAM = a8(10, maxP); RL = a8(11, maxP);
  BID = a4(12, maxP); NXT = a4(13, maxP); PRV = a4(14, maxP);
  CP = a4(15, maxC); CE = a4(16, maxC); CT = a8(17, maxC); CL = a8(18, maxC); CVN = a8(19, maxC); CFX = a8(20, maxC); CFY = a8(21, maxC);
  EDGEC = a8(22, maxB); AREAC = a8(23, maxB); BETA = a8(24, maxB); DAMP = a8(25, maxB); FRIC = a8(26, maxB); REST = a8(27, maxB); AREA0 = a8(28, maxB); INFL = a8(29, maxB); GSC = a8(30, maxB); LA = a8(31, maxB);
  BB = a8(32, maxB * 4); FC = a8(33, maxB * 4); KP = a8(34, maxB * 3);
  START = a4(35, maxB); COUNT = a4(36, maxB); KIND = a4(37, maxB); ALIVE = a4(38, maxB); ASLEEP = a4(39, maxB); MARK = a4(40, maxB); SK = a4(41, maxB); CC = a4(42, maxB * 4);
  BS = a4(43, 4097); BFILL = a4(44, 4096); BENTcap = maxB * 32; BENT = a4(45, BENTcap); SOFTL = a4(46, maxB);
  ES = a4(47, 8193); PS = a4(48, 8193); EEcap = maxP * 8; EE = a4(49, EEcap); PE = a4(50, maxP * 2); FE = a4(51, 8192); FP = a4(52, 8192);
  DC = a8(59, maxB * 3); AXP = a8(60, maxP); AYP = a8(61, maxP); ABE = a8(62, maxB); ADA = a8(63, maxB); GX = a8(53, 4096); GY = a8(54, 4096); SB = a4(55, 24); SE = a4(56, 24); SG = a8(57, 24); STT = a8(58, 24);
  const pages = <i32>((curO + 65535) >> 16); const have = memory.size(); if (pages > have) memory.grow(pages - have);
  memory.fill(4096, 0, curO - 4096);
  return <i32>curO;
}

/* ---------- contactos: agregar ---------- */
let nc: i32 = 0;
function addContact(p: i32, a: i32, t: f64): void {
  if (nc >= MC) return;
  const c = li(NXT, a), ex = lf(X, c) - lf(X, a), ey = lf(Y, c) - lf(Y, a); let L = sq(ex, ey); if (L == 0) L = 1;
  const nx = ey / L, ny = -ex / L;
  si(CP, nc, p); si(CE, nc, a); sf(CT, nc, t);
  sf(CVN, nc, (lf(VX, p) - ((1 - t) * lf(VX, a) + t * lf(VX, c))) * nx + (lf(VY, p) - ((1 - t) * lf(VY, a) + t * lf(VY, c))) * ny);
  nc++;
}

// partícula p contra todas las aristas del cuerpo B: la de menor |gap| (lado correcto en paredes finas)
function pe(p: i32, B: i32, tol: f64): void {
  const pxx = lf(X, p), pyy = lf(Y, p), dMax = lf(P, PDMAX); let best: i32 = -1, bg: f64 = 1e18, bt: f64 = 0;
  const s = li(START, B), n = li(COUNT, B);
  for (let k = 0; k < n; k++) {
    const a = s + k, c = li(NXT, a), ex = lf(X, c) - lf(X, a), ey = lf(Y, c) - lf(Y, a), L2 = ex * ex + ey * ey; if (L2 < 1e-14) continue;
    const dxp = pxx - lf(X, a), dyp = pyy - lf(Y, a), t = (dxp * ex + dyp * ey) / L2; if (t < -0.05 || t > 1.05) continue;
    const gap = (dxp * ey - dyp * ex) / Math.sqrt(L2), ag = gap < 0 ? -gap : gap; if (ag > dMax || ag >= bg) continue;
    bg = ag; best = a; bt = t < 0 ? 0 : (t > 1 ? 1 : t);
  }
  if (best >= 0) {
    const c = li(NXT, best), ex = lf(X, c) - lf(X, best), ey = lf(Y, c) - lf(Y, best), gap = ((pxx - lf(X, best)) * ey - (pyy - lf(Y, best)) * ex) / sq(ex, ey);
    if (gap < tol) addContact(p, best, bt);
  }
}

function bbox(b: i32): void {
  const s = li(START, b), n = li(COUNT, b); let x0: f64 = 1e18, y0: f64 = 1e18, x1: f64 = -1e18, y1: f64 = -1e18;
  for (let k = 0; k < n; k++) { const px = lf(X, s + k), py = lf(Y, s + k); if (px < x0) x0 = px; if (px > x1) x1 = px; if (py < y0) y0 = py; if (py > y1) y1 = py; }
  sf(BB, b * 4, x0); sf(BB, b * 4 + 1, y0); sf(BB, b * 4 + 2, x1); sf(BB, b * 4 + 3, y1);
}

let sEdgeN: i32 = 0;
const SMASK: i32 = 8191;
@inline function shash(cx: i32, cy: i32): i32 { return ((cx * 92837111) ^ (cy * 689287499)) & SMASK; }

function buildSolidGrid(nb: i32): void {
  const cs = lf(P, PCELL), inv = 1.0 / cs, mg = 0.12;
  memory.fill(ES, 0, 8193 * 4); memory.fill(PS, 0, 8193 * 4);
  let te: i32 = 0, tp: i32 = 0, ne: i32 = 0;
  for (let b = 0; b < nb; b++) { if (!li(ALIVE, b) || li(KIND, b) == 0) continue; const s = li(START, b), n = li(COUNT, b);
    for (let k = 0; k < n; k++) { const a = s + k, c = li(NXT, a); ne++;
      const ax = lf(X, a), ay = lf(Y, a), cx_ = lf(X, c), cy_ = lf(Y, c);
      const x0 = <i32>Math.floor((Math.min(ax, cx_) - mg) * inv), x1 = <i32>Math.floor((Math.max(ax, cx_) + mg) * inv), y0 = <i32>Math.floor((Math.min(ay, cy_) - mg) * inv), y1 = <i32>Math.floor((Math.max(ay, cy_) + mg) * inv);
      for (let cx = x0; cx <= x1; cx++) for (let cy = y0; cy <= y1; cy++) { const h = shash(cx, cy) + 1; si(ES, h, li(ES, h) + 1); te++; }
      const hp = shash(<i32>Math.floor(ax * inv), <i32>Math.floor(ay * inv)) + 1; si(PS, hp, li(PS, hp) + 1); tp++; } }
  sEdgeN = ne; if (te > EEcap) { sEdgeN = 0; return; }
  for (let i = 0; i < 8192; i++) { si(ES, i + 1, li(ES, i + 1) + li(ES, i)); si(PS, i + 1, li(PS, i + 1) + li(PS, i)); }
  for (let i = 0; i < 8192; i++) { si(FE, i, li(ES, i)); si(FP, i, li(PS, i)); }
  for (let b = 0; b < nb; b++) { if (!li(ALIVE, b) || li(KIND, b) == 0) continue; const s = li(START, b), n = li(COUNT, b);
    for (let k = 0; k < n; k++) { const a = s + k, c = li(NXT, a);
      const ax = lf(X, a), ay = lf(Y, a), cx_ = lf(X, c), cy_ = lf(Y, c);
      const x0 = <i32>Math.floor((Math.min(ax, cx_) - mg) * inv), x1 = <i32>Math.floor((Math.max(ax, cx_) + mg) * inv), y0 = <i32>Math.floor((Math.min(ay, cy_) - mg) * inv), y1 = <i32>Math.floor((Math.max(ay, cy_) + mg) * inv);
      for (let cx = x0; cx <= x1; cx++) for (let cy = y0; cy <= y1; cy++) { const h = shash(cx, cy); const q = li(FE, h); si(EE, q, a); si(FE, h, q + 1); }
      const hp = shash(<i32>Math.floor(ax * inv), <i32>Math.floor(ay * inv)); const q = li(FP, hp); si(PE, q, a); si(FP, hp, q + 1); } }
}

function detect(nb: i32, anyKin: bool): void {
  const tol = Math.max(lf(P, PSKIN), lf(P, PADJ)); nc = 0;
  let ns: i32 = 0;
  for (let b = 0; b < nb; b++) { if (!li(ALIVE, b) || li(KIND, b) != 0) continue; si(SOFTL, ns, b); si(SK, b, ns); ns++; bbox(b); }
  if (lf(P, PDIRTY) != 0 || anyKin) { buildSolidGrid(nb); sf(P, PDIRTY, 0); }
  // (1) pares blandos por rejilla de cuerpos
  const TS: i32 = 4096, mask: i32 = TS - 1, inv: f64 = 0.5;
  memory.fill(BS, 0, 4097 * 4);
  let tot: i32 = 0;
  for (let q = 0; q < ns; q++) { const b = li(SOFTL, q);
    const c0 = <i32>Math.floor((lf(BB, b * 4) - tol) * inv), c1 = <i32>Math.floor((lf(BB, b * 4 + 2) + tol) * inv), r0 = <i32>Math.floor((lf(BB, b * 4 + 1) - tol) * inv), r1 = <i32>Math.floor((lf(BB, b * 4 + 3) + tol) * inv);
    si(CC, b * 4, c0); si(CC, b * 4 + 1, c1); si(CC, b * 4 + 2, r0); si(CC, b * 4 + 3, r1);
    for (let cx = c0; cx <= c1; cx++) for (let cy = r0; cy <= r1; cy++) { const h = (((cx * 92837111) ^ (cy * 689287499)) & mask) + 1; si(BS, h, li(BS, h) + 1); tot++; } }
  if (tot <= BENTcap) {
    for (let i = 0; i < TS; i++) si(BS, i + 1, li(BS, i + 1) + li(BS, i));
    for (let i = 0; i < TS; i++) si(BFILL, i, li(BS, i));
    for (let q = 0; q < ns; q++) { const b = li(SOFTL, q); const c0 = li(CC, b * 4), c1 = li(CC, b * 4 + 1), r0 = li(CC, b * 4 + 2), r1 = li(CC, b * 4 + 3);
      for (let cx = c0; cx <= c1; cx++) for (let cy = r0; cy <= r1; cy++) { const h = ((cx * 92837111) ^ (cy * 689287499)) & mask; const f = li(BFILL, h); si(BENT, f, q); si(BFILL, h, f + 1); } }
    for (let k = 0; k < ns; k++) { const A = li(SOFTL, k); stamp++;
      const c0 = li(CC, A * 4), c1 = li(CC, A * 4 + 1), r0 = li(CC, A * 4 + 2), r1 = li(CC, A * 4 + 3);
      for (let cx = c0; cx <= c1; cx++) for (let cy = r0; cy <= r1; cy++) { const h = ((cx * 92837111) ^ (cy * 689287499)) & mask;
        for (let q = li(BS, h), qe = li(BS, h + 1); q < qe; q++) { const j = li(BENT, q); if (j <= k) continue; const B = li(SOFTL, j); if (li(MARK, B) == stamp) continue; si(MARK, B, stamp);
          const a0 = lf(BB, A * 4), a1 = lf(BB, A * 4 + 1), a2 = lf(BB, A * 4 + 2), a3 = lf(BB, A * 4 + 3), b0 = lf(BB, B * 4), b1 = lf(BB, B * 4 + 1), b2 = lf(BB, B * 4 + 2), b3 = lf(BB, B * 4 + 3);
          if (a0 > b2 + tol || b0 > a2 + tol || a1 > b3 + tol || b1 > a3 + tol) continue;
          const x0 = Math.max(a0, b0) - tol, x1 = Math.min(a2, b2) + tol, y0 = Math.max(a1, b1) - tol, y1 = Math.min(a3, b3) + tol;
          const sA = li(START, A), nA = li(COUNT, A), sB = li(START, B), nB = li(COUNT, B);
          for (let i = 0; i < nA; i++) { const p = sA + i, px = lf(X, p), py = lf(Y, p); if (px >= x0 && px <= x1 && py >= y0 && py <= y1) pe(p, B, tol); }
          for (let i = 0; i < nB; i++) { const p = sB + i, px = lf(X, p), py = lf(Y, p); if (px >= x0 && px <= x1 && py >= y0 && py <= y1) pe(p, A, tol); } } } }
  }
  // (2) y (3) contra sólidos
  if (sEdgeN > 0) {
    const sinv = 1.0 / lf(P, PCELL), dMax = lf(P, PDMAX);
    for (let q0 = 0; q0 < ns; q0++) { const A = li(SOFTL, q0); const sA = li(START, A), nA = li(COUNT, A);
      for (let i = 0; i < nA; i++) { const p = sA + i, pxx = lf(X, p), pyy = lf(Y, p); const h = shash(<i32>Math.floor(pxx * sinv), <i32>Math.floor(pyy * sinv)); let nslot: i32 = 0;
        for (let q = li(ES, h), qe = li(ES, h + 1); q < qe; q++) { const a = li(EE, q), c = li(NXT, a), ex = lf(X, c) - lf(X, a), ey = lf(Y, c) - lf(Y, a), L2 = ex * ex + ey * ey; if (L2 < 1e-14) continue;
          const dxp = pxx - lf(X, a), dyp = pyy - lf(Y, a), t = (dxp * ex + dyp * ey) / L2; if (t < -0.05 || t > 1.05) continue;
          const gap = (dxp * ey - dyp * ex) / Math.sqrt(L2); const ag = gap < 0 ? -gap : gap; if (ag > dMax) continue; const bi = li(BID, a);
          let slot: i32 = -1; for (let z = 0; z < nslot; z++) if (li(SB, z) == bi) { slot = z; break; }
          const tc = t < 0 ? 0 : (t > 1 ? 1 : t);
          if (slot < 0) { if (nslot >= 24) continue; slot = nslot++; si(SB, slot, bi); si(SE, slot, a); sf(SG, slot, gap); sf(STT, slot, tc); }
          else { const og = lf(SG, slot); if (ag < (og < 0 ? -og : og)) { si(SE, slot, a); sf(SG, slot, gap); sf(STT, slot, tc); } } }
        for (let z = 0; z < nslot; z++) if (lf(SG, z) < tol) addContact(p, li(SE, z), lf(STT, z)); }
      const a0 = lf(BB, A * 4), a1 = lf(BB, A * 4 + 1), a2 = lf(BB, A * 4 + 2), a3 = lf(BB, A * 4 + 3);
      const c0 = <i32>Math.floor((a0 - tol) * sinv), c1 = <i32>Math.floor((a2 + tol) * sinv), r0 = <i32>Math.floor((a1 - tol) * sinv), r1 = <i32>Math.floor((a3 + tol) * sinv);
      for (let cx = c0; cx <= c1; cx++) for (let cy = r0; cy <= r1; cy++) { const h = shash(cx, cy);
        for (let q = li(PS, h), qe = li(PS, h + 1); q < qe; q++) { const p = li(PE, q); const px = lf(X, p), py = lf(Y, p);
          if (px < a0 - tol || px > a2 + tol || py < a1 - tol || py > a3 + tol) continue;
          if (<i32>Math.floor(px * sinv) != cx || <i32>Math.floor(py * sinv) != cy) continue; pe(p, A, tol); } } }
  }
}

/* ---------- constraints internos ---------- */
function solveBody(b: i32, h2: f64, it: i32): void {
  const s = li(START, b), N = li(COUNT, b), ae = lf(EDGEC, b) / h2;
  // aristas (anillo contiguo: s..s+N-1); se acarrean las coordenadas del vértice compartido
  if ((it & 1) == 0) {
    let xi = lf(X, s), yi = lf(Y, s);
    for (let k = 0; k < N; k++) {
      const i = s + k, j = k == N - 1 ? s : i + 1; const xj = lf(X, j), yj = lf(Y, j);
      const dx = xj - xi, dy = yj - yi, L = sq(dx, dy);
      if (L < 1e-12) { xi = xj; yi = yj; continue; }
      const wi = lf(W, i), wj = lf(W, j), lam = lf(LAM, i), dl = (L - lf(RL, i) + ae * lam) / -(wi + wj + ae); sf(LAM, i, lam + dl);
      const f = dl / L, ax = f * dx, ay = f * dy; const nxi = xi - wi * ax, nyi = yi - wi * ay, nxj = xj + wj * ax, nyj = yj + wj * ay;
      sf(X, i, nxi); sf(Y, i, nyi); sf(X, j, nxj); sf(Y, j, nyj); xi = nxj; yi = nyj;
    }
  } else {
    for (let k = N - 1; k >= 0; k--) {
      const i = s + k, j = k == N - 1 ? s : i + 1; const xi = lf(X, i), yi = lf(Y, i), xj = lf(X, j), yj = lf(Y, j);
      const dx = xj - xi, dy = yj - yi, L = sq(dx, dy); if (L < 1e-12) continue;
      const wi = lf(W, i), wj = lf(W, j), lam = lf(LAM, i), dl = (L - lf(RL, i) + ae * lam) / -(wi + wj + ae); sf(LAM, i, lam + dl);
      const f = dl / L, ax = f * dx, ay = f * dy; sf(X, i, xi - wi * ax); sf(Y, i, yi - wi * ay); sf(X, j, xj + wj * ax); sf(Y, j, yj + wj * ay);
    }
  }
  if (lf(AREAC, b) < 1e8) {
  const aa = lf(AREAC, b) / h2; let A: f64 = 0;
  for (let k = 0; k < N; k++) { const i = s + k, j = li(NXT, i); A += lf(X, i) * lf(Y, j) - lf(X, j) * lf(Y, i); } A *= 0.5;
  let den = aa;
  for (let k = 0; k < N; k++) { const i = s + k; const gx = 0.5 * (lf(Y, li(NXT, i)) - lf(Y, li(PRV, i))), gy = 0.5 * (lf(X, li(PRV, i)) - lf(X, li(NXT, i))); sf(GX, k, gx); sf(GY, k, gy); den += lf(W, i) * (gx * gx + gy * gy); }
  if (den > 1e-12) { const dl = (-(A - lf(AREA0, b) * lf(INFL, b)) - aa * lf(LA, b)) / den; sf(LA, b, lf(LA, b) + dl);
    for (let k = 0; k < N; k++) { const i = s + k; sf(X, i, lf(X, i) + lf(W, i) * dl * lf(GX, k)); sf(Y, i, lf(Y, i) + lf(W, i) * dl * lf(GY, k)); } }
  }
  const beta = lf(BETA, b);
  if (beta > 0) {
    let cx: f64 = 0, cy: f64 = 0; for (let k = 0; k < N; k++) { cx += lf(X, s + k); cy += lf(Y, s + k); } cx /= <f64>N; cy /= <f64>N;
    let sn: f64 = 0, cs: f64 = 0; for (let k = 0; k < N; k++) { const i = s + k, qx = lf(RX, i), qy = lf(RY, i), ax = lf(X, i) - cx, ay = lf(Y, i) - cy; cs += qx * ax + qy * ay; sn += qx * ay - qy * ax; }
    let L = sq(cs, sn); if (L == 0) L = 1; cs /= L; sn /= L;
    for (let k = 0; k < N; k++) { const i = s + k, qx = lf(RX, i), qy = lf(RY, i); sf(X, i, lf(X, i) + beta * (cx + cs * qx - sn * qy - lf(X, i))); sf(Y, i, lf(Y, i) + beta * (cy + sn * qx + cs * qy - lf(Y, i))); }
  }
  const ab = lf(ABE, b);
  if (ab > 0) { const ad = lf(ADA, b); for (let k = 0; k < N; k++) { const i = s + k; let nx = lf(X, i) + ab * (lf(AXP, i) - lf(X, i)), ny = lf(Y, i) + ab * (lf(AYP, i) - lf(Y, i)); nx -= ad * (nx - lf(PX, i)); ny -= ad * (ny - lf(PY, i)); sf(X, i, nx); sf(Y, i, ny); } }
}

function solveGrab(): void {
  const b = <i32>lf(P, PGB), i = <i32>lf(P, PGI); if (!li(ALIVE, b)) return;
  const dx = lf(P, PGTX) - lf(X, i), dy = lf(P, PGTY) - lf(Y, i), k = lf(P, PGK), s = li(START, b), n = li(COUNT, b);
  for (let q = 0; q < n; q++) { const j = s + q; const f = j == i ? k : k * 0.35; sf(X, j, lf(X, j) + dx * f); sf(Y, j, lf(Y, j) + dy * f); }
}

function solveContacts(): void {
  const skin = lf(P, PSKIN), maxCorr = lf(P, PMAXC);
  for (let k = 0; k < nc; k++) {
    const p = li(CP, k), a = li(CE, k), c = li(NXT, a), t = lf(CT, k), wp = lf(W, p), wa = lf(W, a), wc = lf(W, c), s0 = 1 - t;
    const ws = wp + s0 * s0 * wa + t * t * wc; if (ws == 0) continue;
    const ex = lf(X, c) - lf(X, a), ey = lf(Y, c) - lf(Y, a), L = sq(ex, ey); if (L < 1e-12) continue; const nx = ey / L, ny = -ex / L;
    const qx = lf(X, a) + t * ex, qy = lf(Y, a) + t * ey, C = (lf(X, p) - qx) * nx + (lf(Y, p) - qy) * ny - skin; if (C >= 0) continue;
    const l = Math.min(-C, maxCorr) / ws;
    sf(X, p, lf(X, p) + wp * l * nx); sf(Y, p, lf(Y, p) + wp * l * ny); sf(X, a, lf(X, a) - s0 * wa * l * nx); sf(Y, a, lf(Y, a) - s0 * wa * l * ny); sf(X, c, lf(X, c) - t * wc * l * nx); sf(Y, c, lf(Y, c) - t * wc * l * ny);
    sf(CL, k, lf(CL, k) + l);
  }
}

function frictionPrep(nb: i32): void {
  for (let b = 0; b < nb; b++) { if (!li(ALIVE, b) || li(KIND, b) != 0 || li(ASLEEP, b)) continue; const s = li(START, b), N = li(COUNT, b);
    let cx: f64 = 0, cy: f64 = 0; for (let k = 0; k < N; k++) { cx += lf(X, s + k); cy += lf(Y, s + k); } cx /= <f64>N; cy /= <f64>N;
    let I: f64 = 0; for (let k = 0; k < N; k++) { const dx = lf(X, s + k) - cx, dy = lf(Y, s + k) - cy; I += dx * dx + dy * dy; }
    const mp = 1.0 / lf(W, s); sf(FC, b * 4, cx); sf(FC, b * 4 + 1, cy); sf(FC, b * 4 + 2, <f64>N * mp); sf(FC, b * 4 + 3, I * mp + 1e-9); }
}

function friction(): void {
  const nb = <i32>lf(P, PNB); memory.fill(DC, 0, <usize>nb * 24);
  for (let k = 0; k < nc; k++) {
    const jn = lf(CL, k); if (jn <= 0) continue;
    const p = li(CP, k), a = li(CE, k), c = li(NXT, a), t = lf(CT, k), s0 = 1 - t, A = li(BID, p), B = li(BID, a);
    const aM = li(KIND, A) == 0 && !li(ASLEEP, A), bM = li(KIND, B) == 0 && !li(ASLEEP, B); if (!aM && !bM) continue;
    const ex = lf(X, c) - lf(X, a), ey = lf(Y, c) - lf(Y, a), L = sq(ex, ey); if (L < 1e-12) continue; const nx = ey / L, ny = -ex / L;
    const qx = lf(X, a) + t * ex, qy = lf(Y, a) + t * ey, pxx = lf(X, p), pyy = lf(Y, p);
    let dx = (pxx - lf(PX, p)) - (s0 * (lf(X, a) - lf(PX, a)) + t * (lf(X, c) - lf(PX, c))), dy = (pyy - lf(PY, p)) - (s0 * (lf(Y, a) - lf(PY, a)) + t * (lf(Y, c) - lf(PY, c)));
    let rAx: f64 = 0, rAy: f64 = 0, rBx: f64 = 0, rBy: f64 = 0;
    if (aM) { rAx = pxx - lf(FC, A * 4); rAy = pyy - lf(FC, A * 4 + 1); dx += lf(DC, A * 3) - lf(DC, A * 3 + 2) * rAy; dy += lf(DC, A * 3 + 1) + lf(DC, A * 3 + 2) * rAx; }   // desplazamiento rígido ya acumulado en este pase
    if (bM) { rBx = qx - lf(FC, B * 4); rBy = qy - lf(FC, B * 4 + 1); dx -= lf(DC, B * 3) - lf(DC, B * 3 + 2) * rBy; dy -= lf(DC, B * 3 + 1) + lf(DC, B * 3 + 2) * rBx; }
    const dn = dx * nx + dy * ny, tx = dx - dn * nx, ty = dy - dn * ny, m = sq(tx, ty); if (m < 1e-14) continue;
    const ux = tx / m, uy = ty / m;
    let wE: f64 = 0;
    if (aM) { const cr = rAx * uy - rAy * ux; wE += 1.0 / lf(FC, A * 4 + 2) + cr * cr / lf(FC, A * 4 + 3); }
    if (bM) { const cr = rBx * uy - rBy * ux; wE += 1.0 / lf(FC, B * 4 + 2) + cr * cr / lf(FC, B * 4 + 3); }
    const mu = Math.sqrt(lf(FRIC, A) * lf(FRIC, B));
    let Fx = lf(CFX, k) - tx / wE, Fy = lf(CFY, k) - ty / wE; const Fm = sq(Fx, Fy), capS = mu * jn;
    if (Fm > capS) { const cap = 0.9 * capS; Fx *= cap / Fm; Fy *= cap / Fm; }
    const ix = Fx - lf(CFX, k), iy = Fy - lf(CFY, k); sf(CFX, k, Fx); sf(CFY, k, Fy);
    if (aM) { sf(DC, A * 3, lf(DC, A * 3) + ix / lf(FC, A * 4 + 2)); sf(DC, A * 3 + 1, lf(DC, A * 3 + 1) + iy / lf(FC, A * 4 + 2)); sf(DC, A * 3 + 2, lf(DC, A * 3 + 2) + (rAx * iy - rAy * ix) / lf(FC, A * 4 + 3)); }
    if (bM) { sf(DC, B * 3, lf(DC, B * 3) - ix / lf(FC, B * 4 + 2)); sf(DC, B * 3 + 1, lf(DC, B * 3 + 1) - iy / lf(FC, B * 4 + 2)); sf(DC, B * 3 + 2, lf(DC, B * 3 + 2) - (rBx * iy - rBy * ix) / lf(FC, B * 4 + 3)); }
  }
  for (let b = 0; b < nb; b++) { const dcx = lf(DC, b * 3), dcy = lf(DC, b * 3 + 1), dth = lf(DC, b * 3 + 2); if (dcx == 0 && dcy == 0 && dth == 0) continue;
    const s = li(START, b), n = li(COUNT, b), fx = lf(FC, b * 4), fy = lf(FC, b * 4 + 1);
    for (let q = 0; q < n; q++) { const i = s + q; const xi = lf(X, i), yi = lf(Y, i); sf(X, i, xi + dcx - dth * (yi - fy)); sf(Y, i, yi + dcy + dth * (xi - fx)); } }
}

function dampBody(b: i32, h: f64): void {
  const s = li(START, b), N = li(COUNT, b), kd = Math.min(1.0, lf(DAMP, b) * h); if (kd <= 0) return;
  let vcx: f64 = 0, vcy: f64 = 0, cx: f64 = 0, cy: f64 = 0; for (let k = 0; k < N; k++) { vcx += lf(VX, s + k); vcy += lf(VY, s + k); cx += lf(X, s + k); cy += lf(Y, s + k); }
  const fn = <f64>N; vcx /= fn; vcy /= fn; cx /= fn; cy /= fn;
  let L: f64 = 0, I: f64 = 0; for (let k = 0; k < N; k++) { const rx = lf(X, s + k) - cx, ry = lf(Y, s + k) - cy; L += rx * (lf(VY, s + k) - vcy) - ry * (lf(VX, s + k) - vcx); I += rx * rx + ry * ry; }
  const om = I > 1e-12 ? L / I : 0;
  for (let k = 0; k < N; k++) { const i = s + k, rx = lf(X, i) - cx, ry = lf(Y, i) - cy, ux = vcx - om * ry, uy = vcy + om * rx; sf(VX, i, lf(VX, i) - (lf(VX, i) - ux) * kd); sf(VY, i, lf(VY, i) - (lf(VY, i) - uy) * kd); }
}

function restitution(): void {
  for (let k = 0; k < nc; k++) {
    const v0 = lf(CVN, k); if (v0 > -2 || lf(CL, k) <= 0) continue;
    const p = li(CP, k), a = li(CE, k), c = li(NXT, a), t = lf(CT, k), wp = lf(W, p), wa = lf(W, a), wc = lf(W, c), s0 = 1 - t, ws = wp + s0 * s0 * wa + t * t * wc; if (ws == 0) continue;
    const e = Math.max(lf(REST, li(BID, p)), lf(REST, li(BID, a))); if (e <= 0) continue;
    const ex = lf(X, c) - lf(X, a), ey = lf(Y, c) - lf(Y, a); let L = sq(ex, ey); if (L == 0) L = 1; const nx = ey / L, ny = -ex / L;
    const vn = (lf(VX, p) - (s0 * lf(VX, a) + t * lf(VX, c))) * nx + (lf(VY, p) - (s0 * lf(VY, a) + t * lf(VY, c))) * ny, want = -e * v0; if (vn >= want) continue;
    const j = (want - vn) / ws;
    sf(VX, p, lf(VX, p) + wp * j * nx); sf(VY, p, lf(VY, p) + wp * j * ny); sf(VX, a, lf(VX, a) - s0 * wa * j * nx); sf(VY, a, lf(VY, a) - s0 * wa * j * ny); sf(VX, c, lf(VX, c) - t * wc * j * nx); sf(VY, c, lf(VY, c) - t * wc * j * ny);
  }
}

/* ---------- un subpaso completo ---------- */
export function substep(h: f64): void {
  const nb = <i32>lf(P, PNB), gx = lf(P, PGX), gy = lf(P, PGY), vmax = lf(P, PVMAX), ld0 = Math.max(0.0, 1.0 - lf(P, PLIN) * h), vm2 = vmax * vmax;
  let anyKin = false;
  for (let b = 0; b < nb; b++) { if (!li(ALIVE, b)) continue; const kind = li(KIND, b), s = li(START, b), n = li(COUNT, b);
    if (kind == 2) { anyKin = true; const ang = lf(KP, b * 3 + 2), c = Math.cos(ang), sn = Math.sin(ang), kx = lf(KP, b * 3), ky = lf(KP, b * 3 + 1), ih = 1.0 / h;
      for (let k = 0; k < n; k++) { const i = s + k; sf(PX, i, lf(X, i)); sf(PY, i, lf(Y, i)); const nx = kx + c * lf(RX, i) - sn * lf(RY, i), ny = ky + sn * lf(RX, i) + c * lf(RY, i); sf(X, i, nx); sf(Y, i, ny); sf(VX, i, (nx - lf(PX, i)) * ih); sf(VY, i, (ny - lf(PY, i)) * ih); } }
    else if (kind == 0 && !li(ASLEEP, b)) { const gs = lf(GSC, b);
      for (let k = 0; k < n; k++) { const i = s + k; sf(PX, i, lf(X, i)); sf(PY, i, lf(Y, i));
        let ux = (lf(VX, i) + gx * gs * h) * ld0, uy = (lf(VY, i) + gy * gs * h) * ld0; const sp2 = ux * ux + uy * uy; if (sp2 > vm2) { const f = vmax / Math.sqrt(sp2); ux *= f; uy *= f; }
        sf(VX, i, ux); sf(VY, i, uy); sf(X, i, lf(X, i) + ux * h); sf(Y, i, lf(Y, i) + uy * h); sf(LAM, i, 0); }
      sf(LA, b, 0); } }
  detect(nb, anyKin);
  for (let k = 0; k < nc; k++) { sf(CL, k, 0); sf(CFX, k, 0); sf(CFY, k, 0); }
  frictionPrep(nb);
  const h2 = h * h, iters = <i32>lf(P, PITERS), iev = <i32>lf(P, PIEVERY), fev = <i32>lf(P, PFEVERY), ionce = lf(P, PIONCE) != 0, flast = lf(P, PFLAST) != 0, grab = lf(P, PGA) != 0;
  for (let it = 0; it < iters; it++) {
    if (it % iev == 0 && (it == 0 || !ionce)) for (let b = 0; b < nb; b++) { if (li(ALIVE, b) && li(KIND, b) == 0 && !li(ASLEEP, b)) solveBody(b, h2, it); }
    if (grab) solveGrab();
    solveContacts();
    if ((!flast || it == iters - 1) && ((iters - 1 - it) % fev == 0)) friction();
  }
  const ih = 1.0 / h, vpost = lf(P, PVPOST);
  for (let b = 0; b < nb; b++) { if (!li(ALIVE, b) || li(KIND, b) != 0 || li(ASLEEP, b)) continue; const s = li(START, b), n = li(COUNT, b);
    for (let k = 0; k < n; k++) { const i = s + k; let ux = (lf(X, i) - lf(PX, i)) * ih, uy = (lf(Y, i) - lf(PY, i)) * ih; const sp = sq(ux, uy); if (sp > vpost) { ux *= vpost / sp; uy *= vpost / sp; } sf(VX, i, ux); sf(VY, i, uy); }
    dampBody(b, h); }
  restitution();
  sf(P, PNC, <f64>nc);
}
