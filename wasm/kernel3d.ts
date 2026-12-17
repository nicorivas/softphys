// SoftPhys 3D kernel (AssemblyScript → WASM). Mismo algoritmo que engine3d.js. JS reparte la memoria y escribe la tabla de punteros en 256 (i32).
@inline function lf(a: usize, i: i32): f64 { return load<f64>(a + ((<usize>i) << 3)); }
@inline function sf(a: usize, i: i32, v: f64): void { store<f64>(a + ((<usize>i) << 3), v); }
@inline function li(a: usize, i: i32): i32 { return load<i32>(a + ((<usize>i) << 2)); }
@inline function si(a: usize, i: i32, v: i32): void { store<i32>(a + ((<usize>i) << 2), v); }
@inline function ptr(k: i32): usize { return <usize>load<i32>(256 + ((<usize>k) << 2)); }

let X: usize = 0, Y: usize = 0, Z: usize = 0, PX: usize = 0, PY: usize = 0, PZ: usize = 0, VX: usize = 0, VY: usize = 0, VZ: usize = 0, W: usize = 0, RAD: usize = 0, QX: usize = 0, QY: usize = 0, QZ: usize = 0, ELAM: usize = 0;
let BID: usize = 0, EI: usize = 0, EJ: usize = 0, ER: usize = 0;
let CI: usize = 0, CJ: usize = 0, CNX: usize = 0, CNY: usize = 0, CNZ: usize = 0, CD: usize = 0, CL: usize = 0, CFX: usize = 0, CFY: usize = 0, CFZ: usize = 0;
let CS: usize = 0, CF: usize = 0, ORDER: usize = 0, PCELL: usize = 0;
let BSTART: usize = 0, BCOUNT: usize = 0, BALIVE: usize = 0, BASLEEP: usize = 0, BES: usize = 0, BNE: usize = 0;
let BRS: usize = 0, BINFL: usize = 0, BEDGEC: usize = 0, BPRESSC: usize = 0, BBETA: usize = 0, BDAMP: usize = 0, BFRIC: usize = 0, BLA: usize = 0, BQR: usize = 0, BFC: usize = 0, BFM: usize = 0, BFI: usize = 0, BDC: usize = 0;
let VI: usize = 0, VJ: usize = 0, BX: usize = 0, BY: usize = 0, BZ: usize = 0, nv: i32 = 0;
let CTYPE: usize = 0, CPAR: usize = 0, HF: usize = 0, UX: usize = 0, UY: usize = 0, UZ: usize = 0, P: usize = 0;
let sdnx: f64 = 0, sdny: f64 = 0, sdnz: f64 = 1;
let nc: i32 = 0;

export function bind(): void {
  X = ptr(0); Y = ptr(1); Z = ptr(2); PX = ptr(3); PY = ptr(4); PZ = ptr(5); VX = ptr(6); VY = ptr(7); VZ = ptr(8); W = ptr(9); RAD = ptr(10); QX = ptr(11); QY = ptr(12); QZ = ptr(13); ELAM = ptr(14);
  BID = ptr(15); EI = ptr(16); EJ = ptr(17); ER = ptr(18);
  CI = ptr(19); CJ = ptr(20); CNX = ptr(21); CNY = ptr(22); CNZ = ptr(23); CD = ptr(24); CL = ptr(25); CFX = ptr(26); CFY = ptr(27); CFZ = ptr(28);
  CS = ptr(29); CF = ptr(30); ORDER = ptr(31); PCELL = ptr(32);
  BSTART = ptr(33); BCOUNT = ptr(34); BALIVE = ptr(35); BASLEEP = ptr(36); BES = ptr(37); BNE = ptr(38);
  BRS = ptr(39); BINFL = ptr(40); BEDGEC = ptr(41); BPRESSC = ptr(42); BBETA = ptr(43); BDAMP = ptr(44); BFRIC = ptr(45); BLA = ptr(46); BQR = ptr(47); BFC = ptr(48); BFM = ptr(49); BFI = ptr(50); BDC = ptr(51);
  CTYPE = ptr(52); CPAR = ptr(53); HF = ptr(54); UX = ptr(55); UY = ptr(56); UZ = ptr(57); P = ptr(58); VI = ptr(59); VJ = ptr(60); BX = ptr(61); BY = ptr(62); BZ = ptr(63);
}
// parámetros P: 0-2 g, 3 iters, 4 skin, 5 adj, 6 maxCorr, 7 vmax, 8 vmaxPost, 9 cell, 10 nBodies, 11 nParticles, 12 nColliders, 13 TS, 15 nc(out), 16 grab activo, 17 cuerpo, 18 idx, 19-21 objetivo, 22 k, 23 ccap

@inline function awake(b: i32): bool { return li(BALIVE, b) != 0 && li(BASLEEP, b) == 0; }

/* ---------- SDF estático ---------- */
function sdf(c: i32, x: f64, y: f64, z: f64): f64 {
  const t = li(CTYPE, c), a = CPAR + ((<usize>c) << 7); // 16 f64 por collider
  let d: f64 = 1e9;
  if (t == 0) { sdnx = lf(a, 0); sdny = lf(a, 1); sdnz = lf(a, 2); d = sdnx * x + sdny * y + sdnz * z - lf(a, 3); }
  else if (t == 1) { const dx = x - lf(a, 0), dy = y - lf(a, 1), dz = z - lf(a, 2); let l = Math.sqrt(dx * dx + dy * dy + dz * dz); if (l == 0) l = 1e-9; d = l - lf(a, 3); sdnx = dx / l; sdny = dy / l; sdnz = dz / l; }
  else if (t == 2) {
    const ca = lf(a, 6), sa = lf(a, 7), dx = x - lf(a, 0), dy = y - lf(a, 1), lx = dx * ca + dy * sa, ly = -dx * sa + dy * ca, lz = z - lf(a, 2);
    const qx = Math.abs(lx) - lf(a, 3), qy = Math.abs(ly) - lf(a, 4), qz = Math.abs(lz) - lf(a, 5);
    const ox = Math.max(qx, 0.0), oy = Math.max(qy, 0.0), oz = Math.max(qz, 0.0), out = Math.sqrt(ox * ox + oy * oy + oz * oz); let nlx: f64 = 0, nly: f64 = 0, nlz: f64 = 0;
    if (out > 1e-9) { d = out; nlx = ox * (lx < 0 ? -1.0 : 1.0) / out; nly = oy * (ly < 0 ? -1.0 : 1.0) / out; nlz = oz * (lz < 0 ? -1.0 : 1.0) / out; }
    else { const m = Math.max(qx, Math.max(qy, qz)); d = m; if (m == qx) nlx = lx < 0 ? -1.0 : 1.0; else if (m == qy) nly = ly < 0 ? -1.0 : 1.0; else nlz = lz < 0 ? -1.0 : 1.0; }
    sdnx = nlx * ca - nly * sa; sdny = nlx * sa + nly * ca; sdnz = nlz;
  }
  else if (t == 3) {
    const ax = lf(a, 0), ay = lf(a, 1), az = lf(a, 2), abx = lf(a, 3) - ax, aby = lf(a, 4) - ay, abz = lf(a, 5) - az, l2 = abx * abx + aby * aby + abz * abz;
    let u = ((x - ax) * abx + (y - ay) * aby + (z - az) * abz) / l2; u = u < 0 ? 0 : (u > 1 ? 1 : u);
    const dx = x - (ax + u * abx), dy = y - (ay + u * aby), dz = z - (az + u * abz); let l = Math.sqrt(dx * dx + dy * dy + dz * dz); if (l == 0) l = 1e-9; d = l - lf(a, 6); sdnx = dx / l; sdny = dy / l; sdnz = dz / l;
  }
  else {
    const x0 = lf(a, 0), y0 = lf(a, 1), nx = <i32>lf(a, 2), ny = <i32>lf(a, 3), cell = lf(a, 4), off = <i32>lf(a, 5);
    // fuera del dominio se acota al borde (el terreno continúa a la altura del borde): la función queda continua
    const gx = Math.min(Math.max((x - x0) / cell, 0.0), <f64>(nx - 1) - 1e-6), gy = Math.min(Math.max((y - y0) / cell, 0.0), <f64>(ny - 1) - 1e-6), i = <i32>Math.floor(gx), j = <i32>Math.floor(gy);
    const fx = gx - <f64>i, fy = gy - <f64>j, k = off + j * nx + i, h00 = lf(HF, k), h10 = lf(HF, k + 1), h01 = lf(HF, k + nx), h11 = lf(HF, k + nx + 1);
    const hh = h00 * (1 - fx) * (1 - fy) + h10 * fx * (1 - fy) + h01 * (1 - fx) * fy + h11 * fx * fy;
    const hx = ((h10 - h00) * (1 - fy) + (h11 - h01) * fy) / cell, hy = ((h01 - h00) * (1 - fx) + (h11 - h10) * fx) / cell, l = Math.sqrt(1 + hx * hx + hy * hy);
    d = (z - hh) / l; sdnx = -hx / l; sdny = -hy / l; sdnz = 1 / l;
  }
  return d;
}

/* ---------- detección ---------- */
@inline function hcell(cx: i32, cy: i32, cz: i32, mask: i32): i32 { return ((cx * 73856093) ^ (cy * 19349663) ^ (cz * 83492791)) & mask; }

// Lista de candidatos (Verlet): pares dinámicos y estáticos a menos de R + skin + margen. Se reconstruye al inicio de cada paso
// o cuando alguna partícula se movió más de margen/2 desde la última construcción.
function buildCand(): void {
  const n = <i32>lf(P, 11), inv = 1.0 / lf(P, 9), TS = <i32>lf(P, 13), mask = TS - 1, M = lf(P, 26), skinD = lf(P, 4) + lf(P, 5) + M, V = <i32>lf(P, 25), ncol = <i32>lf(P, 12);
  nv = 0; memory.fill(CS, 0, (TS + 1) << 2);
  for (let i = 0; i < n; i++) {
    sf(BX, i, lf(X, i)); sf(BY, i, lf(Y, i)); sf(BZ, i, lf(Z, i));
    if (li(BALIVE, li(BID, i)) == 0) { si(PCELL, i, -1); continue; }
    const h = hcell(<i32>Math.floor(lf(X, i) * inv), <i32>Math.floor(lf(Y, i) * inv), <i32>Math.floor(lf(Z, i) * inv), mask); si(PCELL, i, h); si(CS, h + 1, li(CS, h + 1) + 1);
  }
  for (let i = 0; i < TS; i++) si(CS, i + 1, li(CS, i + 1) + li(CS, i));
  memory.copy(CF, CS, TS << 2);
  for (let i = 0; i < n; i++) { const h = li(PCELL, i); if (h >= 0) { const q = li(CF, h); si(ORDER, q, i); si(CF, h, q + 1); } }
  for (let i = 0; i < n; i++) {
    if (li(PCELL, i) < 0) continue;
    const xi = lf(X, i), yi = lf(Y, i), zi = lf(Z, i), ri = lf(RAD, i), bi = li(BID, i);
    const cx = <i32>Math.floor(xi * inv), cy = <i32>Math.floor(yi * inv), cz = <i32>Math.floor(zi * inv);
    // medio vecindario: la celda propia (j > i) y 13 celdas "hacia adelante"
    for (let o = 0; o < 14; o++) {
      let ox = 0, oy = 0, oz = 0;
      if (o > 0) { const q = o - 1;
        if (q < 9) { oz = 1; oy = (q / 3) - 1; ox = (q % 3) - 1; } else if (q < 12) { oz = 0; oy = 1; ox = (q - 9) - 1; } else { oz = 0; oy = 0; ox = 1; } }
      const h = hcell(cx + ox, cy + oy, cz + oz, mask), own = o == 0;
      for (let q = li(CS, h), qe = li(CS, h + 1); q < qe; q++) {
        const j = li(ORDER, q); if ((own && j <= i) || li(BID, j) == bi) continue;
        const dx = lf(X, j) - xi, dy = lf(Y, j) - yi, dz = lf(Z, j) - zi, R = ri + lf(RAD, j) + skinD;
        if (dx * dx + dy * dy + dz * dz < R * R) { if (nv >= V) continue; si(VI, nv, i); si(VJ, nv, j); nv++; }
      }
    }
  }
  for (let i = 0; i < n; i++) {
    if (li(PCELL, i) < 0) continue;
    const ri = lf(RAD, i) + skinD, xi = lf(X, i), yi = lf(Y, i), zi = lf(Z, i);
    for (let c = 0; c < ncol; c++) { if (sdf(c, xi, yi, zi) < ri) { if (nv >= V) break; si(VI, nv, i); si(VJ, nv, -1 - c); nv++; } }
  }
}

function detect(force: bool): void {
  const n = <i32>lf(P, 11), M = lf(P, 26), lim = 0.25 * M * M; let rebuild = force;
  if (!rebuild) { for (let i = 0; i < n; i++) { const dx = lf(X, i) - lf(BX, i), dy = lf(Y, i) - lf(BY, i), dz = lf(Z, i) - lf(BZ, i); if (dx * dx + dy * dy + dz * dz > lim) { rebuild = true; break; } } }
  if (rebuild) buildCand();
  const skinD = lf(P, 4) + lf(P, 5), C = <i32>lf(P, 23); nc = 0;
  for (let q = 0; q < nv; q++) {
    const i = li(VI, q), j = li(VJ, q);
    if (j >= 0) {
      const dx = lf(X, j) - lf(X, i), dy = lf(Y, j) - lf(Y, i), dz = lf(Z, j) - lf(Z, i), R = lf(RAD, i) + lf(RAD, j) + skinD;
      if (dx * dx + dy * dy + dz * dz < R * R) { if (nc >= C) continue; si(CI, nc, i); si(CJ, nc, j); nc++; }
    } else {
      const xi = lf(X, i), yi = lf(Y, i), zi = lf(Z, i), d = sdf(-1 - j, xi, yi, zi);
      if (d < lf(RAD, i) + skinD) { if (nc >= C) continue; si(CI, nc, i); si(CJ, nc, j); sf(CNX, nc, sdnx); sf(CNY, nc, sdny); sf(CNZ, nc, sdnz); sf(CD, nc, sdnx * xi + sdny * yi + sdnz * zi - d); nc++; }
    }
  }
  sf(P, 15, <f64>nc);
}

/* ---------- constraints internos ---------- */
function solveBody(b: i32, h2: f64): void {
  const s = li(BSTART, b), N = li(BCOUNT, b), ae = lf(BEDGEC, b) / h2, es = li(BES, b), ne = li(BNE, b);
  for (let e = 0; e < ne; e++) {
    const i = s + li(EI, es + e), j = s + li(EJ, es + e), dx = lf(X, j) - lf(X, i), dy = lf(Y, j) - lf(Y, i), dz = lf(Z, j) - lf(Z, i), L = Math.sqrt(dx * dx + dy * dy + dz * dz); if (L < 1e-12) continue;
    const wi = lf(W, i), wj = lf(W, j), k = es + e, C = L - lf(ER, k), dl = (-C - ae * lf(ELAM, k)) / (wi + wj + ae); sf(ELAM, k, lf(ELAM, k) + dl);
    const f = dl / L; sf(X, i, lf(X, i) - wi * f * dx); sf(Y, i, lf(Y, i) - wi * f * dy); sf(Z, i, lf(Z, i) - wi * f * dz); sf(X, j, lf(X, j) + wj * f * dx); sf(Y, j, lf(Y, j) + wj * f * dy); sf(Z, j, lf(Z, j) + wj * f * dz);
  }
  const fN = <f64>N; let cx: f64 = 0, cy: f64 = 0, cz: f64 = 0;
  for (let k = 0; k < N; k++) { cx += lf(X, s + k); cy += lf(Y, s + k); cz += lf(Z, s + k); } cx /= fN; cy /= fN; cz /= fN;
  const ap = lf(BPRESSC, b) / h2; let mr: f64 = 0, mux: f64 = 0, muy: f64 = 0, muz: f64 = 0;
  for (let k = 0; k < N; k++) { const i = s + k, dx = lf(X, i) - cx, dy = lf(Y, i) - cy, dz = lf(Z, i) - cz; let l = Math.sqrt(dx * dx + dy * dy + dz * dz); if (l == 0) l = 1e-9; mr += l; const ux = dx / l, uy = dy / l, uz = dz / l; sf(UX, k, ux); sf(UY, k, uy); sf(UZ, k, uz); mux += ux; muy += uy; muz += uz; }
  mr /= fN; mux /= fN; muy /= fN; muz /= fN; let den = ap;
  for (let k = 0; k < N; k++) { const gx = lf(UX, k) - mux, gy = lf(UY, k) - muy, gz = lf(UZ, k) - muz; den += lf(W, s + k) * (gx * gx + gy * gy + gz * gz) / (fN * fN); }
  const dlp = (-(mr - lf(BRS, b) * lf(BINFL, b)) - ap * lf(BLA, b)) / den; sf(BLA, b, lf(BLA, b) + dlp);
  for (let k = 0; k < N; k++) { const i = s + k, f = lf(W, i) * dlp / fN; sf(X, i, lf(X, i) + f * (lf(UX, k) - mux)); sf(Y, i, lf(Y, i) + f * (lf(UY, k) - muy)); sf(Z, i, lf(Z, i) + f * (lf(UZ, k) - muz)); }
  const beta = lf(BBETA, b); if (beta <= 0) return;
  cx = 0; cy = 0; cz = 0; for (let k = 0; k < N; k++) { cx += lf(X, s + k); cy += lf(Y, s + k); cz += lf(Z, s + k); } cx /= fN; cy /= fN; cz /= fN;
  let a00: f64 = 0, a01: f64 = 0, a02: f64 = 0, a10: f64 = 0, a11: f64 = 0, a12: f64 = 0, a20: f64 = 0, a21: f64 = 0, a22: f64 = 0;
  for (let k = 0; k < N; k++) { const i = s + k, ex = lf(X, i) - cx, ey = lf(Y, i) - cy, ez = lf(Z, i) - cz, rx = lf(QX, i), ry = lf(QY, i), rz = lf(QZ, i);
    a00 += ex * rx; a01 += ex * ry; a02 += ex * rz; a10 += ey * rx; a11 += ey * ry; a12 += ey * rz; a20 += ez * rx; a21 += ez * ry; a22 += ez * rz; }
  const qb = b << 2;
  for (let iter = 0; iter < 4; iter++) {
    const X0 = lf(BQR, qb), Y0 = lf(BQR, qb + 1), Z0 = lf(BQR, qb + 2), W0 = lf(BQR, qb + 3);
    const r00 = 1 - 2 * (Y0 * Y0 + Z0 * Z0), r01 = 2 * (X0 * Y0 - Z0 * W0), r02 = 2 * (X0 * Z0 + Y0 * W0), r10 = 2 * (X0 * Y0 + Z0 * W0), r11 = 1 - 2 * (X0 * X0 + Z0 * Z0), r12 = 2 * (Y0 * Z0 - X0 * W0), r20 = 2 * (X0 * Z0 - Y0 * W0), r21 = 2 * (Y0 * Z0 + X0 * W0), r22 = 1 - 2 * (X0 * X0 + Y0 * Y0);
    const c0x = r00, c0y = r10, c0z = r20, c1x = r01, c1y = r11, c1z = r21, c2x = r02, c2y = r12, c2z = r22, A0x = a00, A0y = a10, A0z = a20, A1x = a01, A1y = a11, A1z = a21, A2x = a02, A2y = a12, A2z = a22;
    const ox = c0y * A0z - c0z * A0y + c1y * A1z - c1z * A1y + c2y * A2z - c2z * A2y, oy = c0z * A0x - c0x * A0z + c1z * A1x - c1x * A1z + c2z * A2x - c2x * A2z, oz = c0x * A0y - c0y * A0x + c1x * A1y - c1y * A1x + c2x * A2y - c2y * A2x;
    const dn = Math.abs(c0x * A0x + c0y * A0y + c0z * A0z + c1x * A1x + c1y * A1y + c1z * A1z + c2x * A2x + c2y * A2y + c2z * A2z) + 1e-9, wx = ox / dn, wy = oy / dn, wz = oz / dn, ang = Math.sqrt(wx * wx + wy * wy + wz * wz);
    if (ang < 1e-9) break;
    const sn = Math.sin(ang / 2) / ang, dqx = wx * sn, dqy = wy * sn, dqz = wz * sn, dqw = Math.cos(ang / 2);
    const nx = dqw * X0 + dqx * W0 + dqy * Z0 - dqz * Y0, ny = dqw * Y0 - dqx * Z0 + dqy * W0 + dqz * X0, nz = dqw * Z0 + dqx * Y0 - dqy * X0 + dqz * W0, nw = dqw * W0 - dqx * X0 - dqy * Y0 - dqz * Z0;
    const nl = Math.sqrt(nx * nx + ny * ny + nz * nz + nw * nw); sf(BQR, qb, nx / nl); sf(BQR, qb + 1, ny / nl); sf(BQR, qb + 2, nz / nl); sf(BQR, qb + 3, nw / nl);
  }
  const X1 = lf(BQR, qb), Y1 = lf(BQR, qb + 1), Z1 = lf(BQR, qb + 2), W1 = lf(BQR, qb + 3);
  const r00 = 1 - 2 * (Y1 * Y1 + Z1 * Z1), r01 = 2 * (X1 * Y1 - Z1 * W1), r02 = 2 * (X1 * Z1 + Y1 * W1), r10 = 2 * (X1 * Y1 + Z1 * W1), r11 = 1 - 2 * (X1 * X1 + Z1 * Z1), r12 = 2 * (Y1 * Z1 - X1 * W1), r20 = 2 * (X1 * Z1 - Y1 * W1), r21 = 2 * (Y1 * Z1 + X1 * W1), r22 = 1 - 2 * (X1 * X1 + Y1 * Y1);
  for (let k = 0; k < N; k++) { const i = s + k, rx = lf(QX, i), ry = lf(QY, i), rz = lf(QZ, i);
    sf(X, i, lf(X, i) + beta * (cx + r00 * rx + r01 * ry + r02 * rz - lf(X, i))); sf(Y, i, lf(Y, i) + beta * (cy + r10 * rx + r11 * ry + r12 * rz - lf(Y, i))); sf(Z, i, lf(Z, i) + beta * (cz + r20 * rx + r21 * ry + r22 * rz - lf(Z, i))); }
}

function solveGrab(): void {
  const b = <i32>lf(P, 17), i = <i32>lf(P, 18); if (li(BALIVE, b) == 0) { sf(P, 16, 0); return; }
  const dx = lf(P, 19) - lf(X, i), dy = lf(P, 20) - lf(Y, i), dz = lf(P, 21) - lf(Z, i), k = lf(P, 22), s = li(BSTART, b), n = li(BCOUNT, b);
  for (let q = 0; q < n; q++) { const j = s + q, f = j == i ? k : k * 0.35; sf(X, j, lf(X, j) + dx * f); sf(Y, j, lf(Y, j) + dy * f); sf(Z, j, lf(Z, j) + dz * f); }
}

function solveContacts(): void {
  const skin = lf(P, 4), mc = lf(P, 6);
  for (let k = 0; k < nc; k++) {
    const i = li(CI, k), j = li(CJ, k);
    if (j >= 0) {
      const wi = lf(W, i), wj = lf(W, j), ws = wi + wj; if (ws == 0) continue;
      const dx = lf(X, j) - lf(X, i), dy = lf(Y, j) - lf(Y, i), dz = lf(Z, j) - lf(Z, i), d = Math.sqrt(dx * dx + dy * dy + dz * dz); if (d < 1e-12) continue;
      const C = d - (lf(RAD, i) + lf(RAD, j) + skin); if (C >= 0) continue;
      const l = Math.min(-C, mc) / ws, f = l / d;
      sf(X, i, lf(X, i) - wi * f * dx); sf(Y, i, lf(Y, i) - wi * f * dy); sf(Z, i, lf(Z, i) - wi * f * dz); sf(X, j, lf(X, j) + wj * f * dx); sf(Y, j, lf(Y, j) + wj * f * dy); sf(Z, j, lf(Z, j) + wj * f * dz); sf(CL, k, lf(CL, k) + l);
    } else {
      const wi = lf(W, i); if (wi == 0) continue;
      const nx = lf(CNX, k), ny = lf(CNY, k), nz = lf(CNZ, k), C = nx * lf(X, i) + ny * lf(Y, i) + nz * lf(Z, i) - lf(CD, k) - (lf(RAD, i) + skin); if (C >= 0) continue;
      const l = Math.min(-C, mc) / wi; sf(X, i, lf(X, i) + wi * l * nx); sf(Y, i, lf(Y, i) + wi * l * ny); sf(Z, i, lf(Z, i) + wi * l * nz); sf(CL, k, lf(CL, k) + l);
    }
  }
}

function frictionPrep(nb: i32): void {
  for (let b = 0; b < nb; b++) {
    if (!awake(b)) continue;
    const s = li(BSTART, b), N = li(BCOUNT, b), fN = <f64>N; let cx: f64 = 0, cy: f64 = 0, cz: f64 = 0;
    for (let k = 0; k < N; k++) { cx += lf(X, s + k); cy += lf(Y, s + k); cz += lf(Z, s + k); } cx /= fN; cy /= fN; cz /= fN;
    let I: f64 = 0; for (let k = 0; k < N; k++) { const dx = lf(X, s + k) - cx, dy = lf(Y, s + k) - cy, dz = lf(Z, s + k) - cz; I += dx * dx + dy * dy + dz * dz; }
    const mp = 1.0 / lf(W, s); sf(BFC, b * 3, cx); sf(BFC, b * 3 + 1, cy); sf(BFC, b * 3 + 2, cz); sf(BFM, b, fN * mp); sf(BFI, b, (2.0 / 3.0) * I * mp + 1e-9);
  }
}

function friction(nb: i32): void {
  memory.fill(BDC, 0, (nb * 6) << 3);
  for (let k = 0; k < nc; k++) {
    const jn = lf(CL, k); if (jn <= 0) continue;
    const i = li(CI, k), j = li(CJ, k), A = li(BID, i), aM = awake(A); let B: i32 = -1, bM = false; if (j >= 0) { B = li(BID, j); bM = awake(B); } if (!aM && !bM) continue;
    let nx: f64, ny: f64, nz: f64, dx = lf(X, i) - lf(PX, i), dy = lf(Y, i) - lf(PY, i), dz = lf(Z, i) - lf(PZ, i), rAx: f64 = 0, rAy: f64 = 0, rAz: f64 = 0, rBx: f64 = 0, rBy: f64 = 0, rBz: f64 = 0, mu: f64;
    if (j >= 0) { nx = lf(X, j) - lf(X, i); ny = lf(Y, j) - lf(Y, i); nz = lf(Z, j) - lf(Z, i); let l = Math.sqrt(nx * nx + ny * ny + nz * nz); if (l == 0) l = 1; nx /= l; ny /= l; nz /= l; dx -= lf(X, j) - lf(PX, j); dy -= lf(Y, j) - lf(PY, j); dz -= lf(Z, j) - lf(PZ, j); mu = Math.sqrt(lf(BFRIC, A) * lf(BFRIC, B)); }
    else { nx = lf(CNX, k); ny = lf(CNY, k); nz = lf(CNZ, k); mu = Math.sqrt(lf(BFRIC, A) * lf(CPAR + ((<usize>(-1 - j)) << 7), 15)); }
    if (aM) { rAx = lf(X, i) - lf(BFC, A * 3); rAy = lf(Y, i) - lf(BFC, A * 3 + 1); rAz = lf(Z, i) - lf(BFC, A * 3 + 2); const d = A * 6; dx += lf(BDC, d) + lf(BDC, d + 4) * rAz - lf(BDC, d + 5) * rAy; dy += lf(BDC, d + 1) + lf(BDC, d + 5) * rAx - lf(BDC, d + 3) * rAz; dz += lf(BDC, d + 2) + lf(BDC, d + 3) * rAy - lf(BDC, d + 4) * rAx; }
    if (bM) { rBx = lf(X, j) - lf(BFC, B * 3); rBy = lf(Y, j) - lf(BFC, B * 3 + 1); rBz = lf(Z, j) - lf(BFC, B * 3 + 2); const d = B * 6; dx -= lf(BDC, d) + lf(BDC, d + 4) * rBz - lf(BDC, d + 5) * rBy; dy -= lf(BDC, d + 1) + lf(BDC, d + 5) * rBx - lf(BDC, d + 3) * rBz; dz -= lf(BDC, d + 2) + lf(BDC, d + 3) * rBy - lf(BDC, d + 4) * rBx; }
    const dn = dx * nx + dy * ny + dz * nz, tx = dx - dn * nx, ty = dy - dn * ny, tz = dz - dn * nz, m = Math.sqrt(tx * tx + ty * ty + tz * tz); if (m < 1e-14) continue;
    const ux = tx / m, uy = ty / m, uz = tz / m; let wE: f64 = 0;
    if (aM) { const cx = rAy * uz - rAz * uy, cy = rAz * ux - rAx * uz, cz = rAx * uy - rAy * ux; wE += 1 / lf(BFM, A) + (cx * cx + cy * cy + cz * cz) / lf(BFI, A); }
    if (bM) { const cx = rBy * uz - rBz * uy, cy = rBz * ux - rBx * uz, cz = rBx * uy - rBy * ux; wE += 1 / lf(BFM, B) + (cx * cx + cy * cy + cz * cz) / lf(BFI, B); }
    let Fx = lf(CFX, k) - tx / wE, Fy = lf(CFY, k) - ty / wE, Fz = lf(CFZ, k) - tz / wE; const Fm = Math.sqrt(Fx * Fx + Fy * Fy + Fz * Fz), cap = mu * jn; if (Fm > cap) { const f = 0.9 * cap / Fm; Fx *= f; Fy *= f; Fz *= f; }
    const ix = Fx - lf(CFX, k), iy = Fy - lf(CFY, k), iz = Fz - lf(CFZ, k); sf(CFX, k, Fx); sf(CFY, k, Fy); sf(CFZ, k, Fz);
    if (aM) { const d = A * 6, im = 1 / lf(BFM, A), ii = 1 / lf(BFI, A); sf(BDC, d, lf(BDC, d) + ix * im); sf(BDC, d + 1, lf(BDC, d + 1) + iy * im); sf(BDC, d + 2, lf(BDC, d + 2) + iz * im); sf(BDC, d + 3, lf(BDC, d + 3) + (rAy * iz - rAz * iy) * ii); sf(BDC, d + 4, lf(BDC, d + 4) + (rAz * ix - rAx * iz) * ii); sf(BDC, d + 5, lf(BDC, d + 5) + (rAx * iy - rAy * ix) * ii); }
    if (bM) { const d = B * 6, im = 1 / lf(BFM, B), ii = 1 / lf(BFI, B); sf(BDC, d, lf(BDC, d) - ix * im); sf(BDC, d + 1, lf(BDC, d + 1) - iy * im); sf(BDC, d + 2, lf(BDC, d + 2) - iz * im); sf(BDC, d + 3, lf(BDC, d + 3) - (rBy * iz - rBz * iy) * ii); sf(BDC, d + 4, lf(BDC, d + 4) - (rBz * ix - rBx * iz) * ii); sf(BDC, d + 5, lf(BDC, d + 5) - (rBx * iy - rBy * ix) * ii); }
  }
  for (let b = 0; b < nb; b++) {
    if (!awake(b)) continue; const d = b * 6;
    if (lf(BDC, d) == 0 && lf(BDC, d + 1) == 0 && lf(BDC, d + 2) == 0 && lf(BDC, d + 3) == 0 && lf(BDC, d + 4) == 0 && lf(BDC, d + 5) == 0) continue;
    const s = li(BSTART, b), N = li(BCOUNT, b), fcx = lf(BFC, b * 3), fcy = lf(BFC, b * 3 + 1), fcz = lf(BFC, b * 3 + 2);
    for (let q = 0; q < N; q++) { const i = s + q, rx = lf(X, i) - fcx, ry = lf(Y, i) - fcy, rz = lf(Z, i) - fcz;
      sf(X, i, lf(X, i) + lf(BDC, d) + lf(BDC, d + 4) * rz - lf(BDC, d + 5) * ry); sf(Y, i, lf(Y, i) + lf(BDC, d + 1) + lf(BDC, d + 5) * rx - lf(BDC, d + 3) * rz); sf(Z, i, lf(Z, i) + lf(BDC, d + 2) + lf(BDC, d + 3) * ry - lf(BDC, d + 4) * rx); }
  }
}

function damp(b: i32, h: f64): void {
  const s = li(BSTART, b), N = li(BCOUNT, b), fN = <f64>N, kd = Math.min(1.0, lf(BDAMP, b) * h); if (kd <= 0) return;
  let vcx: f64 = 0, vcy: f64 = 0, vcz: f64 = 0, cx: f64 = 0, cy: f64 = 0, cz: f64 = 0;
  for (let k = 0; k < N; k++) { const i = s + k; vcx += lf(VX, i); vcy += lf(VY, i); vcz += lf(VZ, i); cx += lf(X, i); cy += lf(Y, i); cz += lf(Z, i); } vcx /= fN; vcy /= fN; vcz /= fN; cx /= fN; cy /= fN; cz /= fN;
  let Lx: f64 = 0, Ly: f64 = 0, Lz: f64 = 0, I: f64 = 0;
  for (let k = 0; k < N; k++) { const i = s + k, rx = lf(X, i) - cx, ry = lf(Y, i) - cy, rz = lf(Z, i) - cz, ux = lf(VX, i) - vcx, uy = lf(VY, i) - vcy, uz = lf(VZ, i) - vcz; Lx += ry * uz - rz * uy; Ly += rz * ux - rx * uz; Lz += rx * uy - ry * ux; I += rx * rx + ry * ry + rz * rz; }
  I *= 2.0 / 3.0; const ox = I > 1e-12 ? Lx / I : 0.0, oy = I > 1e-12 ? Ly / I : 0.0, oz = I > 1e-12 ? Lz / I : 0.0;
  for (let k = 0; k < N; k++) { const i = s + k, rx = lf(X, i) - cx, ry = lf(Y, i) - cy, rz = lf(Z, i) - cz, ux = vcx + oy * rz - oz * ry, uy = vcy + oz * rx - ox * rz, uz = vcz + ox * ry - oy * rx;
    sf(VX, i, lf(VX, i) - (lf(VX, i) - ux) * kd); sf(VY, i, lf(VY, i) - (lf(VY, i) - uy) * kd); sf(VZ, i, lf(VZ, i) - (lf(VZ, i) - uz) * kd); }
}

/* ---------- subpaso completo ---------- */
export function substep(h: f64): i32 {
  const nb = <i32>lf(P, 10), gx = lf(P, 0), gy = lf(P, 1), gz = lf(P, 2), vmax = lf(P, 7), vm2 = vmax * vmax, iters = <i32>lf(P, 3), h2 = h * h, ih = 1.0 / h, vpost = lf(P, 8);
  for (let b = 0; b < nb; b++) {
    if (!awake(b)) continue; const s = li(BSTART, b), n = li(BCOUNT, b);
    for (let k = 0; k < n; k++) {
      const i = s + k; sf(PX, i, lf(X, i)); sf(PY, i, lf(Y, i)); sf(PZ, i, lf(Z, i));
      let ux = lf(VX, i) + gx * h, uy = lf(VY, i) + gy * h, uz = lf(VZ, i) + gz * h; const s2 = ux * ux + uy * uy + uz * uz; if (s2 > vm2) { const f = vmax / Math.sqrt(s2); ux *= f; uy *= f; uz *= f; }
      sf(VX, i, ux); sf(VY, i, uy); sf(VZ, i, uz); sf(X, i, lf(X, i) + ux * h); sf(Y, i, lf(Y, i) + uy * h); sf(Z, i, lf(Z, i) + uz * h);
    }
    const es = li(BES, b), ne = li(BNE, b); for (let e = 0; e < ne; e++) sf(ELAM, es + e, 0); sf(BLA, b, 0);
  }
  detect(lf(P, 24) != 0); sf(P, 24, 0);
  if (lf(P, 27) != 0) sf(P, 28, lf(P, 28) + <f64>audit());
  for (let k = 0; k < nc; k++) { sf(CL, k, 0); sf(CFX, k, 0); sf(CFY, k, 0); sf(CFZ, k, 0); }
  frictionPrep(nb);
  for (let it = 0; it < iters; it++) {
    if ((it & 1) == 0) for (let b = 0; b < nb; b++) if (awake(b)) solveBody(b, h2);
    if (lf(P, 16) != 0) solveGrab();
    solveContacts(); friction(nb);
  }
  for (let b = 0; b < nb; b++) {
    if (!awake(b)) continue; const s = li(BSTART, b), n = li(BCOUNT, b);
    for (let k = 0; k < n; k++) {
      const i = s + k; let ux = (lf(X, i) - lf(PX, i)) * ih, uy = (lf(Y, i) - lf(PY, i)) * ih, uz = (lf(Z, i) - lf(PZ, i)) * ih; const sp = Math.sqrt(ux * ux + uy * uy + uz * uz);
      if (sp > vpost) { const f = vpost / sp; ux *= f; uy *= f; uz *= f; } sf(VX, i, ux); sf(VY, i, uy); sf(VZ, i, uz);
    }
    damp(b, h);
  }
  return nc;
}

// Auditoría (solo pruebas): pares/estáticos en alcance de contacto que NO están en la lista de candidatos. Debe ser 0.
export function audit(): i32 {
  const n = <i32>lf(P, 11), skinD = lf(P, 4) + lf(P, 5), ncol = <i32>lf(P, 12); let miss = 0;
  for (let i = 0; i < n; i++) {
    if (li(BALIVE, li(BID, i)) == 0) continue;
    for (let j = i + 1; j < n; j++) {
      if (li(BALIVE, li(BID, j)) == 0 || li(BID, j) == li(BID, i)) continue;
      const dx = lf(X, j) - lf(X, i), dy = lf(Y, j) - lf(Y, i), dz = lf(Z, j) - lf(Z, i), R = lf(RAD, i) + lf(RAD, j) + skinD;
      if (dx * dx + dy * dy + dz * dz < R * R) {
        let f = false; for (let q = 0; q < nv; q++) { const a = li(VI, q), b = li(VJ, q); if ((a == i && b == j) || (a == j && b == i)) { f = true; break; } }
        if (!f) { if (miss == 0) { sf(P, 36, 1); sf(P, 30, <f64>i); sf(P, 31, <f64>j); sf(P, 32, Math.sqrt(dx * dx + dy * dy + dz * dz)); sf(P, 34, R); } miss++; }
      }
    }
    for (let c = 0; c < ncol; c++) {
      const d = sdf(c, lf(X, i), lf(Y, i), lf(Z, i));
      if (d < lf(RAD, i) + skinD) {
        let f = false; for (let q = 0; q < nv; q++) if (li(VI, q) == i && li(VJ, q) == -1 - c) { f = true; break; }
        if (!f) { if (miss == 0) { sf(P, 36, 2); sf(P, 30, <f64>i); sf(P, 31, <f64>c); sf(P, 32, d); sf(P, 33, <f64>li(CTYPE, c)); sf(P, 35, Math.sqrt((lf(X, i) - lf(BX, i)) * (lf(X, i) - lf(BX, i)) + (lf(Y, i) - lf(BY, i)) * (lf(Y, i) - lf(BY, i)) + (lf(Z, i) - lf(BZ, i)) * (lf(Z, i) - lf(BZ, i)))); } miss++; }
      }
    }
  }
  return miss;
}
