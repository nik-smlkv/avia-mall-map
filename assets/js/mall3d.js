// Avia Mall — объёмная модель центра из планов БТИ (assets/js/geo.js). Единица сцены — метр.
// Стены, витрины и двери стоят там же, где на плане. Интерактивны только помещения с магазином:
// пустые помещения — это просто пол и стены, без подписи, подсветки и клика.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { MapControls } from 'three/addons/controls/MapControls.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { buildDecks, buildGhost, buildCar } from './deck3d.js?v=i23';
import { buildPlane, pathMaterial } from './flight.js?v=i23';
import { LOGOS } from './logos.js?v=i23';

export const FLOORS = [
  { n: 0, title: 'Этаж 0', note: 'Выход к метро, Green, галерея' },
  { n: 1, title: 'Этаж 1', note: 'Главный вход, одежда и обувь' },
  { n: 2, title: 'Этаж 2', note: 'Зона кафе, вход с паркинга P3' },
  { n: 3, title: 'Этаж 3', note: 'Антресоль второго этажа' },
];
// Паркинг примыкает к южной стене: P1 стоит вровень с этажом 1, P3 — с этажом 2, остальные уровни связаны лифтом и лестницами
export const PARK = 10;
export const DECKS = [
  { n: 11, code: 'P1', title: 'Паркинг P1', note: 'Вровень с этажом 1, въезд с улицы' },
  { n: 12, code: 'P2', title: 'Паркинг P2', note: 'Между этажами 1 и 2' },
  { n: 13, code: 'P3', title: 'Паркинг P3', note: 'Вровень с этажом 2' },
  { n: 14, code: 'P4', title: 'Паркинг P4', note: 'Над этажом 2' },
  { n: 15, code: 'P5', title: 'Паркинг P5', note: 'Южный ряд под открытым небом' },
  { n: 16, code: 'P6', title: 'Паркинг P6', note: 'Верхний, под открытым небом' },
];
export const isPark = (n) => n !== null && n >= PARK;
export const levelOf = (n) => (n === PARK ? { n, code: 'P', title: 'Паркинг', note: '6 уровней, вход в центр с каждого' } : FLOORS.find((f) => f.n === n) && { code: String(n), ...FLOORS.find((f) => f.n === n) } || DECKS.find((d) => d.n === n));
const PAIR = { 1: 11, 2: 13, 11: 1, 13: 2 };

// Лифтовая панель этажей (вверху — старший этаж)
export function buildLift(el, onPick, { all = 'Все', park = false } = {}) {
  el.innerHTML = `<button type="button" class="all" data-f="all" aria-pressed="true" aria-label="Все этажи">${all}</button><span class="lift-sep" aria-hidden="true"></span>` +
    FLOORS.map((f) => `<button type="button" data-f="${f.n}" aria-pressed="false" aria-label="${f.title}">${f.n}</button>`).join('') +
    (park ? `<button type="button" class="is-park" data-f="${PARK}" aria-pressed="false" aria-label="Паркинг, шесть уровней">P</button><div class="lift-sub" role="group" aria-label="Уровни паркинга">${DECKS.map((d) => `<button type="button" data-f="${d.n}" aria-pressed="false" aria-label="${d.title}: ${d.note}">${d.code}</button>`).join('')}</div>` : '');
  el.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (b) onPick(b.dataset.f === 'all' ? null : +b.dataset.f);
  });
  return (n) => {
    el.classList.toggle('in-park', isPark(n));
    el.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.f === (n === null ? 'all' : String(n)) || (+b.dataset.f === PARK && isPark(n)))));
  };
}

// Цвет помещения — по группе категорий. Виден, только когда посетитель выбрал категорию или ищет: до этого все магазины одного спокойного тона
export const GROUPS = [
  { key: 'wear', label: 'Одежда, обувь, аксессуары', cats: ['fashion', 'shoes', 'accessories', 'jewelry'], color: 0x46a6e6 },
  { key: 'care', label: 'Косметика, аптеки, оптика', cats: ['beauty', 'health'], color: 0x2fc4ab },
  { key: 'food', label: 'Продукты, кафе', cats: ['groceries', 'food'], color: 0x74c95e },
  { key: 'tech', label: 'Техника и связь', cats: ['electronics'], color: 0x9b91f8 },
  { key: 'serv', label: 'Банки и услуги', cats: ['services'], color: 0xe886b8 },
  { key: 'home', label: 'Дом, животные, подарки', cats: ['home', 'pets', 'other'], color: 0xe8a05a },
];
export const colorOf = (cat) => (GROUPS.find((g) => g.cats.includes(cat)) || GROUPS[5]).color;

const C = {
  bg: 0x07131f, slab: 0x15304a, hall: 0x355a7d, wall: 0xc9dbe8, inner: 0xa9c0d2, col: 0x8fa9be, glass: 0x7fdcf5, rail: 0x7fdcf5,
  shop: 0x5b7c9b, wc: 0x27465f, stair: 0x23435f, lift: 0x7f9db6, esc: 0x2a4258, step: 0x7f9db6, sel: 0xffc61a, dim: 0x35526d, route: 0x3fd5f3,
};
const WALL = 2.3, GLASS = 2, GAP = 44, PGAP = 36;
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
  const A = window.AVIA, G = window.AVIA_GEO, P = window.AVIA_PARK;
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
  const nameLayer = document.createElement('div');                  // имена на полу помещений, ниже всех остальных меток
  nameLayer.className = 'name-layer'; nameLayer.setAttribute('aria-hidden', 'true'); overlay.appendChild(nameLayer);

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
      const mesh = new THREE.Mesh(prism(rings, u.k ? 1.15 : 0.14, 0.02), lam(C.shop));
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
      const sg = document.createElement('span'); sg.className = 'unit-sign'; sg.style.display = 'none'; nameLayer.appendChild(sg);
      Object.assign(rec, { anchor, el, sg });
      pins.push(rec); rec.no = pins.length;
      return rec;
    }).filter(Boolean);
    const b = boundsOf(d.slab.flatMap((r) => r[0]));
    scene.add(group);
    return { n: d.n, data: d, group, slab, units, bounds: b, h: d.n, y: d.n * GAP, ty: d.n * GAP, show: true };
  });
  items.forEach((it) => { const own = pins.filter((p) => p.item === it); if (own.length) it.geo = own.map((p) => [p.floor, p.u.c[0], p.u.c[1]]); });
  let ALL = floors.reduce((a, f) => [Math.min(a[0], f.bounds[0]), Math.min(a[1], f.bounds[1]), Math.max(a[2], f.bounds[2]), Math.max(a[3], f.bounds[3])], [1e9, 1e9, -1e9, -1e9]);

  // ── паркинг ──
  const park = P && !hero ? buildDecks(P) : null, decks = park ? park.decks : [];
  decks.forEach((d) => { d.y = d.ty = d.h * GAP; d.group.visible = false; scene.add(d.group); });
  const ghost = P ? buildGhost(P) : null;
  if (ghost) { ghost.group.scale.y = GAP; scene.add(ghost.group); }
  const levels = [...floors, ...decks], at = (n) => levels.find((l) => l.n === n);
  const zAt = (n, p) => (park && n > PARK ? park.heightAt(p[0], p[1]) : 0);          // высота пола в точке: на паркинге есть рампы
  const outline = new THREE.Group();                                                // контур центра рядом с уровнем, который не совпадает с этажом
  if (park) {
    const a = []; for (const rr of floors[2].data.slab) { const q = rr[0]; for (let i = 0; i < q.length; i++) { const u = q[i], w = q[(i + 1) % q.length]; a.push(u[0], 0, u[1], w[0], 0, w[1]); } }
    const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(a, 3));
    outline.add(new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ color: 0x6f93ae, transparent: true, opacity: 0.6 })));
    const fm = new THREE.Mesh(mergeGeometries(floors[2].data.slab.map((rr) => flat(rr, -0.3))), new THREE.MeshBasicMaterial({ color: 0x10273b })); outline.add(fm);
    outline.visible = false; scene.add(outline);
  }

  // подписи этажей в общем виде
  const tags = [...floors, ...decks].map((f) => {
    const meta = levelOf(f.n), el = document.createElement('button');
    el.type = 'button'; el.className = 'floor-tag';
    el.innerHTML = `<b>${meta.code}</b><span>${meta.note}</span>`;
    el.setAttribute('aria-label', `${meta.title}: ${meta.note}`);
    el.addEventListener('click', (e) => { e.stopPropagation(); api.clearSelection(); api.setFloor(f.n); });
    overlay.appendChild(el);
    return { f, el, anchor: new THREE.Vector3(f.bounds[2], 0.5, f.deck ? 96 : 48) };
  });
  const jump = (cls, html, label, n) => { const el = document.createElement('button'); el.type = 'button'; el.className = `floor-tag ${cls}`; el.innerHTML = html; el.setAttribute('aria-label', label); el.addEventListener('click', (e) => { e.stopPropagation(); if (hero) return emit('park'); api.clearSelection(); api.setFloor(n()); }); overlay.appendChild(el); return el; };
  const parkTag = ghost ? { el: jump('is-parking', '<b>P</b><span>Паркинг, 6 уровней</span>', 'Паркинг, 6 уровней', () => PARK), anchor: new THREE.Vector3(P.x[0] + 18, 3.6 * GAP, (P.y[0] + P.y[3]) / 2) } : null;
  // с этажа 1 или 2 видно уровень паркинга у той же стены: переход на него одним нажатием
  const sideTag = park ? { el: jump('is-side', '<b>P1</b><span>Паркинг рядом</span>', 'Открыть паркинг на этом уровне', () => PAIR[activeFloor]), anchor: new THREE.Vector3(3, 0.5, (P.y[0] + P.y[1]) / 2) } : null;
  const signs = [];
  decks.forEach((d) => {
    const pair = PAIR[d.n], sign = (x, z, html, cls = '') => { const el = document.createElement('span'); el.className = `deck-sign ${cls}`; el.innerHTML = html; overlay.appendChild(el); signs.push({ f: d.n, el, anchor: new THREE.Vector3(x, 1.4, z) }); };
    d.data.doors.forEach((q) => sign((q.x[0] + q.x[1]) / 2, P.y[0] + 0.3, `${A.ICON[q.id === 'w' ? 'lift' : 'stair']}<b>${pair ? `Этаж ${pair} и ${q.id === 'w' ? 'лифты' : 'лестница'}` : `В центр: ${q.id === 'w' ? 'лифты' : 'лестница'}`}</b>`));
    if (d.k === 0) P.gates.forEach((q) => sign(q.x + (q.id === 'w' ? -5 : 5), (q.y[0] + q.y[1]) / 2, `${A.ICON.car}<b>Въезд</b>`, 'is-gate'));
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
  const routeG = new Map(levels.map((f) => { const g = new THREE.Group(); f.group.add(g); return [f.n, g]; }));
  const links3 = new THREE.Group(); scene.add(links3);
  const caseMat = new THREE.MeshBasicMaterial({ color: 0x06121c, transparent: true, opacity: 0.8, depthTest: false, depthWrite: false });
  let route = null, routeBoxes = [], legPick = null, paths = [], beside = new Set(), halts = new Set();            // halts — магазины-остановки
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
  function ribbon(p, w, y, h = null) {
    const pos = [], uv = [], ix = []; let L = 0;
    for (let i = 0; i < p.length; i++) {
      const a = p[Math.max(0, i - 1)], b = p[Math.min(p.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = -(b[1] - a[1]) / l, ny = (b[0] - a[0]) / l;
      if (i) L += Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]);
      const yy = h ? y + h(p[i]) : y; pos.push(p[i][0] + nx * w / 2, yy, p[i][1] + ny * w / 2, p[i][0] - nx * w / 2, yy, p[i][1] - ny * w / 2); uv.push(L / 1.7, 1, L / 1.7, 0);
      if (i) { const q = i * 2; ix.push(q - 2, q - 1, q, q, q - 1, q + 1); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ix);
    return g;
  }
  const dense = (p) => { const o = [p[0]]; for (let i = 1; i < p.length; i++) { const a = p[i - 1], b = p[i], n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.8)); for (let k = 1; k <= n; k++) o.push([a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n]); } return o; };
  const mark = (cls, text, f, p) => { const el = document.createElement('span'); el.className = `way-mark ${cls}`; el.innerHTML = text; overlay.appendChild(el); marks.push({ el, f, anchor: new THREE.Vector3(p[0], 1 + zAt(f, p), p[1]) }); };
  // маршрут с остановками: на этаже видна только текущая часть пути, иначе дорога туда и обратно сливается. Весь путь — в общем виде
  let parts = [];
  const partOn = (f, k) => { if (k === undefined || legPick === null || activeFloor === null || !W) return true; const c = parts[W.i]; return k === c || !paths.some((w, i) => w.f === f && parts[i] === c); };
  function clearRoute() {
    route = null; routeBoxes = []; legPick = null; paths = []; beside = new Set(); W = null; const was = [...halts]; halts.clear(); was.forEach(paint); walker.visible = false;
    for (const g of [...routeG.values(), links3]) for (const o of [...g.children]) { o.geometry.dispose(); if (o.material !== caseMat) o.material.dispose(); g.remove(o); }
    marks.splice(0).forEach((m) => m.el.remove());
    container.classList.remove('has-route');
    dirty();
  }
  function drawRoute(r) {
    clearRoute(); route = r;
    if (!r) return;
    container.classList.add('has-route');
    const slot = slots(null), to = (n) => (isPark(n) ? `на уровень ${levelOf(n).code}` : `на этаж ${n}`), from = (n) => (isPark(n) ? `с уровня ${levelOf(n).code}` : `с этажа ${n}`);
    let part = 0; parts = r.legs.map((l) => (l.stop ? part++ : part));
    r.legs.forEach((l, i) => {
      const was = marks.length, tagHops = () => marks.slice(was).forEach((m) => { m.part = parts[i]; });
      const deck = isPark(l.f), p = deck ? dense(soften(l.pts)) : soften(l.pts), h = deck ? (q) => zAt(l.f, q) : null;
      const road = pathMaterial(1.7);
      for (const [w, mat, o, y] of [[2.1, caseMat, 9, 0.3], [1.5, road, 10, 0.32]]) { const m = new THREE.Mesh(ribbon(p, w, y, h), mat); m.material.side = THREE.DoubleSide; m.renderOrder = o; m.frustumCulled = false; m.userData.part = parts[i]; routeG.get(l.f).add(m); }
      const cum = [0]; for (let i = 1; i < p.length; i++) cum.push(cum[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]));
      paths.push({ f: l.f, p, cum, L: cum[cum.length - 1], mat: road });
      routeBoxes.push({ f: l.f, b: boundsOf(l.pts) });
      if (l.hop) {
        const a = l.hop.at[l.hop.from], b = l.hop.at[l.hop.to];
        if (l.hop.t === 'door') { mark('is-hop is-door', `${A.ICON.door}<b>${isPark(l.hop.to) ? `Паркинг ${levelOf(l.hop.to).code}` : `Вход, этаж ${l.hop.to}`}</b>`, l.hop.from, a); tagHops(); return; }
        const A3 = new THREE.Vector3(a[0], slot.get(l.hop.from) + 0.5, a[1]), B3 = new THREE.Vector3(b[0], slot.get(l.hop.to) + 0.5, b[1]);
        // набор высоты: дуга выходит по направлению прилёта и подходит к следующему этажу по направлению вылета
        const way = (u, v) => { const n = Math.hypot(v[0] - u[0], v[1] - u[1]) || 1; return new THREE.Vector3((v[0] - u[0]) / n, 0, (v[1] - u[1]) / n); }, nx = r.legs[i + 1].pts;
        const c = Math.min(26, Math.abs(B3.y - A3.y) * 0.5), curve = new THREE.CubicBezierCurve3(A3, A3.clone().addScaledVector(way(p[p.length - 2], p[p.length - 1]), c), B3.clone().addScaledVector(nx.length > 1 ? way(nx[0], nx[1]) : new THREE.Vector3(1, 0, 0), -c), B3);
        const len = curve.getLength(), mat = pathMaterial(len, { tube: true }), tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 60, 0.75, 8), mat);
        tube.renderOrder = 11; tube.frustumCulled = false; links3.add(tube); paths[i].arc = { curve, len, mat };
        mark('is-hop', `${A.ICON[l.hop.t]}<b>${to(l.hop.to)}</b>`, l.hop.from, a);
        mark('is-hop is-out', `${A.ICON[l.hop.t]}<b>${from(l.hop.from)}</b>`, l.hop.to, b); tagHops();
      }
    });
    const s = r.legs[0].pts[0], e = r.legs[r.legs.length - 1];
    mark('is-start', `${A.ICON.plane}<b>Вылет</b>`, r.legs[0].f, s); if (r.stops) marks[marks.length - 1].part = 0;
    if (r.to.kind !== 'unit' && r.to.kind !== 'bay') mark('is-end', `${A.ICON.end}<b>${A.esc(r.to.name.replace(/, этаж \d$/, ''))}</b>`, e.f, e.pts[e.pts.length - 1]);
    for (const q of r.stops || []) {
      mark('is-end is-halt', `<i>${q.n}</i><b>${A.esc(q.pl.name.replace(/, этаж \d$/, ''))}</b>`, q.pl.f, q.pl.kind === 'unit' ? q.pl.c : q.p);
      for (const x of pins) if (q.pl.id && x.item.id === q.pl.id && x.floor === q.pl.f) { halts.add(x); paint(x); }
    }
    // на маршруте подписаны только магазины вдоль пути: по ним человек и сверяется
    for (const q of pins) { const b = q.bounds; if (paths.some((w) => w.f === q.floor && w.p.some(([x, z]) => Math.hypot(Math.max(b[0] - x, 0, x - b[2]), Math.max(b[1] - z, 0, z - b[3])) < 7))) beside.add(q); }
    dirty();
  }

  // ── показ пути: метка идёт по маршруту, этажи переключаются сами ──
  const { craft, shadow } = buildPlane(), walker = new THREE.Group(); walker.add(craft, shadow); walker.visible = false; scene.add(walker);
  let W = null;                                                     // { i: участок, d: пройдено на нём, phase, t, dur, from, play }
  const pointAt = (i, d) => {
    const { p, cum } = paths[i]; let k = 1; while (k < p.length - 1 && cum[k] < d) k++;
    const l = cum[k] - cum[k - 1] || 1, t = Math.min(1, Math.max(0, (d - cum[k - 1]) / l));
    return [p[k - 1][0] + (p[k][0] - p[k - 1][0]) * t, p[k - 1][1] + (p[k][1] - p[k - 1][1]) * t];
  };
  const tell = () => { if (W) emit('walk', { leg: W.i, d: W.d, phase: W.phase, play: W.play, done: W.phase === 'done' }); dirty(); };
  const phase = (name, dur) => { W.phase = name; W.t = 0; W.dur = dur; W.from = W.d; };
  function startLeg(i, d = 0, wait = 1.15) { W.i = i; W.d = d; phase('aim', wait); api.showLeg(i); }
  function stepWalk(dt) {
    if (!W || !W.play) return;
    W.t += dt;
    const L = paths[W.i].L, hop = route.legs[W.i].hop, k = Math.min(1, W.t / W.dur);
    if (W.phase === 'aim' && k >= 1) phase('go', Math.min(8, Math.max(0.8, (L - W.d) / 17 + 1)));
    else if (W.phase === 'go') {
      W.d = W.from + (L - W.from) * (k < 0.5 ? 2 * k * k : 1 - 2 * (1 - k) * (1 - k));
      if (k >= 1) {
        W.d = L;
        if (!hop && W.i < paths.length - 1) phase('halt', 1.5); else if (!hop) { phase('done', 1); W.play = false; } else if (at(hop.from).h === at(hop.to).h) phase('gate', 0.9);
        else { phase('out', 1.5); api.setFloor(null); }                                   // отъезжаем: видно оба этажа и лифт или эскалатор между ними
      }
    } else if (W.phase === 'out' && k >= 1) phase('ride', 2.3);
    else if ((W.phase === 'ride' || W.phase === 'gate' || W.phase === 'halt') && k >= 1) startLeg(W.i + 1);
    tell();
  }
  // самолётик: взлетает на старте, держит высоту над стенами, кренится в поворотах, садится у цели
  const nose = new THREE.Vector3(), wing = new THREE.Vector3(), top = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), face = new THREE.Matrix4();
  const smooth = (t) => { const q = Math.min(1, Math.max(0, t)); return q * q * (3 - 2 * q); };
  function placeWalker(now) {
    if (!W) { walker.visible = false; return; }
    paths.forEach((q, i) => {                                       // след за самолётом
      q.mat.uniforms.head.value = i < W.i || W.phase === 'done' ? q.L + 40 : i === W.i ? W.d : 0;
      if (q.arc) q.arc.mat.uniforms.head.value = i < W.i ? q.arc.len + 40 : i === W.i && W.phase === 'ride' ? ease(Math.min(1, W.t / W.dur)) * q.arc.len : 0;
    });
    walker.visible = W.phase !== 'idle' && activeFloor !== PARK;
    if (!walker.visible) return;
    const px = mppNow(), s = px * 23, cruise = px * 15, q = paths[W.i], land = W.i === paths.length - 1 || !!route.legs[W.i].stop, rise = !W.i || !!route.legs[W.i - 1].stop;   // на остановках садится и взлетает
    let roll = 0;
    if (W.phase === 'ride' && q.arc) {
      const e = ease(Math.min(1, W.t / W.dur));
      q.arc.curve.getPointAt(e, craft.position); q.arc.curve.getTangentAt(e, nose); craft.position.y += cruise;
      shadow.visible = false;
    } else {
      const f = at(q.f), T = Math.min(16, q.L * 0.4), R = Math.min(3.5, q.L / 2);
      const high = (d) => cruise * Math.min(rise ? smooth(d / T) : 1, land ? smooth((q.L - d) / T) : 1);
      const dirAt = (d) => { const a = pointAt(W.i, Math.max(0, d - R)), b = pointAt(W.i, Math.min(q.L, d + R)); return Math.atan2(b[1] - a[1], b[0] - a[0]); };
      const p = pointAt(W.i, W.d), a = dirAt(W.d), y = f.y + zAt(f.n, p) + 0.5, climb = (high(Math.min(q.L, W.d + 1)) - high(Math.max(0, W.d - 1))) / 2;
      let turn = dirAt(Math.min(q.L, W.d + R)) - dirAt(Math.max(0, W.d - R)); turn = Math.atan2(Math.sin(turn), Math.cos(turn));
      roll = THREE.MathUtils.clamp(turn * 0.55, -0.6, 0.6);
      const hover = W.play && (W.phase === 'out' || W.phase === 'gate') ? Math.sin(now / 260) * px * 1.2 : 0;
      craft.position.set(p[0], y + high(W.d) + s * 0.2 + hover, p[1]);
      nose.set(Math.cos(a), THREE.MathUtils.clamp(climb, -0.4, 0.4), Math.sin(a)).normalize();
      shadow.visible = f.show; shadow.position.set(p[0], y, p[1]); shadow.rotation.y = -a; shadow.scale.setScalar(s);
      if (!f.show) walker.visible = false;
    }
    wing.crossVectors(nose, UP).normalize(); top.crossVectors(wing, nose);
    craft.quaternion.setFromRotationMatrix(face.makeBasis(nose, top, wing)); craft.rotateX(roll);
    craft.scale.setScalar(s);
  }

  // ── место на паркинге и машина ──
  const bayG = new THREE.Group(), hoverBay = new THREE.Group();
  const bayMat = new THREE.MeshBasicMaterial({ color: C.sel, transparent: true, opacity: 0.85, side: THREE.DoubleSide }), hovMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.22, side: THREE.DoubleSide, depthWrite: false });
  const plane = (mat) => { const g = new THREE.PlaneGeometry(2.36, 5); g.rotateX(-Math.PI / 2); const m = new THREE.Mesh(g, mat); m.position.y = 0.06; return m; };
  bayG.add(plane(bayMat)); hoverBay.add(plane(hovMat));
  const car = park ? buildCar() : null;
  const pinOf = (cls, html, label) => { const el = document.createElement('button'); el.type = 'button'; el.className = `way-mark is-pin ${cls}`; el.innerHTML = html; el.setAttribute('aria-label', label); overlay.appendChild(el); el.style.display = 'none'; return el; };
  const bayPin = park ? { el: pinOf('is-bay', `${A.ICON.parking}<b>Место</b>`, 'Выбранное место'), key: null, f: null, anchor: new THREE.Vector3() } : null;
  const carPin = park ? { el: pinOf('is-car', `${A.ICON.car}<b>Моя машина</b>`, 'Моя машина'), key: null, f: null, anchor: new THREE.Vector3() } : null;
  if (carPin) carPin.el.addEventListener('click', (e) => { e.stopPropagation(); emit('bay', carPin.key); });
  // «Вы здесь»: точка на полу и круг, в пределах которого GPS мог ошибиться
  const herePin = { el: pinOf('is-here', '<i></i><b>Вы здесь</b>', 'Вы здесь'), key: null, f: null, anchor: new THREE.Vector3() };
  herePin.el.addEventListener('click', (e) => { e.stopPropagation(); emit('here'); });
  const hereG = new THREE.Group();
  const disc = (r0, r1, o, color, ord) => { const g = r0 ? new THREE.RingGeometry(r0, r1, 48) : new THREE.CircleGeometry(r1, 48); g.rotateX(-Math.PI / 2); const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: o, depthTest: false, depthWrite: false })); m.renderOrder = ord; return m; };
  const hereFog = disc(0, 1, 0.16, C.route, 9); hereG.add(hereFog, disc(0, 1.5, 1, 0xffffff, 10), disc(0, 1.1, 1, 0x0b84c4, 11));
  function placeBay(obj, key) {
    obj.removeFromParent();
    const b = key && opts.bays ? opts.bays.box(key) : null;
    if (!b) return null;
    const c = [(b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2], y = zAt(b.f, c);
    obj.position.set(c[0], y, c[1]); obj.rotation.y = b.front > 0 ? 0 : Math.PI; at(b.f).group.add(obj);
    return { f: b.f, c, y, box: [b.x0, b.y0, b.x1, b.y1] };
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
    const W = container.clientWidth, H = container.clientHeight || 1, wide = window.innerWidth > 900, T = hero ? (window.innerWidth <= 900 ? 72 : 16) : wide ? 118 : route ? 52 : 124, B = hero ? 16 : 34, R = hero ? (window.innerWidth > 900 ? 76 : 12) : wide ? (isPark(activeFloor) ? 166 : 92) : 18;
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
  const routeLevels = () => (route ? [...new Set(route.legs.map((l) => l.f))] : []);
  // какие уровни видны и на какой высоте стоят. Уровни паркинга, стоящие вровень с этажом, показываем вместе с ним
  function slots(v = activeFloor) {
    const m = new Map();
    if (v === PARK) { decks.forEach((d, i) => m.set(d.n, i * PGAP)); return m; }
    if (v !== null) { m.set(v, at(v).h * GAP); const q = PAIR[v]; if (q && at(q)) m.set(q, at(v).h * GAP); return m; }
    const used = routeLevels(), hs = [...new Set(used.map((n) => at(n).h))].sort((a, b) => a - b);
    if (hs.length > 1) used.forEach((n) => m.set(n, hs.indexOf(at(n).h) * RGAP)); else floors.forEach((f) => m.set(f.n, f.n * GAP));
    return m;
  }
  const isRouteStack = () => activeFloor === null && new Set(routeLevels().map((n) => at(n).h)).size > 1;
  const baseY = (n) => (n === null || n === PARK ? 0 : at(n).h * GAP);
  let framedPad = 0;                                                // под какой отступ снизу стоит кадр
  function frameOverview(ms) {
    framedPad = padBottom;
    const H = container.clientHeight || 1, a = Math.max(120, container.clientWidth - padLeft) / H, v = Math.max(0.4, (H - padBottom) / H), ph = !hero && !wideStage();
    if (activeFloor === PARK) { flyTo(new THREE.Vector3(ph ? 3 : 8, 2.5 * PGAP + 2, (P.y[0] + P.y[3]) / 2), Math.max(450 / v, (wideStage() ? 440 : 375) / a), 1.0, 0.42, ms); return; }
    const rs = isRouteStack(), S = slots(), top = Math.max(...S.values()), n = rs ? top / RGAP : floors.length - 1, gap = rs ? RGAP : GAP, dk = rs && [...S.keys()].some(isPark), only = dk && [...S.keys()].every(isPark);
    const r = Math.max((rs ? (290 + n * 185 + (dk && !only ? 70 : 0)) * (padBottom > 200 ? 1.06 : 1) : (hero ? (window.innerWidth <= 900 ? 660 : 575) : 620)) / v, (wideStage() ? 520 : ghost && !rs ? 490 : 455) / a);
    flyTo(new THREE.Vector3(ph ? (ghost && !rs ? -8 : 3) : 14, gap * n / 2 + (rs ? 6 : ph ? 8 : hero ? (window.innerWidth <= 900 ? 34 : 2) : 20), (ph ? 21 : 14) + (only ? 78 : dk ? 26 : 0)), r, 1.0, 0.55, ms);
  }
  // на паркинге оставляем в кадре полосу торгового центра: видно, куда ведут двери
  const viewBounds = (n) => { const b = at(n).bounds; return isPark(n) ? [b[0] - (n === 11 ? 6 : 2), b[1] - 52, b[2] + (n === 11 ? 12 : 2), b[3]] : b; };
  function frameFloor(ms) {
    framedPad = padBottom;
    if (activeFloor === null || activeFloor === PARK) return frameOverview(ms);
    const { target, r } = fit(viewBounds(activeFloor), tilt ? POL : 0.001, baseY(activeFloor), 1.03);
    flyTo(target, r, tilt ? POL : 0.001, 0, ms);
  }
  const spanOf = () => levels.filter((l) => l.show).reduce((a, l) => [Math.min(a[0], l.bounds[0]), Math.min(a[1], l.bounds[1]), Math.max(a[2], l.bounds[2]), Math.max(a[3], l.bounds[3])], [1e9, 1e9, -1e9, -1e9]);
  function frameBox(b, min = 46) {
    const pol = tilt ? POL : 0.001, { target, r, k, up, dn } = fit(grow(b, min), pol, baseY(activeFloor), 1.12);
    // не показываем лишнюю пустоту за стенами: сдвигаем кадр внутрь здания, но сам объект остаётся в свободной части экрана
    const F = spanOf(), W = container.clientWidth, H = container.clientHeight || 1, c = Math.cos(pol), s = Math.sin(pol), hw = (W - padLeft) / 2 * k * r, v = (H - padBottom) / 2 * k;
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
    const c = r.mesh.material.color.setHex(isSel(r) || halts.has(r) ? C.sel : dim ? C.dim : filterFn ? r.base : C.shop);
    if (r === hover && !isSel(r)) c.lerp(new THREE.Color(0xffffff), 0.28);
    r.el.classList.toggle('is-selected', isSel(r));
    r.el.classList.toggle('is-dim', dim);
    r.el.classList.toggle('is-hover', r === hover);
  }
  const repaint = () => { pins.forEach(paint); dirty(); };

  // этажи всегда стоят на своей высоте: в режиме этажа остальные скрыты, камера смотрит на уровень h·GAP
  function layout(anim = true) {
    const S = slots(), stack = activeFloor === null || activeFloor === PARK, lastH = lastFloor === null || lastFloor === PARK ? 0 : at(lastFloor).h;
    levels.forEach((f) => {
      const on = S.has(f.n);
      if (on) {
        f.ty = S.get(f.n);
        if (!f.show && stack && anim && !reduceMotion()) f.y = f.ty + (f.h > lastH ? 70 : -40);
        if (!stack) f.y = f.ty;
      }
      f.show = on; f.group.visible = on; f.group.position.y = f.y; f.delay = 0;
      if (f.deck) f.north.visible = !(PAIR[f.n] && S.has(PAIR[f.n]));                // стена не нужна там, где за ней сам этаж
    });
    ALL = spanOf(); if (!hero && ghost && activeFloor === null && !isRouteStack()) ALL[3] = P.y[3];
    const ys = [...S.values()], y = stack ? (Math.min(...ys) + Math.max(...ys)) / 2 : baseY(activeFloor), zc = (ALL[1] + ALL[3]) / 2;
    sun.position.set(-90, y + 190, -82 + zc); sun.target.position.set(0, y, zc);
    shadowUntil = performance.now() + (anim ? 900 : 1600);
    renderer.shadowMap.needsUpdate = true;
    sun.castShadow = !stack;                                        // в стопке верхний этаж не должен затенять нижний
    links3.visible = isRouteStack();
    if (ghost) ghost.group.visible = activeFloor === null && !isRouteStack();
    if (park) { outline.visible = isPark(activeFloor) && activeFloor !== PARK && !PAIR[activeFloor]; outline.position.y = y; }
    container.classList.toggle('is-stack', stack);
    container.classList.toggle('is-park', isPark(activeFloor));
    dirty();
  }
  let lastFloor = activeFloor, shadowUntil = 0, fromStack = false;

  const nearAmen = (rec) => ['wc', 'lift', 'esc'].map((g) => {
    let b = null, bd = 1e9;
    for (const m of amens) if (m.a.floor === rec.floor && m.a.group === g) { const d = Math.hypot(m.a.p[0] - rec.u.c[0], m.a.p[1] - rec.u.c[1]); if (d < bd) { bd = d; b = m; } }
    return b;
  }).filter(Boolean);

  const api = {
    floors, decks, pins, camera, controls, renderer, scene,
    names: () => pins.filter((r) => r.box).map((r) => ({ id: r.item.id, floor: r.floor, mesh: r.mesh, box: r.box, em: r.sign.o.img ? null : r.px, lines: r.sign.o.n, rot: !!r.sign.o.rot, top: r.sign.y })),   // для проверки tools/test_names.mjs
    get nameCost() { return Math.round(fitCost); },
    get settled() { return !stale && !fly; },
    on(ev, cb) { (listeners[ev] ||= []).push(cb); return api; },
    get floor() { return activeFloor; },
    get selected() { return selected && { item: selected.item, floor: selected.floor }; },
    setFloor(n, o = {}) {
      if (n !== null && n !== PARK && !at(n)) return;
      if (n === PARK && !park) return;
      if (n !== activeFloor) { setHoverBay(null); fromStack = activeFloor === null || activeFloor === PARK; lastFloor = activeFloor; activeFloor = n; layout(); lastFloor = n; }
      if (!o.keepCamera) frameFloor();
      if (!o.silent) emit('floor', n);
      dirty();
    },
    select(id, floor, { quiet = false } = {}) {                     // quiet: отметить магазин, но не уводить камеру и этаж
      const rec = pins.find((p) => p.item.id === id && (floor == null || Number.isNaN(floor) || p.floor === floor)) || pins.find((p) => p.item.id === id);
      if (!rec) return null;
      selected = { rec, item: rec.item, floor: rec.floor };
      if (!quiet && activeFloor !== rec.floor) api.setFloor(rec.floor, { keepCamera: true });
      drawSelection(rec); repaint();
      const near = nearAmen(rec);
      amens.forEach((m) => { m.near = near.includes(m); m.el.classList.toggle('is-near', m.near); });
      emit('select', { item: rec.item, floor: rec.floor, near: near.map((m) => m.a) });
      if (!quiet) frameBox(rec.bounds, Math.max(52, Math.min(110, Math.sqrt(rec.area) * 2.4)));
      return rec;
    },
    clearSelection(o = {}) {
      if (!selected) return;
      selected = null; drawSelection(null); repaint();
      amens.forEach((m) => { m.near = false; m.el.classList.remove('is-near'); });
      if (!o.silent) emit('select', null);
    },
    setFilter(fn, tag = '') { filterFn = fn; filterNo++; nameLayer.classList.toggle('is-ink', !!fn); pins.forEach((p) => { p.match = !fn || fn(p.item); const t = fn && p.match ? tag : ''; if ((p.tag || '') !== t) { p.tag = t; p.fit = null; } }); repaint(); },   // tag — значок перед именем подходящих
    setAmenities(gs) { amenOn.clear(); gs.forEach((g) => amenOn.add(g)); amens.forEach((m) => m.el.classList.toggle('show-label', amenOn.has(m.a.group))); dirty(); },
    setView(kind) {
      tilt = kind !== 'top';
      if (activeFloor === null && !tilt) return api.setFloor(0);
      if (activeFloor === PARK && !tilt) return api.setFloor(11);
      if (route) return api.showLeg(legPick);
      if (selected) frameBox(selected.rec.bounds, 60); else frameFloor();
    },
    reset() { api.clearSelection(); tilt = true; api.setFloor(null); },
    zoom(k) {
      const v = camera.position.clone().sub(controls.target), s = new THREE.Spherical().setFromVector3(v);
      flyTo(controls.target.clone(), THREE.MathUtils.clamp(s.radius * k, controls.minDistance, controls.maxDistance), s.phi, s.theta, 350);
    },
    setPadding(l, b) { padLeft = l || 0; padBottom = b || 0; blocksAt = 0; dirty(); },
    // маршрут: показать целиком (null) или участок на одном этаже
    setRoute(r, o = {}) { const had = route; drawRoute(r); if (r) { W = { i: 0, d: 0, phase: 'idle', t: 0, dur: 1, from: 0, play: !!o.play && !reduceMotion() }; if (W.play) startLeg(0, 0, 1.5); else api.showLeg(0); tell(); } else if (had && activeFloor === null) { layout(); frameFloor(); } },
    playWalk() {
      if (!W) return;
      W.play = true;
      if (W.phase === 'done') startLeg(0); else if (W.phase === 'out' || W.phase === 'ride') { phase('out', 1.2); api.setFloor(null); } else startLeg(W.i, W.d, 0.9);
      tell();
    },
    pauseWalk() { if (W && W.play) { W.play = false; tell(); } },
    seekWalk(i, d) { if (!W) return; W.play = false; W.i = i; W.d = d; phase('go', 1); const q = pointAt(i, d); api.showPoint(paths[i].f, q); tell(); },
    seekLeg(i) { if (!W) return; W.play = false; W.i = i; W.d = 0; phase('go', 1); api.showLeg(i); tell(); },
    along(i, p) { let b = 0, bd = 1e9; const w = paths[i]; w.p.forEach((q, k) => { const d = Math.hypot(q[0] - p[0], q[1] - p[1]); if (d < bd) { bd = d; b = w.cum[k]; } }); return b; },
    legLength: (i) => paths[i].L,
    reframe() { if (!route) { if (!selected && framedPad - padBottom > 100) frameFloor(); return; } if (activeFloor === null) frameOverview(); else if (W) api.showLeg(W.i); },
    showLeg(i) {
      if (!route) return;
      legPick = i;
      if (i === null && new Set(routeLevels().map((n) => at(n).h)).size > 1) { api.setFloor(null); return; }
      const box = (q) => q.reduce((a, x) => [Math.min(a[0], x.b[0]), Math.min(a[1], x.b[1]), Math.max(a[2], x.b[2]), Math.max(a[3], x.b[3])], [1e9, 1e9, -1e9, -1e9]);
      const L = i === null ? { f: routeBoxes[0].f, b: box(routeBoxes) } : routeBoxes[i];
      if (activeFloor !== L.f) api.setFloor(L.f, { keepCamera: true });
      frameBox(L.b, 44);
    },
    // паркинг: выбранное место и машина. Ключ места понимает route.js (bayBox, bayAt)
    setBay(key, text) {
      if (!park) return;
      const q = placeBay(bayG, key); bayPin.key = q ? key : null;
      if (q) { bayPin.f = q.f; bayPin.anchor.set(q.c[0], q.y + 1, q.c[1]); if (text) bayPin.el.querySelector('b').textContent = text; bayPin.w = 0; }
      dirty();
    },
    setCar(key) {
      if (!park) return;
      const q = placeBay(car, key); carPin.key = q ? key : null;
      if (q) { carPin.f = q.f; carPin.anchor.set(q.c[0], q.y + 2, q.c[1]); }
      renderer.shadowMap.needsUpdate = true; dirty();
    },
    showBay(key, force = false) {
      const b = opts.bays && opts.bays.box(key); if (!b || !park) return;
      const moved = activeFloor !== b.f; if (moved) api.setFloor(b.f, { keepCamera: true });
      const q = project(new THREE.Vector3((b.x0 + b.x1) / 2, 0, (b.y0 + b.y1) / 2), b.f), far = !q || q[0] < padLeft + 40 || q[0] > cw - 90 || q[1] < 90 || q[1] > ch - padBottom - 40;
      if (moved || force || far || mppNow() > 0.11) frameBox([b.x0, b.y0, b.x1, b.y1], 44);
    },
    setHere(h) {
      hereG.removeFromParent(); herePin.key = h ? 'here' : null;
      if (h && at(h.f)) { const y = zAt(h.f, h.p); hereG.position.set(h.p[0], y + 0.35, h.p[1]); hereFog.visible = !!h.acc; hereFog.scale.setScalar(Math.min(60, h.acc || 1)); at(h.f).group.add(hereG); herePin.f = h.f; herePin.anchor.set(h.p[0], y + 1, h.p[1]); }
      dirty();
    },
    showPoint(f, p) { if (activeFloor !== f) api.setFloor(f, { keepCamera: true }); frameBox([p[0], p[1], p[0], p[1]], 42); },
    dispose() { renderer.setAnimationLoop(null); ro.disconnect(); io.disconnect(); controls.dispose(); renderer.dispose(); container.innerHTML = ''; },
  };

  // ── указатель ──
  const ray = new THREE.Raycaster(), ptr = new THREE.Vector2();
  const toNdc = (e) => { const r = renderer.domElement.getBoundingClientRect(); ptr.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1); ray.setFromCamera(ptr, camera); };
  const unitAt = (e) => { if (activeFloor === null || activeFloor === PARK) return null; toNdc(e); const h = ray.intersectObjects(floors.filter((f) => f.show).flatMap((f) => f.units.map((u) => u.mesh)), false)[0]; return h ? h.object.userData.rec : null; };
  // место под указателем: крайние пролёты на отметке уровня, средний ниже
  const hitP = new THREE.Vector3(), floorP = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  const bayUnder = (e, tol = 0) => {
    if (!park || !opts.bays || activeFloor === null || activeFloor === PARK) return null;
    const d = decks.find((x) => x.show); if (!d) return null;
    toNdc(e);
    for (const y of [0, park.low]) { floorP.constant = -(d.y + y); if (!ray.ray.intersectPlane(floorP, hitP)) continue; const mid = hitP.z > park.mid[0] && hitP.z < park.mid[1]; if (mid === (y !== 0)) { for (let q = 0; q <= tol; q += 0.6) for (let i = 0; i < (q ? 8 : 1); i++) { const k = opts.bays.at(d.n, [hitP.x + q * Math.cos(i * 0.785), hitP.z + q * Math.sin(i * 0.785)]); if (k) return k; } } }
    return null;
  };
  let hovKey = null;
  function setHoverBay(k) { if (k === hovKey || !park) return; hovKey = k; placeBay(hoverBay, k); dirty(); }
  const mppNow = () => (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * camera.position.distanceTo(controls.target)) / (container.clientHeight || 1);
  let down = null, multi = false;
  renderer.domElement.addEventListener('pointerdown', (e) => { if (down && e.pointerId !== down.id) multi = true; else multi = false; down = { x: e.clientX, y: e.clientY, id: e.pointerId, t: performance.now() }; });
  renderer.domElement.addEventListener('pointerup', (e) => {
    const d = down; down = null;
    if (!d || multi || Math.hypot(e.clientX - d.x, e.clientY - d.y) > 7 || e.button > 0) return;
    if (activeFloor === null || activeFloor === PARK) {
      toNdc(e);
      const h = ray.intersectObjects(floors.filter((f) => f.show).map((f) => f.slab), false)[0];
      if (h) return api.setFloor(h.object.userData.floor);
      for (const d of [...decks].reverse()) {                        // уровни паркинга в стопке: верхний видимый под указателем
        if (!d.show) continue;
        floorP.constant = -d.y; const b = d.bounds;
        if (ray.ray.intersectPlane(floorP, hitP) && hitP.x > b[0] && hitP.x < b[2] && hitP.z > b[1] && hitP.z < b[3]) return api.setFloor(d.n);
      }
      if (ghost && ghost.group.visible && ray.intersectObject(ghost.hit, false)[0]) hero ? emit('park') : api.setFloor(PARK);
      return;
    }
    const rec = unitAt(e);
    if (opts.onTap) {                                                   // карта спрашивает, где стоит посетитель: годится и коридор
      toNdc(e); floorP.constant = -at(activeFloor).y;
      const q = ray.ray.intersectPlane(floorP, hitP);
      if (opts.onTap({ f: activeFloor, p: q ? [q.x, q.z] : null, id: rec && rec.item.id, bay: rec ? null : bayUnder(e, 1) })) return;
    }
    const bay = rec ? null : bayUnder(e, Math.min(3, mppNow() * 12));   // мимо линии на пару пикселей — всё равно ближайшее место
    if (rec) api.select(rec.item.id, rec.floor);
    else if (bay) emit('bay', bay);
    else if (!route) { api.clearSelection(); emit('empty'); }                          // пустое помещение или коридор: ничего не выбираем
  });
  renderer.domElement.addEventListener('pointermove', (e) => { if (e.pointerType !== 'mouse' || e.buttons) return; const u = unitAt(e); setHover(u); const b = u ? null : bayUnder(e); setHoverBay(b); if (!u) renderer.domElement.style.cursor = b ? 'pointer' : ''; });
  renderer.domElement.addEventListener('pointerleave', () => { setHover(null); setHoverBay(null); });
  controls.addEventListener('change', () => dirty());
  let idle = null;
  controls.addEventListener('start', () => {
    fly = null; api.pauseWalk();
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
  const project = (a, f) => { v3.copy(a); v3.y += at(f).y; v3.project(camera); return v3.z > 1 ? null : [((v3.x + 1) / 2) * cw, ((1 - v3.y) / 2) * ch]; };
  const put = (el, s) => { if (!s) { if (el.style.display !== 'none') el.style.display = 'none'; return; } el.style.display = ''; el.style.transform = `translate3d(${s[0].toFixed(1)}px, ${s[1].toFixed(1)}px, 0)`; };
  const measure = document.createElement('canvas').getContext('2d');
  const textW = (t, size) => { measure.font = `600 ${size}px "Golos Text", sans-serif`; return measure.measureText(t).width; };
  // имя магазина в одну строку и, если есть пробел, в две примерно равные
  const fitOf = (r) => {
    if (r.fit) return r.fit;
    const n = (r.tag || '') + r.item.name, sp = [...n.matchAll(/ /g)].map((m) => m.index); let two = null;
    for (const k of sp) { const a = n.slice(0, k), b = n.slice(k + 1), w = Math.max(textW(a, 100), textW(b, 100)); if (!two || w < two.w) two = { t: `${a}\n${b}`, w }; }
    return (r.fit = { one: { t: n, w: textW(n, 100) }, two });
  };
  // ── имена на полу ──
  // Карта невидимо рисует саму себя: пол каждого магазина залит его номером, а стены, витрины, колонны и лестницы чёрные.
  // Имя ставится только на пиксели своего номера, поэтому оно не заходит ни на стену, ни к соседу, под каким углом ни смотри
  const BIG = 120, NAME_FONT = '"Sofia Sans Extra Condensed", "Golos Text", sans-serif';
  const fitDir = new THREE.Vector3(), nowDir = new THREE.Vector3();
  let filterNo = 0, stale = true, lastSig = '', fitAt = 0, fitCost = 0, ids = null;
  function namePlan() {
    const black = new THREE.MeshBasicMaterial({ color: 0, side: THREE.DoubleSide }), sc = new THREE.Scene(), parts = [];
    for (const f of levels) {
      const g = new THREE.Group(), own = new Set((f.units || []).filter((r) => !r.u.k).map((r) => r.mesh));
      f.group.updateMatrixWorld(true);
      f.group.traverse((o) => {
        if (!o.isMesh || o.isInstancedMesh || own.has(o) || o.renderOrder > 3) return;
        const m = new THREE.Mesh(o.geometry, black); m.matrixAutoUpdate = false; m.matrix.copy(f.group.matrixWorld).invert().multiply(o.matrixWorld); g.add(m);
      });
      for (const r of f.units || []) {
        const c = new THREE.Color().setRGB((r.no & 255) / 255, (r.no >> 8) / 255, 1, THREE.LinearSRGBColorSpace);
        r.sy = (r.u.k ? 1.17 : 0.16) + 0.03;
        g.add(new THREE.Mesh(flat([r.u.p, ...r.u.h], r.sy), new THREE.MeshBasicMaterial({ color: c, side: THREE.DoubleSide, fog: false })));
      }
      sc.add(g); parts.push([f, g]);
    }
    return { sc, parts, rt: new THREE.WebGLRenderTarget(4, 4), px: null };
  }
  // варианты записи: логотип крупного магазина или имя в одну, две строки, по слову в строке, а в узкой комнате и вдоль неё
  function spell(r) {
    if (r.spell) return r.spell;
    const big = r.area >= BIG, name = r.item.name.toUpperCase(), words = name.split(' '), wt = big ? 800 : 700, STEP = 0.86, sets = [[name]];
    for (let i = 1; i < words.length; i++) sets.push([words.slice(0, i).join(' '), words.slice(i).join(' ')]);
    if (words.length > 2) sets.push(words);
    measure.font = `${wt} 100px ${NAME_FONT}`;
    const text = [];
    for (const t of sets) {
      const m = t.map((x) => measure.measureText(x)), w = Math.max(...m.map((x) => x.actualBoundingBoxLeft + x.actualBoundingBoxRight)), up = m[0].actualBoundingBoxAscent, h = up + (t.length - 1) * STEP * 100 + m[t.length - 1].actualBoundingBoxDescent;
      const body = t.map((x, i) => `<text x="${((w - m[i].actualBoundingBoxRight + m[i].actualBoundingBoxLeft) / 2).toFixed(1)}" y="${(up + i * STEP * 100).toFixed(1)}">${A.esc(x)}</text>`).join('');
      text.push({ w: w / 100, h: h / 100, n: t.length, k: t.length > 1 ? 0.93 : 1, html: `<svg viewBox="0 0 ${w.toFixed(1)} ${h.toFixed(1)}">${body}</svg>` });
      text.push({ w: h / 100, h: w / 100, n: t.length, rot: true, k: t.length > 1 ? 0.68 : 0.74, html: `<svg viewBox="0 0 ${h.toFixed(1)} ${w.toFixed(1)}"><g transform="translate(0 ${w.toFixed(1)}) rotate(-90)">${body}</g></svg>` });
    }
    const a = big && !/bank/.test(r.item.id) && LOGOS[r.item.id];
    r.sg.classList.toggle('is-big', big);
    return (r.spell = { big, text, logo: a ? { w: a, h: 1, n: 1, k: 1, img: true, html: `<img src="assets/img/logos/${r.item.id}.png" alt="">` } : null });
  }
  const pxPerM = (x, y, z) => { v3.set(x, y, z).applyMatrix4(camera.matrixWorldInverse); return ch / 2 / Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) / Math.max(1, -v3.z); };
  let sums = new Int32Array(1);
  function fitNames(recs, holes) {
    const t0 = performance.now(), N = (ids ||= namePlan()), q = Math.min(2, Math.max(0.6, Math.sqrt(1.4e6 / (cw * ch)))), w = Math.round(cw * q), h = Math.round(ch * q), qx = w / cw, qy = h / ch;
    if (N.rt.width !== w || N.rt.height !== h) { N.rt.setSize(w, h); N.px = new Uint8Array(w * h * 4); N.id = new Uint16Array(w * h); }
    for (const [f, g] of N.parts) { g.visible = f.show && f.group.visible; g.position.y = f.y; }
    renderer.setRenderTarget(N.rt); renderer.setClearColor(0, 1); renderer.render(N.sc, camera);
    renderer.readRenderTargetPixels(N.rt, 0, 0, w, h, N.px);
    renderer.setRenderTarget(null); renderer.setClearColor(C.bg, 1);
    const id = N.id, px = new Uint32Array(N.px.buffer), st = new Map(recs.map((r) => [r.no, [1e9, 1e9, -1, -1, 0, 0, 0]]));
    for (let y = 0; y < h; y++) for (let i = y * w, e = i + w, o = (h - 1 - y) * w; i < e; i++, o++) id[i] = px[o] & 0xffff;
    for (const b of holes) for (let y = Math.max(0, Math.floor(b[1] * qy)), y1 = Math.min(h, Math.ceil(b[3] * qy)); y < y1; y++) id.fill(0, y * w + Math.min(w, Math.max(0, Math.floor(b[0] * qx))), y * w + Math.min(w, Math.max(0, Math.ceil(b[2] * qx))));
    for (let y = 0, i = 0; y < h; y++) for (let x = 0, p = -1, s = null; x < w; x++, i++) { const v = id[i]; if (!v) continue; if (v !== p) { p = v; s = st.get(v); } if (!s) continue; if (x < s[0]) s[0] = x; if (y < s[1]) s[1] = y; if (x > s[2]) s[2] = x; if (y > s[3]) s[3] = y; s[4]++; s[5] += x; s[6] += y; }
    for (const r of recs) {
      const s = st.get(r.no), old = r.sign; r.sign = null;
      if (s[4] < 12) continue;
      const bw = s[2] - s[0] + 1, bh = s[3] - s[1] + 1, S = bw + 1, mx = s[5] / s[4] - s[0], my = s[6] / s[4] - s[1];
      if (sums.length < S * (bh + 1)) sums = new Int32Array(S * (bh + 1) * 2);
      const I = sums; I.fill(0, 0, S);
      for (let y = 0; y < bh; y++) { let a = 0, o = (y + 1) * S, i = (s[1] + y) * w + s[0]; I[o] = 0; for (let x = 0; x < bw; x++) { if (id[i + x] === r.no) a++; I[o + x + 1] = I[o + x + 1 - S] + a; } }
      const full = (x, y, a, b) => I[(y + b) * S + x + a] - I[y * S + x + a] - I[(y + b) * S + x] + I[y * S + x] === a * b;
      const size = (o, em) => { const m = o.img ? 2 + em * 0.16 : 1 + em * 0.24; return [Math.ceil((o.w * em + m * 2) * qx), Math.ceil((o.h * em + m * 2) * qy)]; };          // поле вокруг имени
      const seek = (o, em, best) => {
        const [a, b] = size(o, em); if (a > bw || b > bh) return null;
        const g = Math.max(1, Math.floor(Math.min(a, b) / 14)); let at3 = null, d = 1e18;
        for (let y = 0; y <= bh - b; y += g) for (let x = 0; x <= bw - a; x += g) { if (best) { const e = (x + a / 2 - mx) ** 2 + (y + b / 2 - my) ** 2; if (e < d && full(x, y, a, b)) { d = e; at3 = [x + a / 2, y + b / 2]; } } else if (full(x, y, a, b)) return true; }
        return at3;
      };
      const P = spell(r), y3 = at(r.floor).y + r.sy, c = r.u.c, scale = pxPerM(c[0], y3, c[1]);
      const most = (o, cap) => { if (seek(o, cap)) return cap; let lo = 0, hi = cap; for (let i = 0; i < 8; i++) { const m = (lo + hi) / 2; if (seek(o, m)) lo = m; else hi = m; } return lo; };
      const capT = Math.min(P.big ? 64 : 32, (P.big ? 0.7 : 0.85) * Math.cbrt(r.area) * scale);
      let win = null;
      if (P.logo) { const o = P.logo, em = most(o, Math.min(2.2 * Math.pow(r.area, 0.3) / Math.sqrt(o.w) * scale, 420 / o.w, 190)); if (em >= 6 && em * o.w >= 14) win = { o, em, v: em }; }
      if (!win) for (const o of P.text) { if (win && capT * o.k <= win.v) continue; const em = most(o, capT); if (em * o.k > (win ? win.v : 0)) win = { o, em, v: em * o.k }; }
      if (!win || win.em < 2.5) continue;
      // прежнее место оставляем, пока оно почти не хуже: имена не прыгают при каждом движении карты
      if (old && (old.o.img || false) === (win.o.img || false)) {
        const k = pxPerM(old.p.x, at(r.floor).y + r.sy, old.p.z), em = Math.min(old.m * k, P.big && !old.o.img ? 64 : old.o.img ? 420 / old.o.w : 32), z = project(old.p, r.floor), [a, b] = size(old.o, em);
        if (z && em * old.o.k >= win.v * 0.88) { const x = Math.floor(z[0] * qx - a / 2) - s[0], y = Math.floor(z[1] * qy - b / 2) - s[1]; if (x >= 0 && y >= 0 && x + a + 1 <= bw && y + b + 1 <= bh && full(x, y, a + 1, b + 1)) { old.m = em / k; r.sign = old; continue; } }
      }
      const pos = seek(win.o, win.em, true); if (!pos) continue;
      // центр имени — точка на полу: при движении карты имя едет вместе с помещением
      v3.set((s[0] + pos[0]) / w * 2 - 1, 1 - (s[1] + pos[1]) / h * 2, 0.5).unproject(camera).sub(camera.position);
      const t = (y3 - camera.position.y) / v3.y, p = new THREE.Vector3(camera.position.x + v3.x * t, r.sy, camera.position.z + v3.z * t);
      r.sign = { o: win.o, p, m: win.em / pxPerM(p.x, y3, p.z), y: r.sy };
    }
    camera.getWorldDirection(fitDir);
    fitCost = performance.now() - t0; fitAt = performance.now();
  }
  function drawNames(recs, holes, plane = null) {
    const now = performance.now(), e = camera.matrixWorld.elements, sig = [...e].map((x) => x.toFixed(3)).join() + [cw, ch, padCur.toFixed(1), padBCur.toFixed(1), activeFloor, filterNo, recs.length, selected ? selected.rec.no : 0, levels.filter((f) => f.show).map((f) => f.y.toFixed(2) + f.group.visible)].join() + blocks.flat().map(Math.round).join();
    const still = sig === lastSig; lastSig = sig; if (!still) stale = true;
    if (stale && recs.length && (still || now - fitAt > Math.max(110, fitCost * 7))) { fitNames(recs, holes); stale = !still; }
    if (!recs.length) stale = false; if (stale) dirty(2);
    // пока камера поворачивается, стены закрывают пол иначе: до нового расчёта имя чуть меньше
    const ease2 = stale ? 0.96 - Math.min(0.5, camera.getWorldDirection(nowDir).angleTo(fitDir) * 3) : 1, on = new Set(recs);
    for (const r of pins) {
      const g = on.has(r) && r.sign, s = g ? project(g.p, r.floor) : null; r.box = null;
      if (!s) { put(r.sg, null); continue; }
      const em = g.m * pxPerM(g.p.x, at(r.floor).y + g.y, g.p.z) * ease2, w = g.o.w * em, h = g.o.h * em, b = [s[0] - w / 2, s[1] - h / 2, s[0] + w / 2, s[1] + h / 2];
      if (holes.some((q) => over(b, q)) || (plane && over(b, plane)) || b[2] < 0 || b[0] > cw || b[3] < 0 || b[1] > ch) { put(r.sg, null); continue; }
      if (r.sgo !== g.o) { r.sgo = g.o; r.sg.innerHTML = g.o.html; }
      r.sg.style.width = `${w.toFixed(2)}px`; r.sg.style.height = `${h.toFixed(2)}px`; put(r.sg, [b[0], b[1]]); r.box = b; r.px = em;
    }
  }
  const spare = (q) => q === bayPin && (q.key === carPin.key || (!!route && route.from.key === q.key));      // место уже подписано машиной или «Стартом»
  // панели поверх карты: под ними ничего не подписываем
  let blocks = [], blocksAt = 0;
  function readBlocks() {
    const now = performance.now();
    if (now - blocksAt < 300) return blocks;
    blocksAt = now; const o = container.getBoundingClientRect();
    blocks = (opts.blockers ? opts.blockers() : []).filter((el) => el && el.getClientRects().length).map((el) => { const r = el.getBoundingClientRect(); return [r.left - o.left - 4, r.top - o.top - 4, r.right - o.left + 4, r.bottom - o.top + 4]; });
    return blocks;
  }
  const over = (a, b) => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1];
  // Порядок важности: этажи, выбранный магазин, метки пути, двери, включённые слои, магазины, остальные значки.
  // Кому не хватило места, тот пробует другую сторону или перенос строки, иначе ждёт приближения
  function drawOverlay() {
    cw = container.clientWidth; ch = container.clientHeight;
    const ui = readBlocks(), placed = [], clash = (r) => placed.some((q) => over(r, q)) || ui.some((q) => over(r, q)), take = (r) => placed.push(r);
    const single = activeFloor !== null && activeFloor !== PARK, seen = (n) => at(n).show && activeFloor !== PARK, mpp = mppNow();   // mpp — метров в пикселе
    const off = (s, m = 40) => !s || s[0] < -m || s[0] > cw + m || s[1] < -m || s[1] > ch + m;

    // этажи в общем виде
    for (const t of tags) {
      const s = !single && t.f.show ? project(t.anchor, t.f.n) : null; put(t.el, s);
      if (s) { const k = `${activeFloor}${cw}`; if (t.wk !== k) { t.wk = k; t.w = t.el.offsetWidth; } take(hero ? [s[0] - t.w * 0.1, s[1] - 48, s[0] + t.w * 0.9, s[1] - 6] : [s[0] + 10, s[1] - 20, s[0] + 10 + t.w, s[1] + 20]); }
    }
    if (parkTag) {
      v3.copy(parkTag.anchor).project(camera); const w = (parkTag.w ||= parkTag.el.offsetWidth) / 2, s = ghost.group.visible && v3.z < 1 ? [Math.max(w + 8, ((v3.x + 1) / 2) * cw), ((1 - v3.y) / 2) * ch] : null;
      put(parkTag.el, s); if (s) take([s[0] - w, s[1] - 20, s[0] + w, s[1] + 20]);
    }

    // выбранный магазин
    const list = [];
    for (const r of pins) {
      if (halts.has(r) && !isSel(r)) { put(r.el, null); continue; }      // у остановки своя метка с номером
      const vis = (single && at(r.floor).show && (!route || beside.has(r) || r === hover || isSel(r))) || (activeFloor === null && at(r.floor).show && ((!!filterFn && r.match) || (!!route && isSel(r))));
      const s = vis ? project(r.anchor, r.floor) : null;
      if (off(s, 30)) { put(r.el, null); continue; }
      list.push([r, s]);
    }
    const show = (r, s, o, size) => { if (r.txt !== o.t) { r.el.textContent = o.t; r.txt = o.t; } if (r.fs !== size) { r.el.style.fontSize = `${size}px`; r.fs = size; } put(r.el, s); };
    for (const [r] of list) r.el.classList.remove('is-tip');
    const main = list.find(([r]) => isSel(r));
    if (main) { const [r, s] = main, f = fitOf(r).one, w = f.w * 0.15 / 2 + 14, b = [s[0] - w, s[1] - 44, s[0] + w, s[1] - 4]; if (ui.some((q) => over(b, q))) put(r.el, null); else { show(r, s, f, 15); take(b); } }

    if (route && route.stops) for (const [f, g] of routeG) for (const m of g.children) m.visible = partOn(f, m.userData.part);
    // метки пути и машина. Метка у края экрана сдвигается внутрь, уголок остаётся на точке; если сверху занято, встаёт под точку
    const weight = (m) => (/is-out/.test(m.el.className) ? 4 : /is-hop/.test(m.el.className) ? 0 : /is-end/.test(m.el.className) ? 1 : m === carPin || m === herePin ? 2 : 3);
    // у самолёта метка приподнимается, чтобы его не закрывать
    let fly2 = null; if (walker.visible) { v3.copy(craft.position).project(camera); fly2 = [((v3.x + 1) / 2) * cw, ((1 - v3.y) / 2) * ch]; }
    const lift = (s) => (fly2 ? 34 * (1 - smooth((Math.hypot(s[0] - fly2[0], s[1] - fly2[1]) - 30) / 40)) : 0);
    for (const m of [...marks, ...[carPin, bayPin, route ? null : herePin].filter((q) => q && q.key && !spare(q))].sort((a, b) => weight(a) - weight(b))) {
      const dup = carPin && route && route.from.key === carPin.key && m.el.classList.contains('is-start');
      const s = !dup && partOn(m.f, m.part) && ((seen(m.f) && (single || !/is-out|is-door/.test(m.el.className))) || ((m === carPin || m === herePin) && at(m.f).show)) ? project(m.anchor, m.f) : null;
      if (off(s, 20)) { put(m.el, null); continue; }
      const gap = lift(s);
      m.w ||= m.el.offsetWidth; const h = m.w / 2 + 6, x = Math.min(cw - h, Math.max(h, s[0])), up = [x - h, s[1] - 44 - gap, x + h, s[1] - 2 - gap], dn = [x - h, s[1] + 4 + gap, x + h, s[1] + 46 + gap];
      const below = clash(up) && !clash(dn);
      if (!below && clash(up) && (weight(m) > 1 || !single)) { put(m.el, null); continue; }
      if (fly2 && m.el.classList.contains('is-start') && over(below ? dn : up, [fly2[0] - 14, fly2[1] - 12, fly2[0] + 14, fly2[1] + 12])) { put(m.el, null); continue; }   // пролетает сквозь метку
      m.el.classList.toggle('is-below', below);
      m.el.style.setProperty('--dx', `${Math.max(-h + 18, Math.min(h - 18, s[0] - x)).toFixed(1)}px`);
      put(m.el, [x, s[1] + (below ? gap : -gap)]); take(below ? dn : up);
    }
    for (const q of [carPin, bayPin, herePin]) if (q && (!q.key || spare(q) || (q === herePin && route))) put(q.el, null);

    // двери паркинга и переход на соседний уровень
    for (const q of signs) {
      const s = activeFloor === q.f && !route ? project(q.anchor, q.f) : null, w = (q.w ||= q.el.offsetWidth || 0) / 2;
      if (off(s, 60)) { put(q.el, null); continue; }
      const x = Math.min(cw - w - (wideStage() ? 158 : 8), Math.max(w + 8, s[0])), b = [x - w - 3, s[1] - 38, x + w + 3, s[1]];
      if (clash(b)) { put(q.el, null); continue; }
      q.el.style.setProperty('--dx', `${Math.max(-w + 14, Math.min(w - 14, s[0] - x)).toFixed(1)}px`);
      put(q.el, [x, s[1]]); take(b);
    }
    if (sideTag) {
      const q = !route && (activeFloor === 1 || activeFloor === 2) ? project(sideTag.anchor, activeFloor) : null;
      if (q) { const c = `P${PAIR[activeFloor] - 10}`, b = sideTag.el.firstElementChild; if (b.textContent !== c) b.textContent = c; }
      const w = (sideTag.w ||= sideTag.el.offsetWidth) / 2, b = q && [q[0] - w, q[1] - 20, q[0] + w, q[1] + 20], ok = q && !off(q) && !clash(b);
      put(sideTag.el, ok ? q : null); if (ok) take(b);
    }

    // значки: включённый слой и ближайшие к магазину — с подписью, остальные молча и только на свободном месте
    const icon = (m, on) => {
      const s = single && !route && at(m.a.floor).show && (on || (!hero && mpp < 0.3)) ? project(m.anchor, m.a.floor) : null;
      m.el.classList.toggle('is-on', on);
      if (off(s, 10)) { put(m.el, null); return; }
      const box = ([dx, dy]) => [s[0] + dx - 14, s[1] + dy - 14, s[0] + dx + 14, s[1] + dy + 14];
      const free = (on ? [[0, 0], [0, -26], [26, 0], [-26, 0], [0, 26]] : [[0, 0]]).find((d) => !clash(box(d)));
      if (!free) { put(m.el, null); return; }
      const x = s[0] + free[0], y = s[1] + free[1]; take(box(free)); put(m.el, [x, y]);
      if (!on) return;
      const w = (m.lw ||= m.el.querySelector('.pin-label').offsetWidth) + 2, R = [x + 15, y - 14, x + 18 + w, y + 14], L = [x - 18 - w, y - 14, x - 15, y + 14];
      const side = R[2] < cw && !clash(R) ? R : L[0] > 0 && !clash(L) ? L : null;
      m.el.classList.toggle('is-flip', side === L); m.el.classList.toggle('no-label', !side); if (side) take(side);
    };
    const isOn = (m) => amenOn.has(m.a.group) || m.near;
    for (const m of amens) if (isOn(m)) icon(m, true);

    // этаж: имена лежат на полу своих помещений
    const inRoom = single ? list.map(([r]) => r).filter((r) => !isSel(r) && (r.match || !filterFn)) : [];
    drawNames(inRoom, [...ui, ...placed], fly2 && [fly2[0] - 22, fly2[1] - 22, fly2[0] + 22, fly2[1] + 22]);
    if (single) {
      for (const r of inRoom) if (r.box) take([r.box[0] - 1, r.box[1] - 1, r.box[2] + 1, r.box[3] + 1]);
      // выбранная категория: если имя внутри слишком мелкое, над помещением встаёт указатель. То же при наведении
      const small = (r) => !r.box || Math.min(r.px * (r.sign.o.img ? 1 : 1), 99) < (r === hover ? 13 : 10);
      const tips = list.filter(([r]) => !isSel(r) && ((r === hover && small(r)) || (filterFn && r.match && small(r)))).sort((a, b) => (b[0] === hover) - (a[0] === hover) || b[0].area - a[0].area), set = new Set();
      for (const [r, s] of tips) {
        const f = fitOf(r).one, w = f.w * 0.12 / 2 + 9, b = [s[0] - w, s[1] - 34, s[0] + w, s[1] - 2];
        if (r !== hover && (clash(b) || b[0] < 2 || b[2] > cw - 2)) continue;
        set.add(r); r.el.classList.add('is-tip'); show(r, s, f, 12); take(b);
      }
      for (const [r] of list) if (!isSel(r) && !set.has(r)) put(r.el, null);
      for (const m of amens) if (!isOn(m)) icon(m, false);
      return;
    }

    // все этажи сразу: подписаны только найденные. Крупные первыми. Имя должно помещаться в своё помещение, иначе оно читается как имя соседа
    const rank = (r) => (r === hover ? 5e5 : 0) + (filterFn && r.match ? 1e5 : 0) + r.area;
    list.sort((a, b) => rank(b[0]) - rank(a[0]));
    // выбранная категория: имя не закрывает цветное помещение, а встаёт рядом с ним
    const roomBox = ([r, s]) => { const b = r.bounds, w = (b[2] - b[0]) / mpp / 2, h = (b[3] - b[1]) / mpp * 0.36; return [s[0] - w, s[1] - h, s[0] + w, s[1] + h]; };
    const rooms = filterFn ? list.filter(([r]) => r.match).map((q) => [q[0], roomBox(q)]) : [];
    for (const [r, s] of list) {
      if (isSel(r)) continue;
      const hot = r === hover, want = !!filterFn && r.match, f = fitOf(r), b = r.bounds, bw = (b[2] - b[0]) / mpp, bh = (b[3] - b[1]) / mpp * 0.72, top = Math.round(Math.max(11, Math.min(18, Math.sqrt(r.area) / mpp / 6.5)));
      let pick = null;
      if (hot || !r.el.classList.contains('is-dim')) for (let size = top; size >= 11 && !pick; size -= size > 13 ? 2 : 1) for (const o of [f.one, f.two]) {
        if (!o) continue;
        const w = o.w * size / 100, h = size * 1.08 * (o === f.two ? 2 : 1), slack = size <= 12 && !want ? 1.35 : 1.02;
        if (w > bw * slack || h > Math.max(bh, 15) * 1.15) continue;
        const q = [s[0] - w / 2 - 5, s[1] - h / 2 - 3, s[0] + w / 2 + 5, s[1] + h / 2 + 3];
        if (!clash(q)) { pick = [o, size, q]; break; }
      }
      let at2 = s;
      if (!pick && want) {
        const own = roomBox([r, s]), sides = (o, g) => { const w = o.w * 0.06 + 4, h = o === f.two ? 15 : 8; return [[own[2] + w + g, s[1]], [own[0] - w - g, s[1]], [s[0], own[1] - h - g], [s[0], own[3] + h + g]].map((c) => [c, [c[0] - w, c[1] - h, c[0] + w, c[1] + h]]); };
        for (const o of [f.one, f.two]) {
          const free = !pick && o && sides(o, 2).find(([, q]) => q[0] > 2 && q[2] < cw - 2 && !clash(q) && !rooms.some(([x, b2]) => x !== r && over(q, b2)));
          if (free) { pick = [o, 12, free[1]]; at2 = free[0]; }
        }
      }
      if (!pick && hot) pick = [f.one, 13, [s[0] - f.one.w * 0.065 - 5, s[1] - 10, s[0] + f.one.w * 0.065 + 5, s[1] + 10]];
      if (!pick) { put(r.el, null); continue; }
      take(pick[2]); show(r, at2, pick[0], pick[1]);
    }
    for (const m of amens) if (!isOn(m)) icon(m, false);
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
    for (const f of levels) {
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
    stepWalk(dt); placeWalker(now);
    if (route && !reduceMotion()) { const fl = (now / 700) % 3.4; for (const q of paths) { q.mat.uniforms.flow.value = fl; if (q.arc) q.arc.mat.uniforms.flow.value = fl; } dirty(1); }
    if (rings.length) { const p = reduceMotion() ? 0.3 : (now / 1500) % 1; rings.forEach((r) => r.scale.setScalar(1 + p * 1.1)); ringMat.opacity = 1 - p * 0.85; dirty(1); }
    controls.update(dt);
    if (controls.autoRotate) dirty(1);
    if (need <= 0) return;
    need--;
    const dc = camera.position.distanceTo(controls.target); scene.fog.near = Math.max(700, dc * 0.9); scene.fog.far = scene.fog.near + 800;
    renderer.render(scene, camera);
    drawOverlay();
  });

  if (document.fonts && document.fonts.ready) Promise.all(['700', '800'].map((q) => document.fonts.load(`${q} 40px ${NAME_FONT}`, 'АБВabc').catch(() => 0))).then(() => document.fonts.ready).then(() => { pins.forEach((p) => { p.fit = null; p.spell = null; p.sign = null; }); stale = true; [...signs, ...marks, ...amens].forEach((q) => { q.w = 0; q.lw = 0; }); dirty(); });
  emit('ready');
  return api;
}
