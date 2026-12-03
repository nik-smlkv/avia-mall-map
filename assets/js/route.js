// Маршруты по сетке проходов из geo.js. Без DOM и three.js: модуль можно проверить в Node (tools/test_routes.mjs).
const WALK = 1.15;                                   // м/с, спокойный шаг
const LINK = {
  esc: { sec: 35, up: 'Поднимитесь на эскалаторе', down: 'Спуститесь на эскалаторе' },
  trav: { sec: 60, up: 'Поднимитесь на траволаторе', down: 'Спуститесь на траволаторе' },
  lift: { sec: 75, up: 'Поднимитесь на лифте', down: 'Спуститесь на лифте' },
};

export function createRouter(G, nameOf = (id) => id) {
  const { cell: C, gx: X0, gy: Y0, gw: W, gh: H } = G;
  const N = W * H;
  const levels = G.floors.map((f) => f.n).filter((n) => n <= 2);
  const F = levels.length;

  // ── сетка: расстояние до ближайшего препятствия, м ──
  const clear = new Float32Array(N * F);
  G.floors.slice(0, F).forEach((f, k) => {
    const raw = typeof atob === 'function' ? atob(f.grid) : Buffer.from(f.grid, 'base64').toString('binary');
    const d = clear.subarray(k * N, (k + 1) * N);
    for (let i = 0; i < N; i++) d[i] = (raw.charCodeAt(i >> 3) >> (7 - (i & 7))) & 1 ? 1e3 : 0;
    const S = C * Math.SQRT2;
    const at = (i, j) => (i < 0 || j < 0 || i >= W || j >= H ? 0 : d[j * W + i]);
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const q = j * W + i; if (d[q]) d[q] = Math.min(d[q], at(i - 1, j) + C, at(i, j - 1) + C, at(i - 1, j - 1) + S, at(i + 1, j - 1) + S); }
    for (let j = H - 1; j >= 0; j--) for (let i = W - 1; i >= 0; i--) { const q = j * W + i; if (d[q]) d[q] = Math.min(d[q], at(i + 1, j) + C, at(i, j + 1) + C, at(i + 1, j + 1) + S, at(i - 1, j + 1) + S); }
  });
  const mult = new Float32Array(N * F);
  for (let i = 0; i < mult.length; i++) {
    const c = clear[i];
    mult[i] = !c ? 0 : 1 + (c < 0.7 ? 3 : c < 1.3 ? 1.1 : c < 2.1 ? 0.35 : c < 3 ? 0.08 : 0);   // держимся середины галереи
  }
  const idx = (n, p) => {                              // ближайшая проходимая клетка к точке
    const k = levels.indexOf(n), i0 = Math.floor((p[0] - X0) / C), j0 = Math.floor((p[1] - Y0) / C);
    for (let r = 0; r < 8; r++) {
      let best = -1, bd = 1e9;
      for (let j = j0 - r; j <= j0 + r; j++) for (let i = i0 - r; i <= i0 + r; i++) {
        if (i < 0 || j < 0 || i >= W || j >= H || Math.max(Math.abs(i - i0), Math.abs(j - j0)) !== r) continue;
        const q = k * N + j * W + i, d = (i - i0) ** 2 + (j - j0) ** 2;
        if (clear[q] && d < bd) { bd = d; best = q; }
      }
      if (best >= 0) return best;
    }
    return -1;
  };
  const xy = (q) => [X0 + ((q % N) % W + 0.5) * C, Y0 + (Math.floor((q % N) / W) + 0.5) * C];

  // ── связи между этажами ──
  const jumps = new Map();
  G.links.forEach((l) => {
    const fs = Object.keys(l.at).map(Number).sort();
    for (const a of fs) for (const b of fs) {
      if (a === b) continue;
      const qa = idx(a, l.at[a]), qb = idx(b, l.at[b]);
      if (!jumps.has(qa)) jumps.set(qa, []);
      jumps.get(qa).push({ to: qb, link: l, from: a, dest: b, sec: LINK[l.t].sec + (l.t === 'lift' ? 12 * (Math.abs(a - b) - 1) : 0) });
    }
  });

  // ── места: магазины, входы, туалеты ──
  const places = new Map();
  for (const f of G.floors) for (const u of f.units) places.set(`${u.id}@${f.n}`, { key: `${u.id}@${f.n}`, id: u.id, f: f.n, kind: 'unit', name: nameOf(u.id), c: u.c, d: u.d, p: u.p, in: u.in });
  G.entries.forEach((e, i) => places.set(`entry${i}`, { key: `entry${i}`, f: e.f, kind: 'entry', t: e.t, name: e.name, c: e.p, d: [e.p] }));
  (G.amen || []).forEach((a, i) => places.set(`wc${i}`, { key: `wc${i}`, f: a.f, kind: 'wc', t: 'wc', name: `Туалет, этаж ${a.f}`, c: a.c, d: a.d, baby: a.baby }));
  G.links.forEach((l, i) => { if (l.t === 'lift') for (const f of Object.keys(l.at)) places.set(`lift${i}@${f}`, { key: `lift${i}@${f}`, f: +f, kind: 'lift', t: 'lift', name: `${l.name}, этаж ${f}`, c: l.at[f], d: [l.at[f]] }); });

  const dist = new Float64Array(N * F), prev = new Int32Array(N * F), via = new Array(0);
  function search(src, dst, { lift = false } = {}) {
    dist.fill(Infinity); prev.fill(-1); via.length = 0;
    const jumpOf = new Map();
    const hq = [], hd = [];                             // двоичная куча
    const push = (q, d) => { let i = hq.length; hq.push(q); hd.push(d); while (i) { const p = (i - 1) >> 1; if (hd[p] <= d) break; hq[i] = hq[p]; hd[i] = hd[p]; i = p; } hq[i] = q; hd[i] = d; };
    const pop = () => {
      const q = hq[0], d = hd[0], lq = hq.pop(), ld = hd.pop(), n = hq.length;
      if (n) { let i = 0; for (;;) { let c = 2 * i + 1; if (c >= n) break; if (c + 1 < n && hd[c + 1] < hd[c]) c++; if (hd[c] >= ld) break; hq[i] = hq[c]; hd[i] = hd[c]; i = c; } hq[i] = lq; hd[i] = ld; }
      return [q, d];
    };
    const goal = new Set(dst);
    for (const q of src) if (q >= 0) { dist[q] = 0; push(q, 0); }
    const step = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, Math.SQRT2], [1, -1, Math.SQRT2], [-1, 1, Math.SQRT2], [-1, -1, Math.SQRT2]];
    while (hq.length) {
      const [q, d] = pop();
      if (d > dist[q]) continue;
      if (goal.has(q)) {
        const path = []; let c = q;
        while (c >= 0) { path.push(c); c = prev[c]; }
        return { path: path.reverse(), jumpOf, cost: d };
      }
      const k = Math.floor(q / N) * N, i = (q - k) % W, j = Math.floor((q - k) / W);
      for (const [dx, dy, l] of step) {
        const x = i + dx, y = j + dy;
        if (x < 0 || y < 0 || x >= W || y >= H) continue;
        const r = k + y * W + x;
        if (!mult[r] || (dx && dy && (!mult[k + j * W + x] || !mult[k + y * W + i]))) continue;
        const nd = d + (l * C / WALK) * (mult[q] + mult[r]) / 2;
        if (nd < dist[r] - 1e-9) { dist[r] = nd; prev[r] = q; jumpOf.delete(r); push(r, nd); }
      }
      for (const e of jumps.get(q) || []) {
        if (lift && e.link.t !== 'lift') continue;
        const nd = d + e.sec;
        if (nd < dist[e.to]) { dist[e.to] = nd; prev[e.to] = q; jumpOf.set(e.to, e); push(e.to, nd); }
      }
    }
    return null;
  }

  // ── спрямление: самый дальний видимый узел, но не ближе к стенам, чем сам путь ──
  function straighten(cells) {
    const pts = cells.map(xy), k = Math.floor(cells[0] / N) * N, cl = cells.map((q) => clear[q]);
    const see = (a, b, need) => {
      const L = Math.hypot(b[0] - a[0], b[1] - a[1]), m = Math.max(1, Math.ceil(L / 0.2));
      for (let s = 0; s <= m; s++) { const x = a[0] + (b[0] - a[0]) * s / m, y = a[1] + (b[1] - a[1]) * s / m; if (clear[k + Math.floor((y - Y0) / C) * W + Math.floor((x - X0) / C)] < need) return false; }
      return true;
    };
    const out = [pts[0]]; let i = 0;
    while (i < pts.length - 1) {
      let best = i + 1, lo = Infinity;
      for (let j = i + 1; j < pts.length; j++) {
        lo = Math.min(lo, cl[j], cl[i]);
        if (see(pts[i], pts[j], Math.min(1.5, lo * 0.98))) best = j;
        else if (j - best > 160) break;
      }
      out.push(pts[best]); i = best;
    }
    return out;
  }
  const len = (p) => { let s = 0; for (let i = 1; i < p.length; i++) s += Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]); return s; };
  function tidy(p) {                                   // убираем короткие изломы
    const o = p.slice();
    for (let i = 1; i < o.length - 1;) {
      const a = o[i - 1], b = o[i], c = o[i + 1], A = Math.hypot(b[0] - a[0], b[1] - a[1]), B = Math.hypot(c[0] - b[0], c[1] - b[1]);
      if (A < 0.05 || Math.abs((b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0])) / (A * B + 1e-9) < 0.03) o.splice(i, 1); else i++;
    }
    return o;
  }
  function intoDoor(pl, from) {                         // точка на полметра внутрь помещения напротив двери
    if (pl.kind !== 'unit' || !pl.p) return null;
    let best = null, bd = 1e9;
    for (let i = 0; i < pl.p.length; i++) {
      const a = pl.p[i], b = pl.p[(i + 1) % pl.p.length], dx = b[0] - a[0], dy = b[1] - a[1], L2 = dx * dx + dy * dy || 1;
      const t = Math.max(0, Math.min(1, ((from[0] - a[0]) * dx + (from[1] - a[1]) * dy) / L2)), q = [a[0] + dx * t, a[1] + dy * t], d = Math.hypot(q[0] - from[0], q[1] - from[1]);
      if (d < bd) { bd = d; best = q; }
    }
    if (!best || bd > 3.5 || bd < 0.01) return null;
    const k = (bd + 0.9) / bd;
    return [from[0] + (best[0] - from[0]) * k, from[1] + (best[1] - from[1]) * k];
  }
  const near = (n, p, r, skip) => {                     // магазин, чья дверь рядом с точкой
    let b = null, bd = r;
    for (const pl of places.values()) if (pl.kind === 'unit' && pl.f === n && !skip.has(pl.id)) for (const d of pl.d) { const q = Math.hypot(d[0] - p[0], d[1] - p[1]); if (q < bd) { bd = q; b = pl; } }
    return b;
  };
  const m5 = (d) => (d < 8 ? Math.max(1, Math.round(d)) : Math.round(d / 5) * 5);
  const host = (pl) => (pl.in ? [...places.values()].find((x) => x.id === pl.in && x.f === pl.f) : null);

  function resolve(key) { return Array.isArray(key) ? key.map((k) => places.get(k)).filter(Boolean) : [places.get(key)].filter(Boolean); }
  function route(fromKey, toKey, opt = {}) {
    const A = resolve(fromKey), B = resolve(toKey);
    if (!A.length || !B.length) return null;
    const cellsOf = (list) => { const m = new Map(); for (const pl of list) for (const d of (host(pl) || pl).d) { const q = idx(pl.f, d); if (q >= 0 && !m.has(q)) m.set(q, { pl, d }); } return m; };
    const sa = cellsOf(A), sb = cellsOf(B);
    const r = search([...sa.keys()], [...sb.keys()], opt);
    if (!r) return null;
    const S = sa.get(r.path[0]), T = sb.get(r.path[r.path.length - 1]);
    // ноги по этажам
    const raw = [[r.path[0]]], hops = [];
    for (let i = 1; i < r.path.length; i++) { const e = r.jumpOf.get(r.path[i]); if (e && e.dest !== undefined && Math.floor(r.path[i] / N) !== Math.floor(r.path[i - 1] / N)) { hops.push(e); raw.push([r.path[i]]); } else raw[raw.length - 1].push(r.path[i]); }
    const legs = raw.map((c) => ({ f: levels[Math.floor(c[0] / N)], pts: tidy(straighten(c.length > 1 ? c : [c[0], c[0]])) }));
    const ext = (pl, d) => { const h = host(pl); const a = intoDoor(h || pl, d); return h ? [a, pl.c].filter(Boolean) : a ? [a] : []; };
    const L0 = legs[0], L1 = legs[legs.length - 1];
    L0.pts = [...ext(S.pl, S.d).reverse(), ...L0.pts]; L1.pts = [...L1.pts, ...ext(T.pl, T.d)];
    legs.forEach((l) => { l.len = len(l.pts); });
    hops.forEach((h, i) => { legs[i].hop = { t: h.link.t, name: h.link.name, from: h.from, to: h.dest, at: h.link.at }; });
    const meters = legs.reduce((s, l) => s + l.len, 0), sec = meters / WALK + hops.reduce((s, h) => s + h.sec, 0);
    const res = { from: S.pl, to: T.pl, legs, meters: Math.round(meters), min: Math.max(1, Math.round(sec / 60)), lift: !!opt.lift };
    res.steps = describe(res);
    return res;
  }

  // ── словесные шаги ──
  function describe(r) {
    const out = [], skip = new Set([r.from.id, r.to.id].filter(Boolean));
    r.legs.forEach((l, li) => {
      // сегменты длиннее 2,5 м, повороты больше 35°
      const p = [l.pts[0]]; for (let i = 1; i < l.pts.length; i++) if (i === l.pts.length - 1 || Math.hypot(l.pts[i][0] - p[p.length - 1][0], l.pts[i][1] - p[p.length - 1][1]) > 2.5) p.push(l.pts[i]);
      if (p.length > 2) { const a = p[p.length - 2], b = p[p.length - 1]; if (Math.hypot(a[0] - b[0], a[1] - b[1]) < 2.5) p.splice(p.length - 2, 1); }
      const seg = []; let cur = null;
      for (let i = 1; i < p.length; i++) {
        const a = p[i - 1], b = p[i], d = Math.hypot(b[0] - a[0], b[1] - a[1]), h = Math.atan2(b[1] - a[1], b[0] - a[0]);
        let turn = cur ? h - Math.atan2(cur.b[1] - cur.a[1], cur.b[0] - cur.a[0]) : 0; turn = Math.atan2(Math.sin(turn), Math.cos(turn));
        if (cur && Math.abs(turn) < (d < 5 ? 0.8 : 0.5)) { cur.d += d; cur.h = h; cur.b = b; } else { cur = { a, b, d, h, turn }; seg.push(cur); }
      }
      if (seg.length > 1 && seg[0].d < 6) { seg[1].d += seg[0].d; seg.shift(); }          // пара шагов на старте — не отдельная команда
      // срезанный угол галереи: два поворота подряд в одну сторону — это один поворот
      for (let i = 1; i < seg.length - 1; i++) { const u = seg[i], w = seg[i + 1]; if (u.d < 12 && u.turn * w.turn > 0 && Math.abs(u.turn + w.turn) < 2.2) { u.d += w.d; u.turn += w.turn; u.h = w.h; u.b = w.b; seg.splice(i + 1, 1); } }
      if (l.hop && seg.length > 1 && seg[seg.length - 1].d < 6) seg.pop();
      const first = li === 0 ? (r.from.kind === 'entry' ? `${r.from.name}: идите` : r.from.kind === 'unit' ? `Выйдите из «${r.from.name}» и идите` : 'Идите') : 'Идите';
      seg.forEach((s, i) => {
        const at = near(l.f, s.a, 9, skip), to = i === seg.length - 1 ? null : near(l.f, s.b, 9, skip);
        const dir = s.turn > 0 ? 'направо' : 'налево';
        let t;
        if (!i) t = `${first} прямо ${m5(s.d)} м${to ? ` до «${to.name}»` : ''}`;
        else t = `Поверните ${dir}${at ? ` у «${at.name}»` : ''} и идите ${m5(s.d)} м`;
        out.push({ f: l.f, leg: li, t, ico: !i ? 'go' : s.turn > 0 ? 'right' : 'left', p: s.a });
      });
      if (l.hop) out.push({ f: l.f, leg: li, hop: true, ico: l.hop.t, p: l.pts[l.pts.length - 1], t: `${LINK[l.hop.t][l.hop.to > l.hop.from ? 'up' : 'down']} на этаж ${l.hop.to}` });
      else {
        const s = seg[seg.length - 1], c = r.to.c;
        let side = '';
        const q = seg.length > 1 && s.d < 4 ? seg[seg.length - 2] : s;
        if (r.to.kind === 'unit' && !r.to.in) { const dx = Math.cos(q.h), dy = Math.sin(q.h), cr = dx * (c[1] - q.b[1]) - dy * (c[0] - q.b[0]), dt = dx * (c[0] - q.b[0]) + dy * (c[1] - q.b[1]); side = Math.abs(cr) > Math.abs(dt) * 0.8 ? (cr > 0 ? ' справа' : ' слева') : ' прямо перед вами'; }
        if (seg.length > 1 && s.d < 4) out.pop();
        out.push({ f: l.f, leg: li, ico: 'end', p: l.pts[l.pts.length - 1], t: r.to.kind === 'unit' ? `«${r.to.name}»${side}${r.to.in ? ` внутри «${nameOf(r.to.in)}»` : ''}` : r.to.name });
      }
    });
    return out;
  }
  return { route, places, clearAt: (n, p) => { const k = levels.indexOf(n); return clear[k * N + Math.floor((p[1] - Y0) / C) * W + Math.floor((p[0] - X0) / C)]; } };
}
