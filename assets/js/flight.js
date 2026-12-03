/* Avia Mall — маршрут как полёт: самолётик, его тень и линия пути.
   Впереди самолёта путь нарисован пунктиром, позади остаётся сплошной голубой след. */
import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';

const CYAN = 0x3fd5f3, NIGHT = 0x06121c;

// Линия пути. head — сколько метров уже пролетели; uv.x * unit — расстояние от начала линии в метрах
export function pathMaterial(unit, opts = {}) {
  return new THREE.ShaderMaterial({
    transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide,
    uniforms: { unit: { value: unit }, head: { value: 0 }, flow: { value: 0 }, edged: { value: opts.tube ? 0 : 1 }, trail: { value: new THREE.Color(CYAN) }, ahead: { value: new THREE.Color(0xd9f1fb) } },
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `
      uniform float unit, head, flow, edged; uniform vec3 trail, ahead; varying vec2 vUv;
      void main() {
        float x = vUv.x * unit, v = abs(vUv.y - 0.5) * 2.0 * edged;
        if (x <= head) {
          float hot = exp((x - head) / 4.0);                       // у самого самолёта след светлее
          gl_FragColor = vec4(mix(trail, vec3(1.0), hot * 0.65), 1.0);
        } else {
          float d = fract((x - flow) / 3.4);
          if (v > 0.5 || d > 0.56) discard;
          gl_FragColor = vec4(ahead, 0.95);
        }
        #include <colorspace_fragment>
      }`,
  });
}

// Самолётик длиной 2, нос смотрит по +X, крылья по Z
export function buildPlane() {
  const flat = (pts, h, y) => {
    const g = new THREE.ExtrudeGeometry(new THREE.Shape(pts.map((p) => new THREE.Vector2(p[0], p[1]))), { depth: h, bevelEnabled: false });
    g.rotateX(Math.PI / 2); g.translate(0, y + h / 2, 0); return g;
  };
  const both = (half) => [...half, ...half.map(([x, z]) => [x, -z]).reverse()];
  const WING = both([[0.42, 0.05], [-0.22, 1], [-0.5, 1], [-0.22, 0.05]]), TAIL = both([[-0.62, 0.04], [-0.9, 0.42], [-1.06, 0.42], [-0.94, 0.04]]);
  const body = new THREE.LatheGeometry([[0, -1.02], [0.07, -0.96], [0.14, -0.62], [0.19, -0.2], [0.19, 0.5], [0.15, 0.78], [0.08, 0.95], [0, 1]].map(([r, t]) => new THREE.Vector2(r, t)), 14);
  body.rotateZ(-Math.PI / 2);
  const fin = new THREE.ExtrudeGeometry(new THREE.Shape([[-0.56, 0.1], [-0.92, 0.52], [-1.08, 0.52], [-0.95, 0.06]].map((p) => new THREE.Vector2(p[0], p[1]))), { depth: 0.06, bevelEnabled: false });
  fin.translate(0, 0, -0.03);
  const engine = (z) => { const g = new THREE.CylinderGeometry(0.085, 0.07, 0.34, 10); g.rotateZ(-Math.PI / 2); g.translate(0.16, -0.1, z); return g; };
  const geo = mergeGeometries([body, flat(WING, 0.07, -0.02), flat(TAIL, 0.06, 0.06), fin, engine(0.45), engine(-0.45)].map((g) => { const q = g.index ? g.toNonIndexed() : g; q.deleteAttribute('uv'); return q; }));

  // тёмный контур: та же форма, чуть раздутая по нормалям и вывернутая наизнанку
  let hull = new THREE.BufferGeometry(); hull.setAttribute('position', geo.getAttribute('position').clone());
  hull = mergeVertices(hull, 1e-3); hull.computeVertexNormals();
  const p = hull.getAttribute('position'), n = hull.getAttribute('normal');
  for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getX(i) + n.getX(i) * 0.075, p.getY(i) + n.getY(i) * 0.075, p.getZ(i) + n.getZ(i) * 0.075);

  const craft = new THREE.Group();
  const edge = new THREE.Mesh(hull, new THREE.MeshBasicMaterial({ color: NIGHT, side: THREE.BackSide, transparent: true }));
  const skin = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ color: CYAN, emissive: CYAN, emissiveIntensity: 0.38, transparent: true, side: THREE.DoubleSide }));
  edge.renderOrder = 20; skin.renderOrder = 21;
  edge.onBeforeRender = (r) => { r.state.buffers.depth.setMask(true); r.clearDepth(); };                      // самолёт всегда поверх стен, но сам себя закрывает правильно
  craft.add(edge, skin);

  // тень на полу: силуэт одним контуром
  const half = [[1, 0], [0.8, 0.14], [0.36, 0.18], [-0.22, 1], [-0.5, 1], [-0.24, 0.18], [-0.64, 0.13], [-0.9, 0.42], [-1.06, 0.42], [-1, 0]];
  const sg = new THREE.ShapeGeometry(new THREE.Shape([...half, ...half.slice(1, -1).map(([x, z]) => [x, -z]).reverse()].map((q) => new THREE.Vector2(q[0], q[1]))));
  sg.rotateX(Math.PI / 2);
  const shadow = new THREE.Mesh(sg, new THREE.MeshBasicMaterial({ color: 0x02080e, transparent: true, opacity: 0.5, depthTest: false, depthWrite: false, side: THREE.DoubleSide }));
  shadow.renderOrder = 14;
  for (const m of [edge, skin, shadow]) m.frustumCulled = false;
  return { craft, shadow };
}
