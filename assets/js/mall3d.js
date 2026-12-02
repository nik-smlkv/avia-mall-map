// Avia Mall — 3D-модель центра из официальных поэтажных планов.
// Этажи — плиты, текстура которых строится из JPG-плана: фон за контуром здания вырезается,
// план перекрашивается в палитру «ночного перрона». Пины берутся из AVIA.items (координаты 800×722).
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

const W = 10;
const H = W * 2310 / 2560;
const PLAN_W = 800, PLAN_H = 722;
const SHIFT_X = (0.5 - 0.43) * W; // центр здания на плане смещён влево из-за легенды

export const FLOORS = [
  { n: 0, src: 'floor0.jpg', title: 'Этаж 0', note: 'Выход к метро, Green, галерея' },
  { n: 1, src: 'floor1.jpg', title: 'Этаж 1', note: 'Мода, выход на паркинг' },
  { n: 2, src: 'floor2.jpg', title: 'Этаж 2', note: 'Схема без арендаторов' },
  { n: 3, src: 'floor2.jpg', title: 'Этаж 3', note: 'План ещё не опубликован', ghost: true },
];

// Лифтовая панель этажей (вверху — старший этаж)
export function buildLift(el, onPick, { all = 'Все' } = {}) {
  el.innerHTML = `<button type="button" class="all" data-f="all" aria-pressed="true" aria-label="Все этажи">${all}</button><span class="lift-sep" aria-hidden="true"></span>` +
    FLOORS.map((f) => `<button type="button" data-f="${f.n}" aria-pressed="false" class="${f.ghost ? 'is-ghost' : ''}" aria-label="${f.title}${f.ghost ? ', план не опубликован' : ''}">${f.n}</button>`).join('');
  el.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (b) onPick(b.dataset.f === 'all' ? null : +b.dataset.f);
  });
  return (n) => el.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.f === (n === null ? 'all' : String(n)))));
}

const PAL = {
  bg: 0x07131f,
  store: [27, 56, 88],
  corridor: [13, 33, 54],
  ink: [200, 238, 250],
  edge: [64, 214, 244],
  ghost: [36, 74, 104],
};

const reduceMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

function loadImage(url) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Не удалось загрузить ' + url));
    img.src = url;
  });
}

// Перекрашивает план и возвращает две канвы: цветную плиту и маску силуэта.
function processPlan(img, ghost) {
  const w = 1536;
  const h = Math.round(w * img.height / img.width);
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d', { willReadFrequently: true });
  g.fillStyle = '#fff';
  g.fillRect(0, 0, w, h);
  g.drawImage(img, 0, 0, w, h);
  // убираем легенду справа сверху
  g.fillRect(Math.floor(w * 0.812), 0, w, Math.floor(h * 0.44));
  const src = g.getImageData(0, 0, w, h);
  const p = src.data;
  const N = w * h;

  // заливка «улицы» от краёв: всё чисто-белое, связанное с краем, — вне здания
  const outside = new Uint8Array(N);
  const stack = new Int32Array(N);
  let sp = 0;
  const white = (k) => p[k * 4] >= 244 && p[k * 4 + 1] >= 244 && p[k * 4 + 2] >= 244;
  const push = (k) => { if (!outside[k] && white(k)) { outside[k] = 1; stack[sp++] = k; } };
  for (let x = 0; x < w; x++) { push(x); push((h - 1) * w + x); }
  for (let y = 0; y < h; y++) { push(y * w); push(y * w + w - 1); }
  while (sp) {
    const k = stack[--sp];
    const x = k % w;
    if (x > 0) push(k - 1);
    if (x < w - 1) push(k + 1);
    if (k >= w) push(k - w);
    if (k < N - w) push(k + w);
  }

  const out = g.createImageData(w, h);
  const o = out.data;
  const mc = document.createElement('canvas');
  mc.width = w; mc.height = h;
  const mg = mc.getContext('2d');
  const mask = mg.createImageData(w, h);
  const m = mask.data;

  for (let k = 0; k < N; k++) {
    const i = k * 4;
    if (outside[k]) { o[i + 3] = 0; continue; }
    m[i] = m[i + 1] = m[i + 2] = 255; m[i + 3] = 255;
    const x = k % w;
    const edge =
      (x > 1 && outside[k - 2]) || (x < w - 2 && outside[k + 2]) ||
      (k >= 2 * w && outside[k - 2 * w]) || (k < N - 2 * w && outside[k + 2 * w]);
    if (edge) {
      o[i] = PAL.edge[0]; o[i + 1] = PAL.edge[1]; o[i + 2] = PAL.edge[2]; o[i + 3] = 255;
      continue;
    }
    const r = p[i], gg = p[i + 1], b = p[i + 2];
    if (ghost) {
      o[i] = PAL.ghost[0]; o[i + 1] = PAL.ghost[1]; o[i + 2] = PAL.ghost[2]; o[i + 3] = 120;
      continue;
    }
    const L = (0.299 * r + 0.587 * gg + 0.114 * b) / 255;
    const mx = Math.max(r, gg, b), mn = Math.min(r, gg, b);
    const sat = mx ? (mx - mn) / mx : 0;
    let cr, cg, cb;
    if (L > 0.962) {
      [cr, cg, cb] = PAL.store;
    } else if (L > 0.895 && sat < 0.09) {
      const t = (L - 0.895) / 0.067;
      cr = PAL.corridor[0] + (PAL.store[0] - PAL.corridor[0]) * t * 0.25;
      cg = PAL.corridor[1] + (PAL.store[1] - PAL.corridor[1]) * t * 0.25;
      cb = PAL.corridor[2] + (PAL.store[2] - PAL.corridor[2]) * t * 0.25;
    } else {
      const t = Math.min(1, Math.max(0.3, (0.92 - L) / 0.5));
      let ir, ig, ib;
      if (sat > 0.22) { // цветной логотип — сохраняем оттенок, осветляем
        ir = r * 0.6 + 255 * 0.4; ig = gg * 0.6 + 255 * 0.4; ib = b * 0.6 + 255 * 0.4;
      } else {
        [ir, ig, ib] = PAL.ink;
      }
      cr = PAL.store[0] + (ir - PAL.store[0]) * t;
      cg = PAL.store[1] + (ig - PAL.store[1]) * t;
      cb = PAL.store[2] + (ib - PAL.store[2]) * t;
    }
    o[i] = cr; o[i + 1] = cg; o[i + 2] = cb; o[i + 3] = 255;
  }
  g.putImageData(out, 0, 0);
  mg.putImageData(mask, 0, 0);
  return { color: c, mask: mc };
}

function planToWorld(px, py) {
  return new THREE.Vector3((px / PLAN_W) * W - W / 2 + SHIFT_X, 0.03, (py / PLAN_H) * H - H / 2);
}

export async function createMall(container, opts = {}) {
  const mode = opts.mode || 'full';
  const base = opts.base || 'assets/plans/';
  const items = (window.AVIA && window.AVIA.items) || [];
  const hero = mode === 'hero';
  const GAP = hero ? 2.7 : 2.8;
  const listeners = {};
  const emit = (ev, data) => (listeners[ev] || []).forEach((cb) => cb(data));

  const probe = document.createElement('canvas');
  if (!probe.getContext('webgl2') && !probe.getContext('webgl')) throw new Error('WebGL недоступен');

  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setClearColor(PAL.bg, 1);
  renderer.domElement.className = 'mall-canvas';
  renderer.domElement.setAttribute('aria-hidden', 'true');
  container.appendChild(renderer.domElement);

  const overlay = document.createElement('div');
  overlay.className = 'mall-overlay';
  container.appendChild(overlay);

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(PAL.bg, 36, 85);
  const camera = new THREE.PerspectiveCamera(hero ? 34 : 38, 1, 0.1, 200);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.minDistance = 4;
  controls.maxDistance = 34;
  controls.minPolarAngle = 0;
  controls.maxPolarAngle = 1.3;
  controls.screenSpacePanning = false;
  const coarse = window.matchMedia('(pointer: coarse)').matches;
  if (hero) {
    controls.enableZoom = false;
    controls.enablePan = false;
    controls.autoRotate = !reduceMotion();
    controls.autoRotateSpeed = 0.55;
    if (coarse) controls.enabled = false; // не перехватываем прокрутку страницы на телефоне
  }

  // «Перрон»: сетка и разметка полосы под зданием
  const apron = new THREE.Group();
  const grid = new THREE.GridHelper(80, 80, 0x16324d, 0x0d2236);
  grid.position.y = -0.6;
  apron.add(grid);
  const stripeMat = new THREE.MeshBasicMaterial({ color: 0x1f4466 });
  for (let i = -9; i <= 9; i++) {
    const s = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.12), stripeMat);
    s.rotation.x = -Math.PI / 2;
    s.position.set(i * 1.6, -0.59, H / 2 + 3.2);
    apron.add(s);
  }
  scene.add(apron);

  // Этажи
  const geo = new THREE.PlaneGeometry(W, H);
  const floors = [];
  const imgs = {};
  const maxAniso = renderer.capabilities.getMaxAnisotropy();
  for (const f of FLOORS) {
    imgs[f.src] = imgs[f.src] || loadImage(base + f.src);
  }
  const loaded = await Promise.all(FLOORS.map((f) => imgs[f.src]));
  FLOORS.forEach((f, idx) => {
    const { color, mask } = processPlan(loaded[idx], f.ghost);
    const tex = new THREE.CanvasTexture(color);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = maxAniso;
    const maskTex = new THREE.CanvasTexture(mask);
    const group = new THREE.Group();
    const mats = [];
    const topMat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, alphaTest: 0.02, depthWrite: true });
    const top = new THREE.Mesh(geo, topMat);
    top.rotation.x = -Math.PI / 2;
    top.userData.floor = f.n;
    group.add(top);
    mats.push(topMat);
    if (!f.ghost) {
      // мягкая тень под плитой — даёт глубину стопке
      const sw = 384, sh = Math.round(384 * mask.height / mask.width), pad = 28;
      const sc = document.createElement('canvas');
      sc.width = sw + pad * 2; sc.height = sh + pad * 2;
      const sg = sc.getContext('2d');
      sg.filter = 'blur(11px)';
      sg.drawImage(mask, pad, pad + 8, sw, sh);
      sg.filter = 'none';
      sg.globalCompositeOperation = 'source-in';
      sg.fillStyle = 'rgba(0,4,10,0.9)';
      sg.fillRect(0, 0, sc.width, sc.height);
      const shMat = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(sc), transparent: true, depthWrite: false });
      shMat.userData.base = 0.75;
      const shadow = new THREE.Mesh(new THREE.PlaneGeometry(W * sc.width / sw, H * sc.height / sh), shMat);
      shadow.rotation.x = -Math.PI / 2;
      shadow.position.y = -0.42;
      shadow.renderOrder = -1;
      group.add(shadow);
      mats.push(shMat);
      for (let i = 1; i <= 6; i++) {
        const shade = new THREE.Color(0x183a5c).lerp(new THREE.Color(0x0b1c2e), i / 6);
        const mat = new THREE.MeshBasicMaterial({ map: maskTex, color: shade, transparent: true, alphaTest: 0.5 });
        const layer = new THREE.Mesh(geo, mat);
        layer.rotation.x = -Math.PI / 2;
        layer.position.y = -i * 0.028;
        group.add(layer);
        mats.push(mat);
      }
    }
    group.renderOrder = idx;
    scene.add(group);
    floors.push({ ...f, group, top, mats, y: f.n * GAP, op: 1, ty: f.n * GAP, to: 1 });
  });

  // Пины
  const pins = [];
  for (const item of items) {
    for (const [fl, x, y] of item.pos) {
      const floor = floors.find((f) => f.n === fl);
      if (!floor) continue;
      const anchor = new THREE.Object3D();
      anchor.position.copy(planToWorld(x, y));
      floor.group.add(anchor);
      const el = document.createElement('button');
      el.type = 'button';
      el.className = 'pin';
      el.dataset.cat = item.cat;
      el.innerHTML = '<span class="pin-dot"></span><span class="pin-label"></span>';
      el.querySelector('.pin-label').textContent = item.name;
      el.setAttribute('aria-label', `${item.name}, этаж ${fl}`);
      el.tabIndex = -1;
      el.addEventListener('click', (e) => { e.stopPropagation(); api.select(item.id, fl); });
      overlay.appendChild(el);
      pins.push({ item, floor: fl, anchor, el, match: true, rank: pins.length, auto: false });
    }
  }

  // Удобства и входы (по пиктограммам официальных планов)
  const AV = window.AVIA || {};
  const ICO = AV.ICON || {};
  const amenOn = new Set(opts.amenities || []);
  const NEAR_LABEL = { wc: 'Ближайший туалет', lift: 'Ближайший лифт', esc: 'Ближайший эскалатор' };
  const amens = (AV.amen || []).map((a) => {
    const floor = floors.find((f) => f.n === a.floor);
    if (!floor) return null;
    const anchor = new THREE.Object3D();
    anchor.position.copy(planToWorld(a.x, a.y));
    floor.group.add(anchor);
    const el = document.createElement('button');
    el.type = 'button';
    el.className = `amen-pin is-${a.group}`;
    el.innerHTML = `<span class="amen-ico">${ICO[a.ico] || ''}</span><span class="pin-label"></span>`;
    el.querySelector('.pin-label').textContent = a.label;
    el.setAttribute('aria-label', `${a.label}, этаж ${a.floor}`);
    el.tabIndex = -1;
    el.addEventListener('click', (e) => { e.stopPropagation(); el.classList.toggle('show-label'); });
    overlay.appendChild(el);
    return { a, anchor, el, near: false };
  }).filter(Boolean);
  function markNear(floorN, wp) {
    const best = {};
    for (const m of amens) {
      m.near = false;
      if (m.a.floor !== floorN || !NEAR_LABEL[m.a.group] || (m.a.group === 'wc' && m.a.type !== 'wc')) continue;
      const d = m.anchor.position.distanceTo(wp);
      if (!best[m.a.group] || d < best[m.a.group].d) best[m.a.group] = { m, d };
    }
    for (const m of amens) {
      const isNear = Object.values(best).some((b) => b.m === m);
      m.near = isNear;
      m.el.classList.toggle('is-near', isNear);
      m.el.querySelector('.pin-label').textContent = isNear ? NEAR_LABEL[m.a.group] : m.a.label;
    }
    return Object.values(best).map((b) => b.m.a);
  }
  function clearNear() { markNear(-1, new THREE.Vector3()); }

  // Вертикальные связи этажей: лифты (циан) и эскалаторы (жёлтый)
  const linkMats = {
    lift: new THREE.LineBasicMaterial({ color: 0x3fd5f3, transparent: true, opacity: 0 }),
    esc: new THREE.LineBasicMaterial({ color: 0xffc61a, transparent: true, opacity: 0 }),
  };
  const links = (AV.links || []).map((l) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(6), 3));
    const line = new THREE.Line(g, linkMats[l.kind]);
    line.frustumCulled = false;
    scene.add(line);
    return { l, line, p: planToWorld(l.x, l.y) };
  });
  let linkOp = 0;

  // Подписи этажей (видны в общем виде)
  const tags = floors.map((f) => {
    const anchor = new THREE.Object3D();
    anchor.position.set(-W / 2 + SHIFT_X + 0.9, 0.05, H / 2 - 0.4);
    f.group.add(anchor);
    const el = document.createElement('button');
    el.type = 'button';
    el.className = 'floor-tag' + (f.ghost ? ' is-ghost' : '');
    el.innerHTML = `<b>${f.n}</b><span>${f.note}</span>`;
    el.setAttribute('aria-label', `${f.title}: ${f.note}`);
    el.addEventListener('click', (e) => { e.stopPropagation(); api.setFloor(f.n); });
    overlay.appendChild(el);
    return { f, anchor, el };
  });

  // Маяк выбранного места
  const beacon = new THREE.Group();
  const beamMat = new THREE.MeshBasicMaterial({ color: 0xffc61a, transparent: true, opacity: 0.9 });
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 1.5, 12), beamMat);
  beam.position.y = 0.75;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.11, 20, 12), beamMat);
  head.position.y = 1.5;
  const ringMat = new THREE.MeshBasicMaterial({ color: 0xffc61a, transparent: true, opacity: 0.8, side: THREE.DoubleSide });
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.16, 0.22, 40), ringMat);
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.04;
  beacon.add(beam, head, ring);
  beacon.visible = false;
  let beaconFloor = null;

  // Состояние
  let activeFloor = opts.floor ?? null;
  let selected = null;
  let filterFn = null;
  let fly = null;

  function layout() {
    floors.forEach((f) => {
      if (activeFloor === null) {
        f.ty = f.n * GAP;
        f.to = f.ghost ? 0.55 : 1;
      } else {
        const d = f.n - activeFloor;
        f.ty = d * GAP + (d > 0 ? 7 : 0);
        f.to = d === 0 ? 1 : d < 0 ? 0.16 : 0;
      }
    });
  }

  function spherical(target, r, polar, az) {
    return new THREE.Vector3(
      target.x + r * Math.sin(polar) * Math.sin(az),
      target.y + r * Math.cos(polar),
      target.z + r * Math.sin(polar) * Math.cos(az),
    );
  }
  function currentAz() {
    const v = camera.position.clone().sub(controls.target);
    return Math.atan2(v.x, v.z);
  }
  function flyTo(target, r, polar, az = currentAz(), ms = 1100) {
    const toPos = spherical(target, r, polar, az);
    if (reduceMotion()) {
      controls.target.copy(target);
      camera.position.copy(toPos);
      return;
    }
    fly = { t0: performance.now(), ms, fromPos: camera.position.clone(), fromT: controls.target.clone(), toPos, toT: target.clone() };
  }

  const view = { tilt: true };
  function frameOverview(instant) {
    const t = new THREE.Vector3(0, GAP * 1.35, 0.4);
    const az = hero ? 0.62 : 0.5;
    const narrow = camera.aspect < 1.25;
    const r = hero ? (narrow ? 23 : 29) : (narrow ? 30 : 25);
    if (instant) { controls.target.copy(t); camera.position.copy(spherical(t, r, 0.95, az)); }
    else flyTo(t, r, 0.95, az);
  }
  function frameFloor() {
    const t = new THREE.Vector3(0, 0, 0.3);
    flyTo(t, hero ? 19 : 16, view.tilt ? 0.7 : 0.001, view.tilt ? currentAz() : 0);
  }

  function refreshPins() {
    pins.forEach((p) => {
      p.match = filterFn ? !!filterFn(p.item) : true;
      p.el.classList.toggle('is-dim', !p.match);
      p.el.classList.toggle('is-selected', !!selected && selected.id === p.item.id && selected.floor === p.floor);
      p.el.classList.toggle('show-label', !!filterFn && p.match);
    });
  }

  const api = {
    on(ev, cb) { (listeners[ev] = listeners[ev] || []).push(cb); return api; },
    get floor() { return activeFloor; },
    setFloor(n, { silent = false, keepCamera = false } = {}) {
      activeFloor = n;
      layout();
      if (!keepCamera) (n === null ? frameOverview() : frameFloor());
      tags.forEach((t) => t.el.classList.toggle('is-active', t.f.n === n));
      if (!silent) emit('floor', n);
    },
    setAmenities(groups) {
      amenOn.clear();
      (groups || []).forEach((g) => amenOn.add(g));
      emit('amenities', [...amenOn]);
    },
    get amenities() { return [...amenOn]; },
    select(id, floor) {
      const item = items.find((i) => i.id === id);
      if (!item) return;
      const pos = item.pos.find((p) => floor == null || p[0] === floor) || item.pos[0];
      const wp = planToWorld(pos[1], pos[2]);
      selected = { id, floor: pos[0], item, near: markNear(pos[0], wp) };
      if (activeFloor !== pos[0]) { activeFloor = pos[0]; layout(); emit('floor', activeFloor); }
      tags.forEach((t) => t.el.classList.toggle('is-active', t.f.n === activeFloor));
      const fl = floors.find((f) => f.n === pos[0]);
      if (beaconFloor) beaconFloor.group.remove(beacon);
      fl.group.add(beacon);
      beaconFloor = fl;
      beacon.position.copy(planToWorld(pos[1], pos[2]));
      beacon.position.y = 0;
      beacon.visible = true;
      const t = planToWorld(pos[1], pos[2]);
      t.y = 0;
      flyTo(t, hero ? 11 : 8.5, view.tilt ? 0.78 : 0.001, view.tilt ? currentAz() : 0, 1300);
      refreshPins();
      emit('select', { item, floor: pos[0], near: selected.near });
    },
    clearSelection() {
      selected = null;
      clearNear();
      beacon.visible = false;
      refreshPins();
      emit('select', null);
    },
    setFilter(fn) { filterFn = fn; refreshPins(); },
    setView(kind) {
      view.tilt = kind !== 'top';
      if (activeFloor === null && !view.tilt) { activeFloor = 0; layout(); emit('floor', 0); }
      if (selected) {
        const p = selected.item.pos.find((q) => q[0] === selected.floor);
        const t = planToWorld(p[1], p[2]); t.y = 0;
        flyTo(t, 9.5, view.tilt ? 0.78 : 0.001, view.tilt ? currentAz() : 0);
      } else frameFloor();
    },
    reset() { selected = null; clearNear(); beacon.visible = false; refreshPins(); view.tilt = true; api.setFloor(null); emit('select', null); },
    zoom(f) {
      const v = camera.position.clone().sub(controls.target).multiplyScalar(f);
      const len = THREE.MathUtils.clamp(v.length(), controls.minDistance, controls.maxDistance);
      v.setLength(len);
      flyTo(controls.target.clone(), len, Math.acos(v.y / len), Math.atan2(v.x, v.z), 450);
    },
    resume() { running = true; },
    dispose() {
      renderer.setAnimationLoop(null);
      ro.disconnect(); io.disconnect();
      controls.dispose(); renderer.dispose();
      container.innerHTML = '';
    },
  };

  // Клик по плите в общем виде — фокус на этаже
  const ray = new THREE.Raycaster();
  const ptr = new THREE.Vector2();
  let down = null;
  renderer.domElement.addEventListener('pointerdown', (e) => { down = { x: e.clientX, y: e.clientY }; });
  renderer.domElement.addEventListener('pointerup', (e) => {
    if (!down || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 6) return;
    if (activeFloor !== null) return;
    const rect = renderer.domElement.getBoundingClientRect();
    ptr.set(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1);
    ray.setFromCamera(ptr, camera);
    const hit = ray.intersectObjects(floors.map((f) => f.top), false)[0];
    if (hit) api.setFloor(hit.object.userData.floor);
  });

  // Автоповорот в герое: возвращается после бездействия
  let idleTimer = null;
  controls.addEventListener('start', () => {
    if (!hero) return;
    controls.autoRotate = false;
    clearTimeout(idleTimer);
    idleTimer = setTimeout(() => { if (!reduceMotion() && activeFloor === null) controls.autoRotate = true; }, 7000);
  });

  // Размер и видимость
  let padLeft = 0, padCur = 0, padBottom = 0, padBCur = 0;
  function applyOffset() {
    const w = container.clientWidth, h = container.clientHeight;
    if (!w || !h) return;
    if (Math.abs(padCur) < 0.5 && Math.abs(padBCur) < 0.5) camera.clearViewOffset();
    else camera.setViewOffset(w, h, -padCur / 2, padBCur / 2, w, h);
  }
  function resize() {
    const w = container.clientWidth, h = container.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    applyOffset();
  }
  api.setPadding = (left, bottom) => { padLeft = left || 0; padBottom = bottom || 0; };
  const ro = new ResizeObserver(resize);
  ro.observe(container);
  let running = true;
  const io = new IntersectionObserver(([en]) => { running = en.isIntersecting; }, { threshold: 0 });
  io.observe(container);

  layout();
  const t0 = performance.now();
  const intro = !reduceMotion() && opts.intro !== false;
  floors.forEach((f, i) => {
    // сборка: этажи опускаются на место по очереди, снизу вверх
    f.y = intro ? f.ty + 7 + i * 2.2 : f.ty;
    f.op = intro ? 0 : f.to;
    f.delay = intro ? t0 + 120 + i * 200 : 0;
  });
  resize();
  if (activeFloor === null) frameOverview(true);
  else { controls.target.set(0, 0, 0.3); camera.position.copy(spherical(controls.target, 14.5, 0.72, 0.5)); }
  resize();

  const v3 = new THREE.Vector3();
  let last = performance.now();
  renderer.setAnimationLoop((now) => {
    if (!running) return;
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    const k = reduceMotion() ? 1 : 1 - Math.exp(-dt * 7);
    floors.forEach((f) => {
      if (now < f.delay) { f.group.visible = false; return; }
      const kf = f.delay && now - f.delay < 1400 ? 1 - Math.exp(-dt * 4.5) : k;
      f.y += (f.ty - f.y) * kf;
      f.op += (f.to - f.op) * kf;
      f.group.position.y = f.y;
      f.group.visible = f.op > 0.02;
      f.mats.forEach((m) => { m.opacity = f.op * (m.userData.base ?? 1); });
    });
    // связи этажей видны только в общем виде
    const settled = now - t0 > 1500;
    linkOp += ((activeFloor === null && settled ? 1 : 0) - linkOp) * k;
    linkMats.lift.opacity = linkOp * 0.75;
    linkMats.esc.opacity = linkOp * 0.55;
    for (const L of links) {
      const a = floors[L.l.from], b = floors[L.l.to];
      const arr = L.line.geometry.attributes.position.array;
      arr[0] = L.p.x; arr[1] = a.group.position.y + 0.03; arr[2] = L.p.z;
      arr[3] = L.p.x; arr[4] = b.group.position.y + 0.03; arr[5] = L.p.z;
      L.line.geometry.attributes.position.needsUpdate = true;
      L.line.visible = linkOp > 0.02;
    }
    if (activeFloor !== null && hero && controls.autoRotate) controls.autoRotate = false;
    if (fly) {
      const t = Math.min(1, (now - fly.t0) / fly.ms);
      const e = ease(t);
      camera.position.lerpVectors(fly.fromPos, fly.toPos, e);
      controls.target.lerpVectors(fly.fromT, fly.toT, e);
      if (t >= 1) fly = null;
    }
    if (Math.abs(padLeft - padCur) > 0.5 || Math.abs(padBottom - padBCur) > 0.5) {
      padCur += (padLeft - padCur) * k; padBCur += (padBottom - padBCur) * k; applyOffset();
    } else if (padCur !== padLeft || padBCur !== padBottom) { padCur = padLeft; padBCur = padBottom; applyOffset(); }
    if (beacon.visible) {
      const s = 1 + ((now / 1000) % 1.4) * 1.6;
      ring.scale.setScalar(s);
      ringMat.opacity = Math.max(0, 0.9 - ((now / 1000) % 1.4) / 1.4);
      head.position.y = 1.5 + Math.sin(now / 380) * 0.06;
    }
    controls.update(dt);
    renderer.render(scene, camera);

    // HTML-оверлей
    const cw = container.clientWidth, ch = container.clientHeight;
    const shown = [];
    for (const p of pins) {
      const fl = floors[p.floor];
      const visible = fl.op > 0.5 && (activeFloor === p.floor || (activeFloor === null && !!filterFn && p.match));
      if (!visible) { if (p.el.style.display !== 'none') p.el.style.display = 'none'; continue; }
      p.anchor.getWorldPosition(v3).project(camera);
      if (v3.z > 1) { p.el.style.display = 'none'; continue; }
      const sx = ((v3.x + 1) / 2) * cw, sy = ((1 - v3.y) / 2) * ch;
      p.el.style.display = '';
      p.el.style.transform = `translate3d(${sx}px, ${sy}px, 0)`;
      p.el.classList.toggle('is-overview', activeFloor === null);
      shown.push({ p, sx, sy });
    }
    // Подписи при приближении: жадная раскладка без наложений
    const dist = camera.position.distanceTo(controls.target);
    const autoOn = activeFloor !== null && dist < (hero ? 13 : 13.5);
    const placed = [];
    if (autoOn) {
      const isSel = (p) => selected && selected.id === p.item.id && selected.floor === p.floor;
      shown.sort((x, y) => (isSel(y.p) - isSel(x.p)) || (y.p.match - x.p.match) || x.p.rank - y.p.rank);
      for (const s of shown) placed.push({ x: s.sx - 8, y: s.sy - 8, w: 16, h: 16 }); // сами точки
      const dots = placed.length;
      for (const s of shown) {
        const w = s.p.item.name.length * 7 + 18, h = 22;
        const r = { x: s.sx + 10, y: s.sy - 11, w, h };
        let ok = !s.p.el.classList.contains('is-dim') && r.x + w < cw - 76 && r.y > 60;
        if (ok) {
          for (let i = 0; i < placed.length; i++) {
            const q = placed[i];
            if (i < dots && Math.abs(q.x + 8 - s.sx) < 1 && Math.abs(q.y + 8 - s.sy) < 1) continue;
            if (r.x < q.x + q.w && r.x + r.w > q.x && r.y < q.y + q.h && r.y + r.h > q.y) { ok = false; break; }
          }
        }
        if (ok) placed.push(r);
        if (s.p.auto !== ok) { s.p.auto = ok; s.p.el.classList.toggle('auto-label', ok); }
      }
    } else {
      for (const p of pins) if (p.auto) { p.auto = false; p.el.classList.remove('auto-label'); }
    }
    for (const m of amens) {
      const fl = floors[m.a.floor];
      const visible = activeFloor === m.a.floor && fl.op > 0.5 && (amenOn.has(m.a.group) || m.near);
      if (!visible) { if (m.el.style.display !== 'none') m.el.style.display = 'none'; continue; }
      m.anchor.getWorldPosition(v3).project(camera);
      m.el.style.display = '';
      m.el.style.transform = `translate3d(${((v3.x + 1) / 2) * cw}px, ${((1 - v3.y) / 2) * ch}px, 0)`;
    }
    for (const t of tags) {
      const show = activeFloor === null && t.f.op > 0.3;
      if (!show) { t.el.style.display = 'none'; continue; }
      t.anchor.getWorldPosition(v3).project(camera);
      t.el.style.display = '';
      t.el.style.transform = `translate3d(${((v3.x + 1) / 2) * cw}px, ${((1 - v3.y) / 2) * ch}px, 0)`;
    }
  });

  if (activeFloor !== null) api.setFloor(activeFloor, { silent: true, keepCamera: true });
  emit('ready');
  return api;
}
