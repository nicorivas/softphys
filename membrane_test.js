/* Membrana (recipiente elástico): node membrane_test.js
 * 1) contención: 25 bolas apiladas dentro, nada sale.  2) elasticidad: una carga extra empuja la pared y esta vuelve al soltarla.
 * 3) animación: al mover las anclas el recipiente se achica y las bolas son empujadas hacia adentro.  4) JS y WASM coinciden.
 */
'use strict';
const fs = require('fs'), SP = require('./engine.js');
const MAT = { density: 1, edgeC: 1e-8, areaC: 3e-5, shapeK: 0.3, damp: 3, friction: 0.55, rest: 0.05 };
let fails = 0; const ok = (c, m) => { console.log((c ? 'OK   ' : 'FALLA ') + m); if (!c) fails++; };
function mk(wasm, g, K = 0.2, D = 0.3) {
  const w = new SP.World({ wasm }); w.ballSpacing = 0.45; w.ballMin = 9; w.intEvery = 2; w.substeps = 5; w.iters = 3; w.sleepOn = true; w.g = [0, g];
  const m = w.addMembrane([[0, 0], [10, 0], [10, 24], [0, 24]], { density: 0.3, edgeC: 1e-4, friction: 0.3 }, 7, 0.45, K, D);
  return { w, m };
}
const dev = (w, m) => { let d = 0; for (let k = 0; k < m.count; k++) { const i = m.start + k; d = Math.max(d, Math.hypot(w.x[i] - w.ax[i], w.y[i] - w.ay[i])); } return d; };
(async () => {
  await SP.init(fs.readFileSync(__dirname + '/wasm/kernel.wasm'));
  const res = {};
  for (const wasm of [true, false]) {
    const tag = wasm ? 'WASM' : 'JS';
    const { w, m } = mk(wasm, -20); const bs = [];
    for (let r = 0; r < 5; r++) for (let c = 0; c < 5; c++) bs.push(w.addBall(1 + c * 2, 1 + r * 2.1, 1, MAT, 1));
    for (let i = 0; i < 400; i++) w.step(1 / 60);
    let esc = 0; for (const b of bs) { w.centroid(b); if (b.cx < 0 || b.cx > 10 || b.cy < 0) esc++; }
    ok(esc === 0, tag + ' contención: 25 bolas, ' + esc + ' fuera; desviación en reposo ' + dev(w, m).toFixed(2));
    // carga: 12 bolas más encima y luego se quitan
    const extra = []; for (let i = 0; i < 12; i++) extra.push(w.addBall(1.2 + (i % 5) * 1.9, 13 + Math.floor(i / 5) * 2.1, 1, MAT, 2));
    let dmax = 0; for (let i = 0; i < 300; i++) { w.step(1 / 60); dmax = Math.max(dmax, dev(w, m)); }
    ok(dmax > 0.1 && dmax < 3, tag + ' elasticidad: con carga la pared cede hasta ' + dmax.toFixed(2));
    for (const b of extra) w.remove(b); for (let i = 0; i < 240; i++) w.step(1 / 60);
    ok(dev(w, m) < dmax * 0.6 + 0.05, tag + ' recupera al soltar: ' + dev(w, m).toFixed(2));
    res[tag] = bs.map(b => b.cy);
  }
  let dd = 0; for (let i = 0; i < res.JS.length; i++) dd = Math.max(dd, Math.abs(res.JS[i] - res.WASM[i]));
  ok(dd < 0.5, 'JS y WASM: diferencia máxima de altura de las bolas ' + dd.toFixed(2));
  for (const wasm of [true, false]) {   // achicar
    const tag = wasm ? 'WASM' : 'JS'; const { w, m } = mk(wasm, 0);
    const bs = []; for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) bs.push(w.addBall(1.5 + c * 2.3, 2 + r * 2.4, 1, MAT, 1));
    for (let i = 0; i < 60; i++) w.step(1 / 60);
    const base = []; for (let k = 0; k < m.count; k++) base.push([w.ax[m.start + k], w.ay[m.start + k]]);
    for (let f = 0; f <= 360; f++) { const u = Math.min(1, f / 300); w.setAnchors(m, (k) => [base[k][0] * (1 - 0.15 * u) + 0.75 * u, base[k][1] * (1 - 0.35 * u)]); w.step(1 / 60); }
    let esc = 0, xm = 0, ym = 0, nanv = false; for (const b of bs) { w.centroid(b); if (!isFinite(b.cx)) nanv = true; xm = Math.max(xm, b.cx); ym = Math.max(ym, b.cy); if (b.cx < 0 || b.cx > 8.6 || b.cy < 0 || b.cy > 16) esc++; }
    ok(esc === 0 && !nanv, tag + ' achicar a 85 % × 65 %: ' + esc + ' bolas fuera de la caja nueva (x máx ' + xm.toFixed(2) + ', y máx ' + ym.toFixed(2) + ')');
  }
  console.log(fails ? '\n' + fails + ' fallas' : '\ntodo bien'); process.exit(fails ? 1 : 0);
})();
