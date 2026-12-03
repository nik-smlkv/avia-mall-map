// Avia Mall — объёмная модель центра из планов БТИ (assets/js/geo.js). Единица сцены — метр.
// Стены, витрины и двери стоят там же, где на плане. Интерактивны только помещения с магазином:
// пустые помещения — это просто пол и стены, без подписи, подсветки и клика.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { MapControls } from 'three/addons/controls/MapControls.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const FLOORS = [
  { n: 0, title: 'Этаж 0', note: 'Выход к метро, Green, галерея' },
  { n: 1, title: 'Этаж 1', note: 'Главный вход, одежда и обувь' },
  { n: 2, title: 'Этаж 2', note: 'Зона кафе, верхняя парковка' },
  { n: 3, title: 'Этаж 3', note: 'Антресоль второго этажа' },
];

// Лифтовая панель этажей (вверху — старший этаж)
export function buildLift(el, onPick, { all = 'Все' } = {}) {
  el.innerHTML = `<button type="button" class="all" data-f="all" aria-pressed="true" aria-label="Все этажи">${all}</button><span class="lift-sep" aria-hidden="true"></span>` +
    FLOORS.map((f) => `<button type="button" data-f="${f.n}" aria-pressed="false" aria-label="${f.title}">${f.n}</button>`).join('');
  el.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (b) onPick(b.dataset.f === 'all' ? null : +b.dataset.f);
  });
  return (n) => el.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.f === (n === null ? 'all' : String(n)))));
}

// Цвет помещения — по группе категорий
export const GROUPS = [
  { key: 'wear', label: 'Одежда, обувь, аксессуары', cats: ['fashion', 'shoes', 'accessories', 'jewelry'], color: 0x2f86bf },
  { key: 'care', label: 'Косметика, аптеки, оптика', cats: ['beauty', 'health'], color: 0x1fa08e },
  { key: 'food', label: 'Продукты', cats: ['groceries'], color: 0x58a648 },
  { key: 'tech', label: 'Техника и связь', cats: ['electronics'], color: 0x7a70dc },
  { key: 'serv', label: 'Банки и услуги', cats: ['services'], color: 0x8396ad },
  { key: 'home', label: 'Дом, животные, подарки', cats: ['home', 'pets', 'other'], color: 0xc98243 },
];
const colorOf = (cat) => (GROUPS.find((g) => g.cats.includes(cat)) || GROUPS[5]).color;

const C = {
  bg: 0x07131f, slab: 0x15304a, hall: 0x355a7d, wall: 0xc9dbe8, inner: 0xa9c0d2, col: 0x8fa9be, glass: 0x7fdcf5, rail: 0x7fdcf5,
  wc: 0x2b6f74, stair: 0x23435f, lift: 0x3fd5f3, esc: 0x2a4258, step: 0xffc61a, sel: 0xffc61a, dim: 0x21405c, route: 0x3fd5f3,
};
const WALL = 2.3, GLASS = 2, GAP = 44;
const reduceMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

// ── геометрия из контуров ──
const V = (p) => new THREE.Vector2(p[0], -p[1]);
function shape(rings) {
  const s = new THREE.Shape(rings[0].map(V));
  for (let i = 1; i < rings.length; i++) s.holes.push(new THREE.Path(rings[i].map(V)));
  return s;
}
function prism(rings, h, y = 0) {
  const g = new THREE.ExtrudeGeometry(shape(rings), { depth: h, bevelEnabled: false });
  g.rotateX(-Math.PI / 2); g.translate(0, y, 0);
  return g;
}
function flat(rings, y) {
  const g = new THREE.ShapeGeometry(shape(rings));
  g.rotateX(-Math.PI / 2); g.translate(0, y, 0);
  return g;
}
function boxAt(x, z, w, d, h, y = 0, turn = 0) {
  const g = new THREE.BoxGeometry(w, h, d);
  if (turn) g.rotateY(turn);
  g.translate(x, y + h / 2, z);
  return g;
}
const boundsOf = (p) => { const b = [1e9, 1e9, -1e9, -1e9]; for (const [x, y] of p) { b[0] = Math.min(b[0], x); b[1] = Math.min(b[1], y); b[2] = Math.max(b[2], x); b[3] = Math.max(b[3], y); } return b; };
const areaOf = (p) => { let s = 0; for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length]; s += a[0] * b[1] - b[0] * a[1]; } return Math.abs(s / 2); };

export async function createMall(container, opts = {}) {
  const hero = opts.mode === 'hero';
  const A = window.AVIA, G = window.AVIA_GEO;
  if (!G) throw new Error('Нет данных этажей: подключите geo.js');
  const items = A.items;
  const listeners = {};
  const emit = (ev, data) => (listeners[ev] || []).forEach((cb) => cb(data));

  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  const coarse = window.matchMedia('(pointer: coarse)').matches;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setClearColor(C.bg, 1);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate = false;
  renderer.domElement.className = 'mall-canvas';
  renderer.domElement.setAttribute('aria-hidden', 'true');
  container.appendChild(renderer.domElement);
  const overlay = document.createElement('div');
  overlay.className = 'mall-overlay';
  container.appendChild(overlay);

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(C.bg, 700, 1500);
  const camera = new THREE.PerspectiveCamera(32, 1, 2, 2400);
  const controls = new (hero ? OrbitControls : MapControls)(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.1;
  controls.minDistance = 28;
  controls.maxDistance = 1500;
  controls.maxPolarAngle = 1.25;
  controls.screenSpacePanning = false;
  if (hero) {
    controls.enableZoom = false;
    controls.enablePan = false;
    controls.autoRotate = !reduceMotion();
    controls.autoRotateSpeed = 0.5;
    if (coarse) { controls.enabled = false; renderer.domElement.style.touchAction = 'pan-y'; }   // не перехватываем прокрутку страницы
  }

  // ── свет ──
  scene.add(new THREE.HemisphereLight(0xdcecff, 0x1a2c3e, 1.55));
  const sun = new THREE.DirectionalLight(0xfff4e0, 2.1);
  sun.castShadow = true;
  sun.shadow.mapSize.setScalar(coarse ? 2048 : 4096);
  Object.assign(sun.shadow.camera, { left: -135, right: 135, top: 135, bottom: -135, near: 10, far: 420 });
  sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.12;
  scene.add(sun, sun.target);

  const lam = (color, o = {}) => new THREE.MeshLambertMaterial({ color, ...o });
  const M = {
    slab: lam(C.slab), hall: lam(C.hall), wall: lam(C.wall), inner: lam(C.inner), col: lam(C.col), wc: lam(C.wc), stair: lam(C.stair), lift: lam(C.lift), esc: lam(C.esc),
    step: lam(C.step), tread: lam(0x5d7c97),
    glass: new THREE.MeshLambertMaterial({ color: C.glass, transparent: true, opacity: 0.42, depthWrite: false }),
    rail: new THREE.MeshLambertMaterial({ color: C.rail, transparent: true, opacity: 0.55, depthWrite: false }),
    line: new THREE.LineBasicMaterial({ color: 0xf2f9ff, transparent: true, opacity: 0.55 }),
    gline: new THREE.LineBasicMaterial({ color: 0xa9ecff, transparent: true, opacity: 0.75 }),
  };

  // ── этажи ──
  const pins = [];                                                  // подписи магазинов
  const floors = G.floors.map((d) => {
    const group = new THREE.Group();
    const add = (geos, mat, { cast = false, recv = false, order = 0 } = {}) => {
      const list = geos.filter(Boolean);
      if (!list.length) return null;
      const m = new THREE.Mesh(list.length > 1 ? mergeGeometries(list.map((g) => { const q = g.index ? g.toNonIndexed() : g; q.deleteAttribute('uv'); return q; })) : list[0], mat);
      m.castShadow = cast; m.receiveShadow = recv; m.renderOrder = order;
      group.add(m);
      return m;
    };
    const edges = (polys, y, mat) => {
      const a = [];
      for (const rings of polys) for (const r of rings) for (let i = 0; i < r.length; i++) { const p = r[i], q = r[(i + 1) % r.length]; a.push(p[0], y, p[1], q[0], y, q[1]); }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(a, 3));
      group.add(new THREE.LineSegments(g, mat));
    };
    const slab = add(d.slab.map((r) => prism(r, 0.5, -0.5)), M.slab, { recv: true });
    slab.userData.floor = d.n;
    add(d.halls.map((r) => flat(r, 0.03)), M.hall, { recv: true });
    add(d.walls.map((r) => prism(r, WALL)), M.wall, { cast: true, recv: true });
    add(d.inner.map((r) => prism(r, GLASS)), M.inner, { cast: true, recv: true });
    edges(d.walls, WALL + 0.01, M.line);
    add(d.glass.map((r) => prism(r, GLASS)), M.glass, { order: 3 });
    edges(d.glass, GLASS + 0.01, M.gline);
    if (d.rail.length) { add(d.rail.map((r) => prism(r, 1.1)), M.rail, { order: 3 }); edges(d.rail, 1.11, M.gline); }
    add(d.cols.map(([x, y, w, h]) => boxAt(x, y, w, h, WALL)), M.col, { cast: true });
    // лестницы, лифты, туалеты, эскалаторы
    const by = { wc: [], stair: [], lift: [], esc: [] }, treads = [], steps = [];
    for (const s of d.svc) {
      const [x0, y0, x1, y1] = boundsOf(s.p), w = x1 - x0, h = y1 - y0, long = w > h, L = Math.max(w, h), S = Math.min(w, h);
      if (s.t === 'lift') by.lift.push(prism([s.p], WALL - 0.25, 0.02));
      else if (s.t === 'wc') by.wc.push(flat([s.p], 0.05));
      else if (s.t === 'stair') { by.stair.push(flat([s.p], 0.05)); if (s.p.length < 7) for (let t = 0.22; t < 0.8; t += 0.42 / L) treads.push(long ? boxAt(x0 + w * t, (y0 + y1) / 2, 0.14, h * 0.82, 0.1, 0.06) : boxAt((x0 + x1) / 2, y0 + h * t, w * 0.82, 0.14, 0.1, 0.06)); }
      else {
        by.esc.push(prism([s.p], 0.22, 0.03));
        const n = S > 2.4 ? 2 : 1, bw = (S - 0.4) / n;
        for (let k = 0; k < n; k++) for (let t = 1.1; t < L - 0.9; t += 0.95) {
          const c = 0.2 + bw * (k + 0.5);
          steps.push(long ? boxAt(x0 + t, y0 + c, 0.22, bw * 0.66, 0.06, 0.25) : boxAt(x0 + c, y0 + t, bw * 0.66, 0.22, 0.06, 0.25));
        }
      }
    }
    add(by.wc, M.wc, { recv: true }); add(by.stair, M.stair, { recv: true }); add(by.lift, M.lift, { cast: true }); add(by.esc, M.esc, { recv: true });
    add(treads, M.tread); add(steps, M.step);
    // магазины: пол цвета категории. Только они и попадают в список для клика
    const units = d.units.map((u) => {
      const item = items.find((i) => i.id === u.id);
      if (!item) return null;
      const base = colorOf(item.cat);
      const rings = [u.p, ...u.h];
      const mesh = new THREE.Mesh(prism(rings, u.k ? 1.15 : 0.14, 0.02), lam(base));
      mesh.receiveShadow = true; mesh.castShadow = !!u.k;
      group.add(mesh);
      const rec = { u, item, floor: d.n, mesh, base, area: areaOf(u.p), bounds: boundsOf(u.p), match: true };
      mesh.userData.rec = rec;
      const anchor = new THREE.Vector3(u.c[0], u.k ? 1.6 : 0.6, u.c[1]);
      const el = document.createElement('button');
      el.type = 'button'; el.className = 'unit-label'; el.tabIndex = -1; el.textContent = item.name;
      el.addEventListener('click', (e) => { e.stopPropagation(); api.select(item.id, d.n); });
      el.addEventListener('pointerenter', () => setHover(rec)); el.addEventListener('pointerleave', () => setHover(null));
      overlay.appendChild(el);
      Object.assign(rec, { anchor, el });
      pins.push(rec);
      return rec;
    }).filter(Boolean);
    const b = boundsOf(d.slab.flatMap((r) => r[0]));
    scene.add(group);
    return { n: d.n, data: d, group, slab, units, bounds: b, y: d.n * GAP, ty: d.n * GAP, show: true };
  });
  items.forEach((it) => { const own = pins.filter((p) => p.item === it); if (own.length) it.geo = own.map((p) => [p.floor, p.u.c[0], p.u.c[1]]); });
  const ALL = floors.reduce((a, f) => [Math.min(a[0], f.bounds[0]), Math.min(a[1], f.bounds[1]), Math.max(a[2], f.bounds[2]), Math.max(a[3], f.bounds[3])], [1e9, 1e9, -1e9, -1e9]);

  // подписи этажей в общем виде
  const tags = floors.map((f) => {
    const meta = FLOORS[f.n], el = document.createElement('button');
    el.type = 'button'; el.className = 'floor-tag';
    el.innerHTML = `<b>${f.n}</b><span>${meta.note}</span>`;
    el.setAttribute('aria-label', `${meta.title}: ${meta.note}`);
    el.addEventListener('click', (e) => { e.stopPropagation(); api.clearSelection(); api.setFloor(f.n); });
    overlay.appendChild(el);
    return { f, el, anchor: new THREE.Vector3(f.bounds[2], 0.5, 48) };
  });

  // удобства и входы
  const amens = (A.amen || []).filter((a) => a.p).map((a) => {
    const el = document.createElement('button');
    el.type = 'button'; el.className = `amen-pin is-${a.group}`; el.tabIndex = -1;
    el.innerHTML = `<span class="amen-ico">${A.ICON[a.ico]}</span><span class="pin-label">${a.name}</span>`;
    el.setAttribute('aria-label', a.name);
    el.addEventListener('click', (e) => { e.stopPropagation(); emit('amen', a); });
    overlay.appendChild(el);
    return { a, el, anchor: new THREE.Vector3(a.p[0], 1.8, a.p[1]), near: false };
  });

  // ── выделение ──
  const selG = new THREE.Group(); scene.add(selG);
  const selMat = new THREE.MeshBasicMaterial({ color: C.sel, transparent: true, opacity: 0.2, depthWrite: false });
  const selLine = new THREE.LineBasicMaterial({ color: C.sel });
  const ringMat = new THREE.MeshBasicMaterial({ color: C.sel, transparent: true, side: THREE.DoubleSide, depthTest: false });
  let rings = [];
  function drawSelection(rec) {
    for (const o of [...selG.children]) { o.geometry.dispose(); selG.remove(o); }
    rings = [];
    if (!rec) return;
    const polys = [rec.u.p, ...rec.u.h];
    const body = new THREE.Mesh(prism(polys, WALL + 0.1, 0.2), selMat); body.renderOrder = 4; selG.add(body);
    const a = []; for (const r of polys) for (let i = 0; i < r.length; i++) { const p = r[i], q = r[(i + 1) % r.length]; for (const y of [0.2, WALL + 0.3]) a.push(p[0], y, p[1], q[0], y, q[1]); a.push(p[0], 0.2, p[1], p[0], WALL + 0.3, p[1]); }
    const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(a, 3));
    selG.add(new THREE.LineSegments(lg, selLine));
    for (const q of rec.u.d) { const g = new THREE.RingGeometry(0.75, 1.05, 32); g.rotateX(-Math.PI / 2); const m = new THREE.Mesh(g, ringMat); m.position.set(q[0], 0.3, q[1]); m.renderOrder = 8; selG.add(m); rings.push(m); }
    floors[rec.floor].group.add(selG);
  }

  // ── маршрут ──
  const routeG = floors.map((f) => { const g = new THREE.Group(); f.group.add(g); return g; });
  const links3 = new THREE.Group(); scene.add(links3);
  const chev = (() => {
    const c = document.createElement('canvas'); c.width = 64; c.height = 64; const x = c.getContext('2d');
    x.fillStyle = '#3fd5f3'; x.fillRect(0, 0, 64, 64); x.strokeStyle = '#06202c'; x.lineWidth = 9; x.lineJoin = 'miter';
    x.beginPath(); x.moveTo(20, 10); x.lineTo(42, 32); x.lineTo(20, 54); x.stroke();
    const t = new THREE.CanvasTexture(c); t.wrapS = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
  })();
  const roadMat = new THREE.MeshBasicMaterial({ map: chev, transparent: true, depthTest: false, depthWrite: false });
  const caseMat = new THREE.MeshBasicMaterial({ color: 0x06121c, transparent: true, opacity: 0.8, depthTest: false, depthWrite: false });
  const hopMat = new THREE.MeshBasicMaterial({ color: C.sel, transparent: true, opacity: 0.9 });
  let route = null, routeBoxes = [], legPick = null;
  const marks = [];
  function soften(p) {                                              // скругляем повороты
    if (p.length < 3) return p;
    const o = [p[0]];
    for (let i = 1; i < p.length - 1; i++) {
      const a = p[i - 1], b = p[i], c = p[i + 1], A1 = Math.hypot(a[0] - b[0], a[1] - b[1]), B1 = Math.hypot(c[0] - b[0], c[1] - b[1]), r = Math.min(1.6, A1 * 0.45, B1 * 0.45);
      const s = [b[0] + (a[0] - b[0]) / A1 * r, b[1] + (a[1] - b[1]) / A1 * r], e = [b[0] + (c[0] - b[0]) / B1 * r, b[1] + (c[1] - b[1]) / B1 * r];
      for (let k = 0; k <= 6; k++) { const t = k / 6, u = 1 - t; o.push([u * u * s[0] + 2 * u * t * b[0] + t * t * e[0], u * u * s[1] + 2 * u * t * b[1] + t * t * e[1]]); }
    }
    o.push(p[p.length - 1]);
    return o;
  }
  function ribbon(p, w, y) {
    const pos = [], uv = [], ix = []; let L = 0;
    for (let i = 0; i < p.length; i++) {
      const a = p[Math.max(0, i - 1)], b = p[Math.min(p.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = -(b[1] - a[1]) / l, ny = (b[0] - a[0]) / l;
      if (i) L += Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]);
      pos.push(p[i][0] + nx * w / 2, y, p[i][1] + ny * w / 2, p[i][0] - nx * w / 2, y, p[i][1] - ny * w / 2); uv.push(L / 1.7, 1, L / 1.7, 0);
      if (i) { const q = i * 2; ix.push(q - 2, q - 1, q, q, q - 1, q + 1); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ix);
    return g;
  }
  const mark = (cls, text, f, p) => { const el = document.createElement('span'); el.className = `way-mark ${cls}`; el.innerHTML = text; overlay.appendChild(el); marks.push({ el, f, anchor: new THREE.Vector3(p[0], 1, p[1]) }); };
  function clearRoute() {
    route = null; routeBoxes = []; legPick = null;
    for (const g of [...routeG, links3]) for (const o of [...g.children]) { o.geometry.dispose(); g.remove(o); }
    marks.splice(0).forEach((m) => m.el.remove());
    container.classList.remove('has-route');
    dirty();
  }
  function drawRoute(r) {
    clearRoute(); route = r;
    if (!r) return;
    container.classList.add('has-route');
    r.legs.forEach((l) => {
      const p = soften(l.pts);
      for (const [w, mat, o, y] of [[2.1, caseMat, 9, 0.3], [1.5, roadMat, 10, 0.32]]) { const m = new THREE.Mesh(ribbon(p, w, y), mat); m.material.side = THREE.DoubleSide; m.renderOrder = o; m.frustumCulled = false; routeG[l.f].add(m); }
      routeBoxes.push({ f: l.f, b: boundsOf(l.pts) });
      if (l.hop) {
        const a = l.hop.at[l.hop.from], b = l.hop.at[l.hop.to];
        const A3 = new THREE.Vector3(a[0], l.hop.from * RGAP + 0.5, a[1]), B3 = new THREE.Vector3(b[0], l.hop.to * RGAP + 0.5, b[1]);
        const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 0.9, A3.distanceTo(B3), 10), hopMat);
        tube.position.copy(A3).lerp(B3, 0.5); tube.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), B3.clone().sub(A3).normalize());
        links3.add(tube);
        mark('is-hop', `${A.ICON[l.hop.t]}<b>на этаж ${l.hop.to}</b>`, l.hop.from, a);
        mark('is-hop is-out', `${A.ICON[l.hop.t]}<b>с этажа ${l.hop.from}</b>`, l.hop.to, b);
      }
    });
    const s = r.legs[0].pts[0], e = r.legs[r.legs.length - 1];
    mark('is-start', '<b>Старт</b>', r.legs[0].f, s);
    mark('is-end', '<b>Финиш</b>', e.f, e.pts[e.pts.length - 1]);
    dirty();
  }

  // ── камера ──
  let activeFloor = opts.floor ?? null, selected = null, hover = null, filterFn = null, fly = null, tilt = true;
  const amenOn = new Set();
  let padLeft = 0, padCur = 0, padBottom = 0, padBCur = 0, need = 3;
  const dirty = (n = 2) => { need = Math.max(need, n); };
  const sph = (t, r, pol, az) => new THREE.Vector3(t.x + r * Math.sin(pol) * Math.sin(az), t.y + r * Math.cos(pol), t.z + r * Math.sin(pol) * Math.cos(az));
  const curAz = () => { if (fly) return fly.a0 + fly.dAz; const v = camera.position.clone().sub(controls.target); return Math.atan2(v.x, v.z); };
  function flyTo(target, r, pol, az = curAz(), ms = 950) {
    controls.autoRotate = false;
    const from = camera.position.clone().sub(controls.target), s = new THREE.Spherical().setFromVector3(from);
    let dAz = az - s.theta; dAz = Math.atan2(Math.sin(dAz), Math.cos(dAz));
    const f = { t0: performance.now(), ms, T0: controls.target.clone(), T1: target.clone(), r0: s.radius, r1: r, p0: s.phi, p1: Math.max(0.001, pol), a0: s.theta, dAz };
    if (reduceMotion() || ms === 0) { controls.target.copy(target); camera.position.copy(sph(target, r, f.p1, az)); fly = null; } else fly = f;
    dirty();
  }
  // расстояние и центр, при которых прямоугольник на полу занимает свободную часть экрана (без панелей) целиком
  function fit(b, pol, y, pad = 1.06) {
    const W = container.clientWidth, H = container.clientHeight || 1, wide = window.innerWidth > 900, T = hero ? (window.innerWidth <= 900 ? 72 : 16) : wide ? 118 : route ? 52 : 124, B = hero ? 16 : 34, R = hero ? (window.innerWidth > 900 ? 76 : 12) : wide ? 92 : 18;
    const k = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) / (H / 2);                 // тангенс на пиксель
    const hx = Math.max(50, (W - padLeft) / 2 - R) * k, up = Math.max(50, (H - padBottom) / 2 - T) * k, dn = Math.max(50, (H - padBottom) / 2 - B) * k;
    const bw = (b[2] - b[0]) * pad / 2, bh = (b[3] - b[1]) * pad / 2, c = Math.cos(pol), s = Math.sin(pol);
    const ok = (r, z) => { for (const dz of [-bh - z, bh - z]) { const d = r - dz * s; if (d < 5 || bw / d > hx || (dz < 0 ? -dz * c / d > up : dz * c / d > dn)) return false; } return true; };
    // почти самый крупный масштаб, но прямоугольник стоит посередине свободного места, а не у края
    const tries = [];
    for (let q = -14; q <= 14; q++) { const z = bh * q / 14; let lo = 10, hi = 3000; for (let i = 0; i < 24; i++) { const m = (lo + hi) / 2; if (ok(m, z)) hi = m; else lo = m; } tries.push([hi, z, Math.abs((up - (bh + z) * c / (hi + (bh + z) * s)) - (dn - (bh - z) * c / (hi - (bh - z) * s)))]); }
    const lim = Math.min(...tries.map((t) => t[0])) * 1.07, best = tries.filter((t) => t[0] <= lim).sort((a, b) => a[2] - b[2])[0];
    return { k, up, dn, target: new THREE.Vector3((b[0] + b[2]) / 2, y, (b[1] + b[3]) / 2 + best[1]), r: Math.max(controls.minDistance, best[0]) };
  }
  const grow = (b, m) => { const cx = (b[0] + b[2]) / 2, cy = (b[1] + b[3]) / 2, w = Math.max(m, b[2] - b[0]) / 2, h = Math.max(m, b[3] - b[1]) / 2; return [cx - w, cy - h, cx + w, cy + h]; };
  const POL = 0.72;
  // стопка: весь центр, а для маршрута — только его этажи, разнесённые так, чтобы не закрывать друг друга
  const RGAP = 122, wideStage = () => window.innerWidth > 900;
  const stackRange = () => { const f = route ? route.legs.map((l) => l.f) : []; const lo = Math.min(...f), hi = Math.max(...f); return f.length && hi > lo ? [lo, hi, RGAP] : [0, floors.length - 1, GAP]; };
  function frameOverview(ms) {
    const H = container.clientHeight || 1, a = Math.max(120, container.clientWidth - padLeft) / H, v = Math.max(0.4, (H - padBottom) / H), [lo, hi, gap] = stackRange(), n = hi - lo;
    const r = Math.max((gap === RGAP ? (290 + n * 185) * (padBottom > 200 ? 1.06 : 1) : (hero ? (window.innerWidth <= 900 ? 660 : 575) : 620)) / v, (wideStage() ? 520 : 455) / a);
    const ph = !hero && !wideStage();
    flyTo(new THREE.Vector3(ph ? 3 : 14, gap * (lo + n / 2) + (gap === RGAP ? 6 : ph ? 8 : hero ? (window.innerWidth <= 900 ? 34 : 2) : 20), ph ? 21 : 14), r, 1.0, 0.55, ms);
  }
  function frameFloor(ms) {
    if (activeFloor === null) return frameOverview(ms);
    const { target, r } = fit(floors[activeFloor].bounds, tilt ? POL : 0.001, activeFloor * GAP, 1.03);
    flyTo(target, r, tilt ? POL : 0.001, 0, ms);
  }
  function frameBox(b, min = 46) {
    const pol = tilt ? POL : 0.001, { target, r, k, up, dn } = fit(grow(b, min), pol, (activeFloor ?? 0) * GAP, 1.12);
    // не показываем лишнюю пустоту за стенами: сдвигаем кадр внутрь здания, но сам объект остаётся в свободной части экрана
    const F = floors[activeFloor ?? 0].bounds, W = container.clientWidth, H = container.clientHeight || 1, c = Math.cos(pol), s = Math.sin(pol), hw = (W - padLeft) / 2 * k * r, v = (H - padBottom) / 2 * k;
    const far = (u) => u * r / (c - u * s), near = (u) => u * r / (c + u * s);                                  // сколько метров пола видно вверх и вниз от центра
    const inside = (x, lo, hi, a, d) => (hi - lo < a + d ? ((x - (lo + a + hi - d) / 2) * 0.4 + (lo + a + hi - d) / 2) : Math.min(hi - d, Math.max(lo + a, x)));
    const hold = (x, lo, hi) => (lo > hi ? (lo + hi) / 2 : THREE.MathUtils.clamp(x, lo, hi)), own = target.x;
    target.x = hold(inside(target.x, F[0] - 8, F[2] + 8, hw * 0.94, hw * 0.94), Math.min(own, b[2] - hw * 0.8), Math.max(own, b[0] + hw * 0.8));
    target.z = hold(inside(target.z, F[1] - 14, F[3] + 8, far(v), near(v)), b[3] - near(dn), b[1] + far(up));
    flyTo(target, r, tilt ? POL : 0.001, tilt && !fromStack ? curAz() : 0);
    fromStack = false;
  }

  // ── раскраска ──
  function setHover(rec) {
    if (hover === rec) return;
    const old = hover; hover = rec;
    for (const r of [old, rec]) if (r) paint(r);
    renderer.domElement.style.cursor = rec ? 'pointer' : '';
    dirty();
  }
  const isSel = (r) => !!selected && selected.rec === r;
  function paint(r) {
    const dim = !r.match && !isSel(r);
    const c = r.mesh.material.color.setHex(isSel(r) ? C.sel : dim ? C.dim : r.base);
    if (r === hover && !isSel(r)) c.lerp(new THREE.Color(0xffffff), 0.28);
    r.el.classList.toggle('is-selected', isSel(r));
    r.el.classList.toggle('is-dim', dim);
    r.el.classList.toggle('is-hover', r === hover);
  }
  const repaint = () => { pins.forEach(paint); dirty(); };

  // этажи всегда стоят на своей высоте: в режиме этажа остальные скрыты, камера смотрит на уровень n·GAP
  function layout(anim = true) {
    const [lo, hi, gap] = stackRange();
    floors.forEach((f) => {
      f.ty = f.n * (activeFloor === null ? gap : GAP);
      const on = activeFloor === null ? f.n >= lo && f.n <= hi : f.n === activeFloor;
      if (on && !f.show && activeFloor === null && anim && !reduceMotion()) f.y = f.ty + (f.n > (lastFloor ?? 0) ? 70 : -40);
      if (activeFloor !== null) f.y = f.ty;
      f.show = on; f.group.visible = on; f.group.position.y = f.y; f.delay = 0;
    });
    const y = activeFloor === null ? gap * (lo + hi) / 2 : activeFloor * GAP;
    sun.position.set(-90, y + 190, -70); sun.target.position.set(0, y, 12);
    shadowUntil = performance.now() + (anim ? 900 : 1600);
    renderer.shadowMap.needsUpdate = true;
    sun.castShadow = activeFloor !== null;                          // в стопке верхний этаж не должен затенять нижний
    links3.visible = activeFloor === null && gap === RGAP;
    container.classList.toggle('is-stack', activeFloor === null);
    dirty();
  }
  let lastFloor = activeFloor, shadowUntil = 0, fromStack = false;

  const nearAmen = (rec) => ['wc', 'lift', 'esc'].map((g) => {
    let b = null, bd = 1e9;
    for (const m of amens) if (m.a.floor === rec.floor && m.a.group === g) { const d = Math.hypot(m.a.p[0] - rec.u.c[0], m.a.p[1] - rec.u.c[1]); if (d < bd) { bd = d; b = m; } }
    return b;
  }).filter(Boolean);

  const api = {
    floors, pins, camera, controls, renderer,
    on(ev, cb) { (listeners[ev] ||= []).push(cb); return api; },
    get floor() { return activeFloor; },
    get selected() { return selected && { item: selected.item, floor: selected.floor }; },
    setFloor(n, o = {}) {
      if (n !== activeFloor) { fromStack = activeFloor === null; lastFloor = activeFloor; activeFloor = n; layout(); lastFloor = n; }
      if (!o.keepCamera) frameFloor();
      if (!o.silent) emit('floor', n);
      dirty();
    },
    select(id, floor) {
      const rec = pins.find((p) => p.item.id === id && (floor == null || Number.isNaN(floor) || p.floor === floor)) || pins.find((p) => p.item.id === id);
      if (!rec) return null;
      selected = { rec, item: rec.item, floor: rec.floor };
      if (activeFloor !== rec.floor) api.setFloor(rec.floor, { keepCamera: true });
      drawSelection(rec); repaint();
      const near = nearAmen(rec);
      amens.forEach((m) => { m.near = near.includes(m); m.el.classList.toggle('is-near', m.near); });
      emit('select', { item: rec.item, floor: rec.floor, near: near.map((m) => m.a) });
      frameBox(rec.bounds, Math.max(52, Math.min(110, Math.sqrt(rec.area) * 2.4)));
      return rec;
    },
    clearSelection(o = {}) {
      if (!selected) return;
      selected = null; drawSelection(null); repaint();
      amens.forEach((m) => { m.near = false; m.el.classList.remove('is-near'); });
      if (!o.silent) emit('select', null);
    },
    setFilter(fn) { filterFn = fn; pins.forEach((p) => { p.match = !fn || fn(p.item); }); repaint(); },
    setAmenities(gs) { amenOn.clear(); gs.forEach((g) => amenOn.add(g)); amens.forEach((m) => m.el.classList.toggle('show-label', amenOn.has(m.a.group))); dirty(); },
    setView(kind) {
      tilt = kind !== 'top';
      if (activeFloor === null && !tilt) return api.setFloor(0);
      if (route) return api.showLeg(legPick);
      if (selected) frameBox(selected.rec.bounds, 60); else frameFloor();
    },
    reset() { api.clearSelection(); tilt = true; api.setFloor(null); },
    zoom(k) {
      const v = camera.position.clone().sub(controls.target), s = new THREE.Spherical().setFromVector3(v);
      flyTo(controls.target.clone(), THREE.MathUtils.clamp(s.radius * k, controls.minDistance, controls.maxDistance), s.phi, s.theta, 350);
    },
    setPadding(l, b) { padLeft = l || 0; padBottom = b || 0; dirty(); },
    // маршрут: показать целиком (null) или участок на одном этаже
    setRoute(r) { const had = route; drawRoute(r); if (r) api.showLeg(0); else if (had && activeFloor === null) { layout(); frameFloor(); } },
    showLeg(i) {
      if (!route) return;
      legPick = i;
      if (i === null && route.legs.some((l) => l.f !== route.legs[0].f)) { api.setFloor(null); return; }
      const L = routeBoxes[i ?? 0];
      if (activeFloor !== L.f) api.setFloor(L.f, { keepCamera: true });
      frameBox(L.b, 44);
    },
    showPoint(f, p) { if (activeFloor !== f) api.setFloor(f, { keepCamera: true }); frameBox([p[0], p[1], p[0], p[1]], 42); },
    dispose() { renderer.setAnimationLoop(null); ro.disconnect(); io.disconnect(); controls.dispose(); renderer.dispose(); container.innerHTML = ''; },
  };

  // ── указатель ──
  const ray = new THREE.Raycaster(), ptr = new THREE.Vector2();
  const toNdc = (e) => { const r = renderer.domElement.getBoundingClientRect(); ptr.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1); ray.setFromCamera(ptr, camera); };
  const unitAt = (e) => { if (activeFloor === null) return null; toNdc(e); const h = ray.intersectObjects(floors[activeFloor].units.map((u) => u.mesh), false)[0]; return h ? h.object.userData.rec : null; };
  let down = null, multi = false;
  renderer.domElement.addEventListener('pointerdown', (e) => { if (down && e.pointerId !== down.id) multi = true; else multi = false; down = { x: e.clientX, y: e.clientY, id: e.pointerId, t: performance.now() }; });
  renderer.domElement.addEventListener('pointerup', (e) => {
    const d = down; down = null;
    if (!d || multi || Math.hypot(e.clientX - d.x, e.clientY - d.y) > 7 || e.button > 0) return;
    if (activeFloor === null) {
      toNdc(e);
      const h = ray.intersectObjects(floors.filter((f) => f.show).map((f) => f.slab), false)[0];
      if (h) api.setFloor(h.object.userData.floor);
      return;
    }
    const rec = unitAt(e);
    if (rec) api.select(rec.item.id, rec.floor);
    else if (!route) api.clearSelection();                          // пустое помещение или коридор: ничего не выбираем
  });
  renderer.domElement.addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse' && !e.buttons) setHover(unitAt(e)); });
  renderer.domElement.addEventListener('pointerleave', () => setHover(null));
  controls.addEventListener('change', () => dirty());
  let idle = null;
  controls.addEventListener('start', () => {
    fly = null;
    if (!hero) return;
    controls.autoRotate = false; clearTimeout(idle);
    idle = setTimeout(() => { if (!reduceMotion() && activeFloor === null) controls.autoRotate = true; }, 7000);
  });

  // ── размер ──
  function applyOffset() {
    const w = container.clientWidth, h = container.clientHeight;
    if (!w || !h) return;
    if (Math.abs(padCur) < 0.5 && Math.abs(padBCur) < 0.5) camera.clearViewOffset(); else camera.setViewOffset(w, h, -padCur / 2, padBCur / 2, w, h);
  }
  function resize() {
    const w = container.clientWidth, h = container.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); applyOffset(); dirty(3);
  }
  const ro = new ResizeObserver(resize); ro.observe(container);
  let running = true;
  const io = new IntersectionObserver(([en]) => { running = en.isIntersecting; dirty(); }, { threshold: 0 }); io.observe(container);

  // ── кадр ──
  const v3 = new THREE.Vector3();
  let cw = 1, ch = 1;
  const project = (a, f) => { v3.copy(a); v3.y += floors[f].y; v3.project(camera); return v3.z > 1 ? null : [((v3.x + 1) / 2) * cw, ((1 - v3.y) / 2) * ch]; };
  const put = (el, s) => { if (!s) { if (el.style.display !== 'none') el.style.display = 'none'; return; } el.style.display = ''; el.style.transform = `translate3d(${s[0].toFixed(1)}px, ${s[1].toFixed(1)}px, 0)`; };
  const measure = document.createElement('canvas').getContext('2d');
  const widthOf = (r, size) => { if (r.ws !== size) { measure.font = `600 ${size}px "Golos Text", sans-serif`; r.w = measure.measureText(r.item.name).width; r.ws = size; } return r.w; };
  function drawOverlay() {
    cw = container.clientWidth; ch = container.clientHeight;
    const placed = [], clash = (r) => placed.some((q) => r[0] < q[2] && r[2] > q[0] && r[1] < q[3] && r[3] > q[1]);
    for (const m of marks) { const s = activeFloor === m.f || (activeFloor === null && !m.el.classList.contains('is-out')) ? project(m.anchor, m.f) : null;
      // метка у края экрана сдвигается внутрь, а её уголок остаётся на точке
      if (s && s[0] > -20 && s[0] < cw + 20) { m.w ||= m.el.offsetWidth; const h = m.w / 2 + 6, x = Math.min(cw - h, Math.max(h, s[0])); m.el.style.setProperty('--dx', `${Math.max(-h + 18, Math.min(h - 18, s[0] - x)).toFixed(1)}px`); s[0] = x; }
      put(m.el, s); if (s) placed.push([s[0] - 34, s[1] - 34, s[0] + 34, s[1] + 2]); }
    const mpp = (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * camera.position.distanceTo(controls.target)) / ch;   // метров в пикселе
    const list = [];
    for (const r of pins) {
      const vis = activeFloor === r.floor || (activeFloor === null && !!filterFn && r.match);
      const s = vis ? project(r.anchor, r.floor) : null;
      if (!s || s[0] < -40 || s[0] > cw + 40 || s[1] < -20 || s[1] > ch + 20) { put(r.el, null); continue; }
      list.push([r, s]);
    }
    const rank = (r) => (isSel(r) ? 1e6 : r === hover ? 5e5 : 0) + (filterFn && r.match ? 1e5 : 0) + r.area;
    list.sort((a, b) => rank(b[0]) - rank(a[0]));
    for (const [r, s] of list) {
      const px = Math.sqrt(r.area) / mpp, size = isSel(r) ? 15 : Math.round(Math.max(11, Math.min(19, px / 6.5)));
      const w = widthOf(r, size) / 2 + (isSel(r) ? 13 : 5), h = size * 0.5 + (isSel(r) ? 9 : 2), top = isSel(r) ? 26 : 0;
      const box = [s[0] - w, s[1] - h - top, s[0] + w, s[1] + h - top];
      const ok = isSel(r) || r === hover || (!r.el.classList.contains('is-dim') && !clash(box) && (px > 9 || (filterFn && r.match)));
      if (!ok) { put(r.el, null); continue; }
      placed.push(box);
      if (r.fs !== size) { r.el.style.fontSize = `${size}px`; r.fs = size; }
      put(r.el, s);
    }
    for (const m of amens) {
      const on = amenOn.has(m.a.group) || m.near;
      const s = activeFloor === m.a.floor && (on || (!hero && mpp < 0.42)) ? project(m.anchor, m.a.floor) : null;
      if (!s || (!on && clash([s[0] - 11, s[1] - 11, s[0] + 11, s[1] + 11]))) { put(m.el, null); continue; }
      m.el.classList.toggle('is-flip', s[0] > cw - (window.innerWidth > 900 ? 300 : 130));          // у правого края подпись слева от значка
      put(m.el, s); placed.push([s[0] - 11, s[1] - 11, s[0] + 11, s[1] + 11]);
    }
    for (const t of tags) put(t.el, activeFloor === null && t.f.show ? project(t.anchor, t.f.n) : null);
  }

  resize();
  controls.target.set(0, 0, 12); camera.position.set(0, 300, 300);
  layout(false);
  const intro = !reduceMotion() && opts.intro !== false && activeFloor === null;
  const t0 = performance.now();
  if (intro) floors.forEach((f, i) => { f.y = f.ty + 110 + i * 40; f.delay = t0 + 80 + i * 130; });
  frameFloor(0);
  if (hero && activeFloor === null) controls.autoRotate = !reduceMotion() && !coarse;
  let last = performance.now();
  renderer.setAnimationLoop((now) => {
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (!running || document.hidden) return;
    const k = reduceMotion() ? 1 : 1 - Math.exp(-dt * 6);
    for (const f of floors) {
      if (!f.show) continue;
      if (f.delay && now < f.delay) { f.group.visible = false; dirty(); continue; }
      f.group.visible = true;
      if (Math.abs(f.ty - f.y) > 0.02) { f.y += (f.ty - f.y) * k; dirty(); } else f.y = f.ty;
      f.group.position.y = f.y;
    }
    if (now < shadowUntil + 400) renderer.shadowMap.needsUpdate = true;
    if (fly) {
      const t = Math.min(1, (now - fly.t0) / fly.ms), e = ease(t);
      controls.target.lerpVectors(fly.T0, fly.T1, e);
      camera.position.copy(sph(controls.target, fly.r0 + (fly.r1 - fly.r0) * e, fly.p0 + (fly.p1 - fly.p0) * e, fly.a0 + fly.dAz * e));
      if (t >= 1) fly = null;
      dirty();
    }
    if (Math.abs(padLeft - padCur) > 0.5 || Math.abs(padBottom - padBCur) > 0.5) { padCur += (padLeft - padCur) * k; padBCur += (padBottom - padBCur) * k; applyOffset(); dirty(); } else if (padCur !== padLeft || padBCur !== padBottom) { padCur = padLeft; padBCur = padBottom; applyOffset(); dirty(); }
    if (!fly && !hero) { const t = controls.target, x = THREE.MathUtils.clamp(t.x, ALL[0], ALL[2]), z = THREE.MathUtils.clamp(t.z, ALL[1], ALL[3]); if (x !== t.x || z !== t.z) { camera.position.x += x - t.x; camera.position.z += z - t.z; t.x = x; t.z = z; } }
    if (route && !reduceMotion()) { chev.offset.x = -((now / 900) % 1); dirty(1); }
    if (rings.length) { const p = reduceMotion() ? 0.3 : (now / 1500) % 1; rings.forEach((r) => r.scale.setScalar(1 + p * 1.1)); ringMat.opacity = 1 - p * 0.85; dirty(1); }
    controls.update(dt);
    if (controls.autoRotate) dirty(1);
    if (need <= 0) return;
    need--;
    const dc = camera.position.distanceTo(controls.target); scene.fog.near = Math.max(700, dc * 0.9); scene.fog.far = scene.fog.near + 800;
    renderer.render(scene, camera);
    drawOverlay();
  });

  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { pins.forEach((p) => { p.ws = 0; }); dirty(); });
  emit('ready');
  return api;
}
