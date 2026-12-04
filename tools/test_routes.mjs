// Проверка маршрутов: от каждого входа до каждого магазина и обратно, обычный и «только лифт».
// Путь не должен выходить за проходимую сетку, проходить сквозь стены, витрины и киоски.
import fs from 'node:fs';
import { createRouter } from '../assets/js/route.js';
globalThis.window = {};
const load = (f) => (0, eval)(fs.readFileSync(new URL('../assets/js/' + f, import.meta.url), 'utf8'));
load('data.js'); load('geo.js'); load('park.js');
const P = window.AVIA_PARK, G = window.AVIA_GEO, A = window.AVIA, name = (id) => A.items.find((i) => i.id === id)?.name ?? id;
const t0 = Date.now(), R = createRouter(G, name, P); console.log('сетка готова за', Date.now() - t0, 'мс');
const cross = (a, b, c, d) => { const o = (p, q, r) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]); return o(a, b, c) * o(a, b, d) < 0 && o(c, d, a) * o(c, d, b) < 0; };
const edges = G.floors.map((f) => [...f.walls, ...f.glass, ...f.inner, ...f.rail].flat().flatMap((r) => r.map((p, i) => [p, r[(i + 1) % r.length]])));
// паркинг: стену между полууровнями переходим только по тротуару у рампы, стену торгового центра — только в дверях, колонны обходим
const deckBad = (l) => {
  const d = P.decks.find((x) => x.n === l.f);
  for (let i = 1; i < l.pts.length; i++) {
    const a = l.pts[i - 1], b = l.pts[i], xAt = (y) => a[0] + (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]), over = (y) => (a[1] - y) * (b[1] - y) < 0;
    if (over(P.y[0]) && !d.doors.some((q) => xAt(P.y[0]) > q.x[0] && xAt(P.y[0]) < q.x[1])) return 'мимо двери';
    for (const [k, y] of [['D', P.y[1]], ['V', P.y[2]]]) if (over(y) && !P.walks.some((w) => w.l === k && xAt(y) > w.x[0] - 0.05 && xAt(y) < w.x[1] + 0.05)) return `через стену ${k}`;
    for (const [x, y] of d.cols) for (const [p, q] of [[[x - 0.25, y - 0.25], [x + 0.25, y + 0.25]], [[x - 0.25, y + 0.25], [x + 0.25, y - 0.25]]]) if (cross(a, b, p, q)) return 'сквозь колонну';
  }
  return null;
};
const units = [...R.places.values()].filter((p) => p.kind === 'unit'), ent = [...R.places.values()].filter((p) => p.kind === 'entry');
let n = 0, bad = 0, slow = 0, hit = 0, maxT = 0; const seen = new Set();
function check(a, b, opt) {
  const t = performance.now(), r = R.route(a.key, b.key, opt); const ms = performance.now() - t; maxT = Math.max(maxT, ms); slow += ms; n++;
  if (!r) { bad++; console.log('НЕТ ПУТИ', a.name, '→', b.name, opt); return; }
  const deck = a.f >= 11 || b.f >= 11;
  if (!deck && r.legs.some((l) => l.f >= 11)) { bad++; console.log('через паркинг', a.name, '→', b.name); }
  for (const l of r.legs) if (l.f >= 11) { const w = deckBad(l); if (w) { bad++; console.log(w, a.key, '→', b.key, 'уровень', l.f); } }
  if (opt.lift && r.legs.some((l) => l.hop && l.hop.t !== 'lift' && l.hop.t !== 'door')) { bad++; console.log('эскалатор в режиме лифта', a.key, b.key); }
  for (const l of r.legs) if (l.f < 11) for (let i = 1; i < l.pts.length; i++) for (const [c, d] of edges[l.f]) if (cross(l.pts[i - 1], l.pts[i], c, d)) {
    const k = l.f + ':' + c + d; if (!seen.has(k)) { seen.add(k); hit++; if (hit < 25) console.log('сквозь стену', a.name, '→', b.name, 'этаж', l.f, l.pts[i - 1].map((v) => +v.toFixed(1)), l.pts[i].map((v) => +v.toFixed(1)), c, d); }
  }
}
for (const e of ent) for (const u of units) { check(e, u, {}); check(e, u, { lift: true }); }
for (let i = 0; i < units.length; i += 3) for (let j = 1; j < units.length; j += 4) if (i !== j) check(units[i], units[j], {});
const bays = P.decks.flatMap((d) => d.rows.flatMap((r, i) => r.x.map((_, j) => R.get(`b${d.n}-${i}-${j}`)))), levels = [...R.places.values()].filter((p) => p.kind === 'park');
console.log('мест на паркинге', bays.length);
for (const e of levels) for (let i = 0; i < units.length; i += 3) { check(e, units[i], {}); check(units[i], e, { lift: true }); }
for (let i = 0; i < bays.length; i += 7) { const u = units[(i * 5) % units.length]; check(bays[i], u, { lift: i % 2 === 0 }); check(u, bays[i], {}); }
for (const b of bays) { const c = [b.c[0], b.c[1]]; if (R.bayAt(b.f, c) !== b.key) { bad++; console.log('место не находится по точке', b.key); } }
console.log('маршрутов', n, '| без пути', bad, '| пересечений со стенами', hit, '| среднее', (slow / n).toFixed(0), 'мс, худшее', maxT.toFixed(0), 'мс');
// маршрут с остановками: части стыкуются, остановок столько, сколько просили, время равно сумме участков
let trips = 0, tripBad = 0;
for (let i = 0; i < 120; i++) {
  const pick = (k) => units[(i * 7 + k * 31) % units.length].key, keys = [i % 2 ? ent[i % ent.length].key : bays[(i * 13) % bays.length].key, ...Array.from({ length: 1 + (i % 3) }, (_, k) => pick(k))];
  keys.push(i % 5 ? pick(4) : keys[0]);
  if (keys.some((k, j) => j && k === keys[j - 1])) continue;
  const opt = { lift: i % 4 === 0 }, r = R.trip(keys, opt), sum = keys.slice(1).reduce((s, k, j) => s + (R.route(keys[j], k, opt)?.sec ?? NaN), 0); trips++;
  const err = !r ? 'нет пути' : r.stops.length !== keys.length - 2 ? 'остановок не столько' : Math.abs(r.sec - sum) > 0.01 ? 'время не сходится'
    : r.steps.filter((s) => s.stop).length !== r.stops.length ? 'нет шага остановки' : r.steps.some((s) => !r.legs[s.leg]) ? 'шаг без участка' : r.stops.some((s) => r.legs[s.leg].stop !== s.n) ? 'остановка не в конце участка' : null;
  if (err) { tripBad++; console.log('с остановками:', err, keys.join(' > ')); }
}
console.log('маршрутов с остановками', trips, '| с ошибками', tripBad);
const show = (a, b, o) => { const r = R.route(a, b, o); console.log(`\n${r.from.name} → ${r.to.name}: ${r.meters} м, ${r.min} мин`); r.steps.forEach((s) => console.log(`  [${s.f}] ${s.t}`)); };
show('entry0', 'green@0'); show('entry0', 'love-republic@1'); show('entry3', 'belita-m@0', { lift: true }); show('entry6', 'chetverg@0'); show('mts@0', 'wc1'); show('b13-3-30', 'befree@1'); show('green@0', 'b15-1-10', { lift: true });
