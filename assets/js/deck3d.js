// Паркинг: шесть уровней из park.js. Единица сцены — метр, координаты общие с этажами ТЦ.
// Крайние пролёты стоят на отметке уровня, средний — на 1,67 м ниже, между ними рампы. Так в проекте.
import * as THREE from 'three';

const ACC = 0xffc61a;
const TONE = [0x5a7690, 0x6d879f, 0x8a9eb1, 0xa9b8c5, 0xd3dde5, 0xd3dde5];      // фасад светлеет кверху, как на листе 3 проекта

// четырёхугольники и бруски копятся в один буфер на материал
class Bag {
  constructor() { this.p = []; }
  quad(a, b, c, d) { this.p.push(...a, ...b, ...c, ...a, ...c, ...d); }
  floor(x0, z0, x1, z1, y) { this.quad([x0, y, z0], [x0, y, z1], [x1, y, z1], [x1, y, z0]); }
  box(x0, z0, x1, z1, y0, y1) { this.prism([[x0, z0], [x1, z0], [x1, z1], [x0, z1]], y0, y1); }
  prism(q, y0, y1) {                                                             // y0, y1: число или функция точки
    const f = (v, p) => (typeof v === 'function' ? v(p) : v);
    const T = q.map((p) => [p[0], f(y1, p), p[1]]), B = q.map((p) => [p[0], f(y0, p), p[1]]), n = q.length;
    for (let i = 1; i < n - 1; i++) { this.p.push(...T[0], ...T[i + 1], ...T[i]); this.p.push(...B[0], ...B[i], ...B[i + 1]); }
    for (let i = 0; i < n; i++) { const j = (i + 1) % n; this.quad(T[i], T[j], B[j], B[i]); }
  }
  mesh(mat, { cast = false, recv = false, order = 0 } = {}) {
    if (!this.p.length) return null;
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.computeVertexNormals();
    const m = new THREE.Mesh(g, mat); m.castShadow = cast; m.receiveShadow = recv; m.renderOrder = order; return m;
  }
}

function textPlane(txt, h, color = '#8fb0cc') {
  const c = document.createElement('canvas'); c.width = 256; c.height = 160; const x = c.getContext('2d');
  x.font = '700 132px Unbounded, "Golos Text", sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = color; x.fillText(txt, 128, 86, 244);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  const g = new THREE.PlaneGeometry(h * 1.6, h); g.rotateX(-Math.PI / 2);
  return new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: t, transparent: true, opacity: 0.5, depthWrite: false }));
}

export function buildDecks(P) {
  const [X0, X1] = P.x, [Y0, YD, YV, Y1] = P.y, LOW = P.low;
  const RISE = 3 + LOW;                                                          // подъём рампы на следующий уровень
  const lam = (c, o = {}) => new THREE.MeshLambertMaterial({ color: c, side: THREE.DoubleSide, ...o });
  const M = {
    slab: lam(0x263f59), mid: lam(0x21384f), ramp: lam(0x47688a), bay: lam(0x335a7e), paint: new THREE.MeshBasicMaterial({ color: 0xa9c4da, side: THREE.DoubleSide }), walk: lam(0x2f8f9d), curb: lam(0x7f99b0), col: lam(0xa9bccb),
    wall: lam(0xc9dbe8), rail: lam(0x7fdcf5, { transparent: true, opacity: 0.5, depthWrite: false }), hall: lam(0x355a7d), lift: lam(0x9fb9cc), stair: lam(0x23435f), tread: lam(0x5d7c97),
    sign: new THREE.MeshBasicMaterial({ color: ACC, side: THREE.DoubleSide }), drive: lam(0x35506b),
  };
  const D = P.ramps.filter((r) => r.l === 'D'), V = P.ramps.filter((r) => r.l === 'V');
  // высота пола уровня в точке (для маршрута, меток и машины)
  const heightAt = (x, z) => {
    if (z < Y0 + 0.1) return 0;
    for (const r of P.ramps) if (r.inner && x > r.x[0] && x < r.x[1] && z > r.y[0] && z < r.y[1]) { const t = (z - r.y[0]) / (r.y[1] - r.y[0]); return (r.l === 'D' ? t : 1 - t) * LOW; }
    return z < YD || z > YV ? 0 : LOW;
  };

  const decks = P.decks.map((d, k) => {
    const g = new THREE.Group(), top = k === 5;
    const B = Object.fromEntries(Object.keys(M).map((m) => [m, new Bag()]));
    // плита пролёта с вырезами под рампы
    const plate = (bag, z0, z1, y, cutA, cutB) => {                               // cutA: рампы у края z0, cutB: у края z1
      const xs = [...new Set([X0, X1, ...cutA.flatMap((r) => r.x), ...cutB.flatMap((r) => r.x)])].sort((a, b) => a - b);
      for (let i = 1; i < xs.length; i++) {
        const c = (xs[i - 1] + xs[i]) / 2, a = cutA.some((r) => c > r.x[0] && c < r.x[1]), b = cutB.some((r) => c > r.x[0] && c < r.x[1]);
        bag.box(xs[i - 1], a ? z0 + 4 : z0, xs[i], b ? z1 - 4 : z1, y - 0.4, y);
      }
    };
    const arrive = (r) => !r.inner && k > 0;                                      // рампа, по которой приезжают снизу
    plate(B.slab, Y0, YD, 0, [], D);
    plate(B.mid, YD, YV, LOW, D.filter((r) => r.inner || arrive(r)), V.filter((r) => (r.inner && !top) || arrive(r)));
    if (!top) plate(B.slab, YV, Y1, 0, V, []);
    // рампы
    const slope = (r, z0, z1, h0, h1) => B.ramp.prism([[r.x[0], z0], [r.x[1], z0], [r.x[1], z1], [r.x[0], z1]], (p) => (p[1] === z0 ? h0 : h1) - 0.35, (p) => (p[1] === z0 ? h0 : h1));
    const line = (x, z0, z1, h0, h1, w = 0.1, hh = 0.95, bag = B.rail) => bag.prism([[x - w / 2, z0], [x + w / 2, z0], [x + w / 2, z1], [x - w / 2, z1]], (p) => (p[1] === z0 ? h0 : h1), (p) => (p[1] === z0 ? h0 : h1) + hh);
    for (const r of P.ramps) {
      const isD = r.l === 'D', c = isD ? YD : YV, out = isD ? r.y[0] : r.y[1], inn = isD ? r.y[1] : r.y[0], outer = isD || !top;
      if (r.inner) {
        if (!outer) continue;
        isD ? slope(r, r.y[0], r.y[1], 0, LOW) : slope(r, r.y[0], r.y[1], LOW, 0);
        for (const x of r.x) isD ? line(x, r.y[0], r.y[1], 0, LOW) : line(x, r.y[0], r.y[1], LOW, 0);
      } else {
        if (outer && !top) { isD ? slope(r, out, c, 0, RISE / 2) : slope(r, c, out, RISE / 2, 0); for (const x of r.x) isD ? line(x, out, c, 0, RISE / 2) : line(x, c, out, RISE / 2, 0); }
        if (!top) B.curb.box(r.x[0], c - 0.12, r.x[1], c + 0.12, k ? -0.4 : LOW, RISE / 2 - 0.02);      // торец под поднимающейся рампой
        if (top) isD ? slope(r, out, c, LOW - RISE, LOW - RISE / 2) : slope(r, c, out, LOW - RISE / 2, LOW - RISE);   // на верхнем уровне проём открыт, рампа видна целиком
        if (arrive(r)) { isD ? slope(r, c, inn, LOW - RISE / 2, LOW) : slope(r, inn, c, LOW, LOW - RISE / 2); for (const x of r.x) isD ? line(x, c, inn, LOW, LOW) : line(x, inn, c, LOW, LOW); }
      }
    }
    // тротуары у рамп
    for (const w of P.walks) {
      if (w.l === 'V' && top) continue;
      const a = w.l === 'D' ? [0, LOW] : [LOW, 0], [z0, z1] = w.y, q = [[w.x[0] + 0.05, z0], [w.x[1] - 0.05, z0], [w.x[1] - 0.05, z1], [w.x[0] + 0.05, z1]];
      B.walk.prism(q, (p) => (p[1] === z0 ? a[0] : a[1]), (p) => (p[1] === z0 ? a[0] : a[1]) + 0.12);
      B.walk.box(w.x[0] + 0.05, z0 - 1.1, w.x[1] - 0.05, z0, a[0], a[0] + 0.05); B.walk.box(w.x[0] + 0.05, z1, w.x[1] - 0.05, z1 + 1.1, a[1], a[1] + 0.05);
    }
    // стены между полууровнями и ограждение над ними
    const gaps = (rs) => { const o = []; let x = X0; for (const r of [...rs].sort((a, b) => a.x[0] - b.x[0])) { if (r.x[0] > x) o.push([x, r.x[0]]); x = r.x[1]; } o.push([x, X1]); return o; };
    for (const [a, b] of gaps(D)) { B.curb.box(a, YD - 0.12, b, YD + 0.12, LOW, 0.15); B.rail.box(a, YD - 0.04, b, YD + 0.04, 0.15, 1); }
    for (const [a, b] of gaps(top ? [] : V)) { B.curb.box(a, YV - 0.12, b, YV + 0.12, LOW, top ? LOW + 0.25 : 0.15); B.rail.box(a, YV - 0.04, b, YV + 0.04, top ? LOW + 0.25 : 0.15, top ? LOW + 1.1 : 1); }
    // наружное ограждение
    const par = new Bag(), PH = 0.85, zEnd = top ? YV : Y1;
    const side = (x, z0, z1, y) => par.box(x - 0.15, z0, x + 0.15, z1, y - 0.4, y + PH);
    for (const [x, id] of [[X0 + 0.15, 'w'], [X1 - 0.15, 'e']]) {
      side(x, Y0, YD, 0); if (!top) side(x, YV, Y1, 0);
      const gt = k === 0 && P.gates.find((q) => q.id === id);
      if (gt) { side(x, YD, gt.y[0], LOW); side(x, gt.y[1], YV, LOW); } else side(x, YD, YV, LOW);
    }
    if (!top) par.box(X0, zEnd - 0.3, X1, zEnd, -0.4, PH);
    const pm = par.mesh(lam(TONE[k]), { cast: true, recv: true }); g.add(pm);
    // стена торгового центра с дверями: нужна там, где этаж ТЦ рядом не показан
    const wallN = new Bag(); { let x = X0; for (const q of d.doors) { wallN.box(x, Y0 - 0.42, q.x[0], Y0 - 0.02, 0, 2.3); x = q.x[1]; } wallN.box(x, Y0 - 0.42, X1, Y0 - 0.02, 0, 2.3); }
    const north = wallN.mesh(M.wall, { cast: true, recv: true }); g.add(north);
    // колонны
    for (const [x, z] of d.cols) { const y = z > YD + 0.3 && z < YV - 0.3 ? LOW : 0; B.col.box(x - 0.25, z - 0.25, x + 0.25, z + 0.25, y, 2.1); }
    // разметка мест
    const seen = new Set();
    d.rows.forEach((r) => {
      const [z0, z1, front] = r.y, y = z0 > YD && z1 < YV ? LOW : 0;
      for (const x of r.x) {
        B.bay.floor(x + 0.06, z0, x + 2.44, z1, y + 0.02);
        for (const q of [x, x + 2.5]) { const id = `${z0}:${Math.round(q * 8)}`; if (!seen.has(id)) { seen.add(id); B.paint.floor(q - 0.07, z0, q + 0.07, z1, y + 0.04); } }
        const zb = front ? z0 : z1; B.paint.floor(x, zb - 0.07, x + 2.5, zb + 0.07, y + 0.04);
      }
    });
    // двери в торговый центр: жёлтый коврик-указатель
    for (const q of d.doors) for (let i = 0; i < 3; i++) { const c = (q.x[0] + q.x[1]) / 2, w = 1.1 - i * 0.28, z = Y0 + 1 + i * 1.15; B.sign.p.push(c - w, 0.05, z + 0.85, c + w, 0.05, z + 0.85, c, 0.05, z); }
    // лифтовой узел и тамбур на промежуточных уровнях
    if (d.core) {
      const c = d.core;
      for (const [a, b, e, f] of c.halls) { B.hall.box(a, b, e, f, -0.4, 0.03); }
      for (const [a, b, e, f] of c.lifts) B.lift.box(a, b, e, f, 0, 2.05);
      for (const [a, b, e, f] of c.stairs) { B.stair.box(a, b, e, f, -0.4, 0.03); const long = e - a > f - b, L = long ? e - a : f - b; for (let t = 1; t < L - 1; t += 0.42) long ? B.tread.box(a + t, b + 0.5, a + t + 0.14, f - 0.5, 0.05, 0.12) : B.tread.box(a + 0.4, b + t, e - 0.4, b + t + 0.14, 0.05, 0.12); }
      const w = (a, b, e, f) => B.wall.box(Math.min(a, e) - 0.13, Math.min(b, f) - 0.13, Math.max(a, e) + 0.13, Math.max(b, f) + 0.13, 0, 2.3);
      // запад: лифты, коридор, лестница VIII; восток: тамбур и лестница I
      w(-84.9, 38.2, -76.0, 38.2); w(-84.9, 38.2, -84.9, 56); w(-84.9, 56, -79.2, 56); w(-79.2, 48.4, -79.2, 70.6); w(-76.0, 38.2, -76.0, 70.6); w(-84.9, 44.5, -81.7, 44.5); w(-84.9, 48.5, -82.2, 48.5); w(-79.9, 48.5, -79.2, 48.5);
      w(71.25, 63.45, 76.95, 63.45); w(71.25, 63.45, 71.25, 70.6); w(76.95, 63.45, 76.95, 64.9); w(76.95, 66.6, 76.95, 68.4); w(76.95, 65.0, 84.4, 65.0); w(84.4, 65.0, 84.4, 70.6);
    }
    // въезды
    if (k === 0) {
      const { w, e } = P.drive, N = 28, ring = (c0, c1, r0, r1, a0, a1, h0, h1) => {
        for (let i = 0; i < N; i++) {
          const p = (c, r, t) => [c[0] + r * Math.cos(t), c[1] + r * Math.sin(t)], t0 = a0 + (a1 - a0) * i / N, t1 = a0 + (a1 - a0) * (i + 1) / N, ya = h0 + (h1 - h0) * i / N, yb = h0 + (h1 - h0) * (i + 1) / N;
          const A = p(c0, r0, t0), Bq = p(c1, r1, t0), C = p(c1, r1, t1), E = p(c0, r0, t1), yy = (q) => (q === A || q === Bq ? ya : yb);
          B.drive.prism([A, Bq, C, E], (q) => yy(q) - 0.4, yy);
          for (const [u, v] of [[A, E], [Bq, C]]) { const n = [0.12, 0.12]; B.curb.prism([[u[0] - n[0], u[1] - n[1]], [u[0] + n[0], u[1] + n[1]], [v[0] + n[0], v[1] + n[1]], [v[0] - n[0], v[1] - n[1]]], (q) => (Math.abs(q[0] - u[0]) + Math.abs(q[1] - u[1]) < Math.abs(q[0] - v[0]) + Math.abs(q[1] - v[1]) ? ya : yb), (q) => (Math.abs(q[0] - u[0]) + Math.abs(q[1] - u[1]) < Math.abs(q[0] - v[0]) + Math.abs(q[1] - v[1]) ? ya : yb) + 0.8); }
        }
      };
      const H = -Math.PI / 2, z0 = P.gates[0].y[0] - 0.5, z1 = P.gates[0].y[1] + 0.6;
      B.drive.box(w.c[1][0], z0, w.x, z1, LOW - 0.4, LOW);
      ring(w.c[0], w.c[1], w.r[0], w.r[1], H, H - 1.18, w.z[0], w.z[1]);
      const [a, b, c, f] = e.deck, q = [[a, b], [c, b], [c, f], [a, f]], hy = (p) => e.z[0] + (e.z[1] - e.z[0]) * (p[1] - b) / (f - b);
      B.drive.prism(q, (p) => hy(p) - 0.4, hy); B.curb.box(c - 0.3, b, c, f, e.z[1], LOW + 0.9); B.curb.box(a, b, c, b + 0.3, LOW - 0.2, LOW + 0.9);
      const t0 = Math.asin(Math.min(1, (f - e.c[1]) / e.r[1])), [la, lb, lc, lf] = e.lane, yt = -2.9;
      ring(e.c, e.c, e.r[0], e.r[1], Math.PI / 2, t0, yt, e.z[1]);
      B.drive.prism([[la, lb], [lc, lb], [lc, lf], [la, lf]], (p) => (p[0] === la ? e.z[2] : yt) - 0.4, (p) => (p[0] === la ? e.z[2] : yt));
      for (const z of [lb, lf]) B.curb.prism([[la, z - 0.12], [lc, z - 0.12], [lc, z + 0.12], [la, z + 0.12]], (p) => (p[0] === la ? e.z[2] : yt), (p) => (p[0] === la ? e.z[2] : yt) + 0.8);
    }
    for (const [m, bag] of Object.entries(B)) { const o = bag.mesh(M[m], { cast: ['curb', 'col', 'wall', 'lift'].includes(m), recv: !['paint', 'rail', 'sign'].includes(m), order: m === 'rail' ? 3 : 0 }); if (o) g.add(o); }
    // крупный номер уровня на проездах
    for (const [z, y] of [[(Y0 + YD) / 2 - 0.05, 0], [(YD + YV) / 2, LOW], ...(top ? [] : [[(YV + Y1) / 2 - 0.2, 0]])]) for (const x of [-52, 3, 58]) { const t = textPlane(d.code, 4.2); t.position.set(x, y + 0.07, z); t.renderOrder = 1; g.add(t); }
    return { n: d.n, data: d, k, group: g, north, bounds: [X0, Y0 - 0.4, X1, zEnd], h: d.h, y: 0, ty: 0, show: false, deck: true, zEnd };
  });

  return { decks, heightAt, mid: [YD, YV], low: LOW };
}

// призрак для общего вида: контуры уровней, которые не закрывают этажи. Высота — в долях межэтажного зазора
export function buildGhost(P) {
  const [X0, X1] = P.x, [Y0, YD, YV, Y1] = P.y;
  const ghost = new THREE.Group(), gl = [], gf = new Bag();
  P.decks.forEach((d, k) => {
    const z1 = k === 5 ? YV : Y1, y = d.h;
    gf.floor(X0, Y0, X1, z1, y); for (const [a, b] of [[[X0, Y0], [X1, Y0]], [[X1, Y0], [X1, z1]], [[X1, z1], [X0, z1]], [[X0, z1], [X0, Y0]]]) gl.push(a[0], y, a[1], b[0], y, b[1]);
  });
  for (const [x, z] of [[X0, Y0], [X1, Y0], [X1, YV], [X0, YV]]) gl.push(x, 1, z, x, 3.5, z);
  for (const [x, z] of [[X0, Y1], [X1, Y1]]) gl.push(x, 1, z, x, 3, z);
  const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(gl, 3));
  ghost.add(new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ color: 0x8fb4d0, transparent: true, opacity: 0.62 })));
  const fm = gf.mesh(new THREE.MeshBasicMaterial({ color: 0x5b86aa, transparent: true, opacity: 0.13, depthWrite: false, side: THREE.DoubleSide })); fm.renderOrder = 5; ghost.add(fm);
  return { group: ghost, hit: fm };
}

// машина на отмеченном месте
export function buildCar() {
  const g = new THREE.Group(), b = new Bag(), c = new Bag(), w = new Bag();
  b.prism([[-0.88, -2.05], [0.88, -2.05], [0.88, 2.05], [-0.88, 2.05]], 0.32, 0.86);
  c.prism([[-0.74, -0.95], [0.74, -0.95], [0.74, 1.35], [-0.74, 1.35]], 0.86, 1.4);
  for (const x of [-0.86, 0.66]) for (const z of [-1.35, 1.2]) w.box(x, z - 0.32, x + 0.2, z + 0.32, 0.04, 0.62);
  const lam = (k) => new THREE.MeshLambertMaterial({ color: k, side: THREE.DoubleSide });
  for (const [bag, m] of [[b, lam(ACC)], [c, lam(0x16293c)], [w, lam(0x0a141e)]]) { const o = bag.mesh(m, { cast: true }); g.add(o); }
  return g;
}
